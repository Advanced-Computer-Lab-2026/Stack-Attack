// calendarController.js — logic for /api/calendar (Req 116)
// Owner: Member 4
//
// Req 116 (Normal Student, Advising Student): connect a third-party calendar
// with OAuth and synchronise the PROCESSED schedule.
//  - Provider: Google Calendar.
//  - The platform never asks for or stores the calendar password. The student
//    signs in on Google's own page; we keep only an encrypted refresh token.
//  - One weekly recurring event per class for the teaching period, in the
//    university timezone (Africa/Cairo), with course code and name, slot
//    type, time, room and instructor when available.
//
// Flow: GET /google/connect -> { url } -> the browser goes to Google ->
// Google redirects to GET /google/callback -> connection saved + first sync ->
// redirected back to the app (/my-schedule?calendar=...).

import jwt from 'jsonwebtoken';
import CalendarConnection from '../models/CalendarConnection.js';
import Schedule from '../models/Schedule.js';
import Offering from '../models/Offering.js';
import '../models/Course.js'; // registers Course for .populate('course')
import Term from '../models/Term.js';
import User from '../models/User.js';
import { AppError } from '../middleware/errorHandler.js';
import { ROLES } from '../utils/constants.js';
import { sealSecret, openSecret } from '../utils/secretBox.js';
import {
  GOOGLE_SCOPE, GoogleError, googleConfigured, googleAuthUrl, exchangeCode,
  accessTokenFor, revokeToken, createEvent, deleteEvent, buildEvents,
} from '../utils/googleCalendar.js';

const STATE_PURPOSE = 'calendar-connect';
const STATE_TTL = '10m';

const clientUrl = () => process.env.CLIENT_URL || 'http://localhost:5173';

// The callback is opened by the browser, so it always answers with a redirect
// back to the app, never with JSON.
function backToApp(res, result, reason) {
  const params = new URLSearchParams({ calendar: result, ...(reason ? { reason } : {}) });
  res.redirect(`${clientUrl()}/my-schedule?${params}`);
}

function requireConfigured() {
  if (!googleConfigured()) {
    throw new AppError('Calendar sync is not set up on this server yet (the Google keys are missing)', 503);
  }
}

const loadConnection = (userId) => CalendarConnection.findOne({ user: userId }).select('+refreshToken');

// The student's PROCESSED schedule for the current term, as one row per class
async function processedClasses(student) {
  const term = await Term.findOne({ isCurrent: true });
  if (!term) throw new AppError('No active academic term found', 404);

  const schedule = await Schedule.findOne({ student: student._id, term: term._id, status: 'Processed' });
  if (!schedule) throw new AppError('You do not have a processed schedule for this term yet', 409);

  const offerings = await Offering.find({ _id: { $in: schedule.entries.map((e) => e.offering) } })
    .populate('course', 'code name');
  const byId = new Map(offerings.map((o) => [String(o._id), o]));

  const classes = [];
  for (const entry of schedule.entries) {
    const offering = byId.get(String(entry.offering));
    const slot = offering?.slots.id(entry.slotId);
    if (!offering?.course || !slot) continue;
    classes.push({
      courseCode: offering.course.code,
      courseName: offering.course.name,
      type: slot.type,
      groupNumber: slot.groupNumber,
      day: slot.day,
      startTime: slot.startTime,
      endTime: slot.endTime,
      room: slot.room,
      instructors: offering.instructors,
    });
  }
  return { term, classes };
}

// A short-lived Google access token, or a clear error if the student removed our access in Google
async function accessTokenOrFail(connection) {
  try {
    return await accessTokenFor(openSecret(connection.refreshToken));
  } catch (err) {
    if ((err instanceof GoogleError && err.code === 'invalid_grant') || err.message === 'Unreadable secret') {
      await connection.deleteOne();
      throw new AppError('Google Calendar access was removed. Please connect your calendar again.', 409);
    }
    throw googleProblem(err);
  }
}

const googleProblem = (err) =>
  err instanceof GoogleError || err.name === 'TimeoutError'
    ? new AppError(`Google Calendar did not accept the request: ${err.message}`, 502)
    : err;

// Replace the events we created last time with the current processed schedule
async function syncConnection(connection, student) {
  const { term, classes } = await processedClasses(student);
  const accessToken = await accessTokenOrFail(connection);
  const events = buildEvents(classes, term);

  try {
    for (const id of connection.eventIds) await deleteEvent(accessToken, id);
    connection.eventIds = [];
    await connection.save();

    for (const event of events) {
      const created = await createEvent(accessToken, event);
      connection.eventIds.push(created.id);
    }
  } catch (err) {
    await connection.save(); // keep the ids of what was created, so a retry removes them
    throw googleProblem(err);
  }

  connection.term = term._id;
  connection.lastSyncedAt = new Date();
  await connection.save();
  return { events: connection.eventIds.length, term: `${term.season} ${term.academicYear}` };
}

// GET /api/calendar  (student) -> is my calendar connected, and when was it last synced?
export async function getCalendarStatus(req, res) {
  const connection = await CalendarConnection.findOne({ user: req.user._id }).populate('term', 'season academicYear');
  res.json({
    provider: 'google',
    available: googleConfigured(),
    connected: Boolean(connection),
    connectedAt: connection?.connectedAt ?? null,
    lastSyncedAt: connection?.lastSyncedAt ?? null,
    eventCount: connection?.eventIds.length ?? 0,
    term: connection?.term ? `${connection.term.season} ${connection.term.academicYear}` : null,
  });
}

// GET /api/calendar/google/connect  (student) -> { url } of Google's consent page
export async function connectGoogle(req, res) {
  requireConfigured();
  const state = jwt.sign({ purpose: STATE_PURPOSE, id: String(req.user._id) }, process.env.JWT_SECRET, { expiresIn: STATE_TTL });
  res.json({ url: googleAuthUrl(state) });
}

// GET /api/calendar/google/callback?code=&state=   (Google redirects the browser here)
export async function googleCallback(req, res) {
  try {
    if (req.query.error) return backToApp(res, 'error', 'denied'); // the student pressed Cancel
    if (!googleConfigured()) return backToApp(res, 'error', 'not-set-up');

    let state;
    try {
      state = jwt.verify(String(req.query.state || ''), process.env.JWT_SECRET);
      if (state.purpose !== STATE_PURPOSE) throw new Error('wrong purpose');
    } catch {
      return backToApp(res, 'error', 'expired');
    }

    // The link was made for this student. If someone else is logged in in this browser, stop.
    if (req.cookies?.token) {
      try {
        const session = jwt.verify(req.cookies.token, process.env.JWT_SECRET);
        if (String(session.id) !== state.id) return backToApp(res, 'error', 'not-allowed');
      } catch { /* an old session cookie: the signed state is enough */ }
    }
    const student = await User.findById(state.id);
    if (!student || !student.isActive || student.role !== ROLES.STUDENT) return backToApp(res, 'error', 'not-allowed');

    const tokens = await exchangeCode(String(req.query.code || ''));
    const granted = String(tokens.scope || '').split(' ');
    if (!tokens.refresh_token || !granted.includes(GOOGLE_SCOPE)) {
      // the student unticked the calendar permission on Google's page
      await revokeToken(tokens.refresh_token || tokens.access_token).catch(() => {});
      return backToApp(res, 'error', 'permission');
    }

    // Reconnecting: remove the events made with the old connection first (best effort)
    const old = await loadConnection(student._id);
    if (old) {
      try {
        const oldToken = await accessTokenFor(openSecret(old.refreshToken));
        for (const id of old.eventIds) await deleteEvent(oldToken, id);
      } catch { /* old access already gone */ }
      await old.deleteOne();
    }

    const connection = await CalendarConnection.create({
      user: student._id,
      provider: 'google',
      refreshToken: sealSecret(tokens.refresh_token),
      scope: tokens.scope,
    });

    try {
      await syncConnection(connection, student);
    } catch (err) {
      // connected, but there is nothing processed to sync yet (or Google refused)
      return backToApp(res, 'connected', err.statusCode === 409 ? 'no-schedule' : 'sync-failed');
    }
    return backToApp(res, 'synced');
  } catch (err) {
    console.error('Calendar callback failed:', err.message);
    return backToApp(res, 'error', 'failed');
  }
}

// POST /api/calendar/google/sync  (student) -> copy the current processed schedule again
export async function syncGoogle(req, res) {
  requireConfigured();
  const connection = await loadConnection(req.user._id);
  if (!connection) throw new AppError('Connect your Google Calendar first', 404);
  const result = await syncConnection(connection, req.user);
  res.json({ message: `${result.events} weekly classes are in your Google Calendar for ${result.term}`, ...result, lastSyncedAt: connection.lastSyncedAt });
}

// DELETE /api/calendar/google  (student) -> remove our events and give the access back
export async function disconnectGoogle(req, res) {
  const connection = await loadConnection(req.user._id);
  if (!connection) throw new AppError('Your calendar is not connected', 404);

  let removed = 0;
  let warning = null;
  try {
    const plain = openSecret(connection.refreshToken);
    const accessToken = await accessTokenFor(plain);
    for (const id of connection.eventIds) {
      await deleteEvent(accessToken, id);
      removed += 1;
    }
    await revokeToken(plain);
  } catch {
    warning = 'Some events could not be removed from Google Calendar; you can delete them there.';
  }
  await connection.deleteOne();
  res.json({ message: 'Google Calendar disconnected', removedEvents: removed, warning });
}
