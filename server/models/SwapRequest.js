// SwapRequest.js — a request to swap schedules with another student
// Owner: Member 5 — Schedules & Swaps
//
// Req 34-39. Whole-schedule swaps only.
// A request is 'Open' until it is 'Completed' (by a coordinator) or 'Withdrawn'/'Expired'.

import mongoose from 'mongoose';

const { Schema } = mongoose;

const swapRequestSchema = new Schema(
  {
    requester: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    term: { type: Schema.Types.ObjectId, ref: 'Term', required: true },
    currentGroup: { type: Number, required: true },
    currentSchedule: { type: Schema.Types.ObjectId, ref: 'Schedule', required: true },

    // The group(s) the student is willing to swap into
    desiredGroups: [{ type: Number, required: true }],

    // The set of courses in the requester's schedule, sorted alphabetically.
    // Used to match with other students who have the EXACT same course set.
    courseCodes: { type: [String], required: true },

    status: {
      type: String,
      enum: ['Open', 'Completed', 'Withdrawn', 'Expired'],
      default: 'Open',
      required: true
    },

    completedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    completedAt: { type: Date },
  },
  { timestamps: true }
);

// Index to enforce one 'Open' request per requester per term
// Note: MongoDB partial indexes allow us to only enforce uniqueness for 'Open' requests.
swapRequestSchema.index(
  { requester: 1, term: 1 },
  { unique: true, partialFilterExpression: { status: 'Open' } }
);

export default mongoose.model('SwapRequest', swapRequestSchema);
