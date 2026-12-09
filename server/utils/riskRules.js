// riskRules.js — the early-warning rules, the nightly evaluation and the message templates
// Owner: Member 3 — Sprint 3 extra feature: early-warning system
//
// NO AI. Each rule is a small function over data the app already stores, and returns
// { points, text } when it applies (text is the reason the Advisor and student see).
// The Coordinator can switch rules on/off and change their points and the thresholds
// (models/RiskSettings.js). evaluateRisk() runs every night (utils/jobs.js) and when a
// Coordinator presses "Re-check now".
//
// Data it READS (it never changes any of it):
//   User                probation standing and streak (Req 59, 118)
//   AcademicRecord      failed / unattended courses and repeated failures (Req 54, 61)
//   AssessmentGrade     quiz, assignment, midterm scores DURING the term (Coordinator Insights)
//   GraduationPlan      planned courses whose term has passed but are not passed (Req 103-114)
//   Schedule + Term     advising schedule still open close to the deadline (Req 81, 121)
//   ExtraHoursRequest   approved extra hours left unsettled (Req 87-92)

import User from '../models/User.js';
import Term from '../models/Term.js';
import Course from '../models/Course.js';
import Schedule from '../models/Schedule.js';
import AcademicRecord from '../models/AcademicRecord.js';
import AssessmentGrade from '../models/AssessmentGrade.js';
import GraduationPlan from '../models/GraduationPlan.js';
import ExtraHoursRequest from '../models/ExtraHoursRequest.js';
import RiskCase from '../models/RiskCase.js';
import RiskSettings from '../models/RiskSettings.js';
import notify, { notifyMany } from './notify.js';
import { ROLES, STUDENT_TYPES, NOTIFICATION_TYPES, TERM_SEASONS, RISK_DEFAULT_THRESHOLDS } from './constants.js';

const DAY = 24 * 60 * 60 * 1000;

// Below this in-term average a current course counts as "at risk of failing"
export const IN_TERM_RISK_PERCENT = 60;
// At least this many graded assessments before the in-term average is trusted
const MIN_ASSESSMENTS = 3;
// The advising schedule counts as late this many days before the advising deadline
const DEADLINE_WINDOW_DAYS = 7;
// Approved extra hours left unsettled for this long count
const UNSETTLED_DAYS = 7;

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

// Follow-up dates are calendar days (a date picker's YYYY-MM-DD), stored as that day at 00:00 UTC.
// "Today" is the day in Cairo (GUC's time zone), so a follow-up dated today is due from the first
// minute of the day there, whatever time zone the server runs in.
export const cairoToday = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo' }).format(new Date());
export const followUpCutoff = () => new Date(`${cairoToday()}T00:00:00.000Z`); // due if nextFollowUp <= this
export const isFollowUpDue = (date) => Boolean(date) && new Date(date) <= followUpCutoff();
const termKey = (season, academicYear) => Number(academicYear.slice(0, 4)) * 3 + TERM_SEASONS.indexOf(season);

// ---------- the rules ----------
// Each: key, label (Coordinator settings), defaultPoints, nextStep (what the student is told
// to do), check(student, data) -> { text } | null. Points come from the settings.
export const RULES = [
  {
    key: 'probation',
    label: 'On academic probation',
    defaultPoints: 2,
    nextStep: 'Meet your advisor to plan a schedule you can manage this term.',
    check: (s) => (s.academicStanding === 'Probation' ? { text: `On academic probation (GPA ${s.gpa ?? '—'})` } : null),
  },
  {
    key: 'probationStreak',
    label: 'Probation two or more semesters in a row',
    defaultPoints: 3,
    nextStep: 'Your probation has lasted more than one semester: book a meeting with your advisor this week.',
    check: (s) =>
      (s.consecutiveProbationSemesters ?? 0) >= 2
        ? { text: `On probation for ${s.consecutiveProbationSemesters} consecutive semesters` }
        : null,
  },
  {
    key: 'failedCourses',
    label: 'Two or more failed or unattended courses not yet passed',
    defaultPoints: 2,
    nextStep: 'Plan with your advisor when to retake the courses you have not passed yet.',
    check: (s, d) => {
      const open = d.notPassed.get(String(s._id)) ?? [];
      return open.length >= 2 ? { text: `${plural(open.length, 'course')} failed or unattended and not passed yet: ${open.join(', ')}` } : null;
    },
  },
  {
    key: 'repeatedFailure',
    label: 'The same course failed twice or more',
    defaultPoints: 2,
    nextStep: 'Ask your advisor about support for the course you have failed more than once.',
    check: (s, d) => {
      const repeated = d.repeatedFails.get(String(s._id)) ?? [];
      return repeated.length ? { text: `Failed more than once: ${repeated.join(', ')}` } : null;
    },
  },
  {
    key: 'failingThisTerm',
    label: `In-term average below ${IN_TERM_RISK_PERCENT}% in a current course`,
    defaultPoints: 3,
    nextStep: 'Go to the tutorials and office hours of the course you are struggling in, before the final exam.',
    check: (s, d) => {
      const low = d.lowInTerm.get(String(s._id)) ?? [];
      if (!low.length) return null;
      return { text: `Struggling this term: ${low.map((c) => `${c.code} ${c.average}% average over ${c.count} assessments`).join('; ')}` };
    },
  },
  {
    key: 'behindPlan',
    label: 'Behind the graduation plan',
    defaultPoints: 2,
    nextStep: 'Review your graduation plan with your advisor: some planned courses are not passed yet.',
    check: (s, d) => {
      const behind = d.behindPlan.get(String(s._id)) ?? [];
      return behind.length ? { text: `${plural(behind.length, 'planned course')} from past terms not passed: ${behind.join(', ')}` } : null;
    },
  },
  {
    key: 'scheduleOpen',
    label: `Advising schedule not processed ${DEADLINE_WINDOW_DAYS} days before the deadline`,
    defaultPoints: 1,
    nextStep: 'Your schedule for this term is not final yet: check it with your advisor before the advising deadline.',
    check: (s, d) => {
      if (!d.deadlineClose || d.processed.has(String(s._id))) return null;
      return { text: `Schedule still not processed; advising deadline ${d.deadlineText}` };
    },
  },
  {
    key: 'unsettledExtraHours',
    label: `Approved extra hours unsettled for ${UNSETTLED_DAYS}+ days`,
    defaultPoints: 1,
    nextStep: 'Pay or defer your approved extra hours on the Extra hours page.',
    check: (s, d) => {
      const days = d.unsettled.get(String(s._id));
      return days ? { text: `Approved extra hours waiting for a payment choice for ${plural(days, 'day')}` } : null;
    },
  },
];

const RULE_BY_KEY = new Map(RULES.map((r) => [r.key, r]));
export const nextStepFor = (ruleKey) => RULE_BY_KEY.get(ruleKey)?.nextStep ?? null;

// ---------- settings ----------

// The settings document, created with the defaults the first time. Rules added later
// get their default points automatically.
export async function getRiskSettings() {
  let settings = await RiskSettings.findOne({ key: 'default' });
  if (!settings) {
    settings = await RiskSettings.create({
      key: 'default',
      rules: Object.fromEntries(RULES.map((r) => [r.key, { enabled: true, points: r.defaultPoints }])),
      thresholds: { ...RISK_DEFAULT_THRESHOLDS },
    });
  }
  let changed = false;
  for (const r of RULES) {
    if (!settings.rules.get(r.key)) {
      settings.rules.set(r.key, { enabled: true, points: r.defaultPoints });
      changed = true;
    }
  }
  if (changed) await settings.save();
  return settings;
}

// What the settings page shows: every rule with its label and current setting
export function settingsResponse(settings) {
  return {
    rules: RULES.map((r) => ({
      key: r.key,
      label: r.label,
      defaultPoints: r.defaultPoints,
      enabled: settings.rules.get(r.key)?.enabled ?? true,
      points: settings.rules.get(r.key)?.points ?? r.defaultPoints,
    })),
    thresholds: settings.thresholds,
    defaults: { thresholds: RISK_DEFAULT_THRESHOLDS },
    updatedAt: settings.updatedAt,
  };
}

export function levelFor(score, thresholds) {
  if (score >= thresholds.high) return 'High';
  if (score >= thresholds.medium) return 'Medium';
  return 'Low';
}
const LEVEL_RANK = { Low: 0, Medium: 1, High: 2 };

// ---------- loading everything the rules need, in a few queries ----------

export async function loadRuleData(students, term) {
  const ids = students.map((s) => s._id);
  const [records, grades, plans, processed, unsettled] = await Promise.all([
    AcademicRecord.find({ student: { $in: ids } }).populate('course', 'code').select('student course status').lean(),
    AssessmentGrade.find({ student: { $in: ids }, academicYear: term.academicYear, term: term.season })
      .select('student course score')
      .lean(),
    GraduationPlan.find({ student: { $in: ids }, status: { $in: ['Submitted', 'Accepted'] } })
      .select('student terms')
      .lean(),
    Schedule.find({ student: { $in: ids }, term: term._id, kind: 'advising', status: 'Processed' }).select('student').lean(),
    ExtraHoursRequest.find({
      student: { $in: ids },
      decision: 'Approved',
      hoursApplied: false,
      settlementStatus: { $in: ['Awaiting Payment Choice', 'Failed', 'Cancelled'] },
      decidedAt: { $lte: new Date(Date.now() - UNSETTLED_DAYS * DAY) },
    })
      .select('student decidedAt')
      .lean(),
  ]);

  // failed / unattended and never passed, and failed more than once
  const byStudent = new Map();
  for (const r of records) {
    if (!r.course) continue;
    const key = String(r.student);
    if (!byStudent.has(key)) byStudent.set(key, new Map());
    const courses = byStudent.get(key);
    if (!courses.has(r.course.code)) courses.set(r.course.code, { passed: false, fails: 0 });
    const c = courses.get(r.course.code);
    if (r.status === 'passed') c.passed = true;
    if (r.status === 'failed' || r.status === 'unattended') c.fails += 1;
  }
  const notPassed = new Map();
  const repeatedFails = new Map();
  const passedIds = new Map(); // student -> Set of passed course ids (for the plan rule)
  for (const r of records) {
    if (r.status !== 'passed' || !r.course) continue;
    const key = String(r.student);
    if (!passedIds.has(key)) passedIds.set(key, new Set());
    passedIds.get(key).add(String(r.course._id));
  }
  for (const [key, courses] of byStudent) {
    const open = [...courses].filter(([, c]) => !c.passed && c.fails > 0).map(([code]) => code).sort();
    const repeated = [...courses].filter(([, c]) => !c.passed && c.fails >= 2).map(([code]) => code).sort();
    notPassed.set(key, open);
    repeatedFails.set(key, repeated);
  }

  // in-term averages per student and course (Nadeen's AssessmentGrade)
  const sums = new Map();
  for (const g of grades) {
    const key = `${g.student}|${g.course}`;
    const s = sums.get(key) ?? { student: String(g.student), course: String(g.course), total: 0, count: 0 };
    s.total += g.score;
    s.count += 1;
    sums.set(key, s);
  }
  const lowPairs = [...sums.values()].filter((s) => s.count >= MIN_ASSESSMENTS && s.total / s.count < IN_TERM_RISK_PERCENT);
  const courseCodes = new Map(
    (await Course.find({ _id: { $in: [...new Set(lowPairs.map((p) => p.course))] } }).select('code').lean()).map((c) => [
      String(c._id),
      c.code,
    ])
  );
  const lowInTerm = new Map();
  for (const p of lowPairs) {
    if (!lowInTerm.has(p.student)) lowInTerm.set(p.student, []);
    lowInTerm.get(p.student).push({ code: courseCodes.get(p.course) ?? 'a course', average: Math.round((p.total / p.count) * 10) / 10, count: p.count });
  }

  // planned courses in terms that are already over, still not passed
  const now = termKey(term.season, term.academicYear);
  const planCourseIds = new Set();
  for (const plan of plans) for (const t of plan.terms) if (termKey(t.season, t.academicYear) < now) t.courses.forEach((c) => planCourseIds.add(String(c)));
  const planCodes = new Map(
    (await Course.find({ _id: { $in: [...planCourseIds] } }).select('code').lean()).map((c) => [String(c._id), c.code])
  );
  const behindPlan = new Map();
  for (const plan of plans) {
    const key = String(plan.student);
    const passed = passedIds.get(key) ?? new Set();
    const missing = [];
    for (const t of plan.terms) {
      if (termKey(t.season, t.academicYear) >= now) continue;
      for (const c of t.courses) if (!passed.has(String(c))) missing.push(planCodes.get(String(c)) ?? 'a course');
    }
    if (missing.length) behindPlan.set(key, [...new Set(missing)].sort());
  }

  const deadline = term.advisingDeadline ? new Date(term.advisingDeadline) : null;
  const deadlineClose = Boolean(deadline && deadline.getTime() - Date.now() <= DEADLINE_WINDOW_DAYS * DAY);
  const deadlineText = deadline
    ? deadline.getTime() < Date.now()
      ? `passed on ${deadline.toISOString().slice(0, 10)}`
      : `is ${deadline.toISOString().slice(0, 10)}`
    : '';

  return {
    notPassed,
    repeatedFails,
    lowInTerm,
    behindPlan,
    processed: new Set(processed.map((s) => String(s.student))),
    deadlineClose,
    deadlineText,
    unsettled: new Map(unsettled.map((u) => [String(u.student), Math.floor((Date.now() - new Date(u.decidedAt)) / DAY)])),
  };
}

// Score one student: the reasons (rules that apply and are on) and the total
export function scoreStudent(student, data, settings) {
  const reasons = [];
  for (const rule of RULES) {
    const setting = settings.rules.get(rule.key);
    if (setting && setting.enabled === false) continue;
    const hit = rule.check(student, data);
    if (hit) reasons.push({ rule: rule.key, points: setting?.points ?? rule.defaultPoints, text: hit.text });
  }
  const score = reasons.reduce((t, r) => t + r.points, 0);
  return { score, reasons, level: levelFor(score, settings.thresholds) };
}

// ---------- the nightly evaluation ----------

// Scores every active advising student of the current term and opens or updates cases.
//  - a student reaching Medium or High gets a case, and their Advisor is notified
//  - a case that rises to High notifies the Advisor again
//  - a student who drops below the threshold keeps the case, now 'Low', until the Advisor closes it
// Returns a summary. `notifyAdvisors: false` is used by the seed script.
export async function evaluateRisk({ notifyAdvisors = true } = {}) {
  const term = await Term.findOne({ isCurrent: true });
  if (!term) return { evaluated: 0, opened: 0, updated: 0, atRisk: 0 };
  const settings = await getRiskSettings();
  const students = await User.find({
    role: ROLES.STUDENT,
    studentType: STUDENT_TYPES.ADVISING,
    isActive: { $ne: false },
  }).select('fullName studentId academicStanding gpa consecutiveProbationSemesters advisor');
  if (!students.length) return { evaluated: 0, opened: 0, updated: 0, atRisk: 0 };

  const data = await loadRuleData(students, term);
  const openCases = await RiskCase.find({ term: term._id, status: { $ne: 'Closed' } });
  const caseOf = new Map(openCases.map((c) => [String(c.student), c]));
  // A case the Advisor closed this term is not reopened at once: a new case opens only
  // if the student's score is now WORSE than when it was closed.
  const closedScore = new Map();
  for (const c of await RiskCase.find({ term: term._id, status: 'Closed' }).select('student score')) {
    const key = String(c.student);
    closedScore.set(key, Math.max(closedScore.get(key) ?? 0, c.score));
  }

  // A flagged student with no advisor would otherwise be seen by nobody: the coordinators are told
  const coordinatorIds = notifyAdvisors
    ? (await User.find({ role: ROLES.COORDINATOR, isActive: { $ne: false } }).select('_id')).map((c) => c._id)
    : [];
  const tellCoordinators = (student, level, caseId, title) =>
    coordinatorIds.length
      ? notifyMany(coordinatorIds, {
          title,
          message: `${student.fullName} (${student.studentId}) is ${level} risk but has no advisor, so no advisor can see this case. Assign an advisor.`,
          type: NOTIFICATION_TYPES.RISK,
          link: `/at-risk/${caseId}`,
        })
      : null;

  let opened = 0;
  let updated = 0;
  let atRisk = 0;
  for (const student of students) {
    const { score, reasons, level } = scoreStudent(student, data, settings);
    if (level !== 'Low') atRisk += 1;
    const existing = caseOf.get(String(student._id));

    if (!existing) {
      if (level === 'Low') continue;
      if (closedScore.has(String(student._id)) && score <= closedScore.get(String(student._id))) continue;
      const created = await RiskCase.create({
        student: student._id,
        advisor: student.advisor ?? null,
        term: term._id,
        score,
        level,
        peakLevel: level,
        reasons,
        history: [{ event: `Flagged (${level})`, note: reasons.map((r) => r.text).join('; ') }],
      });
      opened += 1;
      if (notifyAdvisors && student.advisor) {
        await notify(student.advisor, {
          title: `${level}-risk student: ${student.fullName}`,
          message: `${student.fullName} (${student.studentId}) was flagged by the early-warning system: ${reasons
            .map((r) => r.text)
            .join('; ')}.`,
          type: NOTIFICATION_TYPES.RISK,
          link: `/at-risk/${created._id}`,
        });
      }
      if (notifyAdvisors && !student.advisor) await tellCoordinators(student, level, created._id, `${level}-risk student with no advisor: ${student.fullName}`);
      continue;
    }

    // an open case: refresh it, and record a change of level
    const before = existing.level;
    existing.score = score;
    existing.reasons = reasons;
    existing.level = level;
    existing.lastEvaluatedAt = new Date();
    existing.advisor = student.advisor ?? existing.advisor;
    if (LEVEL_RANK[level] > LEVEL_RANK[existing.peakLevel]) existing.peakLevel = level;
    if (before !== level) {
      existing.history.push({
        event: `Level changed: ${before} → ${level}`,
        note: level === 'Low' ? 'Below the threshold now. The Advisor can close the case as Improved.' : '',
      });
      if (notifyAdvisors && level === 'High' && student.advisor) {
        await notify(student.advisor, {
          title: `Now high risk: ${student.fullName}`,
          message: `${student.fullName} (${student.studentId}) moved from ${before} to High risk.`,
          type: NOTIFICATION_TYPES.RISK,
          link: `/at-risk/${existing._id}`,
        });
      }
      if (notifyAdvisors && level === 'High' && !student.advisor) await tellCoordinators(student, level, existing._id, `Now high risk, no advisor: ${student.fullName}`);
    }
    await existing.save();
    updated += 1;
  }

  return { evaluated: students.length, opened, updated, atRisk };
}

// Daily: remind Advisors of follow-ups that are due (each follow-up is reminded once)
export async function sendFollowUpReminders() {
  const due = await RiskCase.find({
    status: { $ne: 'Closed' },
    actions: { $elemMatch: { nextFollowUp: { $lte: followUpCutoff() }, followUpRemindedAt: null } },
  }).populate('student', 'fullName studentId');
  const sent = [];
  for (const c of due) {
    for (const a of c.actions) {
      if (!isFollowUpDue(a.nextFollowUp) || a.followUpRemindedAt) continue;
      await notify(a.by, {
        title: `Follow-up due: ${c.student?.fullName ?? 'a student'}`,
        message: `You planned to follow up with ${c.student?.fullName} (${c.student?.studentId}) after "${a.type}"${
          a.note ? `: ${a.note}` : ''
        }.`,
        type: NOTIFICATION_TYPES.RISK,
        link: `/at-risk/${c._id}`,
      });
      a.followUpRemindedAt = new Date();
      sent.push(c._id);
    }
    await c.save();
  }
  return sent;
}

// The nightly job: evaluate, then follow-up reminders
export async function runEarlyWarning() {
  const summary = await evaluateRisk();
  const reminders = await sendFollowUpReminders();
  if (summary.opened) console.log(`[job] early warning: ${summary.opened} new at-risk case(s)`);
  return reminders;
}

// ---------- message templates (the Advisor edits before sending) ----------

const firstName = (fullName) => String(fullName ?? '').split(' ')[0];

export function warningTemplates({ student, advisor, term, reasons }) {
  const list = reasons.map((r) => `- ${r.text}`).join('\n');
  // the Advisor is the one writing, so "your advisor" becomes "me" in the message
  const steps = [...new Set(reasons.map((r) => nextStepFor(r.rule)).filter(Boolean))]
    .map((s) => `- ${s.replace(/with your advisor/g, 'with me').replace(/your advisor/g, 'me')}`)
    .join('\n');
  const deadline = term?.advisingDeadline ? new Date(term.advisingDeadline).toISOString().slice(0, 10) : 'the advising deadline';
  const sign = `\n\nBest regards,\n${advisor?.fullName ?? 'Your advisor'}${advisor?.email ? `\n${advisor.email}` : ''}`;
  return [
    {
      key: 'check-in',
      label: 'Friendly check-in',
      subject: 'Checking in on your studies',
      message: `Dear ${firstName(student.fullName)},\n\nI noticed a few things in your record that I would like us to look at together:\n${list}\n\nWhat would help:\n${steps}\n\nPlease reply or book a meeting with me before ${deadline}.${sign}`,
    },
    {
      key: 'probation',
      label: 'Probation warning',
      subject: 'Important: your academic standing',
      message: `Dear ${firstName(student.fullName)},\n\nYour record shows that you are at risk academically:\n${list}\n\nStaying on probation limits the credit hours you can take and delays your graduation. Let us make a plan now:\n${steps}\n\nPlease request a meeting with me this week.${sign}`,
    },
    {
      key: 'failing-course',
      label: 'Struggling in a course this term',
      subject: 'Your progress this term',
      message: `Dear ${firstName(student.fullName)},\n\nYour grades so far this term suggest you may be struggling:\n${list}\n\nThere is still time before the final exam:\n${steps}\n\nLet me know if something is getting in the way; I am happy to help.${sign}`,
    },
  ];
}
