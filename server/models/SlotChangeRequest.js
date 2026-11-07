// SlotChangeRequest.js — an advising student asks to change ONE slot
// Owner: Member 4 — Slot-change requests (Sprint 2 split)
//
// Req 40-48. Allowed only while the student's advising Schedule is
// 'Ready for Student Review' and before term.advisingDeadline (Req 40).
// The student never changes the slot themselves: an Advisor or Coordinator
// approves with the exact replacement slot (Req 48), which updates the
// schedule and both slots' assignedCount in one go.
//
// Rules to enforce in the controller:
//  - only a Pending request can be withdrawn (Req 42)
//  - an Advisor sees requests of their assigned students; a Coordinator sees all (Req 43)
//  - the schedule can't be processed while any request is Pending (Req 81)

import mongoose from 'mongoose';
import { SLOT_CHANGE_STATUSES, SLOT_TYPES } from '../utils/constants.js';

const { Schema } = mongoose;

const slotChangeRequestSchema = new Schema(
  {
    student: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    advisor: { type: Schema.Types.ObjectId, ref: 'User', default: null }, // the student's advisor when submitted (Req 43, 45)
    schedule: { type: Schema.Types.ObjectId, ref: 'Schedule', required: true },
    term: { type: Schema.Types.ObjectId, ref: 'Term', required: true },

    // which slot the student wants changed (Req 40)
    course: { type: Schema.Types.ObjectId, ref: 'Course', required: true },
    offering: { type: Schema.Types.ObjectId, ref: 'Offering', required: true },
    componentType: { type: String, enum: SLOT_TYPES, required: true },
    currentSlotId: { type: Schema.Types.ObjectId, required: true }, // _id inside offering.slots
    preferenceNote: { type: String, trim: true, maxlength: 500, default: '' }, // e.g. "group 4, or any Sunday slot"

    status: { type: String, enum: SLOT_CHANGE_STATUSES, default: 'Pending' },
    approvedSlotId: { type: Schema.Types.ObjectId, default: null }, // the replacement slot (Req 41, 48)
    responseNote: { type: String, trim: true, maxlength: 1000, default: '' },
    respondedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    respondedAt: { type: Date, default: null },
    withdrawnAt: { type: Date, default: null },
  },
  { timestamps: true } // createdAt = submission date (Req 45)
);

slotChangeRequestSchema.index({ status: 1, createdAt: -1 });
slotChangeRequestSchema.index({ student: 1, createdAt: -1 });
slotChangeRequestSchema.index({ advisor: 1, status: 1 });

export default mongoose.model('SlotChangeRequest', slotChangeRequestSchema);
