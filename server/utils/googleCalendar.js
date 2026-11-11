// googleCalendar.js — Google OAuth + Google Calendar API calls (Req 116)
// Owner: Member 4
//
// Uses Node's built-in fetch, no extra package. Needs in server/.env:
//   GOOGLE_CLIENT_ID=...apps.googleusercontent.com
//   GOOGLE_CLIENT_SECRET=...
//   GOOGLE_REDIRECT_URI=http://localhost:5000/api/calendar/google/callback   (optional, this is the default)
//
// Scope: calendar.events only — the app can add / remove events, nothing else
// (no email, no contacts, no calendar settings).

import { DAYS } from './constants.js';

export const GOOGLE_SCOPE = 'https://www.googleapis.com/auth/calendar.events';
export const UNIVERSITY_TIMEZONE = 'Africa/Cairo';
export const EVENT_SOURCE = 'stack-attack'; // marks the events we create

const AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const REVOKE_URL = 'https://oauth2.googleapis.com/revoke';
const EVENTS_URL = 'https://www.googleapis.com/calendar/v3/calendars/primary/events';
const TIMEOUT_MS = 15000;

export class GoogleError extends Error {
  constructor(message, status, code) {
    super(message);
    this.status = status; // HTTP status from Google
    this.code = code; // e.g. 'invalid_grant' = access was removed by the student
  }
}

export const googleConfigured = () => Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);

const redirectUri = () =>
  process.env.GOOGLE_REDIRECT_URI || `http://localhost:${process.env.PORT || 5000}/api/calendar/google/callback`;

// The Google consent page. `state` ties the answer to the logged-in student.
export function googleAuthUrl(state) {
  const params = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID,
    redirect_uri: redirectUri(),
    response_type: 'code',
    scope: GOOGLE_SCOPE,
    access_type: 'offline', // gives a refresh token, so later re-syncs need no new consent
    prompt: 'consent',
    include_granted_scopes: 'true',
    state,
  });
  return `${AUTH_URL}?${params}`;
}

async function googleFetch(url, options = {}) {
  const res = await fetch(url, { ...options, signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (res.status === 204) return null;
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const code = body.error?.status || body.error || '';
    const message = body.error_description || body.error?.message || `Google answered ${res.status}`;
    throw new GoogleError(message, res.status, typeof code === 'string' ? code : '');
  }
  return body;
}

const form = (fields) => ({
  method: 'POST',
  headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
  body: new URLSearchParams(fields),
});

// code from the callback -> { refresh_token, access_token, scope, ... }
export const exchangeCode = (code) =>
  googleFetch(TOKEN_URL, form({
    code,
    client_id: process.env.GOOGLE_CLIENT_ID,
    client_secret: process.env.GOOGLE_CLIENT_SECRET,
    redirect_uri: redirectUri(),
    grant_type: 'authorization_code',
  }));

// refresh token -> a short-lived access token (never stored)
export async function accessTokenFor(refreshToken) {
  const body = await googleFetch(TOKEN_URL, form({
    refresh_token: refreshToken,
    client_id: process.env.GOOGLE_CLIENT_ID,
    client_secret: process.env.GOOGLE_CLIENT_SECRET,
    grant_type: 'refresh_token',
  }));
  return body.access_token;
}

export const revokeToken = (token) => googleFetch(REVOKE_URL, form({ token }));

export const createEvent = (accessToken, event) =>
  googleFetch(EVENTS_URL, {
    method: 'POST',
    headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(event),
  });

// An event the student already deleted in Google (404 / 410) counts as removed.
export async function deleteEvent(accessToken, eventId) {
  try {
    await googleFetch(`${EVENTS_URL}/${encodeURIComponent(eventId)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${accessToken}` },
    });
  } catch (err) {
    if (!(err instanceof GoogleError) || ![404, 410].includes(err.status)) throw err;
  }
}

// ---------- schedule -> events ----------

// DAYS uses names; Date.getUTCDay(): Sunday = 0 ... Saturday = 6
const WEEKDAY = { Sunday: 0, Monday: 1, Tuesday: 2, Wednesday: 3, Thursday: 4, Friday: 5, Saturday: 6 };
const ymd = (date) => date.toISOString().slice(0, 10);
const capitalize = (t = '') => t.charAt(0).toUpperCase() + t.slice(1);

// First date on or after `from` that falls on `day` (term dates are stored as plain days at 00:00 UTC)
function firstWeekday(from, day) {
  const date = new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth(), from.getUTCDate()));
  while (date.getUTCDay() !== WEEKDAY[day]) date.setUTCDate(date.getUTCDate() + 1);
  return date;
}

// One weekly recurring event per class, for the teaching period, in Cairo time.
// classes: [{ courseCode, courseName, type, groupNumber, day, startTime, endTime, room, instructors }]
export function buildEvents(classes, term) {
  const until = `${ymd(term.teachingEnd).replace(/-/g, '')}T235959Z`;
  const termName = `${term.season} ${term.academicYear}`;
  const events = [];

  for (const c of classes) {
    if (!DAYS.includes(c.day)) continue;
    const first = firstWeekday(term.teachingStart, c.day);
    if (first > term.teachingEnd) continue; // never meets inside the teaching period
    const date = ymd(first);
    const type = capitalize(c.type);
    const instructors = (c.instructors || []).filter(Boolean);

    events.push({
      summary: `${c.courseCode} ${type}`,
      location: c.room,
      description: [
        `${c.courseCode} — ${c.courseName}`,
        `${type}, group ${c.groupNumber}`,
        `Every ${c.day}, ${c.startTime}–${c.endTime} (Cairo time)`,
        `Room: ${c.room}`,
        instructors.length ? `Instructor: ${instructors.join(', ')}` : null,
        `${termName} · GUC schedule`,
      ].filter(Boolean).join('\n'),
      start: { dateTime: `${date}T${c.startTime}:00`, timeZone: UNIVERSITY_TIMEZONE },
      end: { dateTime: `${date}T${c.endTime}:00`, timeZone: UNIVERSITY_TIMEZONE },
      recurrence: [`RRULE:FREQ=WEEKLY;UNTIL=${until}`],
      extendedProperties: { private: { source: EVENT_SOURCE } },
    });
  }
  return events;
}
