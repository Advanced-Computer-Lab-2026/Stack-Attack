// constants.js — every fixed list of values the system uses, in ONE place
// Owner: Whole team (shared)
//
// Always import from here instead of typing strings by hand, e.g.
//   import { ROLES } from '../utils/constants.js';
//   if (user.role === ROLES.ADMIN) ...
// A typo like 'Admin' vs 'admin' is one of the most common bugs in team projects.

export const ROLES = Object.freeze({
  STUDENT: 'student',
  ADVISOR: 'advisor',
  COORDINATOR: 'coordinator',
  ADMIN: 'admin',
});

// Only meaningful when role === 'student'
export const STUDENT_TYPES = Object.freeze({ NORMAL: 'normal', ADVISING: 'advising' });

export const MAJORS = Object.freeze(['CSEN', 'DMET']);
export const FACULTIES = Object.freeze(['MET']);
export const ACADEMIC_STANDINGS = Object.freeze(['Good Standing', 'Probation']);

// Email rules from Req 1
export const STAFF_EMAIL_DOMAIN = '@guc.edu.eg';
export const STUDENT_EMAIL_DOMAIN = '@student.guc.edu.eg';

// Student IDs look like 64-12345 (Req 50)
export const STUDENT_ID_REGEX = /^\d{2}-\d{4,5}$/;

// Workflow statuses (Req 6). These are SET BY THE SYSTEM when an action
// happens (use utils/workflow.js), never typed in by an Advisor.
export const NORMAL_WORKFLOW = Object.freeze([
  'Not Assigned', // not in the sheet: a normal student with no group yet
  'Schedule Assigned',
  'Swap Request Open',
  'Swap Completed',
  'Swap Withdrawn',
  'Swap Expired',
]);

export const ADVISING_WORKFLOW = Object.freeze([
  'Not Started',
  'Draft',
  'Ready for Student Review',
  'Change Request Pending',
  'Pending Approval',
  'Awaiting Payment Choice',
  'Deferred to Next Installment',
  'Ready to Process',
  'Processed',
  'Reopened',
]);

export const TERM_SEASONS = Object.freeze(['Winter', 'Spring', 'Summer']);

// When a course is normally offered
export const OFFERING_SEASONS = Object.freeze(['Winter', 'Spring', 'Summer', 'Any']);

export const COURSE_TYPES = Object.freeze(['core', 'elective', 'huma']);

export const SLOT_TYPES = Object.freeze(['lecture', 'tutorial', 'lab']);

// GUC week: Saturday to Thursday
export const DAYS = Object.freeze(['Saturday', 'Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday']);

// The five GUC time slots. Use these as the choices in the UI so
// start/end times are always consistent and clashes are easy to detect.
export const SLOT_TIMES = Object.freeze([
  { slot: 1, startTime: '08:15', endTime: '09:45' },
  { slot: 2, startTime: '10:00', endTime: '11:30' },
  { slot: 3, startTime: '11:45', endTime: '13:15' },
  { slot: 4, startTime: '13:45', endTime: '15:15' },
  { slot: 5, startTime: '15:45', endTime: '17:15' },
]);

// Terms used in a transcript (Req 55)
export const RECORD_TERMS = Object.freeze(['Winter', 'Spring', 'Summer', 'First Makeup', 'Second Makeup']);

export const GRADES = Object.freeze(['A+', 'A', 'A-', 'B+', 'B', 'B-', 'C+', 'C', 'C-', 'D+', 'D', 'F', 'FA']);
// FA = failed due to absence ("unattended")

export const RECORD_STATUSES = Object.freeze(['passed', 'failed', 'unattended', 'current']);

// Sprint 2 — actions recorded in the activity history (Req 123-126).
// Pass one of these to utils/logActivity.js. Add new ones here, never inline.
export const ACTIVITY_ACTIONS = Object.freeze({
  SCHEDULE_PROCESSED: 'schedule.processed', // Req 81 (Member 6)
  SCHEDULE_REOPENED: 'schedule.reopened', // Req 82 (Member 1)
});

// Sprint 2 — the `type` of an in-app notification (utils/notify.js).
// The front end uses it to pick an icon and colour.
export const NOTIFICATION_TYPES = Object.freeze({
  GENERAL: 'general',
  SWAP: 'swap',
  SCHEDULE: 'schedule',
  SLOT_CHANGE: 'slot-change',
  ADVISING: 'advising',
  REMOVAL: 'removal',
  EXTRA_HOURS: 'extra-hours',
  PAYMENT: 'payment',
  GRADUATION: 'graduation',
  EXIT_EXAM: 'exit-exam',
  REMINDER: 'reminder',
});
