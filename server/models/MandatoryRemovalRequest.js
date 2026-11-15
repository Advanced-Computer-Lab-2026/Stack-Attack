// MandatoryRemovalRequest.js — an Advisor asks to drop a mandatory course
// Owner: Member 2 — Mandatory-course removal (Sprint 2 split)
//
// Req 64-69. Failed and unattended courses are mandatory (Req 61) unless a
// removal is approved. Valid reasons are in REMOVAL_REASONS (constants.js).
// Approval removes the course from the mandatory list and from any
// unprocessed advising Schedule; rejection leaves it mandatory (Req 69).

import mongoose from 'mongoose';
import { REMOVAL_STATUSES, REMOVAL_REASONS } from '../utils/constants.js';

const { Schema } = mongoose;

const mandatoryRemovalRequestSchema = new Schema(
  {
    student: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    term: { type: Schema.Types.ObjectId, ref: 'Term', required: true },
    course: { type: Schema.Types.ObjectId, ref: 'Course', required: true },
    advisor: { type: Schema.Types.ObjectId, ref: 'User', required: true }, // who asked (Req 64, 66, 67)

    reasonType: { type: String, enum: REMOVAL_REASONS, required: true },
    reason: { type: String, required: true, trim: true, maxlength: 1000 }, // the Advisor's explanation

    status: { type: String, enum: REMOVAL_STATUSES, default: 'Pending' },
    responseNote: { type: String, trim: true, maxlength: 1000, default: '' },
    decidedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    decidedAt: { type: Date, default: null },
  },
  { timestamps: true } // createdAt = submission date (Req 67)
);

mandatoryRemovalRequestSchema.index({ status: 1, createdAt: -1 });
mandatoryRemovalRequestSchema.index({ student: 1, term: 1, course: 1 });
// Req 64: only ONE pending request per student + term + course, even if two are sent at the same moment
mandatoryRemovalRequestSchema.index(
  { student: 1, term: 1, course: 1, status: 1 },
  { unique: true, partialFilterExpression: { status: 'Pending' }, name: 'one_pending_per_course' }
);

export default mongoose.model('MandatoryRemovalRequest', mandatoryRemovalRequestSchema);
