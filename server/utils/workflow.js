// workflow.js — the ONLY place that changes a student's workflow status
// Owner: Whole team (shared)
//
// Req 6 says the status is calculated from completed actions and advisors
// never overwrite it by hand. So when your feature completes an action,
// call this instead of editing the fields yourself:
//
//   import { setWorkflowStatus } from '../utils/workflow.js';
//   await setWorkflowStatus(student, 'Schedule Assigned');
//   await setWorkflowStatus(student, 'Pending Approval', 'Coordinator must approve extra hours');

import { NORMAL_WORKFLOW, ADVISING_WORKFLOW, STUDENT_TYPES } from './constants.js';

export async function setWorkflowStatus(student, status, blockingStep = null) {
  const allowed = student.studentType === STUDENT_TYPES.ADVISING ? ADVISING_WORKFLOW : NORMAL_WORKFLOW;
  if (!allowed.includes(status)) {
    throw new Error(`"${status}" is not a valid status for a ${student.studentType} student`);
  }
  student.workflowStatus = status;
  student.blockingStep = blockingStep;
  student.workflowUpdatedAt = new Date();
  await student.save();
  return student;
}

export function initialWorkflowStatus(studentType) {
  return studentType === STUDENT_TYPES.ADVISING ? 'Not Started' : 'Not Assigned';
}
