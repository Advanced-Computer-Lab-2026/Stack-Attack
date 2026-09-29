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

const { Schema } = mongoose;

export const SCHEDULE_STATUSES = Object.freeze(['Draft', 'Ready for Student Review', 'Processed', 'Reopened']);

const scheduleSchema = new Schema(
  {
    student: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    term: { type: Schema.Types.ObjectId, ref: 'Term', required: true },
    kind: { type: String, enum: ['standard', 'advising'], required: true },
    template: { type: Schema.Types.ObjectId, ref: 'ScheduleTemplate', default: null }, // standard only
    entries: { type: [scheduleEntrySchema], default: [] },
    status: { type: String, enum: SCHEDULE_STATUSES, default: 'Draft' },
    processedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

scheduleSchema.index({ student: 1, term: 1 }, { unique: true });

export default mongoose.model('Schedule', scheduleSchema);
