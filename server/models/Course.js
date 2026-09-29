// Course.js — a course in the catalogue
// Owner: Member 4 — Terms, Courses & Offerings
//
// Req 18-21, 128. Electives live in the same collection (courseType: 'elective').
// Prerequisites are stored as course CODES (e.g. 'CSEN 202') so the CSV
// import (Req 128) and the curriculum sheet map onto them directly.

import mongoose from 'mongoose';
import { COURSE_TYPES, FACULTIES, MAJORS, OFFERING_SEASONS } from '../utils/constants.js';

const { Schema } = mongoose;

// "csen102", "CSEN  102" -> "CSEN 102"
export function normalizeCode(code) {
  const m = String(code).trim().toUpperCase().match(/^([A-Z]+)\s*(\d+)$/);
  return m ? `${m[1]} ${m[2]}` : String(code).trim().toUpperCase();
}

const courseSchema = new Schema(
  {
    code: { type: String, required: true, unique: true, set: normalizeCode },
    name: { type: String, required: true, trim: true },
    creditHours: { type: Number, required: true, min: 0 },
    lectureHours: { type: Number, default: 0, min: 0 },
    tutorialHours: { type: Number, default: 0, min: 0 },
    labHours: { type: Number, default: 0, min: 0 },
    courseType: { type: String, enum: COURSE_TYPES, required: true },
    faculty: { type: String, enum: FACULTIES, default: 'MET' },
    majors: {
      type: [{ type: String, enum: MAJORS }],
      validate: [(v) => v.length > 0, 'At least one major is required'],
    },
    recommendedSemester: { type: Number, min: 1, max: 10 },
    offeringSeason: { type: String, enum: OFFERING_SEASONS, default: 'Any' },
    prerequisites: { type: [String], default: [], set: (arr) => arr.map(normalizeCode) },
  },
  { timestamps: true }
);

export default mongoose.model('Course', courseSchema);
