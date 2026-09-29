// Preferences.js — an advising student's scheduling wishes for a term
// Owner: Member 6 — Advising Builder
//
// Req 57-58. One document per student per term; submitting again updates it
// (only allowed before term.advisingDeadline). Preferences are wishes only:
// they never override mandatory courses, prerequisites, capacity, clashes
// or credit-hour limits.

import mongoose from 'mongoose';
import { DAYS } from '../utils/constants.js';

const { Schema } = mongoose;

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

const preferenceItemSchema = new Schema(
  {
    kind: {
      type: String,
      required: true,
      enum: ['preferredDay', 'avoidedDay', 'preferredTime', 'avoidedTime', 'preferredGroup', 'dayOff'],
    },
    day: { type: String, enum: DAYS }, // preferredDay, avoidedDay, dayOff
    from: { type: String, match: TIME }, // preferredTime, avoidedTime
    to: { type: String, match: TIME },
    course: { type: Schema.Types.ObjectId, ref: 'Course' }, // preferredGroup
    groupNumber: { type: Number }, // preferredGroup
    priority: { type: Number, required: true, min: 1 }, // 1 = most important
  },
  { _id: false }
);

const preferencesSchema = new Schema(
  {
    student: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    term: { type: Schema.Types.ObjectId, ref: 'Term', required: true },
    items: { type: [preferenceItemSchema], default: [] },
    note: { type: String, trim: true, maxlength: 1000 },
  },
  { timestamps: true } // updatedAt = "last update time" in Req 58
);

preferencesSchema.index({ student: 1, term: 1 }, { unique: true });

export default mongoose.model('Preferences', preferencesSchema);
