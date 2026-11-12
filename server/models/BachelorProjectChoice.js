// BachelorProjectChoice.js — a bachelor project added to an advising student's schedule (Req 60)
// Owner: Member 7 — Requests, Payments & Graduation
//
// (Named BachelorProjectChoice on purpose, so it can never clash with another member's model or collection.)
//
// The project has no lecture slots, so it is recorded here instead of in Schedule.entries.
// One per student per term. `season` is when the student will actually take it.
// Reqs 79/80 (validation) can read it:  BachelorProjectChoice.findOne({ student, term })

import mongoose from 'mongoose';
import { BACHELOR_PROJECT_SEASONS } from '../utils/bachelorProject.js';

const { Schema } = mongoose;

const bachelorProjectSchema = new Schema(
  {
    student: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    term: { type: Schema.Types.ObjectId, ref: 'Term', required: true }, // the term being advised
    season: { type: String, enum: BACHELOR_PROJECT_SEASONS, required: true },
    addedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true }
);

bachelorProjectSchema.index({ student: 1, term: 1 }, { unique: true });

export default mongoose.model('BachelorProjectChoice', bachelorProjectSchema);