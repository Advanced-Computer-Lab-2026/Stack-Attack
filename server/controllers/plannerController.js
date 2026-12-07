// plannerController.js — logic for /api/planner (the What-if planner)
//
// A student tries course combinations for their next terms before registering and sees the
// impact: credit hours, prerequisites, workload, GPA and probation risk, graduation term.
// It is a private sandbox: nothing is saved, and a student only ever sees their own plan.
// The rules live in utils/planRules.js. This file loads the data and calls them.
//
// Remaining courses use the same definition as graduation plans (loadPlanningData).

import AcademicRecord from '../models/AcademicRecord.js';
import Course from '../models/Course.js';
import ExtraHoursRequest from '../models/ExtraHoursRequest.js';
import { AppError } from '../middleware/errorHandler.js';
import { loadPlanningData, nextTerms } from './graduationController.js';
import { allowedHours, isProbation } from '../utils/creditHours.js';
import { SEMESTER_BY_MAJOR_OVERRIDES } from '../utils/constants.js';
import { autoPlace, evaluatePlan, scenarioPlace } from '../utils/planRules.js';

const DEFAULT_TERMS = 6; // "the next 6 terms"
const MAX_TERMS = 14; // "until graduation" never needs more than this
const MIN_GRADES_FOR_PASS_RATE = 5; // fewer past grades than this say nothing about a course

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
async function loadContext(student, termsOption) {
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
  const clean = {};
  for (const course of ctx.courses) {
    const t = placements[course.id];
    if (t !== undefined && t !== null) {
      if (!Number.isInteger(t) || t < 0) throw new AppError(`Invalid term for ${course.code}`, 400);
      clean[course.id] = t;
    }
  }
  const result = evaluatePlan({ ...ctx, placements: clean });
  res.json({ ...result, terms: result.terms });
}

// GET /api/planner/me/scenario?type=h18|early&terms=6|all — a ready-made plan for the quick buttons
export async function getScenario(req, res) {
  const { type } = req.query;
  if (!['h18', 'early'].includes(type)) throw new AppError('type must be h18 or early', 400);
  const ctx = await loadContext(req.user, req.query.terms);
  res.json(scenarioPlace({ ...ctx, type }));
}
