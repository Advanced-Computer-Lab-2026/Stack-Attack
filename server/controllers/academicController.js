// academicController.js — logic for /api/academic
// Owner: Member 1 (took Req 54-56 and 61 from Member 6)
//
// Req 54  academic history: completed, current and remaining courses
// Req 55  transcript for one attended academic year
// Req 56  PDF download — done in the front end from the Req 55 data
// Req 61  failed and unattended courses as mandatory-course candidates
//
// The student is already loaded and access-checked by loadAdvisingStudent
// (middleware/advisingAccess.js) and is available as req.targetStudent.

import AcademicRecord from '../models/AcademicRecord.js';
import Course from '../models/Course.js';
import Term from '../models/Term.js';
import { AppError } from '../middleware/errorHandler.js';
import { RECORD_TERMS } from '../utils/constants.js';
import { getApprovedRemovalCourseIds } from '../utils/mandatoryRemovals.js';

const COURSE_FIELDS = 'code name creditHours courseType prerequisites offeringSeason recommendedSemester';

// Order records the way a transcript reads: oldest year first, then term order
const termIndex = (term) => RECORD_TERMS.indexOf(term);
const byYearThenTerm = (a, b) =>
  a.academicYear.localeCompare(b.academicYear) || termIndex(a.term) - termIndex(b.term);

const studentSummary = (student) => ({
  _id: student._id,
  fullName: student.fullName,
  email: student.email,
  studentId: student.studentId,
  studentType: student.studentType,
  faculty: student.faculty,
  major: student.major,
  currentSemester: student.currentSemester,
  gpa: student.gpa,
  completedHours: student.completedHours,
  academicStanding: student.academicStanding,
  advisor: student.advisor ? { fullName: student.advisor.fullName, email: student.advisor.email } : null,
});

const recordLine = (r) => ({
  code: r.course.code,
  name: r.course.name,
  creditHours: r.course.creditHours,
  academicYear: r.academicYear,
  term: r.term,
  grade: r.grade,
  status: r.status,
});

async function loadRecords(student) {
  const records = await AcademicRecord.find({ student: student._id }).populate('course', COURSE_FIELDS);
  return records.filter((r) => r.course).sort(byYearThenTerm); // skip records whose course was deleted
}

// GET /api/academic/history/:studentId   (studentId can be "me")
export const getAcademicHistory = async (req, res) => {
  const student = req.targetStudent;
  await student.populate('advisor', 'fullName email');
  const records = await loadRecords(student);

  const passedIds = new Set(records.filter((r) => r.status === 'passed').map((r) => String(r.course._id)));
  const currentIds = new Set(records.filter((r) => r.status === 'current').map((r) => String(r.course._id)));
  const failedIds = new Set(
    records.filter((r) => r.status === 'failed' || r.status === 'unattended').map((r) => String(r.course._id))
  );

  const completed = records.filter((r) => r.status === 'passed').map(recordLine);
  const current = records.filter((r) => r.status === 'current').map(recordLine);

  // Remaining = required curriculum courses of the student's major (core + humanities)
  // that are not passed and not being taken now. Electives are chosen, so not listed.
  const curriculum = await Course.find({ majors: student.major, courseType: { $in: ['core', 'huma'] } })
    .select(COURSE_FIELDS)
    .sort({ recommendedSemester: 1, code: 1 });

  const remaining = curriculum
    .filter((c) => !passedIds.has(String(c._id)) && !currentIds.has(String(c._id)))
    .map((c) => ({
      code: c.code,
      name: c.name,
      creditHours: c.creditHours,
      prerequisites: c.prerequisites,
      offeringSeason: c.offeringSeason,
      recommendedSemester: c.recommendedSemester,
      failedBefore: failedIds.has(String(c._id)),
    }));

  const sumHours = (list) => list.reduce((total, c) => total + (c.creditHours || 0), 0);

  res.json({
    student: studentSummary(student),
    completed,
    current,
    remaining,
    totals: {
      completedCourses: completed.length,
      currentCourses: current.length,
      remainingCourses: remaining.length,
      currentHours: sumHours(current),
      remainingHours: sumHours(remaining),
    },
  });
};

// GET /api/academic/transcript/:studentId            → the attended years to choose from
// GET /api/academic/transcript/:studentId?year=2024/2025 → that year's transcript
export const getTranscript = async (req, res) => {
  const student = req.targetStudent;
  const records = await loadRecords(student);

  // Attended years = years with at least one graded result (current courses have no grade yet)
  const graded = records.filter((r) => r.status !== 'current');
  const years = [...new Set(graded.map((r) => r.academicYear))].sort();

  const { year } = req.query;
  if (!year) {
    return res.json({ student: studentSummary(student), years });
  }

  if (typeof year !== 'string' || !/^\d{4}\/\d{4}$/.test(year)) {
    throw new AppError('year must look like 2024/2025', 400);
  }
  if (!years.includes(year)) {
    throw new AppError(`No results for ${year}`, 404);
  }

  const yearRecords = graded.filter((r) => r.academicYear === year);

  // Winter, Spring, Summer, First Makeup, Second Makeup — only the ones that have results
  const terms = RECORD_TERMS.map((term) => {
    const lines = yearRecords.filter((r) => r.term === term).map(recordLine);
    return {
      term,
      courses: lines,
      attemptedHours: lines.reduce((t, c) => t + c.creditHours, 0),
      passedHours: lines.filter((c) => c.status === 'passed').reduce((t, c) => t + c.creditHours, 0),
    };
  }).filter((t) => t.courses.length > 0);

  res.json({
    student: studentSummary(student),
    academicYear: year,
    years,
    terms,
    totals: {
      attemptedHours: terms.reduce((t, x) => t + x.attemptedHours, 0),
      passedHours: terms.reduce((t, x) => t + x.passedHours, 0),
    },
  });
};

// GET /api/academic/mandatory-courses/:studentId   (advisors and coordinators)
// A course is a mandatory candidate if it was failed or unattended and has not been
// passed since — unless the coordinator approved its removal for the current term (Req 69).
export const getMandatoryCourses = async (req, res) => {
  const student = req.targetStudent;
  const records = await loadRecords(student);

  // Courses whose mandatory status was lifted by an approved removal request (Req 64-69)
  const term = await Term.findOne({ isCurrent: true });
  const removed = new Set(term ? (await getApprovedRemovalCourseIds(student._id, term._id)).map(String) : []);

  const byCourse = new Map();
  for (const r of records) {
    const id = String(r.course._id);
    if (!byCourse.has(id)) byCourse.set(id, { course: r.course, attempts: [] });
    byCourse.get(id).attempts.push(r);
  }

  const items = [];
  for (const { course, attempts } of byCourse.values()) {
    if (attempts.some((a) => a.status === 'passed')) continue;
    const failedAttempts = attempts.filter((a) => a.status === 'failed' || a.status === 'unattended');
    if (failedAttempts.length === 0) continue;
    if (removed.has(String(course._id))) continue; // removal approved for this term

    const last = failedAttempts[failedAttempts.length - 1]; // records are sorted oldest → newest
    items.push({
      code: course.code,
      name: course.name,
      creditHours: course.creditHours,
      prerequisites: course.prerequisites,
      offeringSeason: course.offeringSeason,
      reason: last.status, // 'failed' or 'unattended'
      lastAttempt: { academicYear: last.academicYear, term: last.term, grade: last.grade },
      attempts: failedAttempts.length,
      currentlyRegistered: attempts.some((a) => a.status === 'current'),
    });
  }

  items.sort((a, b) => a.code.localeCompare(b.code));
  res.json({ student: studentSummary(student), items, total: items.length });
};