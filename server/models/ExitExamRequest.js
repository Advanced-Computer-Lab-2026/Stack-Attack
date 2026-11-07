// ExitExamRequest.js — one failed course replaced by an exit exam
// Owner: Member 5 — Graduation plans & exit exams (Sprint 2 split)
//
// Req 108-109, 115. Allowed only when the student has EXACTLY one remaining
// failed course that can't be placed in the next Winter, Spring or Summer term.
// Approval lets the GraduationPlan leave that course out (Req 103, 107);
// rejection means the Advisor must place it in a valid term.

import mongoose from 'mongoose';
import { EXIT_EXAM_STATUSES } from '../utils/constants.js';

const { Schema } = mongoose;

const exitExamRequestSchema = new Schema(
  {
    student: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    advisor: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    course: { type: Schema.Types.ObjectId, ref: 'Course', required: true },
    reason: { type: String, required: true, trim: true, maxlength: 1000 }, // e.g. not offered before graduation

    status: { type: String, enum: EXIT_EXAM_STATUSES, default: 'Pending' },
    responseNote: { type: String, trim: true, maxlength: 1000, default: '' },
    decidedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    decidedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

exitExamRequestSchema.index({ status: 1, createdAt: -1 });
exitExamRequestSchema.index({ student: 1 });

export default mongoose.model('ExitExamRequest', exitExamRequestSchema);
