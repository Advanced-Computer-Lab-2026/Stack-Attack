// assessmentGrades.js — adds demo quiz / assignment / midterm / final grades. Run: npm run seed:assessments
//
// ADD-ONLY: it never deletes anything. It reads who is taking which course this term
// (AcademicRecord with status 'current') and gives each of them a score on every assessment.
// Running it again is safe: grades that already exist are left alone.
// Advising students start lower and improve as the term goes on, so the chart has a story.

import 'dotenv/config';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import mongoose from 'mongoose';
import AcademicRecord from '../models/AcademicRecord.js';
import AssessmentGrade from '../models/AssessmentGrade.js';
import Course from '../models/Course.js';
import User from '../models/User.js';
import { STUDENT_TYPES } from '../utils/constants.js';

const SCHEDULE = [
  ...[1, 2, 3, 4, 5].map((n) => ({ type: 'assignment', sequence: n, name: `Assignment ${n}` })),
  ...[1, 2, 3, 4, 5, 6].map((n) => ({ type: 'quiz', sequence: n, name: `Quiz ${n}` })),
  { type: 'midterm', sequence: 1, name: 'Midterm' },
  { type: 'final', sequence: 1, name: 'Final exam' },
];

// a repeatable "random" number from a text, so every run makes the same grades
function hashRandom(text) {
  let h = 2166136261;
  for (const ch of text) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return ((h >>> 0) % 10000) / 10000;
}

// Also called by seed/seed.js at the end of a full reseed (already connected), so
// `npm run seed` gives every current-course student their in-term grades too.
// Returns { added, existing }.
export async function seedAssessmentGrades() {
  const current = await AcademicRecord.find({ status: 'current' }).lean();
  const students = await User.find({ _id: { $in: [...new Set(current.map((r) => String(r.student)))] } }, 'studentType studentId').lean();
  const courses = await Course.find({ _id: { $in: [...new Set(current.map((r) => String(r.course)))] } }, 'code').lean();
  const codeOf = Object.fromEntries(courses.map((c) => [String(c._id), c.code]));
  const numberOf = Object.fromEntries(students.map((s) => [String(s._id), s.studentId]));
  const typeOf = Object.fromEntries(students.map((s) => [String(s._id), s.studentType]));

  const ops = [];
  for (const rec of current) {
    const advising = typeOf[String(rec.student)] === STUDENT_TYPES.ADVISING;
    // each student/course has its own level; advising students start lower and gain over the term
    const level = (advising ? 63 : 76) + (hashRandom(`${numberOf[String(rec.student)]}${codeOf[String(rec.course)]}`) - 0.5) * 18;
    SCHEDULE.forEach((a, i) => {
      const gain = advising ? i * 0.9 : i * 0.2;
      const noise = (hashRandom(`${numberOf[String(rec.student)]}${codeOf[String(rec.course)]}${a.name}`) - 0.5) * 14;
      const score = Math.max(20, Math.min(100, Math.round(level + gain + noise)));
      ops.push({
        updateOne: {
          filter: { student: rec.student, course: rec.course, academicYear: rec.academicYear, term: rec.term, type: a.type, sequence: a.sequence },
          update: { $setOnInsert: { name: a.name, score } },
          upsert: true,
        },
      });
    });
  }

  if (ops.length === 0) return { added: 0, existing: 0 };
  const result = await AssessmentGrade.bulkWrite(ops, { ordered: false });
  return { added: result.upsertedCount, existing: ops.length - result.upsertedCount };
}

async function main() {
  await mongoose.connect(process.env.MONGO_URI);
  console.log(`Adding assessment grades to "${mongoose.connection.name}"...`);
  const { added, existing } = await seedAssessmentGrades();
  if (added + existing === 0) console.log('No current course records found. Nothing to add.');
  else console.log(`Done: ${added} added, ${existing} already there.`);
}

// Run on its own (npm run seed:assessments), but not when seed.js imports it
if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  main()
    .catch((err) => {
      console.error(err);
      process.exitCode = 1;
    })
    .finally(() => mongoose.disconnect());
}
