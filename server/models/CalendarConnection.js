// CalendarConnection.js — a student's link to an external calendar
// Owner: Member 4 (Req 116)
//
// Req 116: a student connects Google Calendar with OAuth and their processed
// schedule is copied there as weekly recurring events.
// - The platform never asks for or stores the calendar password: Google
//   gives us a refresh token, which we keep ENCRYPTED (utils/secretBox.js)
//   and never send to the browser (select: false).
// - eventIds are the events we created, so a re-sync or disconnect removes
//   exactly those and nothing else in the student's calendar.

import mongoose from 'mongoose';

const { Schema } = mongoose;

export const CALENDAR_PROVIDERS = Object.freeze(['google']);

const calendarConnectionSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    provider: { type: String, enum: CALENDAR_PROVIDERS, default: 'google' },
    refreshToken: { type: String, required: true, select: false }, // encrypted
    scope: { type: String, default: '' },
    connectedAt: { type: Date, default: Date.now },

    // the last synchronisation
    term: { type: Schema.Types.ObjectId, ref: 'Term', default: null },
    eventIds: { type: [String], default: [] },
    lastSyncedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

export default mongoose.model('CalendarConnection', calendarConnectionSchema);
