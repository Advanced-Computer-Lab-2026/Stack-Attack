// graduationController.js — graduation plans and exit exams (Req 103-109, 115)
// Owner: Member 5 — Graduation plans & exit exams
//
// Short version of how it works:
//  - An Advisor builds a graduation plan for an ADVISING student: every remaining
//    course is placed in one of the next Winter / Spring / Summer terms.
//  - A plan starts as a private Draft. "Submit" makes it read-only for the Coordinator.
//  - If exactly one failed course cannot be placed, the Advisor asks for an exit exam.
//    The Coordinator approves or rejects it; an approved one lets the plan leave
//    that single course out.

import mongoose from 'mongoose';
import AcademicRecord from '../models/AcademicRecord.js';
import Course from '../models/Course.js';
import Term from '../models/Term.js';
import User from '../models/User.js';
import ExtraHoursRequest from '../models/ExtraHoursRequest.js';
import GraduationPlan from '../models/GraduationPlan.js';
import ExitExamRequest from '../models/ExitExamRequest.js';
import notify, { notifyMany } from '../utils/notify.js';
import { AppError } from '../middleware/errorHandler.js';
import {
  ROLES,
  STUDENT_TYPES,
  TERM_SEASONS,
  NOTIFICATION_TYPES,
  EXIT_EXAM_STATUSES,
  standardAllowance,
  PROBATION_HOUR_REDUCTION,
} from '../utils/constants.js';

// A plan may only use the next 3 terms (the next Winter, Spring and Summer),
// because the student must be able to graduate within one year (Req 103, 113)
const PLANNING_HORIZON = 3;

// ---------- helpers ----------

export async function getCurrentTerm() {
  const term = await Term.findOne({ isCurrent: true });
  if (!term) throw new AppError('No active academic term found', 404);
  return term;
}

function checkId(id, name = 'id') {
  if (!mongoose.isValidObjectId(id)) throw new AppError(`Invalid ${name}`, 400);
}

const termKey = (t) => `${t.season} ${t.academicYear}`;

// The terms AFTER the current one, in order.
// Winter 2026/2027 -> Spring 2026/2027 -> Summer 2026/2027 -> Winter 2027/2028 -> ...
export function nextTerms(currentTerm, count = PLANNING_HORIZON) {
  const list = [];
  let seasonIndex = TERM_SEASONS.indexOf(currentTerm.season);
  let [startYear, endYear] = currentTerm.academicYear.split('/').map(Number);
  for (let i = 0; i < count; i += 1) {
    seasonIndex += 1;
    if (seasonIndex === TERM_SEASONS.length) {
      seasonIndex = 0; // after Summer a new academic year starts with Winter
      startYear += 1;
      endYear += 1;
    }
    list.push({ season: TERM_SEASONS[seasonIndex], academicYear: `${startYear}/${endYear}` });
  }
  return list;
}

const isProbation = (student) => Boolean(student.academicStanding?.toLowerCase().includes('probation'));

// The semester the student will be in during a future term.
// Winter and Spring each move the student up one semester; Summer does not,
// so a Summer term uses the semester of the Spring before it.
// Example: semester 9 in Winter 2026/2027 -> Spring 10, Summer 10, Winter 11.
function semesterInTerm(student, currentTerm, term) {
  let semester = student.currentSemester;
  for (const t of nextTerms(currentTerm)) {
    if (t.season !== 'Summer') semester += 1;
    if (t.season === term.season && t.academicYear === term.academicYear) break;
  }
  return Math.min(semester, 10); // the system only knows semesters 1-10
}

// Credit-hour limit of ONE planned term:
//  - the standard allowance for the semester the student will be in then
//    (25% less on probation, same rule as advising)
//  - plus extra hours that were approved AND applied for exactly that term
async function termLimit(student, currentTerm, term) {
  const standard = standardAllowance(semesterInTerm(student, currentTerm, term));
  const base = isProbation(student)
    ? Math.min(standard, Math.ceil(standard * (1 - PROBATION_HOUR_REDUCTION)))
    : standard;

  const requests = await ExtraHoursRequest.find({
    student: student._id,
    decision: 'Approved',
    hoursApplied: true,
  }).populate('term', 'season academicYear');

  const extra = requests
    .filter((r) => r.term && r.term.season === term.season && r.term.academicYear === term.academicYear)
    .reduce((sum, r) => sum + (r.requestedHours || 0), 0);

  return base + extra;
}

// Everything we need to know about what the student still has to take
export async function loadPlanningData(student) {
  const term = await getCurrentTerm();
  const records = await AcademicRecord.find({ student: student._id }).select('course status');
  const idsWith = (...statuses) =>
    new Set(records.filter((r) => statuses.includes(r.status)).map((r) => String(r.course)));

  const passed = idsWith('passed');
  const current = idsWith('current'); // being taken right now, so not "remaining"
  const failedBefore = idsWith('failed', 'unattended');

  // Remaining = curriculum courses of the major (electives are optional) with no passed/current record
  const curriculum = await Course.find({ majors: student.major, courseType: { $ne: 'elective' } }).sort({
    recommendedSemester: 1,
    code: 1,
  });
  const remaining = curriculum.filter((c) => !passed.has(String(c._id)) && !current.has(String(c._id)));

  // codes that already count as done for prerequisite checks (passed or in progress)
  const doneCourses = await Course.find({ _id: { $in: [...passed, ...current] } }).select('code');

  return {
    term,
    upcoming: nextTerms(term),
    remaining,
    doneCodes: new Set(doneCourses.map((c) => c.code)),
    failedRemaining: remaining.filter((c) => failedBefore.has(String(c._id))),
  };
}

// Checks a plan and returns { issues, terms, exitExam }.
//  complete = false  -> only structure is checked (used for private drafts, Req 106)
//  complete = true   -> all the rules of Req 103 and 107 are checked too
// Exported so the Coordinator's acceptance (Req 113) re-checks the same rules.
export async function buildPlan(student, termsInput, { complete }) {
  if (!Array.isArray(termsInput)) throw new AppError('terms must be a list', 400);

  const data = await loadPlanningData(student);
  const issues = [];
  const remainingById = new Map(data.remaining.map((c) => [String(c._id), c]));
  const upcomingKeys = data.upcoming.map(termKey);

  // an APPROVED exit exam lets us leave its (single failed) course out
  const exitExam = await ExitExamRequest.findOne({ student: student._id, status: 'Approved' });
  const exitCourseId = exitExam ? String(exitExam.course) : null;

  // ----- structure: valid terms, valid remaining courses, no duplicates -----
  const seenTerms = new Set();
  const seenCourses = new Set();
  const planned = [];
  for (const t of termsInput) {
    if (!t || !t.season || !t.academicYear) {
      issues.push('Every term needs a season and an academicYear');
      continue;
    }
    const key = termKey(t);
    const index = upcomingKeys.indexOf(key);
    if (index === -1) {
      issues.push(`${key} is not one of the next ${PLANNING_HORIZON} terms`);
      continue;
    }
    if (seenTerms.has(key)) {
      issues.push(`${key} appears more than once`);
      continue;
    }
    seenTerms.add(key);
    if (!Array.isArray(t.courses)) {
      issues.push(`${key}: courses must be a list`);
      continue;
    }

    const courses = [];
    for (const rawId of t.courses) {
      if (!mongoose.isValidObjectId(rawId)) {
        issues.push(`${key}: invalid course id`);
        continue;
      }
      const course = remainingById.get(String(rawId));
      if (!course) {
        issues.push(`${key}: a course is not one of this student's remaining courses`);
        continue;
      }
      if (seenCourses.has(String(rawId))) {
        issues.push(`${course.code} is assigned more than once`);
        continue;
      }
      seenCourses.add(String(rawId));
      courses.push(course);
    }
    planned.push({ season: t.season, academicYear: t.academicYear, index, courses });
  }
  planned.sort((a, b) => a.index - b.index); // earliest term first

  // ----- full rules (Req 103 / 107) -----
  if (complete) {
    // 1. every remaining course is placed (except the single exit-exam course)
    for (const c of data.remaining) {
      const id = String(c._id);
      if (!seenCourses.has(id) && id !== exitCourseId) issues.push(`${c.code} is not assigned to any term`);
    }

    // 2. season, prerequisite order and hour limit of every term
    const done = new Set(data.doneCodes);
    if (exitCourseId && remainingById.has(exitCourseId)) done.add(remainingById.get(exitCourseId).code);

    for (const t of planned) {
      const limit = await termLimit(student, data.term, t);
      let hours = 0;
      for (const c of t.courses) {
        hours += c.creditHours;
        if (!['Any', t.season].includes(c.offeringSeason)) {
          issues.push(`${c.code} is only offered in ${c.offeringSeason}, not in ${t.season}`);
        }
        const missing = c.prerequisites.filter((p) => !done.has(p));
        if (missing.length > 0) {
          issues.push(`${c.code} needs ${missing.join(', ')} passed or planned in an earlier term`);
        }
      }
      if (hours > limit) issues.push(`${termKey(t)}: ${hours} credit hours is over the limit of ${limit}`);
      // courses of THIS term only count as done for the LATER terms
      t.courses.forEach((c) => done.add(c.code));
    }
  }

  // the totals are always calculated here, never taken from the client
  const terms = planned.map((t) => ({
    season: t.season,
    academicYear: t.academicYear,
    courses: t.courses.map((c) => c._id),
    totalHours: t.courses.reduce((sum, c) => sum + c.creditHours, 0),
  }));

  return { issues, terms, exitExam };
}

// The plan of THIS advisor, or 404 (also hides other advisors' plans)
async function findMyPlan(planId, advisor) {
  checkId(planId, 'plan id');
  const plan = await GraduationPlan.findOne({ _id: planId, advisor: advisor._id });
  if (!plan) throw new AppError('Graduation plan not found', 404);
  return plan;
}

// ids of every active Coordinator (for notifications)
async function coordinatorIds() {
  const coordinators = await User.find({ role: ROLES.COORDINATOR, isActive: true }).select('_id');
  return coordinators.map((c) => c._id);
}

const invalid = (res, issues) => res.status(400).json({ message: 'The graduation plan is not valid', issues });

// ---------- planning info (helps the advisor build a plan) ----------

// @desc    Remaining courses, upcoming terms and hour limits for one advising student
// @route   GET /api/graduation/students/:studentId/planning-info   (advisor)
export const getPlanningInfo = async (req, res) => {
  const student = req.targetStudent;
  const data = await loadPlanningData(student);

  const upcomingTerms = [];
  for (const t of data.upcoming) {
    upcomingTerms.push({
      ...t,
      semester: semesterInTerm(student, data.term, t),
      creditHourLimit: await termLimit(student, data.term, t),
    });
  }
  const failedIds = new Set(data.failedRemaining.map((c) => String(c._id)));
  const exitExam = await ExitExamRequest.findOne({ student: student._id }).sort({ createdAt: -1 });
  const existingPlan = await GraduationPlan.findOne({ student: student._id }).select('status advisor');

  res.json({
    student: {
      _id: student._id,
      fullName: student.fullName,
      studentId: student.studentId,
      major: student.major,
      currentSemester: student.currentSemester,
      academicStanding: student.academicStanding,
    },
    upcomingTerms,
    remainingCourses: data.remaining.map((c) => ({
      courseId: c._id,
      code: c.code,
      name: c.name,
      creditHours: c.creditHours,
      offeringSeason: c.offeringSeason,
      prerequisites: c.prerequisites,
      recommendedSemester: c.recommendedSemester ?? null,
      previouslyFailed: failedIds.has(String(c._id)),
    })),
    remainingFailedCount: data.failedRemaining.length,
    exitExam: exitExam
      ? { _id: exitExam._id, status: exitExam.status, course: exitExam.course, responseNote: exitExam.responseNote }
      : null,
    existingPlan: existingPlan ? { _id: existingPlan._id, status: existingPlan.status } : null,
  });
};

// ---------- Req 103 + 106: create a plan (full, or an unfinished private draft) ----------

// @desc    Create a graduation plan. Send asDraft: true to save it unfinished (Req 106)
// @route   POST /api/graduation/students/:studentId/plans   body: { terms: [{ season, academicYear, courses: [courseId] }], asDraft }
export const createPlan = async (req, res) => {
  const student = req.targetStudent;
  const { terms, asDraft = false } = req.body;
  if (typeof asDraft !== 'boolean') throw new AppError('asDraft must be true or false', 400);

  // one plan per student (a rejected plan comes back as a Draft, so it can be edited instead)
  const existing = await GraduationPlan.findOne({ student: student._id });
  if (existing) throw new AppError('This student already has a graduation plan', 409);

  const result = await buildPlan(student, terms, { complete: !asDraft });
  if (result.issues.length > 0) return invalid(res, result.issues);

  // The plan is always saved as a Draft; "submit" is a separate step (Req 107)
  const plan = await GraduationPlan.create({
    student: student._id,
    advisor: req.user._id,
    status: 'Draft',
    terms: result.terms,
    exitExamRequest: result.exitExam ? result.exitExam._id : null,
  });

  res.status(201).json({
    message: asDraft ? 'Draft saved. Only you can see it' : 'Graduation plan created as a private draft',
    plan,
  });
};

// ---------- Req 104: update a draft ----------

// @desc    Update my own graduation plan while it is still a Draft
// @route   PATCH /api/graduation/plans/:id   body: { terms, asDraft }
export const updatePlan = async (req, res) => {
  const plan = await findMyPlan(req.params.id, req.user);
  if (plan.status !== 'Draft') {
    throw new AppError(`A ${plan.status.toLowerCase()} plan cannot be updated`, 409);
  }

  const { terms, asDraft = false } = req.body;
  if (typeof asDraft !== 'boolean') throw new AppError('asDraft must be true or false', 400);

  const student = await User.findById(plan.student);
  if (!student) throw new AppError('Student not found', 404);

  const result = await buildPlan(student, terms, { complete: !asDraft });
  if (result.issues.length > 0) return invalid(res, result.issues);

  plan.terms = result.terms;
  plan.exitExamRequest = result.exitExam ? result.exitExam._id : null;
  await plan.save();

  res.json({ message: 'Graduation plan updated', plan });
};

// ---------- Req 105: delete a draft ----------

// @desc    Delete my own graduation plan while it is still a Draft
// @route   DELETE /api/graduation/plans/:id
export const deletePlan = async (req, res) => {
  const plan = await findMyPlan(req.params.id, req.user);
  if (plan.status !== 'Draft') {
    throw new AppError(`A ${plan.status.toLowerCase()} plan cannot be deleted`, 409);
  }
  await plan.deleteOne();
  res.json({ message: 'Graduation plan deleted' });
};

// ---------- Req 107: submit ----------

// @desc    Submit a finished plan. It becomes read-only until the Coordinator decides
// @route   POST /api/graduation/plans/:id/submit
export const submitPlan = async (req, res) => {
  const plan = await findMyPlan(req.params.id, req.user);
  if (plan.status !== 'Draft') {
    throw new AppError(`A ${plan.status.toLowerCase()} plan cannot be submitted again`, 409);
  }

  const student = await User.findById(plan.student);
  if (!student) throw new AppError('Student not found', 404);

  // submit only if EVERYTHING is valid (every course placed, seasons, prerequisites, hours)
  const stored = plan.terms.map((t) => ({
    season: t.season,
    academicYear: t.academicYear,
    courses: t.courses,
  }));
  const result = await buildPlan(student, stored, { complete: true });
  if (result.issues.length > 0) return invalid(res, result.issues);

  // conditional update: only a plan that is STILL a Draft of this advisor can be submitted
  const submitted = await GraduationPlan.findOneAndUpdate(
    { _id: plan._id, advisor: req.user._id, status: 'Draft' },
    {
      status: 'Submitted',
      terms: result.terms,
      exitExamRequest: result.exitExam ? result.exitExam._id : null,
      submittedAt: new Date(),
    },
    { new: true }
  );
  if (!submitted) throw new AppError('This plan can no longer be submitted', 409);

  // Req 107: tell every Coordinator there is a plan to review
  await notifyMany(await coordinatorIds(), {
    title: 'Graduation plan submitted',
    message: `A graduation plan for ${student.fullName} is waiting for your decision.`,
    type: NOTIFICATION_TYPES.GRADUATION,
    link: '/graduation',
  });

  res.json({ message: 'Graduation plan submitted', plan: submitted });
};

// ---------- view one plan ----------

// @desc    View a graduation plan. A Draft is visible ONLY to the advisor who created it
// @route   GET /api/graduation/plans/:id   (advisor, coordinator)
export const getPlan = async (req, res) => {
  checkId(req.params.id, 'plan id');
  const plan = await GraduationPlan.findById(req.params.id)
    .populate('student', 'fullName studentId major currentSemester')
    .populate('advisor', 'fullName')
    .populate('terms.courses', 'code name creditHours')
    .populate('exitExamRequest', 'status reason responseNote');
  if (!plan) throw new AppError('Graduation plan not found', 404);

  if (plan.status === 'Draft' && String(plan.advisor._id) !== String(req.user._id)) {
    throw new AppError('Graduation plan not found', 404); // private draft: pretend it does not exist
  }
  res.json(plan);
};

// ---------- Req 108: request an exit exam ----------

// @desc    Advisor asks for an exit exam for the student's ONLY remaining failed course
// @route   POST /api/graduation/students/:studentId/exit-exams   body: { courseId, reason }
export const createExitExam = async (req, res) => {
  const student = req.targetStudent;
  const { courseId } = req.body;
  const reason = typeof req.body.reason === 'string' ? req.body.reason.trim() : '';

  checkId(courseId, 'course id');
  if (!reason) throw new AppError('Explain why the course cannot be placed in a coming term', 400);
  if (reason.length > 1000) throw new AppError('The reason is too long (maximum 1000 characters)', 400);

  // exactly ONE remaining failed course, and it must be the one in the request
  const data = await loadPlanningData(student);
  if (data.failedRemaining.length !== 1) {
    throw new AppError(
      `An exit exam needs exactly one remaining failed course (this student has ${data.failedRemaining.length})`,
      400
    );
  }
  if (String(data.failedRemaining[0]._id) !== String(courseId)) {
    throw new AppError('The course must be the only remaining failed course of this student', 400);
  }

  // one active request at a time (a Rejected one does not block a new request)
  const active = await ExitExamRequest.findOne({ student: student._id, status: { $in: ['Pending', 'Approved'] } });
  if (active) throw new AppError(`This student already has a ${active.status.toLowerCase()} exit-exam request`, 409);

  const request = await ExitExamRequest.create({
    student: student._id,
    advisor: req.user._id,
    course: courseId,
    reason,
  });

  // tell the coordinators there is something to decide
  await notifyMany(await coordinatorIds(), {
    title: 'New exit-exam request',
    message: `An advisor requested an exit exam for ${student.fullName}.`,
    type: NOTIFICATION_TYPES.EXIT_EXAM,
    link: '/graduation',
  });

  res.status(201).json({ message: 'Exit-exam request submitted', request });
};

// @desc    List exit-exam requests. Advisors see their own, coordinators see all
// @route   GET /api/graduation/exit-exams?status=Pending
export const listExitExams = async (req, res) => {
  const filter = {};
  if (req.user.role === ROLES.ADVISOR) filter.advisor = req.user._id;
  if (req.query.status !== undefined) {
    if (!EXIT_EXAM_STATUSES.includes(req.query.status)) throw new AppError('Invalid status filter', 400);
    filter.status = req.query.status;
  }

  const items = await ExitExamRequest.find(filter)
    .sort({ createdAt: -1 })
    .populate('student', 'fullName studentId major')
    .populate('advisor', 'fullName')
    .populate('course', 'code name creditHours');
  res.json({ items, total: items.length });
};

// ---------- Req 109: coordinator decision ----------

// @desc    Approve or reject an exit-exam request with a response note
// @route   PATCH /api/graduation/exit-exams/:id/decision   body: { decision: 'Approved' | 'Rejected', note }
export const decideExitExam = async (req, res) => {
  checkId(req.params.id, 'request id');
  const { decision } = req.body;
  const note = typeof req.body.note === 'string' ? req.body.note.trim() : '';

  if (!['Approved', 'Rejected'].includes(decision)) {
    throw new AppError('decision must be Approved or Rejected', 400);
  }
  if (!note) throw new AppError('A response note is required', 400);
  if (note.length > 1000) throw new AppError('The note is too long (maximum 1000 characters)', 400);

  // conditional update: only a Pending request can be decided, and only once
  const request = await ExitExamRequest.findOneAndUpdate(
    { _id: req.params.id, status: 'Pending' },
    { status: decision, responseNote: note, decidedBy: req.user._id, decidedAt: new Date() },
    { new: true }
  );
  if (!request) {
    const exists = await ExitExamRequest.exists({ _id: req.params.id });
    if (!exists) throw new AppError('Exit-exam request not found', 404);
    throw new AppError('This request has already been decided', 409);
  }

  const text =
    decision === 'Approved'
      ? 'The exit-exam request was approved. The course can be left out of the graduation plan.'
      : 'The exit-exam request was rejected. Place the course in a valid term before submitting the plan.';
  await notify(request.advisor, {
    title: `Exit-exam request ${decision.toLowerCase()}`,
    message: `${text} Note: ${note}`,
    type: NOTIFICATION_TYPES.EXIT_EXAM,
    link: '/graduation',
  });
  await notify(request.student, {
    title: `Your exit-exam request was ${decision.toLowerCase()}`,
    message: `Coordinator note: ${note}`,
    type: NOTIFICATION_TYPES.EXIT_EXAM,
    link: '/exit-exams', // the student's exit-exam page (Req 115)
  });

  res.json({ message: `Exit-exam request ${decision.toLowerCase()}`, request });
};

// ---------- Req 115: the advising student sees status and response ----------

// @desc    My exit-exam requests with status and the Coordinator's response
// @route   GET /api/graduation/exit-exams/mine   (advising student)
export const getMyExitExams = async (req, res) => {
  if (req.user.studentType !== STUDENT_TYPES.ADVISING) {
    throw new AppError('Only advising students can view exit-exam requests', 403);
  }
  const requests = await ExitExamRequest.find({ student: req.user._id })
    .sort({ createdAt: -1 })
    .populate('course', 'code name creditHours');

  // students do not need to see who the advisor/coordinator is, only status and note
  const items = requests.map((r) => ({
    _id: r._id,
    course: r.course,
    reason: r.reason,
    status: r.status,
    responseNote: r.responseNote,
    requestedAt: r.createdAt,
    decidedAt: r.decidedAt,
  }));
  res.json({ items, total: items.length });
};
