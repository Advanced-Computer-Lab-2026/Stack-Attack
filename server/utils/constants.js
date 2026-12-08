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

// Req 62-79, 60, 75-78: an advising schedule can be changed while it is a Draft, or after a
// processed schedule was reopened (Req 82). 'Ready for Student Review' and 'Processed' are locked.
export const EDITABLE_SCHEDULE_STATUSES = Object.freeze(['Draft', 'Reopened']);
export const isEditableSchedule = (schedule) => EDITABLE_SCHEDULE_STATUSES.includes(schedule?.status);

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

// Coursework graded during a term (Coordinator Insights). The order here is the order on the chart.
export const ASSESSMENT_TYPES = Object.freeze(['assignment', 'quiz', 'midterm', 'final']);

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
  RISK: 'risk', // Sprint 3: early-warning system (Member 3)
  COVER: 'cover', // Sprint 3: advisor cover (Member 3)
});

// ---------------------------------------------------------------------------
// Sprint 2 contracts — status names and fixed rules shared by several members.
// Models use these as their enums; controllers and pages compare against them.
// ---------------------------------------------------------------------------

// Req 35-39 (Member 5): whole-schedule swap requests
export const SWAP_STATUSES = Object.freeze(['Open', 'Completed', 'Withdrawn', 'Expired']);

// Req 40-48 (Member 4): advising-student slot-change requests
export const SLOT_CHANGE_STATUSES = Object.freeze(['Pending', 'Approved', 'Rejected', 'Withdrawn']);

// Req 64-69 (Member 2): mandatory-course removal requests
export const REMOVAL_STATUSES = Object.freeze(['Pending', 'Approved', 'Rejected']);
export const REMOVAL_REASONS = Object.freeze([
  'First makeup eligible', // incorrect mandatory designation
  'Second makeup eligible', // only when the student has one or two failed courses
  'Completed more than 157 hours', // deferral
  'Restricted CS/Math/Physics pair', // deferral
]);

// Req 59, 83 (Member 3): credit-hour rules
export const MAX_TOTAL_CREDIT_HOURS = 34;
export const PROBATION_HOUR_REDUCTION = 0.25; // probation students get 25% fewer hours, rounded up, never an increase
export const EXTRA_HOURS_ABOVE_STANDARD = 3; // students NOT graduating within one year
export function standardAllowance(semester) {
  if (semester <= 4) return 34; // semesters 3-4 (1-2 follow the standard plan)
  if (semester <= 6) return 30;
  if (semester === 7) return 28;
  return 24; // semester 8 onward
}
export const EXTRA_HOUR_PRICE = Object.freeze({ REPEATED: 1000, NEW: 800 }); // EGP per credit hour

// Req 59 (Member 3): bachelor-project eligibility
export const ENGLISH_COURSE_CODES = Object.freeze(['AS 102', 'SM 101', 'CPS 402', 'RPW 401']);
export const BACHELOR_REQUIRED_UP_TO_SEMESTER = 6; // every course from semesters 1-6
export const BACHELOR_MAX_FAILED_COURSES = 2; // still eligible with 1-2 failed, if English is complete
// Courses whose semester differs by major. Course.recommendedSemester holds only one
// semester, so the curriculum sheet's exceptions are listed here.
export const SEMESTER_BY_MAJOR_OVERRIDES = Object.freeze({
  'DMET 502': { CSEN: 7 }, // DMET semester 5, CSEN semester 7
});

// Req 83-97 (Member 3): extra-hours requests
export const EXTRA_HOURS_DECISIONS = Object.freeze(['Pending', 'Approved', 'Rejected', 'Withdrawn']);
export const SETTLEMENT_OPTIONS = Object.freeze({ PAY_NOW: 'Pay now', DEFER: 'Next installment' });
// Req 95: where an approved request stands with its money
export const SETTLEMENT_STATUSES = Object.freeze([
  'Awaiting Payment Choice',
  'Paid',
  'Deferred to Next Installment',
  'Failed',
  'Cancelled',
  'Refunded',
]);

// Req 90-102 (Members 3 and 7): one financial record (Payment)
export const PAYMENT_METHODS = Object.freeze(['wallet', 'gateway']);
export const PAYMENT_STATUSES = Object.freeze([
  'Pending', // gateway checkout started, no answer yet
  'Paid',
  'Failed',
  'Cancelled', // gateway cancelled, or a deferred charge removed from the installment (Req 102)
  'Refunded', // paid amount returned to the wallet (Req 102)
  'Outstanding', // deferred charge waiting on the next installment (Req 92)
]);

// Req 103-114 (Members 5 and 7): graduation plans. A rejected plan goes back
// to 'Draft' (Req 113); the rejection stays in decisionHistory.
export const GRADUATION_PLAN_STATUSES = Object.freeze(['Draft', 'Submitted', 'Accepted']);

// Req 108-109, 115 (Member 5): exit-exam requests
export const EXIT_EXAM_STATUSES = Object.freeze(['Pending', 'Approved', 'Rejected']);

// ---------------------------------------------------------------------------
// Sprint 3 extra feature: early-warning system for at-risk advising students (Member 3)
// Rules score each advising student every night; a score at or above a threshold
// opens a case that the student's Advisor works through. No AI: every point comes
// from a named rule with a reason the Advisor can check.
// ---------------------------------------------------------------------------
export const RISK_LEVELS = Object.freeze(['Low', 'Medium', 'High']);
export const RISK_CASE_STATUSES = Object.freeze(['Open', 'Contacted', 'Acknowledged', 'Closed']);
export const RISK_OUTCOMES = Object.freeze(['Improved', 'Still at risk', 'Referred to support', 'Withdrew']);
export const RISK_ACTION_TYPES = Object.freeze(['Meeting held', 'Schedule adjusted', 'Referred to support', 'Phone call', 'Other']);
// Default thresholds (the Coordinator can change them): score >= medium -> Medium, >= high -> High
export const RISK_DEFAULT_THRESHOLDS = Object.freeze({ medium: 3, high: 6 });

// ---------------------------------------------------------------------------
// Sprint 3 extra feature: advisor cover (Member 3)
// An Advisor marks themselves away; their advising students are TEMPORARILY reassigned
// (student.advisor) to the least busy available Advisors, who get a handover and may
// decline within a window. Everything returns to the original Advisor when they are back.
// ---------------------------------------------------------------------------
export const ABSENCE_TYPES = Object.freeze(['Sick leave', 'Planned leave', 'Busy period']); // Busy: keeps students, gets no new ones
export const ABSENCE_STATUSES = Object.freeze(['Scheduled', 'Active', 'Ended', 'Cancelled']);
// Active: covering now · Needs cover: nobody was free, the Coordinator must pick · Declined / Reassigned: replaced
// by another cover · Returned: back with the original Advisor · Ended: the Coordinator reassigned the student for good
export const COVER_STATUSES = Object.freeze(['Active', 'Needs cover', 'Declined', 'Reassigned', 'Returned', 'Ended']);
export const COVER_DEFAULTS = Object.freeze({ maxCoverLoad: 5, declineWindowHours: 24 });
