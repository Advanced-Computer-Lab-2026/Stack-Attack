// mandatoryRemovals.js — for Req 61 / 63 (mandatory-course list) and Req 79 (validation)
//
// Courses whose mandatory status was lifted for this student in this term.
// When you build the mandatory list, take the failed/unattended courses and EXCLUDE these:
//
//   const removed = await getApprovedRemovalCourseIds(student._id, term._id);
//   const mandatory = candidates.filter((c) => !removed.some((id) => id.equals(c._id)));

import MandatoryRemovalRequest from '../models/MandatoryRemovalRequest.js';

export function getApprovedRemovalCourseIds(studentId, termId) {
  return MandatoryRemovalRequest.distinct('course', { student: studentId, term: termId, status: 'Approved' });
}
