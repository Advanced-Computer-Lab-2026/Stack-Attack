// advisingReminders.js — Req 121: reminders before the advising deadline
// Owner: Member 1 — Scrum & Integration
//
// An advising schedule "remains open" until it is Processed (Req 81): it may
// not exist yet, be a Draft, be Ready for Student Review, or be Reopened.
//  - Each Advisor (still in the advising system) is reminded about THEIR
//    assigned students whose schedule is still open.
//  - Each Coordinator is reminded about ALL open advising schedules.
//
// Automatic: utils/jobs.js runs this daily; it only sends during the last
// REMINDER_WINDOW_DAYS before term.advisingDeadline, at most once a day per person.
// On demand: a Coordinator can send reminders now with
//   POST /api/notifications/advising-reminders  (any time before the deadline)
//   The button only reminds Advisors: the Coordinator who clicks it already
//   knows, so coordinators are reminded by the automatic job only.

import User from '../models/User.js';
import Term from '../models/Term.js';
import Schedule from '../models/Schedule.js';
import Notification from '../models/Notification.js';
import notify from './notify.js';
import { ROLES, STUDENT_TYPES, NOTIFICATION_TYPES } from './constants.js';

export const REMINDER_WINDOW_DAYS = 3;
const DAY = 24 * 60 * 60 * 1000;

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

// Advising students of the current term whose schedule is not Processed yet
async function findOpenStudents(term) {
  const [students, processed] = await Promise.all([
    User.find({ role: ROLES.STUDENT, studentType: STUDENT_TYPES.ADVISING, isActive: { $ne: false } })
      .select('fullName studentId advisor'),
    Schedule.find({ term: term._id, kind: 'advising', status: 'Processed' }).select('student'),
  ]);
  const done = new Set(processed.map((s) => String(s.student)));
  return students.filter((s) => !done.has(String(s._id)));
}

// true if this person already got an advising reminder today (no duplicates)
async function remindedToday(userId) {
  const startOfDay = new Date();
  startOfDay.setHours(0, 0, 0, 0);
  return Notification.exists({ user: userId, type: NOTIFICATION_TYPES.REMINDER, createdAt: { $gte: startOfDay } });
}

// options.force: send now even outside the reminder window (Coordinator button).
// options.advisorsOnly: skip the coordinators (used by the Coordinator button).
// Returns [{ user, role, openSchedules }] for everyone who was reminded.
export async function sendAdvisingReminders({ force = false, advisorsOnly = false } = {}) {
  const term = await Term.findOne({ isCurrent: true });
  if (!term?.advisingDeadline) return [];

  const now = new Date();
  const deadline = new Date(term.advisingDeadline);
  deadline.setHours(23, 59, 59, 999); // the deadline day itself still counts
  if (now > deadline) return []; // "before the advising deadline" only
  // whole calendar days between today and the deadline day (0 = today, 1 = tomorrow)
  const today = new Date(now);
  today.setHours(0, 0, 0, 0);
  const deadlineDay = new Date(deadline);
  deadlineDay.setHours(0, 0, 0, 0);
  const daysLeft = Math.round((deadlineDay - today) / DAY);
  if (!force && daysLeft > REMINDER_WINDOW_DAYS) return [];

  const open = await findOpenStudents(term);
  if (open.length === 0) return [];

  const deadlineText = deadline.toDateString();
  const when = daysLeft === 0 ? 'today' : daysLeft === 1 ? `tomorrow (${deadlineText})` : `in ${daysLeft} days (${deadlineText})`;
  const sent = [];

  // Advisors: only their own assigned students
  const byAdvisor = new Map();
  open.filter((s) => s.advisor).forEach((s) => {
    const id = String(s.advisor);
    if (!byAdvisor.has(id)) byAdvisor.set(id, []);
    byAdvisor.get(id).push(s);
  });
  const advisors = await User.find({
    _id: { $in: [...byAdvisor.keys()] },
    role: ROLES.ADVISOR,
    inAdvisingSystem: true,
    isActive: { $ne: false },
  }).select('_id');
  for (const advisor of advisors) {
    if (!force && (await remindedToday(advisor._id))) continue;
    const mine = byAdvisor.get(String(advisor._id));
    const names = mine.slice(0, 3).map((s) => s.fullName).join(', ') + (mine.length > 3 ? ', …' : '');
    await notify(advisor._id, {
      title: 'Advising deadline reminder',
      message: `The advising deadline is ${when}. ${plural(mine.length, 'assigned student')} still ${mine.length === 1 ? 'has' : 'have'} an open schedule: ${names}.`,
      type: NOTIFICATION_TYPES.REMINDER,
      link: '/advising',
    });
    sent.push({ user: advisor._id, role: ROLES.ADVISOR, openSchedules: mine.length });
  }

  // Coordinators: every open advising schedule (automatic job only)
  if (advisorsOnly) return sent;
  const coordinators = await User.find({ role: ROLES.COORDINATOR, isActive: { $ne: false } }).select('_id');
  for (const coordinator of coordinators) {
    if (!force && (await remindedToday(coordinator._id))) continue;
    await notify(coordinator._id, {
      title: 'Advising deadline reminder',
      message: `The advising deadline is ${when}. ${plural(open.length, 'advising schedule')} ${open.length === 1 ? 'is' : 'are'} still open.`,
      type: NOTIFICATION_TYPES.REMINDER,
      link: '/dashboard',
    });
    sent.push({ user: coordinator._id, role: ROLES.COORDINATOR, openSchedules: open.length });
  }

  return sent;
}
