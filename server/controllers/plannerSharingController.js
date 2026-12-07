// plannerSharingController.js — sharing a what-if plan (Phase 3)
//
// An advising student can choose to share one of their saved plans. Only then do their
// advisor and the coordinators see it. The advisor can comment, approve, or suggest changes.
// Coordinators only read. Approval is advice: it does not register the student for anything.
// Nothing is shared unless the student presses Share, and they can stop sharing at any time.

import mongoose from 'mongoose';
import PlannerScenario from '../models/PlannerScenario.js';
import User from '../models/User.js';
import { AppError } from '../middleware/errorHandler.js';
import notify, { notifyMany } from '../utils/notify.js';
import { NOTIFICATION_TYPES, ROLES, STUDENT_TYPES } from '../utils/constants.js';
import { evaluatePlan } from '../utils/planRules.js';
import { cleanPlacements, loadContext } from './plannerController.js';

const STATUSES = ['comment', 'approved', 'changes'];
const STATUS_WORDS = { comment: 'commented on', approved: 'approved', changes: 'suggested changes to' };

const validId = (id) => {
  if (!mongoose.isValidObjectId(id)) throw new AppError('Plan not found', 404);
};

// ---------- the student ----------

// POST /api/planner/me/scenarios/:id/share
export async function shareScenario(req, res) {
  validId(req.params.id);
  const student = req.user;
  if (student.studentType !== STUDENT_TYPES.ADVISING) throw new AppError('Only advising students can share a plan with their advisor', 403);
  if (!student.advisor) throw new AppError('You do not have an advisor yet', 400);

  const plan = await PlannerScenario.findOne({ _id: req.params.id, student: student._id });
  if (!plan) throw new AppError('Plan not found', 404);
  if (plan.sharedAt) throw new AppError('This plan is already shared', 400);

  plan.sharedAt = new Date();
  plan.responses = [];
  await plan.save();

  const message = `${student.fullName} (${student.studentId}) shared the what-if plan "${plan.name}".`;
  await notify(student.advisor, { title: 'A student shared a what-if plan', message, type: NOTIFICATION_TYPES.ADVISING, link: '/shared-plans' });
  const coordinators = await User.find({ role: ROLES.COORDINATOR, isActive: true }).select('_id');
  await notifyMany(coordinators.map((c) => c._id), { title: 'A student shared a what-if plan', message, type: NOTIFICATION_TYPES.ADVISING, link: '/shared-plans' });

  res.json({ id: String(plan._id), sharedAt: plan.sharedAt });
}

// DELETE /api/planner/me/scenarios/:id/share — make it private again (the advisor's answers go with it)
export async function unshareScenario(req, res) {
  validId(req.params.id);
  const plan = await PlannerScenario.findOneAndUpdate({ _id: req.params.id, student: req.user._id }, { sharedAt: null, responses: [] }, { new: true });
  if (!plan) throw new AppError('Plan not found', 404);
  res.json({ id: String(plan._id), sharedAt: null });
}

// ---------- advisors and coordinators ----------

// Which students' plans this person may see: an advisor sees their own advising students,
// a coordinator sees every student
async function visibleStudentFilter(user) {
  if (user.role !== ROLES.ADVISOR) return {};
  const mine = await User.find({ role: ROLES.STUDENT, advisor: user._id }).distinct('_id');
  return { student: { $in: mine } };
}

const studentInfo = (s) => ({ id: String(s._id), name: s.fullName, studentId: s.studentId, major: s.major, currentSemester: s.currentSemester });

const summary = (plan) => {
  const last = plan.responses[plan.responses.length - 1];
  return {
    id: String(plan._id),
    name: plan.name,
    terms: plan.terms,
    sharedAt: plan.sharedAt,
    student: studentInfo(plan.student),
    latest: last ? { status: last.status, by: last.byName, at: last.at } : null,
    responseCount: plan.responses.length,
  };
};

// GET /api/planner/shared — plans shared with me, newest first
export async function listShared(req, res) {
  const filter = { ...(await visibleStudentFilter(req.user)), sharedAt: { $ne: null } };
  const plans = await PlannerScenario.find(filter).sort({ sharedAt: -1 }).populate('student', 'fullName studentId major currentSemester');
  res.json({ canRespond: req.user.role === ROLES.ADVISOR, plans: plans.filter((p) => p.student).map(summary) });
}

async function loadSharedPlan(req) {
  validId(req.params.id);
  const filter = { ...(await visibleStudentFilter(req.user)), _id: req.params.id, sharedAt: { $ne: null } };
  const plan = await PlannerScenario.findOne(filter);
  if (!plan) throw new AppError('Shared plan not found', 404);
  return plan;
}

// GET /api/planner/shared/:id — the plan with its impact, worked out again with today's rules
export async function getShared(req, res) {
  const plan = await loadSharedPlan(req);
  const student = await User.findById(plan.student);
  if (!student) throw new AppError('Shared plan not found', 404);
  const ctx = await loadContext(student, plan.terms);
  const result = evaluatePlan({ ...ctx, placements: cleanPlacements(ctx, plan.placements || {}, false) });
  res.json({
    id: String(plan._id),
    name: plan.name,
    terms: plan.terms,
    sharedAt: plan.sharedAt,
    canRespond: req.user.role === ROLES.ADVISOR,
    student: { ...studentInfo(student), gpa: ctx.student.gpa, earnedHours: ctx.student.earnedHours, academicStanding: student.academicStanding },
    courses: Object.fromEntries(ctx.courses.map((c) => [c.id, { code: c.code, name: c.name, hours: c.hours }])),
    responses: plan.responses.map((r) => ({ by: r.byName, status: r.status, text: r.text, at: r.at })),
    result,
  });
}

// POST /api/planner/shared/:id/respond { status: comment|approved|changes, text } — advisors only
export async function respond(req, res) {
  const plan = await loadSharedPlan(req); // an advisor only reaches their own students' plans
  const { status } = req.body || {};
  const text = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
  if (!STATUSES.includes(status)) throw new AppError('status must be comment, approved or changes', 400);
  if (status !== 'approved' && !text) throw new AppError('Write a note for the student', 400);
  if (text.length > 1000) throw new AppError('The note can be at most 1000 characters', 400);

  plan.responses.push({ by: req.user._id, byName: req.user.fullName, status, text });
  await plan.save();

  await notify(plan.student, {
    title: `Your advisor ${STATUS_WORDS[status]} your plan`,
    message: `${req.user.fullName} ${STATUS_WORDS[status]} "${plan.name}".${text ? ` "${text.length > 140 ? `${text.slice(0, 137)}...` : text}"` : ''}`,
    type: NOTIFICATION_TYPES.ADVISING,
    link: '/what-if',
  });
  res.status(201).json({ ok: true });
}
