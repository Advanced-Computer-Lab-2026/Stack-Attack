// Schedule.js — a student's assigned slots for a term
// Owner: Member 5 — Schedules & Swaps
//
// ONE schedule per student per term, for both kinds of student:
//  - kind 'standard': a normal student, copied from their group's template (Req 30)
//  - kind 'advising': built slot by slot by an advisor (Sprint 2, Member 6)
//
// Req 31 visibility rules (enforce in the controller):
//  - normal student: only their own processed schedule
//  - advising student: only once status is 'Ready for Student Review' or later;
//    incomplete drafts stay hidden
//  - advisor / coordinator: any advising student's schedule; admin: read-only

import mongoose from 'mongoose';
import { scheduleEntrySchema } from './ScheduleTemplate.js';
import { TERM_SEASONS } from '../utils/constants.js';

const { Schema } = mongoose;

export const SCHEDULE_STATUSES = Object.freeze(['Draft', 'Ready for Student Review', 'Processed', 'Reopened']);

// Sprint 2 (Member 6): one course chosen for an advising schedule.
// Courses are picked first (Req 63, 71); their slots then go in `entries` (Req 76).
const advisingCourseSchema = new Schema(
  {
    course: { type: Schema.Types.ObjectId, ref: 'Course', required: true },
    offering: { type: Schema.Types.ObjectId, ref: 'Offering', required: true },
    isMandatory: { type: Boolean, default: false }, // failed/unattended course (Req 61, 63)
    isExtra: { type: Boolean, default: false }, // needs approved extra hours (Req 60, 83)
  },
  { _id: false }
);

const scheduleSchema = new Schema(
  {
    student: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    term: { type: Schema.Types.ObjectId, ref: 'Term', required: true },
    kind: { type: String, enum: ['standard', 'advising'], required: true },
    template: { type: Schema.Types.ObjectId, ref: 'ScheduleTemplate', default: null }, // standard only
    entries: { type: [scheduleEntrySchema], default: [] },
    status: { type: String, enum: SCHEDULE_STATUSES, default: 'Draft' },
    processedAt: { type: Date, default: null },

    // ----- Sprint 2: advising schedules only (kind 'advising', Member 6) -----
    advisor: { type: Schema.Types.ObjectId, ref: 'User', default: null }, // who is building it
    courses: { type: [advisingCourseSchema], default: undefined },
    mandatoryReviewedAt: { type: Date, default: null }, // Req 63: mandatory courses chosen; other courses (Req 71) only after this
    bachelorProject: {
      // Req 60: added for an eligible student, taken in Winter or Spring
      included: { type: Boolean, default: false },
      season: { type: String, enum: [...TERM_SEASONS.filter((s) => s !== 'Summer'), null], default: null },
    },
    readyForReviewAt: { type: Date, default: null }, // Req 80
    processedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null }, // Req 81
    reopenedAt: { type: Date, default: null }, // Req 82
    reopenReason: { type: String, default: '' }, // Req 82: required when reopening
    version: { type: Number, default: 0 }, // Req 123: how many times it has been processed (v1, v2, ...)
  },
  { timestamps: true }
);

scheduleSchema.index({ student: 1, term: 1 }, { unique: true });

export default mongoose.model('Schedule', scheduleSchema);