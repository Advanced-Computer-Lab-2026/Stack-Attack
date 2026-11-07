// GraduationPlan.js — every remaining course mapped to a future term
// Owner: Member 5 creates, edits and submits plans (Req 103-107);
//        Member 7 lists and decides on them (Req 110-114).
//
//  'Draft'      private: ONLY the creating Advisor can see it (Req 106)
//  'Submitted'  read-only, waiting for the Coordinator (Req 107)
//  'Accepted'   now visible to the student too (Req 114)
// A rejected plan goes back to 'Draft' for the same Advisor (Req 113);
// the rejection and its note are kept in decisionHistory.
//
// Rules to enforce in the controller (Req 103, 107): every remaining course is
// placed, offering seasons and prerequisite order are respected, each term
// stays within the student's hour limit. The one failed course covered by an
// APPROVED ExitExamRequest may be left out.

import mongoose from 'mongoose';
import { GRADUATION_PLAN_STATUSES, TERM_SEASONS } from '../utils/constants.js';

const { Schema } = mongoose;

const plannedTermSchema = new Schema(
  {
    season: { type: String, enum: TERM_SEASONS, required: true },
    academicYear: { type: String, required: true, match: [/^\d{4}\/\d{4}$/, 'Academic year must look like 2026/2027'] },
    courses: [{ type: Schema.Types.ObjectId, ref: 'Course' }],
    totalHours: { type: Number, default: 0, min: 0 },
  },
  { _id: false }
);

const decisionSchema = new Schema(
  {
    decision: { type: String, enum: ['Accepted', 'Rejected'], required: true },
    note: { type: String, default: '' },
    by: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    at: { type: Date, default: Date.now },
  },
  { _id: false }
);

const graduationPlanSchema = new Schema(
  {
    student: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    advisor: { type: Schema.Types.ObjectId, ref: 'User', required: true }, // creator: the only one who sees a Draft
    status: { type: String, enum: GRADUATION_PLAN_STATUSES, default: 'Draft' },

    terms: { type: [plannedTermSchema], default: [] },
    exitExamRequest: { type: Schema.Types.ObjectId, ref: 'ExitExamRequest', default: null },

    submittedAt: { type: Date, default: null }, // Req 111 filter
    responseNote: { type: String, default: '' }, // latest Coordinator note
    decidedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    decidedAt: { type: Date, default: null },
    decisionHistory: { type: [decisionSchema], default: [] },
  },
  { timestamps: true }
);

graduationPlanSchema.index({ status: 1, submittedAt: -1 });
graduationPlanSchema.index({ advisor: 1, status: 1 });
graduationPlanSchema.index({ student: 1 });

export default mongoose.model('GraduationPlan', graduationPlanSchema);
