// ExtraHoursRequest.js — an Advisor asks for extra credit hours for a student
// Owner: Member 3 — Extra hours & payments (Sprint 2 split)
//
// Req 83-97 (and Req 60: bachelor-project extra courses use the same flow).
//  1. Advisor submits                  decision 'Pending'
//  2. Coordinator approves / rejects   decision 'Approved' -> settlementStatus 'Awaiting Payment Choice'
//  3. Student pays now (Payment 'Paid') or defers (Payment 'Outstanding')
//     -> settlementStatus 'Paid' or 'Deferred to Next Installment'
// Approval alone does NOT add the hours or courses (Req 87); they are applied
// only after payment or deferral (Req 91, 92). Every change is pushed onto
// `history` so Req 95 can show it.
//
// Pricing: repeated-course hours EGP 1,000, new-course hours EGP 800
// (EXTRA_HOUR_PRICE in constants.js). Probation students can't get extra hours.

import mongoose from 'mongoose';
import { EXTRA_HOURS_DECISIONS, SETTLEMENT_STATUSES, SETTLEMENT_OPTIONS } from '../utils/constants.js';

const { Schema } = mongoose;

const requestedCourseSchema = new Schema(
  {
    course: { type: Schema.Types.ObjectId, ref: 'Course', required: true },
    creditHours: { type: Number, required: true, min: 1 },
    isRepeat: { type: Boolean, required: true }, // repeated course -> higher price
    pricePerHour: { type: Number, required: true, min: 0 },
    subtotal: { type: Number, required: true, min: 0 }, // creditHours * pricePerHour
  },
  { _id: false }
);

const historyEntrySchema = new Schema(
  {
    status: { type: String, required: true }, // a decision or settlement status
    note: { type: String, default: '' },
    by: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    at: { type: Date, default: Date.now },
  },
  { _id: false }
);

const extraHoursRequestSchema = new Schema(
  {
    student: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    advisor: { type: Schema.Types.ObjectId, ref: 'User', required: true }, // requesting Advisor
    term: { type: Schema.Types.ObjectId, ref: 'Term', required: true },
    reason: { type: String, enum: ['Over allowance', 'Bachelor project'], default: 'Over allowance' },

    courses: { type: [requestedCourseSchema], required: true },
    requestedHours: { type: Number, required: true, min: 1 },
    totalCost: { type: Number, required: true, min: 0 },

    // what the eligibility check saw at submission time (Req 84 "eligibility checks")
    eligibility: {
      allowedHours: Number,
      currentHours: Number,
      isProbation: Boolean,
      graduatingWithinYear: Boolean,
      graduationBasis: String, // why: the graduation plan, or the remaining hours

    },

    decision: { type: String, enum: EXTRA_HOURS_DECISIONS, default: 'Pending' },
    responseNote: { type: String, trim: true, maxlength: 1000, default: '' },
    decidedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    decidedAt: { type: Date, default: null },

    // filled in after approval
    settlementOption: { type: String, enum: [...Object.values(SETTLEMENT_OPTIONS), null], default: null },
    settlementStatus: { type: String, enum: [...SETTLEMENT_STATUSES, null], default: null },
    hoursApplied: { type: Boolean, default: false }, // true once paid or deferred; false again after refund/cancel

    // Req 91-93: which settlement currently holds the request. It is CLAIMED in one atomic
    // update before any money moves, so two clicks (or wallet + defer at the same moment)
    // can never both charge. 'gateway' stays set while a checkout is open.
    settlementLock: { type: String, enum: ['wallet', 'gateway', 'defer', null], default: null },
    settlementLockedAt: { type: Date, default: null },

    history: { type: [historyEntrySchema], default: [] },
    withdrawnAt: { type: Date, default: null },
  },
  { timestamps: true } // createdAt = submission date (Req 84)
);

extraHoursRequestSchema.path('courses').validate((v) => v.length > 0, 'Add at least one course');
extraHoursRequestSchema.index({ decision: 1, settlementStatus: 1 });
extraHoursRequestSchema.index({ student: 1, createdAt: -1 });

export default mongoose.model('ExtraHoursRequest', extraHoursRequestSchema);
