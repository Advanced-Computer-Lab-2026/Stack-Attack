// extraHoursController.js — logic for /api/extra-hours
// Owner: Member 3 — Extra hours & payments
//
// Req 59  an advising student's advising reason, credit-hour allowance, schedule status
//         and bachelor-project eligibility (Advisor / Coordinator / Administrator)
// Req 83  an Advisor requests extra credit hours for an advising student: chooses the
//         courses, the system works out the hours, the itemized cost and the eligibility checks
// Req 96  the requesting Advisor withdraws a request before the Coordinator decides
// Req 84  the Coordinator views every extra-hours request with its details
// Req 85  ... searched by student ID
// Req 86  ... filtered by requesting Advisor, decision, settlement option and settlement status
// Req 87  the Coordinator approves or rejects a request with a response note
// Req 88  the advising student views an approved request with its itemized cost
// Req 90  ... chooses to pay now or add the amount to the next installment
// Req 91  ... pays now by wallet or through the sandbox gateway; hours apply only after success
// Req 92  ... confirms the next-installment deferral; hours apply at once, nothing is charged now
// Req 93  ... retries a failed or cancelled gateway payment
// Req 60  an Advisor / Coordinator adds the bachelor project to an eligible student's
//         schedule (Winter or Spring) with up to four courses: at most two core and two
//         humanities. Those courses are extra hours and go through the Req 83-93 flow.
//
// Rules from the requirements sheet (Req 83):
//  - Probation students cannot receive extra hours.
//  - Nobody may go above 34 total hours.
//  - A student NOT graduating within one year: at most 3 hours above the standard allowance.
//  - A student graduating within one year: up to the 34-hour maximum.
//  - Repeated-course hours cost EGP 1,000 each, new-course hours EGP 800 each.
// Approval (Req 87) does not add the hours yet; they count once paid or deferred (Req 91, 92).

import Term from '../models/Term.js';
import User from '../models/User.js';
import Offering from '../models/Offering.js';
import Schedule from '../models/Schedule.js';
import Course from '../models/Course.js';
import AcademicRecord from '../models/AcademicRecord.js';
import ExtraHoursRequest from '../models/ExtraHoursRequest.js';
import Payment from '../models/Payment.js';
import WalletTransaction from '../models/WalletTransaction.js';
import { AppError } from '../middleware/errorHandler.js';
import crypto from 'node:crypto';
import mongoose from 'mongoose';
import notify, { notifyMany } from '../utils/notify.js';
import { setWorkflowStatus, scheduleWorkflowStatus } from '../utils/workflow.js';
import { allowedHours, bachelorEligibility, graduatingWithinYear } from '../utils/creditHours.js';
import {
  ROLES,
  NOTIFICATION_TYPES,
  MAX_TOTAL_CREDIT_HOURS,
  EXTRA_HOURS_ABOVE_STANDARD,
  EXTRA_HOUR_PRICE,
  EXTRA_HOURS_DECISIONS,
  SETTLEMENT_OPTIONS,
  SETTLEMENT_STATUSES,
  TERM_SEASONS,
  isEditableSchedule,
} from '../utils/constants.js';

const termName = (term) => `${term.season} ${term.academicYear}`;

async function getCurrentTerm() {
  const term = await Term.findOne({ isCurrent: true });
  if (!term) throw new AppError('No current term is set yet. Ask the administrator to set one.', 409);
  return term;
}

// Extra hours that are already added to the schedule (approved AND paid or deferred)
async function appliedExtraHours(student, term) {
  const requests = await ExtraHoursRequest.find({
    student: student._id,
    term: term._id,
    decision: 'Approved',
    hoursApplied: true,
  }).select('requestedHours');
  return requests.reduce((t, r) => t + r.requestedHours, 0);
}

// A request that was refunded, or whose deferred charge was cancelled (Req 102), is over.
// A request whose GATEWAY checkout was cancelled or failed is not: the student can retry (Req 93).
// Also used by Req 81 (advisingController.js): a schedule cannot be processed while extra hours are unpaid.
export async function isReversed(request) {
  if (request.settlementStatus === 'Refunded') return true;
  if (request.settlementStatus !== 'Cancelled') return false;
  return Boolean(await Payment.exists({ request: request._id, reversedBy: { $ne: null } }));
}

// Extra hours already promised to the student this term: approved requests that are
// not over, paid or not. A new request must fit on top of these.
async function reservedExtraHours(student, term) {
  const requests = await ExtraHoursRequest.find({
    student: student._id,
    term: term._id,
    decision: 'Approved',
    settlementStatus: { $ne: 'Refunded' },
  }).select('requestedHours settlementStatus');
  let total = 0;
  for (const r of requests) if (!(await isReversed(r))) total += r.requestedHours;
  return total;
}

// The schedule status is CALCULATED from all of the student's extra-hours requests this
// term (never from one request alone), so one request cannot hide another:
//   any request waiting for the Coordinator          -> 'Pending Approval'
//   else any approved request waiting to be settled  -> 'Awaiting Payment Choice'
//   else where the schedule itself stands (utils/workflow.js scheduleWorkflowStatus): 'Draft',
//   'Ready for Student Review', 'Change Request Pending', 'Reopened'... A deferral shows as
//   'Deferred to Next Installment' while the schedule is still a Draft.
// Only the extra-hours statuses are replaced; a status another feature set is left alone.
const EXTRA_HOURS_WORKFLOW = ['Pending Approval', 'Awaiting Payment Choice'];
async function syncWorkflow(student, settledAs = null) {
  const term = await Term.findOne({ isCurrent: true });
  if (!term) return;
  const open = await ExtraHoursRequest.find({
    student: student._id,
    term: term._id,
    $or: [{ decision: 'Pending' }, { decision: 'Approved', hoursApplied: false }],
  }).select('decision settlementStatus hoursApplied');

  if (open.some((r) => r.decision === 'Pending')) {
    return setWorkflowStatus(student, 'Pending Approval', 'Coordinator must approve extra hours');
  }
  for (const r of open) {
    if (['Awaiting Payment Choice', 'Failed', 'Cancelled'].includes(r.settlementStatus) && !(await isReversed(r))) {
      return setWorkflowStatus(student, 'Awaiting Payment Choice', 'Student must pay or defer the extra hours');
    }
  }
  // Back to where the schedule itself stands: settling the money never pulls a schedule that is
  // Ready for Student Review, has a pending slot change, or was reopened (Req 82) back to 'Draft'.
  const current = await scheduleWorkflowStatus(student, term);
  // 'Deferred to Next Installment' only shows while the schedule is still being built
  if (settledAs === 'Deferred to Next Installment' && current === 'Draft') return setWorkflowStatus(student, settledAs);
  if (settledAs) return setWorkflowStatus(student, current);
  if (EXTRA_HOURS_WORKFLOW.includes(student.workflowStatus)) return setWorkflowStatus(student, current);
}

// ---------- Req 59: advising overview ----------
// GET /api/extra-hours/students/:studentId/overview
// The schedule status is the workflow status, which only utils/workflow.js changes
// as actions complete (an advisor never picks it by hand).
export const getAdvisingOverview = async (req, res) => {
  const student = req.targetStudent;
  const base = allowedHours(student);

  // With no current term set there are no extra hours yet, which is not an error here
  const term = await Term.findOne({ isCurrent: true });
  const extra = term ? await appliedExtraHours(student, term) : 0;

  res.json({
    studentId: student._id,
    term: term ? { _id: term._id, name: termName(term) } : null,
    advisingReason: student.advisingReason ?? null,
    workflowStatus: student.workflowStatus,
    blockingStep: student.blockingStep ?? null,
    workflowUpdatedAt: student.workflowUpdatedAt ?? null,
    creditHours: {
      semester: student.currentSemester,
      ...base, // standard, allowed, probation
      extra,
      total: base.allowed + extra,
      canRequestExtra: !base.probation, // probation students cannot receive an increase
    },
    bachelorProject: await bachelorEligibility(student),
  });
};

// ---------- Req 83: what an extra-hours request may contain ----------

// The limits for a new request this term
async function eligibility(student, term) {
  const base = allowedHours(student); // standard, allowed, probation
  const reserved = await reservedExtraHours(student, term);
  // Decided from the graduation plan, or else the remaining hours (utils/creditHours.js)
  const graduation = await graduatingWithinYear(student, term);
  const withinYear = graduation.value;
  const maxTotal = withinYear
    ? MAX_TOTAL_CREDIT_HOURS
    : Math.min(MAX_TOTAL_CREDIT_HOURS, base.standard + EXTRA_HOURS_ABOVE_STANDARD);
  const maxRequestable = base.probation ? 0 : Math.max(0, maxTotal - base.allowed - reserved);

  let blockedReason = null;
  if (base.probation) blockedReason = 'Probation students cannot receive extra hours';
  else if (maxRequestable === 0) blockedReason = `The student already has the maximum of ${maxTotal} hours`;

  return {
    ...base,
    currentExtra: reserved,
    graduatingWithinYear: withinYear,
    graduationBasis: graduation.detail, // why: the plan, or the remaining hours
    maxTotal,
    maxRequestable,
    canRequest: !blockedReason,
    blockedReason,
  };
}

// The student's advising draft for this term. Extra hours are requested while
// building it (Req 83 follows Req 72), so there must be one.
async function loadDraft(student, term) {
  const schedule = await Schedule.findOne({ student: student._id, term: term._id, kind: 'advising' }).select(
    'courses'
  );
  if (!schedule) throw new AppError('Create the advising draft first', 409);
  return schedule;
}

// Courses that can go into a request: published this term, in the student's major,
// not passed, not being taken now and not already in the draft.
//  - Repeated courses: failed or unattended before (EGP 1,000 per hour)
//  - New courses: prerequisites met and not ahead of the student's semester (EGP 800 per hour)
// Exported so the seed picks courses the app itself would accept (seed/sprint2Records.js)
export async function requestableCourses(student, term, schedule) {
  const records = (await AcademicRecord.find({ student: student._id }).populate('course', 'code')).filter(
    (r) => r.course
  );
  const passed = new Set(records.filter((r) => r.status === 'passed').map((r) => r.course.code));
  const current = new Set(records.filter((r) => r.status === 'current').map((r) => r.course.code));
  const failed = new Set(
    records.filter((r) => r.status === 'failed' || r.status === 'unattended').map((r) => r.course.code)
  );
  const inDraft = new Set(schedule.courses.map((c) => String(c.course?._id ?? c.course)));

  const offerings = await Offering.find({ term: term._id, isPublished: true }).populate(
    'course',
    'code name creditHours courseType majors recommendedSemester prerequisites offeringSeason'
  );

  const list = [];
  for (const o of offerings) {
    const c = o.course;
    if (!c || !c.majors.includes(student.major)) continue;
    if (passed.has(c.code) || current.has(c.code) || inDraft.has(String(c._id))) continue;
    if (!['Any', term.season].includes(c.offeringSeason)) continue;

    const isRepeat = failed.has(c.code);
    if (!isRepeat) {
      if (!c.prerequisites.every((p) => passed.has(p))) continue;
      if (c.recommendedSemester != null && c.recommendedSemester > student.currentSemester) continue;
    }
    const pricePerHour = isRepeat ? EXTRA_HOUR_PRICE.REPEATED : EXTRA_HOUR_PRICE.NEW;
    list.push({ courseId: c._id, code: c.code, name: c.name, creditHours: c.creditHours, isRepeat, pricePerHour });
  }
  // Repeated courses first, then by code
  return list.sort((a, b) => Number(b.isRepeat) - Number(a.isRepeat) || a.code.localeCompare(b.code));
}

// What every screen shows for one request
async function requestResponse(request) {
  await request.populate([
    { path: 'student', select: 'studentId fullName email' },
    { path: 'courses.course', select: 'code name' },
    { path: 'advisor', select: 'fullName email' },
    { path: 'decidedBy', select: 'fullName' },
    { path: 'term', select: 'season academicYear' },
    { path: 'history.by', select: 'fullName role' },
  ]);
  return {
    _id: request._id,
    student: request.student
      ? {
          _id: request.student._id,
          studentId: request.student.studentId,
          fullName: request.student.fullName,
          email: request.student.email,
        }
      : null,
    term: request.term ? termName(request.term) : null,
    reason: request.reason, // 'Over allowance' or 'Bachelor project' (Req 60)
    advisor: request.advisor ? { _id: request.advisor._id, fullName: request.advisor.fullName } : null,
    courses: request.courses.map((c) => ({
      courseId: c.course?._id ?? c.course,
      code: c.course?.code,
      name: c.course?.name,
      hours: c.creditHours, // extra hours requested for this course
      isRepeat: c.isRepeat,
      pricePerHour: c.pricePerHour,
      subtotal: c.subtotal,
    })),
    requestedHours: request.requestedHours,
    totalCost: request.totalCost,
    eligibility: request.eligibility,
    decision: request.decision,
    responseNote: request.responseNote,
    decidedBy: request.decidedBy?.fullName ?? null,
    decidedAt: request.decidedAt,
    settlementOption: request.settlementOption,
    settlementStatus: request.settlementStatus,
    // Req 95: every decision and settlement change, oldest first
    history: request.history.map((h) => ({
      status: h.status,
      note: h.note,
      by: h.by ? { fullName: h.by.fullName, role: h.by.role } : null,
      at: h.at,
    })),
    withdrawnAt: request.withdrawnAt,
    createdAt: request.createdAt,
  };
}

// GET /api/extra-hours/students/:studentId/options
// The limits and the courses an Advisor may request for this student this term
export const getRequestOptions = async (req, res) => {
  const student = req.targetStudent;
  const term = await getCurrentTerm();
  const schedule = await Schedule.findOne({ student: student._id, term: term._id, kind: 'advising' }).select(
    'courses'
  );
  const limits = await eligibility(student, term);
  const pending = await ExtraHoursRequest.exists({ student: student._id, term: term._id, decision: 'Pending' });

  let blockedReason = limits.blockedReason;
  if (!schedule) blockedReason = 'Create the advising draft first';
  else if (pending) blockedReason = 'This student already has a pending extra-hours request';

  res.json({
    term: { _id: term._id, name: termName(term) },
    eligibility: { ...limits, canRequest: !blockedReason, blockedReason },
    prices: EXTRA_HOUR_PRICE,
    courses: schedule && !limits.blockedReason ? await requestableCourses(student, term, schedule) : [],
  });
};

// GET /api/extra-hours/students/:studentId
// The student's extra-hours requests this term, newest first
export const listStudentRequests = async (req, res) => {
  const student = req.targetStudent;
  const term = await getCurrentTerm();
  const requests = await ExtraHoursRequest.find({ student: student._id, term: term._id }).sort({ createdAt: -1 });
  res.json({
    term: { _id: term._id, name: termName(term) },
    requests: await Promise.all(requests.map(requestResponse)),
  });
};

// POST /api/extra-hours/students/:studentId      body { courses: [{ courseId, hours }] }
// Req 83: the Advisor chooses the courses and how many extra hours each one needs
// (the part of the course that does not fit in the allowance, at most its credit hours).
// Prices come from the server, never from the request body.
export const createRequest = async (req, res) => {
  const student = req.targetStudent;
  const term = await getCurrentTerm();
  const schedule = await loadDraft(student, term);

  const items = Array.isArray(req.body.courses) ? req.body.courses : [];
  if (items.length === 0) throw new AppError('Choose at least one course', 400);
  const ids = items.map((i) => String(i?.courseId));
  if (new Set(ids).size !== ids.length) throw new AppError('Each course can be chosen only once', 400);

  if (await ExtraHoursRequest.exists({ student: student._id, term: term._id, decision: 'Pending' })) {
    throw new AppError('This student already has a pending extra-hours request', 409);
  }

  const limits = await eligibility(student, term);
  if (!limits.canRequest) throw new AppError(limits.blockedReason, 400);

  const available = new Map((await requestableCourses(student, term, schedule)).map((c) => [String(c.courseId), c]));
  const chosen = items.map((item, i) => {
    const course = available.get(ids[i]);
    if (!course) throw new AppError('One of the chosen courses cannot be requested for this student this term', 400);
    const hours = Number(item.hours);
    if (!Number.isInteger(hours) || hours < 1 || hours > course.creditHours) {
      throw new AppError(`Hours for ${course.code} must be a whole number from 1 to ${course.creditHours}`, 400);
    }
    return { ...course, hours, subtotal: hours * course.pricePerHour };
  });

  // Req 60: a bachelor-project student keeps to four courses (two core, two humanities)
  const bachelorProblem = await bachelorLimitProblem(schedule._id, chosen.map((c) => c.courseId));
  if (bachelorProblem) throw new AppError(bachelorProblem, 400);

  const requestedHours = chosen.reduce((t, c) => t + c.hours, 0);
  if (requestedHours > limits.maxRequestable) {
    const rule = limits.graduatingWithinYear
      ? `the ${MAX_TOTAL_CREDIT_HOURS}-hour maximum`
      : `${EXTRA_HOURS_ABOVE_STANDARD} hours above the standard allowance of ${limits.standard} (not graduating within one year)`;
    throw new AppError(
      `${requestedHours} hours requested, but only ${limits.maxRequestable} more are allowed: ${rule}`,
      400
    );
  }

  const request = await ExtraHoursRequest.create({
    student: student._id,
    advisor: req.user._id,
    term: term._id,
    courses: chosen.map((c) => ({
      course: c.courseId,
      creditHours: c.hours, // the extra hours requested for this course
      isRepeat: c.isRepeat,
      pricePerHour: c.pricePerHour,
      subtotal: c.subtotal,
    })),
    requestedHours,
    totalCost: chosen.reduce((t, c) => t + c.subtotal, 0),
    eligibility: {
      allowedHours: limits.allowed,
      currentHours: limits.allowed + limits.currentExtra,
      isProbation: limits.probation,
      graduatingWithinYear: limits.graduatingWithinYear,
      graduationBasis: limits.graduationBasis,
    },
    history: [{ status: 'Pending', note: 'Requested by the Advisor', by: req.user._id }],
  });

  await syncWorkflow(student);

  // Req 120: every Coordinator is told that a request needs action
  const coordinators = await User.find({ role: ROLES.COORDINATOR, isActive: true }).select('_id');
  await notifyMany(
    coordinators.map((c) => c._id),
    {
      title: 'Extra-hours request',
      message: `${req.user.fullName} requested ${requestedHours} extra hours for ${student.fullName} (${student.studentId}).`,
      type: NOTIFICATION_TYPES.EXTRA_HOURS,
      link: '/extra-hours',
    }
  );

  res.status(201).json(await requestResponse(request));
};

// ---------- Req 60: the bachelor project ----------
// Rules from the requirements sheet:
//  - Only an eligible student (Req 59, bachelorEligibility) can have the project.
//  - It is taken in Winter or Spring.
//  - With the project the student takes at most four courses: at most two core and at most
//    two humanities. Humanities are German, Seminar, Introduction to Management and Project
//    Management. The limits count every course in the advising schedule plus the new ones.
//  - Those courses are extra hours: they go through the normal approval and payment flow
//    (Req 87-93) as an ExtraHoursRequest with reason 'Bachelor project'. The usual extra-hours
//    cap (Req 83) does not apply to them, but probation students still cannot get extra hours.

const BACHELOR_REASON = 'Bachelor project';
const BACHELOR_SEASONS = TERM_SEASONS.filter((s) => s !== 'Summer'); // Winter, Spring
const BACHELOR_LIMITS = Object.freeze({ maxCourses: 4, maxCore: 2, maxHumanities: 2 });

// German courses and Project Management are type 'huma' in the catalogue; Introduction to
// Management (MNGT 601) is stored as 'core' and Seminar courses are found by name.
const HUMANITIES_CODES = ['MNGT 601'];
const isHumanities = (course) =>
  course.courseType === 'huma' || HUMANITIES_CODES.includes(course.code) || /seminar/i.test(course.name ?? '');

// 'humanities', 'core' or null (electives fit neither group)
function bachelorCategory(course) {
  if (!course) return null;
  if (isHumanities(course)) return 'humanities';
  return course.courseType === 'core' ? 'core' : null;
}

// Courses that can be taken with the project this term: published, in the student's major,
// offered this season, not passed, not being taken and not already in the draft. New
// courses need their prerequisites; failed ones are repeats (higher price). Unlike Req 83
// there is no "not ahead of your semester" check: bachelor students take final-year courses.
// A failed or unattended course not passed since is one of the student's MANDATORY courses (Req 61):
// it is taken through the mandatory step (Req 63), so it is not offered here. includeMandatory: true
// only when re-checking a request made before this rule, so that request can still be approved.
async function bachelorCourses(student, term, schedule, { includeMandatory = false } = {}) {
  const records = (await AcademicRecord.find({ student: student._id }).populate('course', 'code')).filter(
    (r) => r.course
  );
  const passed = new Set(records.filter((r) => r.status === 'passed').map((r) => r.course.code));
  const current = new Set(records.filter((r) => r.status === 'current').map((r) => r.course.code));
  const failed = new Set(
    records.filter((r) => r.status === 'failed' || r.status === 'unattended').map((r) => r.course.code)
  );
  const inDraft = new Set(schedule.courses.map((c) => String(c.course?._id ?? c.course)));

  const offerings = await Offering.find({ term: term._id, isPublished: true }).populate(
    'course',
    'code name creditHours courseType majors prerequisites offeringSeason'
  );

  const all = [];
  for (const o of offerings) {
    const c = o.course;
    if (!c || !c.majors.includes(student.major)) continue;
    if (passed.has(c.code) || current.has(c.code) || inDraft.has(String(c._id))) continue;
    if (!['Any', term.season].includes(c.offeringSeason)) continue;
    const category = bachelorCategory(c);
    if (!category) continue;
    const isRepeat = failed.has(c.code);
    if (isRepeat && !includeMandatory) continue; // a mandatory course: chosen in the mandatory step
    if (!isRepeat && !c.prerequisites.every((p) => passed.has(p))) continue;
    const pricePerHour = isRepeat ? EXTRA_HOUR_PRICE.REPEATED : EXTRA_HOUR_PRICE.NEW;
    all.push({ courseId: c._id, code: c.code, name: c.name, creditHours: c.creditHours, category, isRepeat, pricePerHour });
  }
  all.sort((a, b) => a.code.localeCompare(b.code));
  return {
    all,
    core: all.filter((c) => c.category === 'core'),
    humanities: all.filter((c) => c.category === 'humanities'),
  };
}

// Req 60: the reason one chosen course cannot be taken with the project, as a message the Advisor
// can act on (e.g. it was just added to the draft in another card). Only runs when a course is refused.
async function whyNotBachelorCourse(courseId, student, schedule) {
  const inDraft = schedule.courses.find((c) => String(c.course?._id ?? c.course) === String(courseId));
  const course = inDraft?.course?.code ? inDraft.course : await Course.findById(courseId).select('code name courseType');
  if (!course) return 'One of the chosen courses does not exist';
  if (inDraft) {
    const how = inDraft.isMandatory ? ' as a mandatory course' : inDraft.isExtra ? ' as an extra course' : '';
    return `${course.code} is already in the schedule${how}. Reload the page to see the current list`;
  }
  const records = await AcademicRecord.find({ student: student._id, course: course._id }).select('status');
  if (records.some((r) => r.status === 'passed')) return `${course.code} was already passed`;
  if (records.some((r) => r.status === 'current')) return `${course.code} is being taken this term already`;
  if (records.some((r) => r.status === 'failed' || r.status === 'unattended')) {
    return `${course.code} is one of the student's mandatory courses. Add it in the Mandatory courses step instead`;
  }
  if (!bachelorCategory(course)) return `${course.code} is not a core or humanities course, so it cannot be taken with the project`;
  return `${course.code} cannot be taken with the bachelor project this term (not offered, or its prerequisites are not met)`;
}

// How many courses the draft already holds, per group (the draft's courses must be populated)
function draftCounts(schedule) {
  const counts = { total: 0, core: 0, humanities: 0 };
  for (const c of schedule.courses) {
    counts.total += 1;
    const category = bachelorCategory(c.course);
    if (category) counts[category] += 1;
  }
  return counts;
}

// The bachelor requests this term that still hold courses: Pending, or Approved and not reversed
async function activeBachelorRequests(student, term) {
  const requests = await ExtraHoursRequest.find({
    student: student._id,
    term: term._id,
    reason: BACHELOR_REASON,
    decision: { $in: ['Pending', 'Approved'] },
  }).sort({ createdAt: -1 });
  const active = [];
  for (const r of requests) if (r.decision === 'Pending' || !(await isReversed(r))) active.push(r);
  return active;
}

async function loadBachelorDraft(student, term) {
  const schedule = await Schedule.findOne({ student: student._id, term: term._id, kind: 'advising' }).populate(
    'courses.course',
    'code name creditHours courseType'
  );
  if (!schedule) throw new AppError('Create the advising draft first', 409);
  return schedule;
}

// Req 60: with the bachelor project the student takes at most four courses: two core and two
// humanities. Counted over the schedule's courses PLUS the courses of extra-hours requests that are
// pending or approved but not yet applied (they join the schedule after payment). Returns the problem
// as text, or null when the new courses fit (or the schedule has no bachelor project).
// Used by Req 71 (add a course), Req 83 (extra-hours request) and the bachelor PUT.
// withProject: true when the bachelor project is being added now (the PUT), so the limits apply
// even though the schedule does not have the project yet.
export async function bachelorLimitProblem(scheduleId, newCourseIds = [], { withProject = false } = {}) {
  const schedule = await Schedule.findById(scheduleId).select('student term courses bachelorProject');
  if (!schedule) return null;
  if (!withProject && !schedule.bachelorProject?.included) return null;
  const waiting = await ExtraHoursRequest.find({
    student: schedule.student,
    term: schedule.term,
    $or: [{ decision: 'Pending' }, { decision: 'Approved', hoursApplied: false }],
  }).select('courses settlementStatus decision');
  const waitingIds = [];
  for (const r of waiting) if (!(await isReversed(r))) waitingIds.push(...r.courses.map((c) => String(c.course)));
  const ids = [...new Set([...schedule.courses.map((c) => String(c.course)), ...waitingIds, ...newCourseIds.map(String)])];
  const courses = await Course.find({ _id: { $in: ids } }).select('code name courseType');
  const total = courses.length;
  const core = courses.filter((c) => bachelorCategory(c) === 'core').length;
  const humanities = courses.filter((c) => bachelorCategory(c) === 'humanities').length;
  const rule = 'With the bachelor project the student may take at most';
  if (total > BACHELOR_LIMITS.maxCourses) return `${rule} ${BACHELOR_LIMITS.maxCourses} courses (this would make ${total})`;
  if (core > BACHELOR_LIMITS.maxCore) return `${rule} ${BACHELOR_LIMITS.maxCore} core courses (this would make ${core})`;
  if (humanities > BACHELOR_LIMITS.maxHumanities) {
    return `${rule} ${BACHELOR_LIMITS.maxHumanities} humanities (this would make ${humanities})`;
  }
  return null;
}

// GET /api/extra-hours/students/:studentId/bachelor   (Advisor / Coordinator)
// Eligibility, what is in the schedule now, the courses that can be added and the requests made.
export const getBachelorProject = async (req, res) => {
  const student = req.targetStudent;
  const term = await getCurrentTerm();
  // independent lookups run in parallel: fewer round trips to the database, so a faster page
  const [schedule, bachelor, active, pendingOther, allRequests] = await Promise.all([
    Schedule.findOne({ student: student._id, term: term._id, kind: 'advising' }).populate(
      'courses.course',
      'code name creditHours courseType'
    ),
    bachelorEligibility(student),
    activeBachelorRequests(student, term),
    ExtraHoursRequest.exists({ student: student._id, term: term._id, decision: 'Pending', reason: { $ne: BACHELOR_REASON } }),
    ExtraHoursRequest.find({ student: student._id, term: term._id, reason: BACHELOR_REASON }).sort({ createdAt: -1 }),
  ]);
  const probation = allowedHours(student).probation;
  const counts = schedule ? draftCounts(schedule) : { total: 0, core: 0, humanities: 0 };

  // Why the project (or its courses) cannot be added right now, if so
  let blockedReason = null;
  if (!bachelor.eligible) blockedReason = `Not eligible: ${bachelor.reason}`;
  else if (!schedule) blockedReason = 'Create the advising draft first';
  else if (!isEditableSchedule(schedule)) blockedReason = `The schedule is "${schedule.status}", so it can no longer be changed`;

  let coursesBlockedReason = blockedReason;
  if (!coursesBlockedReason) {
    if (probation) coursesBlockedReason = 'Probation students cannot receive extra hours';
    else if (active.length) coursesBlockedReason = 'Bachelor-project courses were already requested this term';
    else if (pendingOther) coursesBlockedReason = 'This student already has a pending extra-hours request';
  }

  const empty = { all: [], core: [], humanities: [] };
  const options = schedule && !coursesBlockedReason ? await bachelorCourses(student, term, schedule) : empty;

  res.json({
    term: { _id: term._id, name: termName(term), season: term.season },
    eligibility: bachelor,
    draft: schedule ? { _id: schedule._id, status: schedule.status, editable: isEditableSchedule(schedule) } : null,
    bachelorProject: {
      included: Boolean(schedule?.bachelorProject?.included),
      season: schedule?.bachelorProject?.season ?? null,
    },
    seasons: BACHELOR_SEASONS,
    limits: BACHELOR_LIMITS,
    inSchedule: counts, // courses already in the draft, per group
    remaining: {
      courses: Math.max(0, BACHELOR_LIMITS.maxCourses - counts.total),
      core: Math.max(0, BACHELOR_LIMITS.maxCore - counts.core),
      humanities: Math.max(0, BACHELOR_LIMITS.maxHumanities - counts.humanities),
    },
    prices: EXTRA_HOUR_PRICE,
    canAddProject: !blockedReason,
    blockedReason,
    canRequestCourses: !coursesBlockedReason,
    coursesBlockedReason,
    courses: { core: options.core, humanities: options.humanities },
    requests: await Promise.all(allRequests.map(requestResponse)),
  });
};

// PUT /api/extra-hours/students/:studentId/bachelor   (Advisor / Coordinator)
// body { season: 'Winter' | 'Spring', courseIds?: ['<course _id>', ...] }
// Adds the bachelor project to the draft (or changes its season). Chosen courses become one
// extra-hours request with reason 'Bachelor project' that the Coordinator approves (Req 87)
// and the student pays or defers (Req 90-92); only then do they join the schedule.
export const saveBachelorProject = async (req, res) => {
  const student = req.targetStudent;
  const term = await getCurrentTerm();

  const { season } = req.body ?? {};
  if (!BACHELOR_SEASONS.includes(season)) {
    throw new AppError(`season must be one of: ${BACHELOR_SEASONS.join(', ')}`, 400);
  }
  const courseIds = req.body?.courseIds ?? [];
  if (!Array.isArray(courseIds) || courseIds.some((id) => typeof id !== 'string' || !mongoose.isValidObjectId(id))) {
    throw new AppError('courseIds must be a list of course ids', 400);
  }
  if (new Set(courseIds).size !== courseIds.length) throw new AppError('Each course can be chosen only once', 400);

  // looked up together; eligibility is reported first, then a missing draft (loadBachelorDraft's 409)
  const [bachelor, schedule] = await Promise.all([
    bachelorEligibility(student),
    loadBachelorDraft(student, term).catch((err) => err),
  ]);
  if (!bachelor.eligible) throw new AppError(`Not eligible for the bachelor project: ${bachelor.reason}`, 400);
  if (schedule instanceof Error) throw schedule;
  if (!isEditableSchedule(schedule)) {
    throw new AppError(`The schedule is "${schedule.status}", so it can no longer be changed`, 409);
  }

  let requestDoc = null; // the extra-hours request to create, if courses were chosen
  if (courseIds.length > 0) {
    if (allowedHours(student).probation) throw new AppError('Probation students cannot receive extra hours', 400);

    // every check below reads independent data, so it is fetched in one parallel round
    const [active, pendingAny, options, waitingProblem, limits] = await Promise.all([
      activeBachelorRequests(student, term),
      ExtraHoursRequest.exists({ student: student._id, term: term._id, decision: 'Pending' }),
      bachelorCourses(student, term, schedule),
      // also counts courses of extra-hours requests approved but not yet paid (they join the schedule later)
      bachelorLimitProblem(schedule._id, courseIds, { withProject: true }),
      eligibility(student, term),
    ]);
    if (active.length) throw new AppError('Bachelor-project courses were already requested this term', 409);
    if (pendingAny) throw new AppError('This student already has a pending extra-hours request', 409);

    const available = new Map(options.all.map((c) => [String(c.courseId), c]));
    const missing = courseIds.find((id) => !available.has(id));
    if (missing) throw new AppError(await whyNotBachelorCourse(missing, student, schedule), 400);
    const chosen = courseIds.map((id) => {
      const course = available.get(id);
      return { ...course, hours: course.creditHours, subtotal: course.creditHours * course.pricePerHour };
    });

    // The four / two core / two humanities limits cover the whole schedule
    const counts = draftCounts(schedule);
    const total = counts.total + chosen.length;
    const core = counts.core + chosen.filter((c) => c.category === 'core').length;
    const humanities = counts.humanities + chosen.filter((c) => c.category === 'humanities').length;
    const already = `(the schedule already has ${counts.total} course${counts.total === 1 ? '' : 's'})`;
    if (total > BACHELOR_LIMITS.maxCourses) {
      throw new AppError(`With the bachelor project at most ${BACHELOR_LIMITS.maxCourses} courses are allowed ${already}`, 400);
    }
    if (core > BACHELOR_LIMITS.maxCore) {
      throw new AppError(`With the bachelor project at most ${BACHELOR_LIMITS.maxCore} core courses are allowed`, 400);
    }
    if (humanities > BACHELOR_LIMITS.maxHumanities) {
      throw new AppError(`With the bachelor project at most ${BACHELOR_LIMITS.maxHumanities} humanities are allowed`, 400);
    }
    if (waitingProblem) throw new AppError(waitingProblem, 400);

    requestDoc = {
      student: student._id,
      advisor: req.user._id,
      term: term._id,
      reason: BACHELOR_REASON,
      courses: chosen.map((c) => ({
        course: c.courseId,
        creditHours: c.hours,
        isRepeat: c.isRepeat,
        pricePerHour: c.pricePerHour,
        subtotal: c.subtotal,
      })),
      requestedHours: chosen.reduce((t, c) => t + c.hours, 0),
      totalCost: chosen.reduce((t, c) => t + c.subtotal, 0),
      eligibility: {
        allowedHours: limits.allowed,
        currentHours: limits.allowed + limits.currentExtra,
        isProbation: limits.probation,
        graduatingWithinYear: limits.graduatingWithinYear,
        graduationBasis: limits.graduationBasis,
      },
      history: [{ status: 'Pending', note: `Bachelor project (${season}): requested by ${req.user.fullName}`, by: req.user._id }],
    };
  }

  // The request and the schedule change are saved TOGETHER or not at all (one transaction).
  // The driver retries the transaction by itself after a short network drop, and a failure can
  // never leave a request without the project (or the project half-saved).
  let request = null;
  try {
    await mongoose.connection.transaction(async (session) => {
      request = null;
      if (requestDoc) [request] = await ExtraHoursRequest.create([requestDoc], { session });
      const updated = await Schedule.updateOne(
        { _id: schedule._id, status: schedule.status }, // still the Draft / Reopened status it was loaded with
        { $set: { bachelorProject: { included: true, season } } },
        { session }
      );
      if (updated.matchedCount === 0) {
        throw new AppError('The schedule was changed by someone else and can no longer be edited. Reload the page', 409);
      }
    });
  } catch (err) {
    if (err instanceof AppError) throw err;
    if (/Mongo(Network|ServerSelection)|ECONNRESET|timed out/i.test(`${err.name} ${err.message}`)) {
      console.error('Bachelor project save failed (database connection):', err.message);
      throw new AppError('Could not reach the database. Nothing was saved, please try again.', 503);
    }
    throw err;
  }

  // Saved. The steps below only inform others: if one of them fails, the save still stands.
  if (request) {
    try {
      const [, coordinators] = await Promise.all([
        syncWorkflow(student),
        User.find({ role: ROLES.COORDINATOR, isActive: true }).select('_id'),
      ]);
      await notifyMany(
        coordinators.map((c) => c._id),
        {
          title: 'Bachelor-project extra hours',
          message: `${req.user.fullName} added the bachelor project (${season}) for ${student.fullName} (${student.studentId}) and requested ${request.requestedHours} extra hours for ${request.courses.length} course${request.courses.length === 1 ? '' : 's'}.`,
          type: NOTIFICATION_TYPES.EXTRA_HOURS,
          link: '/extra-hours',
        }
      );
    } catch (err) {
      console.error('Bachelor project saved, but the workflow status or notifications failed:', err.message);
    }
  }

  let requestOut = null;
  if (request) {
    try {
      requestOut = await requestResponse(request);
    } catch (err) {
      // the request IS saved; answer with its main fields if the details could not be loaded
      console.error('Bachelor request saved, but its details could not be loaded:', err.message);
      requestOut = {
        _id: request._id,
        reason: request.reason,
        decision: request.decision,
        requestedHours: request.requestedHours,
        totalCost: request.totalCost,
      };
    }
  }
  res.json({ bachelorProject: { included: true, season }, request: requestOut });
};

// DELETE /api/extra-hours/students/:studentId/bachelor   (Advisor / Coordinator)
// Takes the project off the draft. Refused while its courses are requested or approved:
// a pending request is withdrawn first (Req 96); approved ones use the refund/cancel flow.
export const removeBachelorProject = async (req, res) => {
  const student = req.targetStudent;
  const term = await getCurrentTerm();
  const schedule = await loadBachelorDraft(student, term);
  if (!isEditableSchedule(schedule)) {
    throw new AppError(`The schedule is "${schedule.status}", so it can no longer be changed`, 409);
  }
  if (!schedule.bachelorProject?.included) throw new AppError('The bachelor project is not in this schedule', 404);

  const active = await activeBachelorRequests(student, term);
  if (active.some((r) => r.decision === 'Pending')) {
    throw new AppError('Withdraw the pending bachelor-project extra-hours request first', 409);
  }
  if (active.length) {
    throw new AppError('The bachelor-project courses were already approved, so the project cannot be removed', 409);
  }

  schedule.bachelorProject = { included: false, season: null };
  await schedule.save();
  res.json({ bachelorProject: { included: false, season: null } });
};

// PATCH /api/extra-hours/:requestId/withdraw
// Req 96: only while Pending, and only by the Advisor who requested it. An approved,
// rejected, paid or deferred request uses the cancellation or refund flow instead.
export const withdrawRequest = async (req, res) => {
  const request = await ExtraHoursRequest.findById(req.params.requestId).catch(() => null);
  if (!request) throw new AppError('Extra-hours request not found', 404);
  if (String(request.advisor) !== String(req.user._id)) {
    throw new AppError('Only the Advisor who made this request can withdraw it', 403);
  }
  if (request.decision !== 'Pending') {
    throw new AppError(`A request that is ${request.decision.toLowerCase()} cannot be withdrawn`, 409);
  }

  request.decision = 'Withdrawn';
  request.withdrawnAt = new Date();
  request.history.push({ status: 'Withdrawn', note: 'Withdrawn by the Advisor', by: req.user._id });
  await request.save();

  const student = await User.findById(request.student);
  if (student) await syncWorkflow(student);

  res.json(await requestResponse(request));
};

// ---------- Req 84-86: the Coordinator's list ----------

const pickFrom = (value, allowed, name) => {
  if (value === undefined || value === '') return null;
  if (!allowed.includes(value)) throw new AppError(`Unknown ${name}: ${value}`, 400);
  return value;
};

// GET /api/extra-hours
//   ?search=55-2       part of the student ID (Req 85)
//   &advisor=<id>      the requesting Advisor (Req 86)
//   &decision=Pending  Pending / Approved / Rejected / Withdrawn
//   &settlementOption=Pay now | Next installment
//   &settlementStatus=Awaiting Payment Choice | Paid | ...
// Every filter can be combined. Newest first.
export const listRequests = async (req, res) => {
  const filter = {};

  const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
  if (search) {
    const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const students = await User.find({ role: ROLES.STUDENT, studentId: { $regex: escaped, $options: 'i' } }).select(
      '_id'
    );
    filter.student = { $in: students.map((s) => s._id) };
  }

  if (req.query.advisor) {
    if (!mongoose.isValidObjectId(req.query.advisor)) throw new AppError('Invalid advisor id', 400);
    filter.advisor = req.query.advisor;
  }
  const decision = pickFrom(req.query.decision, EXTRA_HOURS_DECISIONS, 'decision');
  const option = pickFrom(req.query.settlementOption, Object.values(SETTLEMENT_OPTIONS), 'settlement option');
  const status = pickFrom(req.query.settlementStatus, SETTLEMENT_STATUSES, 'settlement status');
  if (decision) filter.decision = decision;
  if (option) filter.settlementOption = option;
  if (status) filter.settlementStatus = status;

  const requests = await ExtraHoursRequest.find(filter).sort({ createdAt: -1 });
  res.json({ items: await Promise.all(requests.map(requestResponse)) });
};

// GET /api/extra-hours/filters — the choices for the filter drop-downs
export const getListFilters = async (req, res) => {
  const advisorIds = await ExtraHoursRequest.distinct('advisor');
  const advisors = await User.find({ _id: { $in: advisorIds } })
    .select('fullName')
    .sort({ fullName: 1 });
  res.json({
    advisors: advisors.map((a) => ({ _id: a._id, fullName: a.fullName })),
    decisions: EXTRA_HOURS_DECISIONS,
    settlementOptions: Object.values(SETTLEMENT_OPTIONS),
    settlementStatuses: SETTLEMENT_STATUSES,
  });
};

// ---------- Req 87: the Coordinator's decision ----------

// Approval confirms the rules and the cost again, with the student's record as it is now:
// probation, the hour limits, and that every course is still requestable at the same price.
// Bachelor-project requests (Req 60) skip the hour cap, but the student must still be
// eligible, the project must still be in the schedule and the courses still allowed.
async function recheckRequest(request, student, term) {
  const isBachelor = request.reason === BACHELOR_REASON;
  const limits = await eligibility(student, term); // this request is not approved yet, so not counted
  if (limits.probation) return 'The student is now on probation and cannot receive extra hours';
  if (!isBachelor && request.requestedHours > limits.maxRequestable) {
    return `Only ${limits.maxRequestable} more hours are allowed now, but ${request.requestedHours} were requested`;
  }
  const schedule = await Schedule.findOne({ student: student._id, term: term._id, kind: 'advising' })
    .select('courses bachelorProject')
    .populate('courses.course', 'code name courseType');
  if (!schedule) return 'The student no longer has an advising draft';
  if (isBachelor) {
    if (!(await bachelorEligibility(student)).eligible) return 'The student is no longer eligible for the bachelor project';
    if (!schedule.bachelorProject?.included) return 'The bachelor project is no longer in the schedule';
  }
  const options = isBachelor
    ? (await bachelorCourses(student, term, schedule, { includeMandatory: true })).all
    : await requestableCourses(student, term, schedule);
  const available = new Map(options.map((c) => [String(c.courseId), c]));
  for (const item of request.courses) {
    const now = available.get(String(item.course));
    if (!now) return 'One of the requested courses can no longer be requested for this student';
    if (now.pricePerHour !== item.pricePerHour) return 'The price of one of the courses has changed';
  }
  return null;
}

// PATCH /api/extra-hours/:requestId/decision      body { decision: 'Approved' | 'Rejected', note }
// Approval makes the request wait for the student's payment choice (Req 90). It does
// NOT add the hours or the courses to the schedule yet; payment or deferral does (Req 91, 92).
export const decideRequest = async (req, res) => {
  const { decision } = req.body;
  const note = typeof req.body.note === 'string' ? req.body.note.trim() : '';
  if (!['Approved', 'Rejected'].includes(decision)) throw new AppError('Decision must be Approved or Rejected', 400);
  // Req 87: "approve or reject ... and provide a response note", so both need one
  if (!note) throw new AppError('Give a response note for the Advisor and the student', 400);
  if (note.length > 1000) throw new AppError('The response note is too long (1000 characters at most)', 400);

  const request = mongoose.isValidObjectId(req.params.requestId)
    ? await ExtraHoursRequest.findById(req.params.requestId)
    : null;
  if (!request) throw new AppError('Extra-hours request not found', 404);
  if (request.decision !== 'Pending') {
    throw new AppError(`This request is already ${request.decision.toLowerCase()}`, 409);
  }

  const student = await User.findById(request.student);
  const term = await Term.findById(request.term);
  if (!student || !term) throw new AppError('The student or term of this request no longer exists', 409);

  if (decision === 'Approved') {
    const problem = await recheckRequest(request, student, term);
    if (problem) throw new AppError(`Cannot approve: ${problem}. Reject it so the Advisor can send a new one.`, 409);
  }

  request.decision = decision;
  request.responseNote = note;
  request.decidedBy = req.user._id;
  request.decidedAt = new Date();
  request.history.push({ status: decision, note, by: req.user._id });
  if (decision === 'Approved') {
    request.settlementStatus = 'Awaiting Payment Choice';
    request.history.push({ status: 'Awaiting Payment Choice', note: '', by: req.user._id });
  }
  await request.save();

  await syncWorkflow(student);

  // Tell the requesting Advisor and the student
  const outcome = decision === 'Approved' ? 'approved' : 'rejected';
  await notify(request.advisor, {
    title: `Extra hours ${outcome}`,
    message: `The ${request.requestedHours}-hour request for ${student.fullName} (${student.studentId}) was ${outcome}.${
      note ? ` Note: ${note}` : ''
    }`,
    type: NOTIFICATION_TYPES.EXTRA_HOURS,
    link: `/advising/students/${student._id}`,
  });
  await notify(student._id, {
    title: `Extra hours ${outcome}`,
    message:
      decision === 'Approved'
        ? `${request.requestedHours} extra hours (${request.totalCost.toLocaleString()} EGP) were approved. Choose to pay now or add the amount to your next installment.`
        : `Your extra-hours request was rejected.${note ? ` Note: ${note}` : ''}`,
    type: NOTIFICATION_TYPES.EXTRA_HOURS,
    link: '/my-extra-hours',
  });

  res.json(await requestResponse(request));
};

// ---------- Req 88, 90-93: the advising student settles an approved request ----------

// Statuses in which the student may still settle (Req 90): no choice yet, or a gateway
// payment that failed or was cancelled (Req 93). A reversed request (Req 102) is over.
const SETTLEABLE = ['Awaiting Payment Choice', 'Failed', 'Cancelled'];

const newReference = (prefix) => `${prefix}-${crypto.randomBytes(5).toString('hex').toUpperCase()}`;

// The installment after this term: Winter -> Spring of the same year, Spring/Summer -> next Winter
function nextInstallment(term) {
  const [start, end] = term.academicYear.split('/').map(Number);
  return term.season === 'Winter'
    ? `Spring ${start}/${end} — installment 1`
    : `Winter ${start + 1}/${end + 1} — installment 1`;
}

// Only advising students, and only their own requests
function assertAdvisingStudent(user) {
  if (user.role !== ROLES.STUDENT || user.studentType !== 'advising') {
    throw new AppError('Only advising students can do this', 403);
  }
}

async function loadOwnRequest(req) {
  assertAdvisingStudent(req.user);
  const request = mongoose.isValidObjectId(req.params.requestId)
    ? await ExtraHoursRequest.findOne({ _id: req.params.requestId, student: req.user._id })
    : null;
  if (!request) throw new AppError('Extra-hours request not found', 404);
  return request;
}

async function assertSettleable(request) {
  if (request.decision !== 'Approved') {
    throw new AppError('Only a Coordinator-approved request can be paid or deferred', 409);
  }
  if (request.hoursApplied || !SETTLEABLE.includes(request.settlementStatus) || (await isReversed(request))) {
    throw new AppError(`This request is already ${String(request.settlementStatus).toLowerCase()}`, 409);
  }
  if (request.settlementLock === 'gateway') {
    throw new AppError('A gateway checkout for this request is still open. Finish or cancel it first.', 409);
  }
}

// A wallet or deferral claim lasts milliseconds; one older than this was left by a crash
const LOCK_STALE_MS = 2 * 60 * 1000;

// Claims the request for one settlement in a SINGLE atomic update, before any money moves.
// Only one caller can win: the update matches only while the request is still unsettled and
// unclaimed, so a second click, or wallet + defer at the same moment, gets a 409 instead of
// charging twice. Returns the claimed request; call releaseClaim() if the settlement fails.
async function claimForSettlement(req, kind) {
  const request = await loadOwnRequest(req);
  await assertSettleable(request); // clear messages for the usual cases, and the Req 102 reversal check
  const now = new Date();
  const claimed = await ExtraHoursRequest.findOneAndUpdate(
    {
      _id: request._id,
      student: req.user._id,
      decision: 'Approved',
      hoursApplied: false,
      settlementStatus: { $in: SETTLEABLE },
      $or: [
        { settlementLock: null }, // also matches requests saved before this field existed
        { settlementLock: { $in: ['wallet', 'defer'] }, settlementLockedAt: { $lt: new Date(now - LOCK_STALE_MS) } },
      ],
    },
    { $set: { settlementLock: kind, settlementLockedAt: now } },
    { new: true }
  );
  if (!claimed) throw new AppError('Another payment for this request is already in progress. Refresh the page.', 409);
  return claimed;
}

// Gives the request back when a claimed settlement did not go through
async function releaseClaim(request, kind) {
  await ExtraHoursRequest.updateOne(
    { _id: request._id, settlementLock: kind },
    { $set: { settlementLock: null, settlementLockedAt: null } }
  );
}

// Req 117: the student is told about every settlement of their extra hours, not only the advisor
async function notifyStudentSettlement(studentId, request, payment) {
  const amount = `${payment.amount.toLocaleString()} EGP`;
  const hours = `${request.requestedHours} extra hour${request.requestedHours === 1 ? '' : 's'}`;
  const text = {
    Paid: ['Extra hours paid', `Your payment of ${amount} (${payment.transactionReference}) went through. The ${hours} are now in your schedule.`],
    Failed: ['Extra-hours payment failed', `Your payment of ${amount} did not go through. You can try again or add it to your next installment.`],
    Cancelled: ['Extra-hours payment cancelled', `The checkout for ${amount} was cancelled. You can try again or add it to your next installment.`],
    Outstanding: ['Extra hours added to your next installment', `${amount} will be charged with ${payment.installment} (${payment.deferredChargeReference}). The ${hours} are now in your schedule.`],
  }[payment.status];
  if (!text) return;
  await notify(studentId, { title: text[0], message: text[1], type: NOTIFICATION_TYPES.PAYMENT, link: '/my-extra-hours' });
}

// After payment or deferral: the hours count (Req 73 reads hoursApplied) and the courses
// go into the student's advising schedule as extra courses.
async function applyHours(request, student) {
  request.hoursApplied = true;
  const schedule = await Schedule.findOne({ student: request.student, term: request.term, kind: 'advising' });
  if (schedule) {
    const inSchedule = new Set(schedule.courses.map((c) => String(c.course)));
    const offerings = await Offering.find({
      term: request.term,
      isPublished: true,
      course: { $in: request.courses.map((c) => c.course) },
    }).select('course');
    const offeringOf = new Map(offerings.map((o) => [String(o.course), o._id]));
    for (const c of request.courses) {
      const id = String(c.course);
      if (inSchedule.has(id) || !offeringOf.has(id)) continue;
      // isExtra marks it as paid-for extra hours; the mandatory-course step (Req 63) leaves it alone
      schedule.courses.push({ course: c.course, offering: offeringOf.get(id), isMandatory: false, isExtra: true });
    }
    await schedule.save();
  }
  await notify(request.advisor, {
    title: 'Extra hours settled',
    message: `${student.fullName} (${student.studentId}) settled the ${request.requestedHours}-hour request (${request.settlementStatus}). The courses are in the schedule.`,
    type: NOTIFICATION_TYPES.EXTRA_HOURS,
    link: `/advising/students/${student._id}`,
  });
}


// What the student's page shows for one payment record
const paymentResponse = (p) => ({
  _id: p._id,
  request: p.request,
  amount: p.amount,
  settlementOption: p.settlementOption,
  method: p.method,
  status: p.status,
  transactionReference: p.transactionReference,
  deferredChargeReference: p.deferredChargeReference,
  installment: p.installment,
  paidAt: p.paidAt,
  failedAt: p.failedAt,
  cancelledAt: p.cancelledAt,
  createdAt: p.createdAt,
});

// GET /api/extra-hours/me
// Req 88: the student's requests the Coordinator has decided on or that are waiting, each
// with its payments, plus the wallet balance (Req 91 needs it to choose).
export const getMyExtraHours = async (req, res) => {
  assertAdvisingStudent(req.user);
  const requests = await ExtraHoursRequest.find({ student: req.user._id, decision: { $ne: 'Withdrawn' } }).sort({
    createdAt: -1,
  });
  const payments = await Payment.find({ student: req.user._id }).sort({ createdAt: -1 });
  const byRequest = new Map();
  for (const p of payments) {
    const key = String(p.request);
    if (!byRequest.has(key)) byRequest.set(key, []);
    byRequest.get(key).push(paymentResponse(p));
  }

  const items = [];
  for (const r of requests) {
    const view = await requestResponse(r);
    const reqPayments = byRequest.get(String(r._id)) ?? [];
    items.push({
      ...view,
      payments: reqPayments,
      canSettle:
        r.decision === 'Approved' &&
        !r.hoursApplied &&
        SETTLEABLE.includes(r.settlementStatus) &&
        !r.settlementLock &&
        !reqPayments.some((p) => p.status === 'Pending') &&
        !(await isReversed(r)),
      openCheckout: reqPayments.find((p) => p.status === 'Pending')?._id ?? null,
    });
  }

  res.json({ walletBalance: req.user.walletBalance ?? 0, items });
};

// POST /api/extra-hours/me/:requestId/wallet
// Req 91: pay now from the wallet. Needs the whole amount (no split payments).
export const payWithWallet = async (req, res) => {
  // 1. Claim the request (only one settlement can win), 2. then take the money
  const request = await claimForSettlement(req, 'wallet');

  // Take the money only if the balance is enough, in one step
  const student = await User.findOneAndUpdate(
    { _id: req.user._id, walletBalance: { $gte: request.totalCost } },
    { $inc: { walletBalance: -request.totalCost } },
    { new: true }
  );
  if (!student) {
    await releaseClaim(request, 'wallet');
    throw new AppError(
      `Your wallet balance (${(req.user.walletBalance ?? 0).toLocaleString()} EGP) is less than ${request.totalCost.toLocaleString()} EGP`,
      400
    );
  }

  const payment = await Payment.create({
    student: student._id,
    request: request._id,
    amount: request.totalCost,
    settlementOption: SETTLEMENT_OPTIONS.PAY_NOW,
    method: 'wallet',
    status: 'Paid',
    transactionReference: newReference('WAL'),
    paidAt: new Date(),
  });
  await WalletTransaction.create({
    student: student._id,
    type: 'debit',
    amount: request.totalCost,
    description: `Extra-hours payment (${request.requestedHours} hours)`,
    relatedModel: 'Payment',
    relatedId: payment._id,
    balanceAfter: student.walletBalance,
  });

  request.settlementOption = SETTLEMENT_OPTIONS.PAY_NOW;
  request.settlementStatus = 'Paid';
  request.settlementLock = null; // settled for good: hoursApplied now keeps every other claim out
  request.settlementLockedAt = null;
  request.history.push({ status: 'Paid', note: `Wallet ${payment.transactionReference}`, by: student._id });
  await applyHours(request, student);
  await request.save();
  await syncWorkflow(student, 'Draft');
  await notifyStudentSettlement(student._id, request, payment);

  res.json({ request: await requestResponse(request), payment: paymentResponse(payment) });
};

// POST /api/extra-hours/me/:requestId/gateway
// Req 91, 93: start a checkout on the sandbox gateway (a retry is just a new checkout).
// Returns the Payment; the client opens the sandbox checkout page for it.
export const startGatewayPayment = async (req, res) => {
  // The claim stays on the request while the checkout is open (released by its result)
  const request = await claimForSettlement(req, 'gateway');

  let payment;
  try {
    payment = await Payment.create({
      student: req.user._id,
      request: request._id,
      amount: request.totalCost,
      settlementOption: SETTLEMENT_OPTIONS.PAY_NOW,
      method: 'gateway',
      status: 'Pending',
      transactionReference: newReference('SBX'), // the gateway's own reference; no card data is ever stored
    });
  } catch (err) {
    await releaseClaim(request, 'gateway');
    throw err;
  }
  request.settlementOption = SETTLEMENT_OPTIONS.PAY_NOW;
  await request.save();

  res.status(201).json({ payment: paymentResponse(payment) });
};

// GET /api/extra-hours/me/payments/:paymentId — the checkout page loads its payment
export const getMyPayment = async (req, res) => {
  assertAdvisingStudent(req.user);
  const payment = mongoose.isValidObjectId(req.params.paymentId)
    ? await Payment.findOne({ _id: req.params.paymentId, student: req.user._id })
    : null;
  if (!payment) throw new AppError('Payment not found', 404);
  res.json({ payment: paymentResponse(payment) });
};

// ---------- Req 97: payment and deferred-charge history ----------
// GET /api/extra-hours/me/payments
// Every payment attempt and deferred charge, newest first, with its settlement option and status
export const listMyPayments = async (req, res) => {
  assertAdvisingStudent(req.user);
  const payments = await Payment.find({ student: req.user._id })
    .sort({ createdAt: -1 })
    .populate({
      path: 'request',
      select: 'requestedHours courses term',
      populate: [
        { path: 'courses.course', select: 'code' },
        { path: 'term', select: 'season academicYear' },
      ],
    });
  res.json({
    items: payments.map((p) => ({
      ...paymentResponse(p),
      request: p.request
        ? {
            _id: p.request._id,
            requestedHours: p.request.requestedHours,
            term: p.request.term ? termName(p.request.term) : null,
            courses: p.request.courses.map((c) => c.course?.code).filter(Boolean),
          }
        : null,
      refundedAt: p.refundedAt,
      // Req 94: which document this record has
      document: p.status === 'Paid' || p.status === 'Refunded' ? 'receipt' : p.status === 'Outstanding' ? 'deferral' : null,
    })),
  });
};

// ---------- Req 94: receipt or deferred-payment confirmation ----------
// GET /api/extra-hours/me/payments/:paymentId/document
// A paid (or later refunded) payment has a RECEIPT with its method and transaction reference.
// An outstanding deferred charge has a DEFERRED-PAYMENT CONFIRMATION with the installment,
// the amount due and the confirmation date; it is never called a paid receipt.
export const getPaymentDocument = async (req, res) => {
  assertAdvisingStudent(req.user);
  const payment = mongoose.isValidObjectId(req.params.paymentId)
    ? await Payment.findOne({ _id: req.params.paymentId, student: req.user._id })
    : null;
  if (!payment) throw new AppError('Payment not found', 404);

  let kind = null;
  if (payment.status === 'Paid' || payment.status === 'Refunded') kind = 'receipt';
  else if (payment.status === 'Outstanding') kind = 'deferral';
  if (!kind) throw new AppError(`A ${payment.status.toLowerCase()} payment has no receipt or confirmation`, 409);

  const request = await ExtraHoursRequest.findById(payment.request);
  const view = request ? await requestResponse(request) : null;

  res.json({
    kind,
    title: kind === 'receipt' ? 'Payment receipt' : 'Deferred-payment confirmation',
    student: { fullName: req.user.fullName, studentId: req.user.studentId, email: req.user.email },
    term: view?.term ?? null,
    courses: view?.courses ?? [],
    requestedHours: view?.requestedHours ?? null,
    amount: payment.amount,
    status: payment.status,
    // receipt only
    method: kind === 'receipt' ? payment.method : null,
    transactionReference: kind === 'receipt' ? payment.transactionReference : null,
    paidAt: kind === 'receipt' ? payment.paidAt : null,
    refundedAt: payment.refundedAt,
    // confirmation only
    installment: kind === 'deferral' ? payment.installment : null,
    deferredChargeReference: kind === 'deferral' ? payment.deferredChargeReference : null,
    amountDue: kind === 'deferral' ? payment.amount : null,
    confirmedAt: kind === 'deferral' ? payment.createdAt : null,
  });
};

// POST /api/extra-hours/me/payments/:paymentId/result      body { outcome: 'success' | 'failed' | 'cancelled' }
// The sandbox gateway's answer. A real gateway would call the server itself; this sandbox
// lets the checkout page choose the outcome so every path can be tried.
export const finishGatewayPayment = async (req, res) => {
  assertAdvisingStudent(req.user);
  const outcome = req.body.outcome;
  if (!['success', 'failed', 'cancelled'].includes(outcome)) {
    throw new AppError('Outcome must be success, failed or cancelled', 400);
  }

  // Only a Pending checkout can finish, once
  const status = { success: 'Paid', failed: 'Failed', cancelled: 'Cancelled' }[outcome];
  const time = { success: 'paidAt', failed: 'failedAt', cancelled: 'cancelledAt' }[outcome];
  const payment = mongoose.isValidObjectId(req.params.paymentId)
    ? await Payment.findOneAndUpdate(
        { _id: req.params.paymentId, student: req.user._id, method: 'gateway', status: 'Pending' },
        { $set: { status, [time]: new Date() } },
        { new: true }
      )
    : null;
  if (!payment) throw new AppError('This checkout is not open any more', 409);

  const request = await ExtraHoursRequest.findById(payment.request);
  request.settlementStatus = status;
  // The checkout is over: release the claim (after a failure or cancel the student may retry, Req 93)
  request.settlementLock = null;
  request.settlementLockedAt = null;
  request.history.push({ status, note: `Gateway ${payment.transactionReference}`, by: req.user._id });
  if (status === 'Paid') await applyHours(request, req.user);
  await request.save();
  if (status === 'Paid') await syncWorkflow(req.user, 'Draft');
  await notifyStudentSettlement(req.user._id, request, payment);

  res.json({ request: await requestResponse(request), payment: paymentResponse(payment) });
};

// POST /api/extra-hours/me/:requestId/defer
// Req 92: add the amount to the next university installment. Creates an outstanding
// deferred charge and activates the hours and courses at once. Nothing is charged now.
export const deferToInstallment = async (req, res) => {
  // Claimed first, so a wallet payment at the same moment cannot also go through
  const request = await claimForSettlement(req, 'defer');
  const term = await Term.findById(request.term);

  let payment;
  try {
    payment = await Payment.create({
      student: req.user._id,
      request: request._id,
      amount: request.totalCost,
      settlementOption: SETTLEMENT_OPTIONS.DEFER,
      method: null,
      status: 'Outstanding',
      deferredChargeReference: newReference('DEF'),
      installment: term ? nextInstallment(term) : 'Next installment',
    });
  } catch (err) {
    await releaseClaim(request, 'defer');
    throw err;
  }

  request.settlementOption = SETTLEMENT_OPTIONS.DEFER;
  request.settlementStatus = 'Deferred to Next Installment';
  request.settlementLock = null; // settled for good: hoursApplied now keeps every other claim out
  request.settlementLockedAt = null;
  request.history.push({
    status: 'Deferred to Next Installment',
    note: `${payment.installment} (${payment.deferredChargeReference})`,
    by: req.user._id,
  });
  await applyHours(request, req.user);
  await request.save();
  await syncWorkflow(req.user, 'Deferred to Next Installment');
  await notifyStudentSettlement(req.user._id, request, payment);

  res.json({ request: await requestResponse(request), payment: paymentResponse(payment) });
};