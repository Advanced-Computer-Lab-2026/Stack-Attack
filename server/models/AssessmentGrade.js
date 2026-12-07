// AssessmentGrade.js — one graded piece of coursework (a quiz, assignment, midterm or final)
// Used by: controllers/insightsController.js (Coordinator Insights)
//
// A student's FINAL course grade stays in AcademicRecord. This holds the grades they get
// DURING the term, so the coordinator can see how a group is doing as the semester goes on.
// The score is a percentage (0-100); utils/gradePoints.js turns it into the German scale.

import mongoose from 'mongoose';
import { ASSESSMENT_TYPES, RECORD_TERMS } from '../utils/constants.js';

const { Schema } = mongoose;

const assessmentGradeSchema = new Schema(
  {
    student: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    course: { type: Schema.Types.ObjectId, ref: 'Course', required: true },
    academicYear: { type: String, required: true, match: /^\d{4}\/\d{4}$/ },
    term: { type: String, enum: RECORD_TERMS, required: true },
    type: { type: String, enum: ASSESSMENT_TYPES, required: true },
    sequence: { type: Number, required: true, min: 1 }, // Quiz 1, Quiz 2... (1 for a midterm or final)
    name: { type: String, required: true, trim: true }, // "Quiz 2"
    score: { type: Number, required: true, min: 0, max: 100 },
  },
  { timestamps: true }
);

// a student has one grade per assessment per course per term
assessmentGradeSchema.index({ student: 1, course: 1, academicYear: 1, term: 1, type: 1, sequence: 1 }, { unique: true });
assessmentGradeSchema.index({ academicYear: 1, term: 1 });

export default mongoose.model('AssessmentGrade', assessmentGradeSchema);
