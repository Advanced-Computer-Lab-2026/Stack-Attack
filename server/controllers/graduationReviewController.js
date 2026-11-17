// graduationReviewController.js — reviewing submitted graduation plans (Req 110-114)
// Owner: Member 7 — Requests, payments & graduation review
//
// Member 5's graduationController creates, edits and submits plans (Req 103-107).
// This file is everything that happens AFTER submission:
//   Req 110  listGraduationPlans: an Advisor sees the plans they submitted, a Coordinator sees all.
//            Private drafts never show here (Req 106): a Coordinator only sees Submitted and
//            Accepted plans. An Advisor also sees their own plans that were rejected, which are
//            back to being their private draft (Req 113), so they know what to fix.
//   Req 111  ?status= &advisor= &from= &to=   (from/to = submission date, both days included)
//   Req 112  ?search=  part of the student ID, or the Advisor's name or GUC email
//   Req 113  decideGraduationPlan: Accept, or Reject back to the Advisor as a private draft,
//            always with a response note. Acceptance re-checks the plan rules first.
//   Req 114  getMyGraduationPlan: an advising student sees their plan only once it is Accepted.

import mongoose from 'mongoose';
import GraduationPlan from '../models/GraduationPlan.js';
import User from '../models/User.js';
import notify from '../utils/notify.js';
import { AppError } from '../middleware/errorHandler.js';
import { ROLES, STUDENT_TYPES, NOTIFICATION_TYPES } from '../utils/constants.js';
import { buildPlan } from './graduationController.js';

const DECISIONS = ['Accepted', 'Rejected'];
// what each role can filter by (Req 111). A rejected plan is the Advisor's private draft again,
// so only the Advisor who made it can see it as "Rejected".
const STATUSES_FOR = {
  [ROLES.COORDINATOR]: ['Submitted', 'Accepted'],
  [ROLES.ADVISOR]: ['Submitted', 'Accepted', 'Rejected'],
};

// ---------- helpers (same input rules as the slot-change and activity filters) ----------

// text the user typed, safe to put inside a RegExp
const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// one query value as text ("" when absent); ?status=a&status=b is refused
function queryText(value, name) {
  if (value === undefined) return '';
  if (typeof value !== 'string') throw new AppError(`Give ${name} only once`, 400);
  return value.trim();
}

// "2026-11-07" -> the start (or end) of that day
function parseDay(value, name, endOfDay = false) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new AppError(`${name} must be a date like 2026-11-07`, 400);
  const date = new Date(`${value}T${endOfDay ? '23:59:59.999' : '00:00:00.000'}`);
  const [y, m, d] = value.split('-').map(Number);
  if (Number.isNaN(date.getTime()) || date.getFullYear() !== y || date.getMonth() + 1 !== m || date.getDate() !== d) {
    throw new AppError(`${name} is not a real date`, 400);
  }
  return date;
}

function checkId(id, name = 'id') {
  if (!mongoose.isValidObjectId(id)) throw new AppError(`Invalid ${name}`, 400);
}

// a Draft that was decided before can only be a rejected plan sent back to its Advisor
const RETURNED_DRAFT = { status: 'Draft', 'decisionHistory.0': { $exists: true } };

// the status shown in the list: a returned draft reads "Rejected"
const reviewStatus = (plan) => (plan.status === 'Draft' ? 'Rejected' : plan.status);

const statusCondition = (status) => (status === 'Rejected' ? RETURNED_DRAFT : { status });

function planRow(plan) {
  const courseCount = plan.terms.reduce((sum, t) => sum + t.courses.length, 0);
  return {
    _id: plan._id,
    student: plan.student,
    advisor: plan.advisor,
    status: reviewStatus(plan),
    submittedAt: plan.submittedAt,
    decidedAt: plan.decidedAt,
    decidedBy: plan.decidedBy,
    responseNote: plan.responseNote,
    terms: plan.terms.map((t) => ({ season: t.season, academicYear: t.academicYear, totalHours: t.totalHours })),
    courseCount,
    totalHours: plan.terms.reduce((sum, t) => sum + (t.totalHours || 0), 0),
    hasExitExam: Boolean(plan.exitExamRequest),
  };
}

// ---------- Req 110-112: list, filter and search submitted plans ----------

// @desc    Submitted graduation plans. Advisor: the ones they submitted. Coordinator: all of them.
// @route   GET /api/graduation/plans?search= &status= &advisor= &from= &to=   (advisor, coordinator)
export const listGraduationPlans = async (req, res) => {
  const isAdvisor = req.user.role === ROLES.ADVISOR;
  const allowedStatuses = STATUSES_FOR[req.user.role];

  // validate every input before touching the database
  const search = queryText(req.query.search, 'search');
  const status = queryText(req.query.status, 'status');
  const advisor = queryText(req.query.advisor, 'advisor');
  const from = queryText(req.query.from, 'from');
  const to = queryText(req.query.to, 'to');

  if (search.length > 100) throw new AppError('The search text is too long', 400);
  if (status && !allowedStatuses.includes(status)) {
    throw new AppError(`status must be one of: ${allowedStatuses.join(', ')}`, 400);
  }
  if (advisor) checkId(advisor, 'advisor id');
  const submitted = {};
  if (from) submitted.$gte = parseDay(from, 'from');
  if (to) submitted.$lte = parseDay(to, 'to', true);
  if (from && to && submitted.$gte > submitted.$lte) throw new AppError('from must be on or before to', 400);

  // Req 110: what this user may see at all. Private drafts never appear (Req 106, 111).
  const visible = isAdvisor
    ? { advisor: req.user._id, $or: [{ status: { $in: ['Submitted', 'Accepted'] } }, RETURNED_DRAFT] }
    : { status: { $in: ['Submitted', 'Accepted'] } };
  const conditions = [visible];

  // Req 111
  if (status) conditions.push(statusCondition(status));
  if (advisor) conditions.push({ advisor });
  if (from || to) conditions.push({ submittedAt: submitted });

  // Req 112: part of the student ID, or the Advisor's name or GUC email
  if (search) {
    const text = new RegExp(escapeRegex(search), 'i');
    const [students, advisors] = await Promise.all([
      User.find({ role: ROLES.STUDENT, studentId: text }).distinct('_id'),
      User.find({ role: ROLES.ADVISOR, $or: [{ fullName: text }, { email: text }] }).distinct('_id'),
    ]);
    conditions.push({ $or: [{ student: { $in: students } }, { advisor: { $in: advisors } }] });
  }

  // the Advisor dropdown lists only advisors who have a plan this user may see
  const advisorIds = await GraduationPlan.distinct('advisor', visible);
  const advisorChoices = await User.find({ _id: { $in: advisorIds } }).select('fullName email').sort({ fullName: 1 });

  const plans = await GraduationPlan.find({ $and: conditions })
    .populate('student', 'fullName studentId major currentSemester')
    .populate('advisor', 'fullName email')
    .populate('decidedBy', 'fullName')
    .sort({ submittedAt: -1, updatedAt: -1 });

  const items = plans.map(planRow);
  res.json({
    items,
    total: items.length,
    filters: {
      statuses: allowedStatuses,
      advisors: advisorChoices.map((a) => ({ _id: a._id, fullName: a.fullName, email: a.email })),
    },
  });
};

// ---------- Req 113: accept or reject ----------

// @desc    Accept a submitted plan, or reject it back to its Advisor as a private draft
// @route   PATCH /api/graduation/plans/:id/decision   body: { decision: 'Accepted' | 'Rejected', note }   (coordinator)
export const decideGraduationPlan = async (req, res) => {
  checkId(req.params.id, 'plan id');
  const { decision } = req.body;
  const note = typeof req.body.note === 'string' ? req.body.note.trim() : '';

  if (!DECISIONS.includes(decision)) throw new AppError('decision must be Accepted or Rejected', 400);
  if (!note) throw new AppError('A response note is required', 400);
  if (note.length > 1000) throw new AppError('The note is too long (maximum 1000 characters)', 400);

  const plan = await GraduationPlan.findById(req.params.id);
  // a private draft must look exactly like a plan that does not exist (Req 106)
  if (!plan || plan.status === 'Draft') throw new AppError('Graduation plan not found', 404);
  if (plan.status !== 'Submitted') throw new AppError('This plan has already been decided', 409);

  const student = await User.findById(plan.student);
  if (!student) throw new AppError('Student not found', 404);

  // Acceptance confirms the student can finish within one year (Req 113), so the plan must
  // still pass every rule of Req 103/107: the student's record or the hour limits may have
  // changed since it was submitted.
  if (decision === 'Accepted') {
    const stored = plan.terms.map((t) => ({ season: t.season, academicYear: t.academicYear, courses: t.courses }));
    const check = await buildPlan(student, stored, { complete: true });
    if (check.issues.length > 0) {
      return res.status(409).json({
        message: 'This plan no longer meets the graduation-plan rules. Reject it so the advisor can fix it.',
        issues: check.issues,
      });
    }
  }

  const now = new Date();
  // conditional update: a plan can only be decided once, even if two Coordinators click together
  const decided = await GraduationPlan.findOneAndUpdate(
    { _id: plan._id, status: 'Submitted' },
    {
      // a rejected plan goes back to its Advisor as a private draft they can fix and resubmit
      status: decision === 'Accepted' ? 'Accepted' : 'Draft',
      responseNote: note,
      decidedBy: req.user._id,
      decidedAt: now,
      $push: { decisionHistory: { decision, note, by: req.user._id, at: now } },
    },
    { new: true }
  );
  if (!decided) throw new AppError('This plan has already been decided', 409);

  // Req 113 (notify.js table): tell the Advisor who made the plan
  await notify(decided.advisor, {
    title: `Graduation plan ${decision.toLowerCase()}`,
    message:
      decision === 'Accepted'
        ? `The graduation plan for ${student.fullName} was accepted. Note: ${note}`
        : `The graduation plan for ${student.fullName} was rejected and is back in your drafts. Note: ${note}`,
    type: NOTIFICATION_TYPES.GRADUATION,
    link: decision === 'Accepted' ? '/graduation' : `/graduation/students/${student._id}`,
  });
  // Req 114 + 117: the student only learns about the plan once it is accepted
  if (decision === 'Accepted') {
    await notify(student._id, {
      title: 'Your graduation plan is ready',
      message: 'The coordinator accepted the graduation plan your advisor made for your remaining courses.',
      type: NOTIFICATION_TYPES.GRADUATION,
      link: '/my-graduation-plan',
    });
  }

  res.json({
    message:
      decision === 'Accepted'
        ? 'Graduation plan accepted. The advisor and the student were notified.'
        : 'Graduation plan rejected. It is back with the advisor as a private draft.',
    plan: decided,
  });
};

// ---------- Req 114: the advising student's accepted plan ----------

// @desc    My graduation plan, only once the Coordinator has accepted it. { plan: null } before that.
// @route   GET /api/graduation/my-plan   (advising student)
export const getMyGraduationPlan = async (req, res) => {
  if (req.user.studentType !== STUDENT_TYPES.ADVISING) {
    throw new AppError('Only advising students have graduation plans', 403);
  }

  const plan = await GraduationPlan.findOne({ student: req.user._id, status: 'Accepted' })
    .populate('advisor', 'fullName')
    .populate('terms.courses', 'code name creditHours')
    .populate({ path: 'exitExamRequest', select: 'status course', populate: { path: 'course', select: 'code name' } });

  if (!plan) return res.json({ plan: null });

  // only what the student needs: no internal decision history
  res.json({
    plan: {
      _id: plan._id,
      advisor: plan.advisor ? { fullName: plan.advisor.fullName } : null,
      acceptedAt: plan.decidedAt,
      responseNote: plan.responseNote,
      terms: plan.terms.map((t) => ({
        season: t.season,
        academicYear: t.academicYear,
        totalHours: t.totalHours,
        courses: t.courses,
      })),
      totalHours: plan.terms.reduce((sum, t) => sum + (t.totalHours || 0), 0),
      exitExamCourse: plan.exitExamRequest?.status === 'Approved' ? plan.exitExamRequest.course : null,
    },
  });
};
