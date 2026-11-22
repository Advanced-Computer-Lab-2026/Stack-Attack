// logActivity.js — write one entry to the activity history from any feature
// Owner: Member 1 — Scrum & Integration
//
// Req 123-126: the history of schedule processing and reopening is recorded
// AUTOMATICALLY. So whenever your feature finishes one of the actions in
// ACTIVITY_ACTIONS (utils/constants.js), call this right after it succeeds:
//
//   import logActivity from '../utils/logActivity.js';
//   import { ACTIVITY_ACTIONS } from '../utils/constants.js';
//
//   await logActivity(req.user, ACTIVITY_ACTIONS.SCHEDULE_PROCESSED, {
//     student,                          // the student document (or null)
//     term: draft.term,                 // optional term id
//     details: 'Winter 2026/2027 schedule processed',
//   });
//
//   await logActivity(req.user, ACTIVITY_ACTIONS.SCHEDULE_REOPENED, {
//     student,
//     reason: req.body.reason,          // Req 82: reopening needs a reason
//   });
//
// The actor's and student's names are COPIED into the entry, so the history
// still reads correctly even if that account is later changed or removed.
// A failed log never breaks the action that called it: the error is printed
// and the function returns null.

import ActivityLog from '../models/ActivityLog.js';
import { ACTIVITY_ACTIONS } from './constants.js';

const VALID_ACTIONS = Object.values(ACTIVITY_ACTIONS);

export default async function logActivity(actor, action, { student = null, term = null, reason = '', details = '', scheduleVersion = null } = {}) {
  if (!VALID_ACTIONS.includes(action)) {
    throw new Error(`"${action}" is not in ACTIVITY_ACTIONS (utils/constants.js)`);
  }
  try {
    return await ActivityLog.create({
      actor: actor._id,
      actorName: actor.fullName,
      actorEmail: actor.email,
      actorRole: actor.role,
      action,
      student: student?._id ?? null,
      studentCode: student?.studentId ?? '',
      studentName: student?.fullName ?? '',
      term,
      reason,
      details,
      scheduleVersion,
    });
  } catch (err) {
    console.error('logActivity failed:', err.message);
    return null;
  }
}
