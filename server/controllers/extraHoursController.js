// extraHoursController.js — logic for /api/extra-hours
// Owner: Member 3 — Extra hours & payments
//
// Req 59  an advising student's advising reason, credit-hour allowance, schedule status
//         and bachelor-project eligibility (Advisor / Coordinator / Administrator)
// Req 83  an Advisor requests extra credit hours for an advising student: chooses the
//         courses, the system works out the hours, the itemized cost and the eligibility checks
// Req 96  the requesting Advisor withdraws a request before the Coordinator decides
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
import AcademicRecord from '../models/AcademicRecord.js';
import ExtraHoursRequest from '../models/ExtraHoursRequest.js';
import { AppError } from '../middleware/errorHandler.js';
import { notifyMany } from '../utils/notify.js';
import { setWorkflowStatus } from '../utils/workflow.js';
import { allowedHours, bachelorEligibility } from '../utils/creditHours.js';
import {
  ROLES,
  NOTIFICATION_TYPES,
  MAX_TOTAL_CREDIT_HOURS,
  EXTRA_HOURS_ABOVE_STANDARD,
  EXTRA_HOUR_PRICE,
  GRADUATING_WITHIN_YEAR_FROM_SEMESTER,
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

// Extra hours already promised to the student this term: approved requests that were
// not cancelled or refunded, paid or not. A new request must fit on top of these.
async function reservedExtraHours(student, term) {
  const requests = await ExtraHoursRequest.find({
    student: student._id,
    term: term._id,
    decision: 'Approved',
    settlementStatus: { $nin: ['Cancelled', 'Refunded'] },
  }).select('requestedHours');
  return requests.reduce((t, r) => t + r.requestedHours, 0);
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

const graduatingWithinYear = (student) => student.currentSemester >= GRADUATING_WITHIN_YEAR_FROM_SEMESTER;

// The limits for a new request this term
async function eligibility(student, term) {
  const base = allowedHours(student); // standard, allowed, probation
  const reserved = await reservedExtraHours(student, term);
  const withinYear = graduatingWithinYear(student);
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
async function requestableCourses(student, term, schedule) {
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
    { path: 'courses.course', select: 'code name' },
    { path: 'advisor', select: 'fullName email' },
    { path: 'decidedBy', select: 'fullName' },
    { path: 'term', select: 'season academicYear' },
  ]);
  return {
    _id: request._id,
    student: request.student,
    term: request.term ? termName(request.term) : null,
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
    history: request.history,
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
    },
    history: [{ status: 'Pending', note: 'Requested by the Advisor', by: req.user._id }],
  });

  await setWorkflowStatus(student, 'Pending Approval', 'Coordinator must approve extra hours');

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

  // The schedule is back to being built, unless something else has moved it on since
  const student = await User.findById(request.student);
  if (student?.workflowStatus === 'Pending Approval') await setWorkflowStatus(student, 'Draft');

  res.json(await requestResponse(request));
};
