// AcademicRecord.js — one course attempt by one student (one transcript line)
// Owner: Member 7 — Requests, Payments & Graduation
//
// Req 54-56, 61. A student's academic history is all their records:
//  - completed courses  = status 'passed'
//  - current courses    = status 'current'
//  - failed/unattended  = status 'failed' / 'unattended'  -> mandatory candidates (Req 61)
//  - remaining courses  = curriculum courses for their major with no 'passed' record
//
// The transcript for one academic year (Req 55) is
//   AcademicRecord.find({ student, academicYear: '2025/2026' })

import mongoose from 'mongoose';
import { GRADES, RECORD_STATUSES, RECORD_TERMS } from '../utils/constants.js';

const { Schema } = mongoose;

const academicRecordSchema = new Schema(
  {
    student: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    course: { type: Schema.Types.ObjectId, ref: 'Course', required: true },
    academicYear: { type: String, required: true, match: /^\d{4}\/\d{4}$/ },
    term: { type: String, enum: RECORD_TERMS, required: true },
    grade: { type: String, enum: GRADES, default: null }, // null while 'current'
    status: { type: String, enum: RECORD_STATUSES, required: true },
  },
  { timestamps: true }
);

academicRecordSchema.index({ student: 1, academicYear: 1 });
academicRecordSchema.index({ student: 1, course: 1, academicYear: 1, term: 1 }, { unique: true });

export default mongoose.model('AcademicRecord', academicRecordSchema);
