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
//
// Every status that is waiting for someone gets a blocking step (Req 6, 8, 50, 122):
// pass your own text, or leave it out and the default below is used.

import { NORMAL_WORKFLOW, ADVISING_WORKFLOW, STUDENT_TYPES } from './constants.js';
import Schedule from '../models/Schedule.js';
import SlotChangeRequest from '../models/SlotChangeRequest.js';

// Who the student is waiting for in each status (null = nothing is waiting)
export const DEFAULT_BLOCKING_STEPS = Object.freeze({
  // normal students
  'Not Assigned': 'Coordinator must assign a group schedule',
  'Schedule Assigned': null,
  'Swap Request Open': 'Another student in the requested group must accept the swap',
  'Swap Completed': null,
  'Swap Withdrawn': null,
  'Swap Expired': null,
  // advising students
  'Not Started': 'Advisor must create the advising draft',
  Draft: 'Advisor must finish the draft and mark it Ready for Student Review',
  'Ready for Student Review': 'Student must review the schedule',
  'Change Request Pending': 'Advisor must decide the slot-change request',
  'Pending Approval': 'Coordinator must approve extra hours',
  'Awaiting Payment Choice': 'Student must pay or defer the extra hours',
  'Deferred to Next Installment': 'Advisor must finish the schedule and mark it Ready for Student Review',
  'Ready to Process': 'Advisor or Coordinator must process the schedule',
  Processed: null,
  Reopened: 'Advisor is changing the processed schedule',
});

export const defaultBlockingStep = (status) => DEFAULT_BLOCKING_STEPS[status] ?? null;

export async function setWorkflowStatus(student, status, blockingStep = undefined) {
  const allowed = student.studentType === STUDENT_TYPES.ADVISING ? ADVISING_WORKFLOW : NORMAL_WORKFLOW;
  if (!allowed.includes(status)) {
    throw new Error(`"${status}" is not a valid status for a ${student.studentType} student`);
  }
  student.workflowStatus = status;
  student.blockingStep = blockingStep === undefined ? defaultBlockingStep(status) : blockingStep;
  student.workflowUpdatedAt = new Date();
  await student.save();
  return student;
}

export function initialWorkflowStatus(studentType) {
  return studentType === STUDENT_TYPES.ADVISING ? 'Not Started' : 'Not Assigned';
}

// Where an advising student's schedule stands this term, ignoring extra hours.
// Used after an extra-hours payment, deferral, refund or cancel, so settling the money
// never pulls the schedule back to 'Draft' (Req 90-93):
//   no schedule                                   -> 'Not Started'
//   Ready for Student Review + pending slot change -> 'Change Request Pending'
//   Ready for Student Review / Processed / Reopened -> that status
//   otherwise                                     -> 'Draft'
export async function scheduleWorkflowStatus(student, term) {
  const schedule = await Schedule.findOne({ student: student._id, term: term._id ?? term, kind: 'advising' }).select('status');
  if (!schedule) return 'Not Started';
  if (schedule.status === 'Ready for Student Review') {
    const pending = await SlotChangeRequest.exists({ student: student._id, schedule: schedule._id, status: 'Pending' });
    return pending ? 'Change Request Pending' : 'Ready for Student Review';
  }
  if (['Processed', 'Reopened'].includes(schedule.status)) return schedule.status;
  return 'Draft';
}
