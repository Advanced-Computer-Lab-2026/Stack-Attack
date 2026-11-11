// mandatoryRemovals.js — the mandatory-course list with approved removals applied (Req 61, 63, 69, 79)
//
//   import { getMandatoryCandidates, getApprovedRemovalCourseIds } from '../utils/mandatoryRemovals.js';
//   const { items, removedByApproval } = await getMandatoryCandidates(student, term._id);
//
// `items` has the same fields as GET /api/academic/mandatory-courses (plus courseId), minus every course whose
// removal the coordinator approved for this term. Use it in Req 63 (select mandatory courses) and Req 79 (validation).

import AcademicRecord from '../models/AcademicRecord.js';
import Course from '../models/Course.js';
import MandatoryCourseRemoval from '../models/MandatoryCourseRemoval.js';
import { RECORD_TERMS } from './constants.js';

export function getApprovedRemovalCourseIds(studentId, termId) {
  return MandatoryCourseRemoval.distinct('course', { student: studentId, term: termId, status: 'Approved' });
}

// Oldest year first, then term order (same ordering as the transcript)
const byYearThenTerm = (a, b) =>
  a.academicYear.localeCompare(b.academicYear) || RECORD_TERMS.indexOf(a.term) - RECORD_TERMS.indexOf(b.term);

// A course is a candidate if it was failed or unattended and not passed since (Req 61).
// Approved removals for `termId` are taken out of the list (Req 69).
export async function getMandatoryCandidates(student, termId) {
  const [records, removedIds] = await Promise.all([
    AcademicRecord.find({ student: student._id }).populate({
      path: 'course', model: Course, select: 'code name creditHours prerequisites offeringSeason',
    }),
    termId ? getApprovedRemovalCourseIds(student._id, termId) : Promise.resolve([]),
  ]);
  const removed = new Set(removedIds.map(String));

  const byCourse = new Map();
  for (const r of records.filter((x) => x.course).sort(byYearThenTerm)) {
    const id = String(r.course._id);
    if (!byCourse.has(id)) byCourse.set(id, { course: r.course, attempts: [] });
    byCourse.get(id).attempts.push(r);
  }

  const items = [];
  const removedByApproval = [];
  for (const { course, attempts } of byCourse.values()) {
    if (attempts.some((a) => a.status === 'passed')) continue;
    const failedAttempts = attempts.filter((a) => a.status === 'failed' || a.status === 'unattended');
    if (failedAttempts.length === 0) continue;

    if (removed.has(String(course._id))) {
      removedByApproval.push({ courseId: course._id, code: course.code, name: course.name });
      continue;
    }
    const last = failedAttempts[failedAttempts.length - 1]; // sorted oldest -> newest
    items.push({
      courseId: course._id,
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
  removedByApproval.sort((a, b) => a.code.localeCompare(b.code));
  return { items, removedByApproval };
}