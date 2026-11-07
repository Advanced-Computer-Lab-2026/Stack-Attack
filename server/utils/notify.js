// notify.js — create in-app notifications from any feature
// Owner: Member 1 — Scrum & Integration
//
//   import notify, { notifyMany } from '../utils/notify.js';
//   import { NOTIFICATION_TYPES } from '../utils/constants.js';
//
//   await notify(student._id, {
//     title: 'Schedule processed',
//     message: 'Your Winter 2026/2027 schedule is final.',
//     type: NOTIFICATION_TYPES.SCHEDULE,
//     link: '/my-schedule',
//   });
//
//   await notifyMany(coordinatorIds, { title: ..., message: ..., type: ... });
//
// Call it right AFTER your action has been saved. A failed notification
// never breaks the action: the error is printed and nothing is thrown.
//
// ---------------------------------------------------------------------------
// WHO CALLS notify() — Sprint 2 (Req 117-120). If your feature is listed,
// add the call in your controller. Member 1 wires anything left over.
// ---------------------------------------------------------------------------
//  Event                                     Called by (owner)   Notify
//  Swap request opened / completed  (37)     Member 5 Hassan     requester (+ the student who completed it)
//  Swap withdrawn / expired         (39)     Member 5 Hassan     requester
//  Schedule Ready for Student Review (80)    Member 6 Hana       the advising student
//  Schedule processed               (81)     Member 6 Hana       the advising student
//  Schedule reopened                (82)     Member 1 Reem       the advising student
//  Slot-change submitted / withdrawn (40,42) Member 4 Omar       the student's Advisor
//  Slot-change approved / rejected  (48)     Member 4 Omar       the advising student
//  Advising student assigned        (119)    Member 1 Reem       the Advisor (hook in Req 11 assign)
//  Mandatory removal requested      (64)     Member 2 Nadeen     every Coordinator
//  Mandatory removal decided        (69)     Member 2 Nadeen     the requesting Advisor
//  Extra-hours requested            (83)     Member 3 Razan      every Coordinator
//  Extra-hours decided              (87)     Member 3 Razan      the Advisor and the student
//  Graduation plan submitted        (107)    Member 5 Hassan     every Coordinator
//  Graduation plan accepted/rejected(113)    Member 7 Ali        the Advisor
//  Exit-exam requested              (108)    Member 5 Hassan     every Coordinator
//  Exit-exam decided                (109)    Member 5 Hassan     the Advisor and the student
//  Advising deadline reminder       (121)    Member 1 Reem       Advisors/Coordinators with open drafts
//  Probation warning EMAIL          (118)    Member 1 Reem       the student (sendEmail, not notify)

import Notification from '../models/Notification.js';

function build(userId, { title, message, type = 'general', link = null }) {
  return { user: userId, title, message, type, link };
}

export default async function notify(userId, payload) {
  try {
    return await Notification.create(build(userId, payload));
  } catch (err) {
    console.error('notify failed:', err.message);
    return null;
  }
}

// Same notification to several users (e.g. every Coordinator)
export async function notifyMany(userIds, payload) {
  if (!userIds?.length) return [];
  try {
    return await Notification.insertMany(userIds.map((id) => build(id, payload)));
  } catch (err) {
    console.error('notifyMany failed:', err.message);
    return [];
  }
}
