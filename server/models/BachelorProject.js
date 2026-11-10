// bachelorProject.js — rules for the bachelor project (Req 59 eligibility, Req 60 adding it)
// Reuse getBachelorProjectEligibility() in Req 59 (view an advising student's eligibility), and
// checkBachelorCourseLimits() in Req 71 (add a course) and Req 79 (validate a draft).

import Course from '../models/Course.js';
import { getCourseOutcomes } from './academicOutcomes.js';

export const BACHELOR_PROJECT_SEASONS = Object.freeze(['Winter', 'Spring']);

// English courses from the curriculum sheet (AS, SM, CPS and RPW)
export const ENGLISH_COURSE_CODES = Object.freeze(['AS 102', 'SM 101', 'CPS 402', 'RPW 401']);

// Courses whose semester depends on the major (seed/data/curriculum.json: semesterByMajor). The Course
// document keeps only ONE recommendedSemester, so the exceptions are listed here. Everything else
// uses Course.recommendedSemester.
const SEMESTER_BY_MAJOR_EXCEPTIONS = Object.freeze({ 'DMET 502': { CSEN: 7 } });
export const semesterFor = (course, major) =>
  SEMESTER_BY_MAJOR_EXCEPTIONS[course.code]?.[major] ?? course.recommendedSemester;

// Req 60: courses taken together with the project (they count as extra hours)
export const MAX_COURSES_WITH_PROJECT = Object.freeze({ core: 2, huma: 2, total: 4 });

// Req 59: eligible = every course of semesters 1-6 completed AND every English course passed.
// Exception: one or two FAILED semester 1-6 courses are tolerated if all English courses are passed.
// A semester 1-6 course that was never taken, is still 'current', or was not attended is NOT complete.
export async function getBachelorProjectEligibility(student) {
  const [outcomes, found] = await Promise.all([
    getCourseOutcomes(student._id),
    Course.find({
      $or: [
        // English and German courses have no recommendedSemester, so only courses WITH one are candidates here
        { majors: student.major, courseType: { $ne: 'elective' }, recommendedSemester: { $ne: null } },
        { code: { $in: ENGLISH_COURSE_CODES } },
      ],
    }).select('code name recommendedSemester'),
  ]);
  const courses = found.filter((c) => ENGLISH_COURSE_CODES.includes(c.code) || semesterFor(c, student.major) <= 6);

  const isEnglish = (c) => ENGLISH_COURSE_CODES.includes(c.code);
  const notPassed = (list) => list.filter((c) => !outcomes.passed.has(String(c._id)));

  const englishMissing = notPassed(courses.filter(isEnglish)).map((c) => c.code);
  const open = notPassed(courses.filter((c) => !isEnglish(c)));
  const failedCourses = open.filter((c) => outcomes.failedCounted.has(String(c._id))).map((c) => c.code);
  const incompleteCourses = open.filter((c) => !outcomes.failedCounted.has(String(c._id))).map((c) => c.code);

  const reasons = [];
  if (englishMissing.length) reasons.push(`English courses not passed: ${englishMissing.join(', ')}`);
  if (incompleteCourses.length) reasons.push(`Semester 1-6 courses not completed: ${incompleteCourses.join(', ')}`);
  if (failedCourses.length > 2) reasons.push(`More than two failed semester 1-6 courses: ${failedCourses.join(', ')}`);

  return {
    eligible: reasons.length === 0,
    englishMissing,
    failedCourses, // at most two are tolerated
    incompleteCourses,
    reasons,
  };
}

// courses = the DISTINCT Course documents in the student's schedule (courseType needed)
export function checkBachelorCourseLimits(courses) {
  const core = courses.filter((c) => c.courseType === 'core').length;
  const huma = courses.filter((c) => c.courseType === 'huma').length;
  const total = courses.length;
  const problems = [];
  if (core > MAX_COURSES_WITH_PROJECT.core) problems.push(`at most ${MAX_COURSES_WITH_PROJECT.core} core courses with the project (found ${core})`);
  if (huma > MAX_COURSES_WITH_PROJECT.huma) problems.push(`at most ${MAX_COURSES_WITH_PROJECT.huma} humanities courses with the project (found ${huma})`);
  if (total > MAX_COURSES_WITH_PROJECT.total) problems.push(`at most ${MAX_COURSES_WITH_PROJECT.total} courses with the project (found ${total})`);
  return { core, huma, total, ok: problems.length === 0, problems };
}


// BachelorProject.js — a bachelor project added to an advising student's schedule (Req 60)
// Owner: Member 7 — Requests, Payments & Graduation
//
// The project has no lecture slots, so it is recorded here instead of in Schedule.entries.
// One per student per term. `season` is when the student will actually take it.
// Reqs 79/80 (validation) can read it:  BachelorProject.findOne({ student, term })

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

export default mongoose.model('BachelorProject', bachelorProjectSchema);
