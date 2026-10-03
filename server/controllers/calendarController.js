// calendarController.js — Google Calendar integration (Req 116)
// Owner: Member 5 — Schedules & Swaps

import { google } from 'googleapis';
import User from '../models/User.js';
import Schedule from '../models/Schedule.js';
import Term from '../models/Term.js';
import Offering from '../models/Offering.js';
import { AppError } from '../middleware/errorHandler.js';
import asyncHandler from 'express-async-handler';

const oauth2Client = new google.auth.OAuth2(
  process.env.GOOGLE_CLIENT_ID,
  process.env.GOOGLE_CLIENT_SECRET,
  process.env.GOOGLE_REDIRECT_URI
);

// Helper to get an authorized calendar client for a user
const getAuthClient = async (user) => {
  if (!user.googleRefreshToken) throw new AppError('Google account not connected. Please connect first.', 401);

  oauth2Client.setCredentials({ refresh_token: user.googleRefreshToken });
  return oauth2Client;
};

// @desc    Redirect to Google OAuth consent screen
// @route   GET /api/calendar/google/connect
export const connectGoogle = asyncHandler(async (req, res) => {
  const scopes = ['https://www.googleapis.com/auth/calendar.events'];
  const url = oauth2Client.generateAuthUrl({
    access_type: 'offline', // Crucial for getting the refresh token
    scope: scopes,
    prompt: 'consent' // Forces Google to provide the refresh token every time
  });
  res.redirect(url);
});

// @desc    Handle Google OAuth callback
// @route   GET /api/calendar/google/callback
export const googleCallback = asyncHandler(async (req, res) => {
  const { code } = req.query;
  if (!code) throw new AppError('No code provided by Google', 400);

  const { tokens } = await oauth2Client.getToken(code);
  if (!tokens.refresh_token) throw new AppError('Google did not provide a refresh token. Try disconnecting and reconnecting.', 400);

  // Store the refresh token on the logged-in user
  await User.findByIdAndUpdate(req.user._id, { googleRefreshToken: tokens.refresh_token });

  res.json({ message: 'Google Calendar connected successfully!' });
});

// @desc    Sync processed schedule to Google Calendar
// @route   POST /api/calendar/google/sync
export const syncCalendar = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user._id);
  const auth = await getAuthClient(user);
  const calendar = google.calendar({ version: 'v3', auth });

  const currentTerm = await Term.findOne({ isCurrent: true });
  if (!currentTerm) throw new AppError('No active academic term found', 404);

  const schedule = await Schedule.findOne({ student: user._id, term: currentTerm._id });
  if (!schedule) throw new AppError('No processed schedule found to sync', 404);

  // 1. Resolve the schedule slots
  const fullSlots = [];
  for (const slotRef of schedule.slots) {
    const offering = await Offering.findById(slotRef.offering).populate('course');
    if (!offering) continue;
    const slot = offering.slots.id(slotRef.slotId);
    if (!slot) continue;
    fullSlots.push({
      code: offering.course.code,
      name: offering.course.name,
      type: slot.type,
      day: slot.day,
      startTime: slot.startTime,
      endTime: slot.endTime,
      room: slot.room,
      instructor: offering.instructors.join(', ') || 'TBA'
    });
  }

  // 2. Map GUC days to dates within the term
  // Simplified: We find the first occurrence of each day between term.startDate and term.endDate
  const eventIds = [];
  const termStart = new Date(currentTerm.startDate);
  const termEnd = new Date(currentTerm.endDate);

  // Map day name to JS Day index (0=Sun, etc)
  const dayMap = { 'Sunday': 0, 'Monday': 1, 'Tuesday': 2, 'Wednesday': 3, 'Thursday': 4, 'Friday': 5, 'Saturday': 6 };

  for (const slot of fullSlots) {
    // Find first date of this day in the term
    let eventDate = new Date(termStart);
    while (eventDate <= termEnd && eventDate.getDay() !== dayMap[slot.day]) {
      eventDate.setDate(eventDate.getDate() + 1);
    }

    if (eventDate > termEnd) continue;

    // Set time for the event
    const [startH, startM] = slot.startTime.split(':');
    const [endH, endM] = slot.endTime.split(':');

    const startIso = new Date(eventDate);
    startIso.setHours(startH, startM, 0, 0);

    const endIso = new Date(eventDate);
    endIso.setHours(endH, endM, 0, 0);

    // 3. Create Recurring Event (Weekly)
    const event = await calendar.events.insert({
      calendarId: 'primary',
      requestBody: {
        summary: `${slot.code} - ${slot.name} (${slot.type})`,
        location: slot.room,
        description: `Instructor: ${slot.instructor}`,
        start: {
          dateTime: startIso.toISOString(),
          timeZone: 'Africa/Cairo'
        },
        end: {
          dateTime: endIso.toISOString(),
          timeZone: 'Africa/Cairo'
        },
        recurrence: [`RRULE:FREQ=WEEKLY;UNTIL=${termEnd.toISOString().split('T')[0].replace(/-/g, '')}T235959Z`],
      }
    });

    eventIds.push(event.data.id);
  }

  // Store event IDs to avoid duplicates on re-sync
  await User.findByIdAndUpdate(user._id, {
    $push: { googleCalendarEvents: { eventId: eventIds, term: currentTerm._id } }
  });

  res.json({ message: 'Schedule synced to Google Calendar successfully!', eventsCreated: eventIds.length });
});
