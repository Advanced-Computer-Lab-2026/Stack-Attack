// Term.js — an academic term and its deadlines
// Owner: Member 4 — Terms, Courses & Offerings
//
// Req 16-17. After a deadline passes, the matching actions must be blocked,
// e.g. check  new Date() > term.swapDeadline  before accepting a swap.

import mongoose from 'mongoose';
import { TERM_SEASONS } from '../utils/constants.js';

const { Schema } = mongoose;

const termSchema = new Schema(
  {
    academicYear: {
      type: String,
      required: true,
      match: [/^\d{4}\/\d{4}$/, 'Academic year must look like 2026/2027'],
    },
    season: { type: String, enum: TERM_SEASONS, required: true },

    startDate: { type: Date, required: true },
    endDate: { type: Date, required: true },
    teachingStart: { type: Date, required: true },
    teachingEnd: { type: Date, required: true },
    registrationStart: { type: Date },
    registrationEnd: { type: Date },
    advisingStart: { type: Date },
    advisingDeadline: { type: Date, required: true },
    swapDeadline: { type: Date, required: true }, // normal-student whole-schedule swaps

    isCurrent: { type: Boolean, default: false },
  },
  { timestamps: true }
);

termSchema.index({ academicYear: 1, season: 1 }, { unique: true });

termSchema.virtual('name').get(function name() {
  return `${this.season} ${this.academicYear}`;
});

termSchema.pre('validate', function checkDates(next) {
  if (this.startDate && this.endDate && this.startDate >= this.endDate) {
    this.invalidate('endDate', 'Term end must be after term start');
  }
  if (this.teachingStart && this.teachingEnd && this.teachingStart >= this.teachingEnd) {
    this.invalidate('teachingEnd', 'Teaching end must be after teaching start');
  }
  next();
});

termSchema.set('toJSON', { virtuals: true });

export default mongoose.model('Term', termSchema);
