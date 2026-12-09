// AdvisorAbsence.js — an Advisor who is away (or too busy for new students) for a while
// Owner: Member 3 — Sprint 3 extra feature: advisor cover
//
//   Sick leave     starts at once; the end date may be unknown (the Advisor ends it on return)
//   Planned leave  starts by itself on startDate, ends by itself after endDate
//   Busy period    the Advisor KEEPS their students but gets no cover students meanwhile
//
// Scheduled -> Active (students covered, utils/advisorCover.js) -> Ended (students returned)
// A Scheduled absence can be Cancelled. Dates are calendar days stored at 00:00 UTC;
// endDate is the LAST day away (inclusive).

import mongoose from 'mongoose';
import { ABSENCE_TYPES, ABSENCE_STATUSES } from '../utils/constants.js';

const { Schema } = mongoose;

const advisorAbsenceSchema = new Schema(
  {
    advisor: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    type: { type: String, enum: ABSENCE_TYPES, required: true },
    startDate: { type: Date, required: true },
    endDate: { type: Date, default: null }, // null: not known yet (sick leave)
    reason: { type: String, trim: true, maxlength: 500, default: '' }, // private: never shown to students
    status: { type: String, enum: ABSENCE_STATUSES, default: 'Scheduled' },

    // handover notes for the covering Advisors: one for everyone, and one per student
    generalNote: { type: String, trim: true, maxlength: 2000, default: '' },
    studentNotes: { type: Map, of: String, default: {} }, // studentId (User _id) -> note

    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true }, // the Advisor, or a Coordinator for them
    startedAt: { type: Date, default: null },
    endedAt: { type: Date, default: null },
    endedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null }, // null = ended by the system on its end date
  },
  { timestamps: true }
);

advisorAbsenceSchema.index({ advisor: 1, status: 1 });
advisorAbsenceSchema.index({ status: 1, startDate: 1 });

export default mongoose.model('AdvisorAbsence', advisorAbsenceSchema);
