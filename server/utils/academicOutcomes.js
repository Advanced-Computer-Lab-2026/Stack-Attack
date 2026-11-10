// academicOutcomes.js — what a student has passed / failed / not attended (from AcademicRecord)
// Shared by the removal requests (Req 64) and the bachelor-project eligibility (Req 59/60).

import AcademicRecord from '../models/AcademicRecord.js';

// FA = "failed due to absence" (status 'unattended'). The spec lists "unattended courses" as its own
// advising reason, so the team may decide they are NOT "failed courses". Flip this ONE flag to change
// every rule that counts failed courses (second makeup, bachelor-project eligibility).
export const COUNT_UNATTENDED_AS_FAILED = true;

// A course that was failed and then passed in a later attempt (makeup, retake) is no longer failed.
export async function getCourseOutcomes(studentId) {
  const records = await AcademicRecord.find({
    student: studentId,
    status: { $in: ['passed', 'failed', 'unattended'] },
  }).select('course status');

  const idsOf = (status) => new Set(records.filter((r) => r.status === status).map((r) => String(r.course)));
  const passed = idsOf('passed');
  const notPassed = (set) => new Set([...set].filter((id) => !passed.has(id)));

  const failed = notPassed(idsOf('failed'));
  const unattended = notPassed(idsOf('unattended'));
  return {
    passed,
    failed,
    unattended,
    // the set that "failed courses" rules count
    failedCounted: COUNT_UNATTENDED_AS_FAILED ? new Set([...failed, ...unattended]) : failed,
  };
}
