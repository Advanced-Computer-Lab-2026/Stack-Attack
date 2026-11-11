// Offering.js — a course offered in one specific term
// Owner: Member 4 — Terms, Courses & Offerings
//
// Req 22-27. A course can only be scheduled in a term if it has a
// PUBLISHED offering there (Req 27).

import mongoose from 'mongoose';
import { MAJORS } from '../utils/constants.js';
import { slotSchema } from './Slot.js';

const { Schema } = mongoose;

const offeringSchema = new Schema(
  {
    course: { type: Schema.Types.ObjectId, ref: 'Course', required: true },
    term: { type: Schema.Types.ObjectId, ref: 'Term', required: true },
    instructors: { type: [String], default: [] },
    // which major/semester groups may take it, e.g. [{ major: 'CSEN', semester: 7 }]
    eligibleGroups: {
      type: [{ _id: false, major: { type: String, enum: MAJORS }, semester: Number }],
      default: [],
    },
    isPublished: { type: Boolean, default: false },
    slots: { type: [slotSchema], default: [] },

    // Req 24: set when this offering was duplicated from a previous term.
    // copyWarnings lists the room / instructor conflicts found during the
    // copy, so the Administrator can fix them before publishing.
    copiedFrom: { type: Schema.Types.ObjectId, ref: 'Term', default: null },
    copyWarnings: { type: [String], default: [] },
  },
  { timestamps: true, toJSON: { virtuals: true }, toObject: { virtuals: true } }
);

// one offering per course per term
offeringSchema.index({ course: 1, term: 1 }, { unique: true });

offeringSchema.virtual('assignedStudents').get(function total() {
  return this.slots.reduce((sum, s) => sum + s.assignedCount, 0);
});

export default mongoose.model('Offering', offeringSchema);
