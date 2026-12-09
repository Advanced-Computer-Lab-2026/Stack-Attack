// plannerController.js — logic for /api/planner (the What-if planner)
//
// A student tries course combinations for their next terms before registering and sees the
// impact: credit hours, prerequisites, workload, GPA and probation risk, graduation term.
// It is a private sandbox: a student only ever sees their own plans. Trying things saves
// nothing; a student can choose to keep up to 5 named plans and compare them (PlannerScenario).
// The rules live in utils/planRules.js. This file loads the data and calls them.
//
// Remaining courses use the same definition as graduation plans (loadPlanningData).

import AcademicRecord from '../models/AcademicRecord.js';
import Course from '../models/Course.js';
import ExtraHoursRequest from '../models/ExtraHoursRequest.js';
import PlannerScenario from '../models/PlannerScenario.js';
import User from '../models/User.js';
import { AppError } from '../middleware/errorHandler.js';
import { loadPlanningData, nextTerms } from './graduationController.js';
import { allowedHours, isProbation } from '../utils/creditHours.js';
import { SEMESTER_BY_MAJOR_OVERRIDES, STUDENT_TYPES } from '../utils/constants.js';
import { autoPlace, evaluatePlan, scenarioPlace } from '../utils/planRules.js';

const DEFAULT_TERMS = 6; // "the next 6 terms"
const MAX_TERMS = 14; // "until graduation" never needs more than this
const MIN_GRADES_FOR_PASS_RATE = 3; // fewer past grades than this say nothing about a course

const semesterFor = (course, major) => SEMESTER_BY_MAJOR_OVERRIDES[course.code]?.[major] ?? course.recommendedSemester ?? null;

// Pass rate (0-100) of every course from past grades. A course with too few grades has none.
async function passRates() {
  const rows = await AcademicRecord.aggregate([
    { $match: { status: { $in: ['passed', 'failed', 'unattended'] } } },
    { $group: { _id: '$course', total: { $sum: 1 }, passed: { $sum: { $cond: [{ $eq: ['$status', 'passed'] }, 1, 0] } } } },
  ]);
  return new Map(rows.map((r) => [String(r._id), r.total >= MIN_GRADES_FOR_PASS_RATE ? Math.round((r.passed / r.total) * 100) : null]));
}

// Credit-hour limit for each planned term: the allowance of the semester the student will
// be in then (Winter and Spring move up a semester, Summer does not), plus approved extra
// hours applied for exactly that term. Probation lowers the allowance (allowedHours).
async function limitedTerms(student, termList) {
  const approved = await ExtraHoursRequest.find({ student: student._id, decision: 'Approved', hoursApplied: true }).populate('term', 'season academicYear');
  let semester = student.currentSemester;
  return termList.map((t) => {
    if (t.season !== 'Summer') semester += 1;
    const base = allowedHours(student, Math.min(semester, 10)).allowed;
    const extra = approved
      .filter((r) => r.term && r.term.season === t.season && r.term.academicYear === t.academicYear)
      .reduce((sum, r) => sum + (r.requestedHours || 0), 0);
    return { ...t, semester: Math.min(semester, 10), limit: base + extra };
  });
}

// Everything the rules need about this student, for `termsOption` = a number or 'all'
export async function loadContext(student, termsOption) {
  const data = await loadPlanningData(student);
  const rates = await passRates();
  const failedIds = new Set(data.failedRemaining.map((c) => String(c._id)));
  const earned = await AcademicRecord.find({ student: student._id, status: 'passed' }).populate('course', 'creditHours');
  const earnedHours = earned.reduce((sum, r) => sum + (r.course?.creditHours || 0), 0);

  const courses = data.remaining.map((c) => ({
    id: String(c._id),
    code: c.code,
    name: c.name,
    hours: c.creditHours,
    prerequisites: c.prerequisites || [],
    offeringSeason: c.offeringSeason || 'Any',
    semester: semesterFor(c, student.major),
    passRate: rates.get(String(c._id)) ?? null,
    repeat: failedIds.has(String(c._id)),
  }));

  const wanted = termsOption === 'all' ? MAX_TERMS : Math.min(Math.max(Number(termsOption) || DEFAULT_TERMS, 1), MAX_TERMS);
  let terms = await limitedTerms(student, nextTerms(data.term, wanted));
  // "until graduation": cut the list after the last term the original plan needs
  if (termsOption === 'all') {
    const plan = autoPlace({ courses, terms, doneCodes: data.doneCodes });
    const used = Object.values(plan);
    terms = terms.slice(0, used.length ? Math.max(...used) + 1 : 1);
  }
  return { courses, terms, doneCodes: data.doneCodes, current: data.term, student: { gpa: student.gpa ?? null, earnedHours, onProbation: isProbation(student) } };
}

const publicTerm = (t) => ({ season: t.season, academicYear: t.academicYear, semester: t.semester, limit: t.limit });

// GET /api/planner/me?terms=6|all — what the page needs to start: the courses, the terms and the original plan
export async function getPlannerData(req, res) {
  const ctx = await loadContext(req.user, req.query.terms);
  const placements = autoPlace(ctx);
  res.json({
    student: {
      currentSemester: req.user.currentSemester,
      major: req.user.major,
      gpa: ctx.student.gpa,
      earnedHours: ctx.student.earnedHours,
      academicStanding: req.user.academicStanding,
    },
    currentTerm: { season: ctx.current.season, academicYear: ctx.current.academicYear },
    terms: ctx.terms.map(publicTerm),
    courses: ctx.courses,
    doneCodes: [...ctx.doneCodes],
    placements,
  });
}

// POST /api/planner/me/evaluate { placements: { courseId: termIndex }, terms } — the impact of a plan. Saves nothing.
export async function evaluate(req, res) {
  const { placements, terms } = req.body || {};
  if (!placements || typeof placements !== 'object') throw new AppError('placements is required', 400);
  const ctx = await loadContext(req.user, terms);
  const result = evaluatePlan({ ...ctx, placements: cleanPlacements(ctx, placements) });
  res.json({ ...result, terms: result.terms });
}

// Keep only placements for courses the student still has, and check each term number
export function cleanPlacements(ctx, placements, strict = true) {
  const clean = {};
  for (const course of ctx.courses) {
    const t = placements[course.id];
    if (t === undefined || t === null) continue;
    if (!Number.isInteger(t) || t < 0) {
      if (strict) throw new AppError(`Invalid term for ${course.code}`, 400);
      continue;
    }
    if (t < ctx.terms.length) clean[course.id] = t;
  }
  return clean;
}

// ---------- saved plans (private to the student) ----------

const MAX_SAVED = 5;
const NAME_MAX = 60;

const savedShape = (s, result) => ({
  id: String(s._id),
  name: s.name,
  terms: s.terms,
  placements: s.placements,
  savedAt: s.createdAt,
  sharedAt: s.sharedAt,
  responses: (s.responses || []).map((r) => ({ by: r.byName, status: r.status, text: r.text, at: r.at })),
  result,
});

// GET /api/planner/me/scenarios — my saved plans, each checked again against today's rules
export async function listSaved(req, res) {
  const saved = await PlannerScenario.find({ student: req.user._id }).sort({ createdAt: -1 });
  const contexts = new Map(); // one context per "6" / "all"
  const out = [];
  for (const s of saved) {
    if (!contexts.has(s.terms)) contexts.set(s.terms, await loadContext(req.user, s.terms));
    const ctx = contexts.get(s.terms);
    const placements = cleanPlacements(ctx, s.placements || {}, false);
    out.push(savedShape(s, { ...evaluatePlan({ ...ctx, placements }), termLabels: ctx.terms.map((t) => `${t.season} ${t.academicYear}`) }));
  }
  // Only advising students with an advisor may share (Phase 3)
  const advisor = req.user.studentType === STUDENT_TYPES.ADVISING && req.user.advisor ? await User.findById(req.user.advisor).select('fullName') : null;
  res.json({ max: MAX_SAVED, canShare: Boolean(advisor), advisorName: advisor?.fullName ?? null, scenarios: out });
}

// POST /api/planner/me/scenarios { name, placements, terms } — keep the current plan
export async function saveScenario(req, res) {
  const { placements, terms } = req.body || {};
  const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
  if (!name) throw new AppError('Give the plan a name', 400);
  if (name.length > NAME_MAX) throw new AppError(`The name can be at most ${NAME_MAX} characters`, 400);
  if (!placements || typeof placements !== 'object') throw new AppError('placements is required', 400);
  if (await PlannerScenario.countDocuments({ student: req.user._id }) >= MAX_SAVED) {
    throw new AppError(`You can keep up to ${MAX_SAVED} plans. Delete one to save another.`, 400);
  }
  const option = terms === 'all' ? 'all' : '6';
  const ctx = await loadContext(req.user, option);
  const saved = await PlannerScenario.create({ student: req.user._id, name, terms: option, placements: cleanPlacements(ctx, placements) });
  res.status(201).json({ id: String(saved._id), name: saved.name });
}

// PATCH /api/planner/me/scenarios/:id { name } — rename
export async function renameScenario(req, res) {
  const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
  if (!name || name.length > NAME_MAX) throw new AppError(`The name must be 1 to ${NAME_MAX} characters`, 400);
  const saved = await PlannerScenario.findOneAndUpdate({ _id: req.params.id, student: req.user._id }, { name }, { new: true });
  if (!saved) throw new AppError('Plan not found', 404);
  res.json({ id: String(saved._id), name: saved.name });
}

// DELETE /api/planner/me/scenarios/:id
export async function deleteScenario(req, res) {
  const removed = await PlannerScenario.findOneAndDelete({ _id: req.params.id, student: req.user._id });
  if (!removed) throw new AppError('Plan not found', 404);
  res.json({ ok: true });
}

// GET /api/planner/me/scenario?type=h18|early&terms=6|all — a ready-made plan for the quick buttons
export async function getScenario(req, res) {
  const { type } = req.query;
  if (!['h18', 'early'].includes(type)) throw new AppError('type must be h18 or early', 400);
  const ctx = await loadContext(req.user, req.query.terms);
  res.json(scenarioPlace({ ...ctx, type }));
}
