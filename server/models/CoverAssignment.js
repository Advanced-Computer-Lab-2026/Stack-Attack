// CoverAssignment.js — one advising student covered by another Advisor during an absence
// Owner: Member 3 — Sprint 3 extra feature: advisor cover
//
// While Active, student.advisor IS the covering Advisor, so every existing feature
// (notifications, "my students", reminders, risk cases...) follows the cover by itself.
//
//   Active       covering now; the covering Advisor may decline until declineDeadline
//   Needs cover  nobody was free: the student stays with the absent Advisor and the
//                Coordinator picks someone (coveringAdvisor is null)
//   Declined     the covering Advisor declined; a new assignment replaced this one
//   Reassigned   the Coordinator moved the student to another covering Advisor
//   Returned     the absence ended; the student is back with the original Advisor
//   Ended        the Coordinator reassigned the student for good meanwhile (not returned)

import mongoose from 'mongoose';
import { COVER_STATUSES } from '../utils/constants.js';

const { Schema } = mongoose;

const historySchema = new Schema(
  {
    event: { type: String, required: true },
    note: { type: String, default: '' },
    by: { type: Schema.Types.ObjectId, ref: 'User', default: null }, // null = the system
    at: { type: Date, default: Date.now },
  },
  { _id: false }
);

const coverAssignmentSchema = new Schema(
  {
    absence: { type: Schema.Types.ObjectId, ref: 'AdvisorAbsence', required: true },
    student: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    // the student's REAL advisor. When a covering advisor goes away too, the student is handed on
    // and this stays the real advisor (not the covering advisor who left)
    originalAdvisor: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    // set when this cover took over from an earlier one (its covering advisor went away): that earlier
    // record is marked Reassigned, and comes back to life if that advisor returns first
    chainedFrom: { type: Schema.Types.ObjectId, ref: 'CoverAssignment', default: null },
    coveringAdvisor: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    status: { type: String, enum: COVER_STATUSES, required: true },

    assignedAt: { type: Date, default: Date.now },
    declineDeadline: { type: Date, default: null },
    declineReason: { type: String, default: '' },
    // Advisors who already declined this student during this absence (not offered again)
    declinedBy: [{ type: Schema.Types.ObjectId, ref: 'User' }],

    returnSummary: { type: String, trim: true, maxlength: 3000, default: '' }, // written by the covering Advisor
    returnedAt: { type: Date, default: null },

    history: { type: [historySchema], default: [] },
  },
  { timestamps: true }
);

coverAssignmentSchema.index({ absence: 1, status: 1 });
coverAssignmentSchema.index({ coveringAdvisor: 1, status: 1 });
coverAssignmentSchema.index({ student: 1, status: 1 });

export default mongoose.model('CoverAssignment', coverAssignmentSchema);
