// riskController.js — logic for /api/risk (Sprint 3 extra feature: early-warning system)
// Owner: Member 3
//
// Coordinator
//   - list every at-risk case; search by student ID or name; filter by level, status, Advisor, rule
//   - see each Advisor's caseload (open, high, not contacted yet, follow-ups overdue)
//   - change the rules' points, switch rules on/off, change the thresholds; re-check now
// Advisor (only their own assigned students)
//   - list and open their cases and see why each student was flagged
//   - send the student a warning written from a template (in-app notification + email)
//   - record follow-up actions with a next follow-up date (reminded on that date)
//   - close a case with an outcome
// Advising student
//   - see the warning their Advisor sent, the reasons and the next steps
//   - acknowledge it and request a meeting with their Advisor
//
// The scores themselves come from utils/riskRules.js (no AI: named rules with reasons).

import mongoose from 'mongoose';
import User from '../models/User.js';
import Term from '../models/Term.js';
import RiskCase from '../models/RiskCase.js';
import { AppError } from '../middleware/errorHandler.js';
import notify from '../utils/notify.js';
import sendEmail from '../utils/sendEmail.js';
import {
  RULES,
  evaluateRisk,
  getRiskSettings,
  settingsResponse,
  nextStepFor,
  warningTemplates,
  cairoToday,
  isFollowUpDue,
} from '../utils/riskRules.js';
import {
  ROLES,
  NOTIFICATION_TYPES,
  RISK_LEVELS,
  RISK_CASE_STATUSES,
  RISK_OUTCOMES,
  RISK_ACTION_TYPES,
} from '../utils/constants.js';

const LEVEL_RANK = { Low: 0, Medium: 1, High: 2 };
const STATUS_RANK = { Open: 0, Contacted: 1, Acknowledged: 2, Closed: 3 };
const termName = (term) => (term ? `${term.season} ${term.academicYear}` : null);
const person = (u) => (u ? { _id: u._id, fullName: u.fullName, email: u.email, role: u.role } : null);
// a follow-up is due from the start of its day (Cairo time), until the case is closed
const isOverdue = (c) => c.status !== 'Closed' && c.actions.some((a) => isFollowUpDue(a.nextFollowUp));

const POPULATE = [
  { path: 'student', select: 'studentId fullName email major currentSemester academicStanding gpa advisor' },
  { path: 'advisor', select: 'fullName email role' },
  { path: 'term', select: 'season academicYear advisingDeadline' },
  { path: 'actions.by', select: 'fullName role' },
  { path: 'history.by', select: 'fullName role' },
  { path: 'warning.sentBy', select: 'fullName' },
  { path: 'closedBy', select: 'fullName' },
];

// One row of the list
function rowResponse(c) {
  return {
    _id: c._id,
    student: c.student
      ? { _id: c.student._id, studentId: c.student.studentId, fullName: c.student.fullName, major: c.student.major }
      : null,
    advisor: c.advisor ? { _id: c.advisor._id, fullName: c.advisor.fullName } : null,
    term: termName(c.term),
    score: c.score,
    level: c.level,
    peakLevel: c.peakLevel,
    reasons: c.reasons.map((r) => ({ rule: r.rule, points: r.points, text: r.text })),
    status: c.status,
    outcome: c.outcome,
    warningSentAt: c.warning?.sentAt ?? null,
    acknowledgedAt: c.acknowledgedAt,
    meetingRequestedAt: c.meetingRequest?.at ?? null,
    followUpOverdue: isOverdue(c),
    flaggedAt: c.createdAt,
    lastEvaluatedAt: c.lastEvaluatedAt,
  };
}

// The full case (for its page)
function caseResponse(c, { forAdvisor = false } = {}) {
  return {
    ...rowResponse(c),
    student: c.student
      ? {
          _id: c.student._id,
          studentId: c.student.studentId,
          fullName: c.student.fullName,
          email: c.student.email,
          major: c.student.major,
          currentSemester: c.student.currentSemester,
          academicStanding: c.student.academicStanding,
          gpa: c.student.gpa ?? null,
        }
      : null,
    advisor: person(c.advisor),
    reasons: c.reasons.map((r) => ({ rule: r.rule, points: r.points, text: r.text, nextStep: nextStepFor(r.rule) })),
    warning: c.warning?.sentAt
      ? {
          template: c.warning.template,
          subject: c.warning.subject,
          message: c.warning.message,
          sentAt: c.warning.sentAt,
          sentBy: c.warning.sentBy?.fullName ?? null,
        }
      : null,
    meetingRequest: c.meetingRequest?.at ? { note: c.meetingRequest.note, at: c.meetingRequest.at } : null,
    actions: c.actions.map((a) => ({
      _id: a._id,
      type: a.type,
      note: a.note,
      nextFollowUp: a.nextFollowUp,
      by: a.by?.fullName ?? null,
      at: a.at,
    })),
    closingNote: c.closingNote,
    closedAt: c.closedAt,
    closedBy: c.closedBy?.fullName ?? null,
    history: c.history.map((h) => ({
      event: h.event,
      note: h.note,
      by: h.by ? { fullName: h.by.fullName, role: h.by.role } : null,
      at: h.at,
    })),
    // the warning templates, already filled in for this student, for the Advisor to edit
    templates: forAdvisor && c.status !== 'Closed' ? warningTemplates({ student: c.student, advisor: c.advisor, term: c.term, reasons: c.reasons }) : [],
    options: { actionTypes: RISK_ACTION_TYPES, outcomes: RISK_OUTCOMES },
  };
}

// An Advisor sees and acts on their own assigned students only; a Coordinator on every case
async function loadCase(req) {
  const c = mongoose.isValidObjectId(req.params.id) ? await RiskCase.findById(req.params.id).populate(POPULATE) : null;
  if (!c) throw new AppError('At-risk case not found', 404);
  if (req.user.role === ROLES.ADVISOR) {
    const mine = String(c.advisor?._id ?? '') === String(req.user._id) || String(c.student?.advisor ?? '') === String(req.user._id);
    if (!mine) throw new AppError('This student is not assigned to you', 403);
  }
  return c;
}

const assertOpen = (c) => {
  if (c.status === 'Closed') throw new AppError('This case is closed', 409);
};

// ---------- list, search, filter ----------

// GET /api/risk/cases?search=&level=&status=&advisor=&rule=
// Advisors get their own students only. Default: cases that are not closed.
export const listCases = async (req, res) => {
  const filter = {};
  const q = req.query;

  if (q.status) {
    if (q.status === 'Active') filter.status = { $ne: 'Closed' };
    else if (!RISK_CASE_STATUSES.includes(q.status)) throw new AppError(`Unknown status: ${q.status}`, 400);
    else filter.status = q.status;
  }
  if (q.level) {
    if (!RISK_LEVELS.includes(q.level)) throw new AppError(`Unknown level: ${q.level}`, 400);
    filter.level = q.level;
  }
  if (q.rule) {
    if (!RULES.some((r) => r.key === q.rule)) throw new AppError(`Unknown rule: ${q.rule}`, 400);
    filter['reasons.rule'] = q.rule;
  }
  if (req.user.role === ROLES.ADVISOR) filter.advisor = req.user._id;
  else if (q.advisor) {
    if (!mongoose.isValidObjectId(q.advisor)) throw new AppError('Invalid advisor id', 400);
    filter.advisor = q.advisor;
  }
  const search = typeof q.search === 'string' ? q.search.trim() : '';
  if (search) {
    const pattern = { $regex: search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' };
    const students = await User.find({ role: ROLES.STUDENT, $or: [{ studentId: pattern }, { fullName: pattern }] }).select('_id');
    filter.student = { $in: students.map((s) => s._id) };
  }

  const cases = await RiskCase.find(filter).populate(POPULATE.slice(0, 3));
  // Active first, then the highest risk, then the highest score
  cases.sort(
    (a, b) =>
      (a.status === 'Closed') - (b.status === 'Closed') ||
      LEVEL_RANK[b.level] - LEVEL_RANK[a.level] ||
      b.score - a.score ||
      STATUS_RANK[a.status] - STATUS_RANK[b.status]
  );
  res.json({ items: cases.map(rowResponse) });
};

// GET /api/risk/filters — the choices for the filter picker
export const getFilters = async (req, res) => {
  const advisorIds = await RiskCase.distinct('advisor');
  const advisors =
    req.user.role === ROLES.COORDINATOR
      ? await User.find({ _id: { $in: advisorIds } }).select('fullName').sort({ fullName: 1 })
      : [];
  res.json({
    levels: RISK_LEVELS,
    statuses: ['Active', ...RISK_CASE_STATUSES],
    rules: RULES.map((r) => ({ key: r.key, label: r.label })),
    advisors: advisors.map((a) => ({ _id: a._id, fullName: a.fullName })),
  });
};

// GET /api/risk/cases/:id
export const getCase = async (req, res) => {
  const c = await loadCase(req);
  res.json(caseResponse(c, { forAdvisor: true }));
};

// ---------- the Advisor's work on a case ----------

// POST /api/risk/cases/:id/warning      body { template, subject, message }
// Sends the (edited) warning to the student as an in-app notification and an email.
export const sendWarning = async (req, res) => {
  const c = await loadCase(req);
  assertOpen(c);
  const subject = typeof req.body.subject === 'string' ? req.body.subject.trim() : '';
  const message = typeof req.body.message === 'string' ? req.body.message.trim() : '';
  if (!subject || !message) throw new AppError('Write a subject and a message', 400);
  if (subject.length > 200 || message.length > 5000) throw new AppError('The subject or message is too long', 400);

  c.warning = {
    template: typeof req.body.template === 'string' ? req.body.template : null,
    subject,
    message,
    sentAt: new Date(),
    sentBy: req.user._id,
  };
  const resent = c.status !== 'Open';
  c.status = 'Contacted';
  c.acknowledgedAt = null; // a new warning needs a new acknowledgement
  c.history.push({ event: resent ? 'Warning sent again' : 'Warning sent', note: subject, by: req.user._id });
  await c.save();

  await notify(c.student._id, {
    title: subject,
    message: `${req.user.fullName} sent you an academic warning. Open it to see the reasons and what to do next.`,
    type: NOTIFICATION_TYPES.RISK,
    link: '/home',
  });
  await sendEmail({ to: c.student.email, subject, text: message }).catch((err) =>
    console.error('Early-warning email failed:', err.message)
  );

  await c.populate(POPULATE);
  res.json(caseResponse(c, { forAdvisor: true }));
};

// POST /api/risk/cases/:id/actions      body { type, note, nextFollowUp }
export const addAction = async (req, res) => {
  const c = await loadCase(req);
  assertOpen(c);
  const { type } = req.body;
  if (!RISK_ACTION_TYPES.includes(type)) throw new AppError('Choose what was done', 400);
  const note = typeof req.body.note === 'string' ? req.body.note.trim() : '';
  if (note.length > 2000) throw new AppError('The note is too long', 400);
  // a calendar day (YYYY-MM-DD), stored as that day at 00:00 UTC; today in Cairo is the earliest allowed
  let nextFollowUp = null;
  if (req.body.nextFollowUp) {
    const day = String(req.body.nextFollowUp).slice(0, 10);
    nextFollowUp = new Date(`${day}T00:00:00.000Z`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || Number.isNaN(nextFollowUp.getTime())) {
      throw new AppError('Invalid follow-up date', 400);
    }
    if (day < cairoToday()) throw new AppError('The follow-up date cannot be in the past', 400);
  }
  c.actions.push({ type, note, nextFollowUp, by: req.user._id });
  c.history.push({ event: `Action: ${type}`, note, by: req.user._id });
  await c.save();
  await c.populate(POPULATE);
  res.status(201).json(caseResponse(c, { forAdvisor: true }));
};

// POST /api/risk/cases/:id/close      body { outcome, note }
export const closeCase = async (req, res) => {
  const c = await loadCase(req);
  assertOpen(c);
  const { outcome } = req.body;
  if (!RISK_OUTCOMES.includes(outcome)) throw new AppError('Choose an outcome', 400);
  const note = typeof req.body.note === 'string' ? req.body.note.trim() : '';
  if (!note) throw new AppError('Write a short closing note', 400);
  c.status = 'Closed';
  c.outcome = outcome;
  c.closingNote = note;
  c.closedAt = new Date();
  c.closedBy = req.user._id;
  c.history.push({ event: `Closed: ${outcome}`, note, by: req.user._id });
  await c.save();
  await c.populate(POPULATE);
  res.json(caseResponse(c, { forAdvisor: true }));
};

// ---------- Coordinator: caseload, settings, re-check ----------

// GET /api/risk/caseload — each Advisor's open cases
export const getCaseload = async (req, res) => {
  const cases = await RiskCase.find({ status: { $ne: 'Closed' } }).populate('advisor', 'fullName email');
  const byAdvisor = new Map();
  for (const c of cases) {
    const key = c.advisor ? String(c.advisor._id) : 'none';
    if (!byAdvisor.has(key)) {
      byAdvisor.set(key, {
        advisor: c.advisor ? { _id: c.advisor._id, fullName: c.advisor.fullName, email: c.advisor.email } : null,
        open: 0,
        high: 0,
        notContacted: 0,
        meetingRequests: 0,
        overdueFollowUps: 0,
      });
    }
    const row = byAdvisor.get(key);
    row.open += 1;
    if (c.level === 'High') row.high += 1;
    if (c.status === 'Open') row.notContacted += 1;
    if (c.meetingRequest?.at && c.status !== 'Closed') row.meetingRequests += 1;
    if (isOverdue(c)) row.overdueFollowUps += 1;
  }
  const closed = await RiskCase.aggregate([{ $match: { status: 'Closed' } }, { $group: { _id: '$outcome', n: { $sum: 1 } } }]);
  res.json({
    items: [...byAdvisor.values()].sort((a, b) => b.high - a.high || b.open - a.open),
    closedOutcomes: Object.fromEntries(closed.map((o) => [o._id, o.n])),
  });
};

// GET /api/risk/settings
export const getSettings = async (req, res) => {
  res.json(settingsResponse(await getRiskSettings()));
};

// PUT /api/risk/settings      body { rules: [{ key, enabled, points }], thresholds: { medium, high } }
// Saves, then re-scores everyone so the list matches the new settings at once.
export const updateSettings = async (req, res) => {
  const settings = await getRiskSettings();
  const rules = Array.isArray(req.body.rules) ? req.body.rules : [];
  for (const r of rules) {
    if (!RULES.some((x) => x.key === r.key)) throw new AppError(`Unknown rule: ${r.key}`, 400);
    const points = Number(r.points);
    if (!Number.isInteger(points) || points < 0 || points > 10) throw new AppError('Points must be a whole number from 0 to 10', 400);
    settings.rules.set(r.key, { enabled: r.enabled !== false, points });
  }
  if (req.body.thresholds) {
    const medium = Number(req.body.thresholds.medium);
    const high = Number(req.body.thresholds.high);
    if (![medium, high].every((n) => Number.isInteger(n) && n >= 1 && n <= 50)) {
      throw new AppError('Thresholds must be whole numbers from 1 to 50', 400);
    }
    if (high <= medium) throw new AppError('The High threshold must be above the Medium threshold', 400);
    settings.thresholds = { medium, high };
  }
  settings.updatedBy = req.user._id;
  await settings.save();
  const summary = await evaluateRisk();
  res.json({ settings: settingsResponse(settings), summary });
};

// POST /api/risk/recalculate — re-score every advising student now
export const recalculate = async (req, res) => {
  res.json({ summary: await evaluateRisk() });
};

// ---------- the advising student ----------

// The student's case, only once their Advisor has sent a warning (an Advisor reviews first)
async function myCase(user) {
  if (user.role !== ROLES.STUDENT || user.studentType !== 'advising') {
    throw new AppError('Only advising students have academic warnings', 403);
  }
  const term = await Term.findOne({ isCurrent: true });
  if (!term) return null;
  return RiskCase.findOne({
    student: user._id,
    term: term._id,
    status: { $in: ['Contacted', 'Acknowledged'] },
  }).populate(POPULATE);
}

function studentView(c) {
  if (!c) return null;
  return {
    _id: c._id,
    status: c.status,
    level: c.level,
    advisor: c.advisor ? { fullName: c.advisor.fullName, email: c.advisor.email } : null,
    warning: { subject: c.warning.subject, message: c.warning.message, sentAt: c.warning.sentAt },
    reasons: c.reasons.map((r) => ({ text: r.text, nextStep: nextStepFor(r.rule) })),
    nextSteps: [...new Set(c.reasons.map((r) => nextStepFor(r.rule)).filter(Boolean))],
    acknowledgedAt: c.acknowledgedAt,
    meetingRequest: c.meetingRequest?.at ? { note: c.meetingRequest.note, at: c.meetingRequest.at } : null,
  };
}

// GET /api/risk/me — my academic warning, or null
export const getMyWarning = async (req, res) => {
  res.json({ warning: studentView(await myCase(req.user)) });
};

// POST /api/risk/me/acknowledge
export const acknowledgeWarning = async (req, res) => {
  const c = await myCase(req.user);
  if (!c) throw new AppError('You have no academic warning to acknowledge', 404);
  if (c.status !== 'Acknowledged') {
    c.status = 'Acknowledged';
    c.acknowledgedAt = new Date();
    c.history.push({ event: 'Acknowledged by the student', by: req.user._id });
    await c.save();
    if (c.advisor) {
      await notify(c.advisor._id, {
        title: `Warning acknowledged: ${req.user.fullName}`,
        message: `${req.user.fullName} (${req.user.studentId}) read and acknowledged your academic warning.`,
        type: NOTIFICATION_TYPES.RISK,
        link: `/at-risk/${c._id}`,
      });
    }
  }
  res.json({ warning: studentView(c) });
};

// POST /api/risk/me/meeting      body { note }
export const requestMeeting = async (req, res) => {
  const c = await myCase(req.user);
  if (!c) throw new AppError('You have no academic warning', 404);
  const note = typeof req.body.note === 'string' ? req.body.note.trim() : '';
  if (note.length > 1000) throw new AppError('The note is too long', 400);
  c.meetingRequest = { note, at: new Date() };
  if (c.status === 'Contacted') {
    c.status = 'Acknowledged'; // asking for a meeting means the student has read it
    c.acknowledgedAt = new Date();
  }
  c.history.push({ event: 'Meeting requested by the student', note, by: req.user._id });
  await c.save();
  if (c.advisor) {
    await notify(c.advisor._id, {
      title: `Meeting request: ${req.user.fullName}`,
      message: `${req.user.fullName} (${req.user.studentId}) asked to meet you about their academic warning${note ? `: "${note}"` : '.'}`,
      type: NOTIFICATION_TYPES.RISK,
      link: `/at-risk/${c._id}`,
    });
  }
  res.json({ warning: studentView(c) });
};
