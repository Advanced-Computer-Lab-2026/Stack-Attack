// SwapRequest.js — a request to trade whole schedules with a classmate
// Owner: Member 5 — Schedules & Swaps
//
// Req 35-39. The requester's current group and schedule come from their
// processed Schedule (they can't edit them). They pick one or more desired
// groups. Another normal student whose current group is one of those, with the
// exact same course codes and term, can complete it (Req 36-37).
//
// Rules to enforce in the controller:
//  - only ONE Open request per student (Req 35)
//  - completing re-checks everything, then swaps both students' groups and
//    every slot in one go; only the first valid completion may succeed (Req 37)
//  - only an Open request can be withdrawn (Req 39)
//  - Open requests past term.swapDeadline become 'Expired'

import mongoose from 'mongoose';
import { SWAP_STATUSES, MAJORS } from '../utils/constants.js';

const { Schema } = mongoose;

const swapRequestSchema = new Schema(
  {
    requester: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    term: { type: Schema.Types.ObjectId, ref: 'Term', required: true },
    major: { type: String, enum: MAJORS, required: true },
    semester: { type: Number, required: true, min: 1, max: 10 },

    // copied from the requester's processed schedule when the request is made
    currentGroup: { type: Schema.Types.ObjectId, ref: 'ScheduleTemplate', required: true },
    currentGroupNumber: { type: Number, required: true },
    courseCodes: { type: [String], required: true }, // sorted, used for the exact-subject match (Req 36)

    desiredGroups: [{ type: Schema.Types.ObjectId, ref: 'ScheduleTemplate', required: true }],
    desiredGroupNumbers: { type: [Number], required: true },

    status: { type: String, enum: SWAP_STATUSES, default: 'Open' },
    completedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null }, // never shown to the requester's viewers (Req 36)
    completedAt: { type: Date, default: null },
    withdrawnAt: { type: Date, default: null },
    expiredAt: { type: Date, default: null },
  },
  { timestamps: true }
);

swapRequestSchema.path('desiredGroups').validate((v) => v.length > 0, 'Choose at least one desired group');
swapRequestSchema.index({ status: 1, term: 1, desiredGroupNumbers: 1 });
swapRequestSchema.index({ requester: 1, createdAt: -1 });

export default mongoose.model('SwapRequest', swapRequestSchema);
