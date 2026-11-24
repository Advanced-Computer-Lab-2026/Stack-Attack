// notificationController.js — logic for /api/notifications
// Owner: Member 1 — Scrum & Integration
//
// Req 5: every user can view their own in-app notifications and mark them
// as read. A user can only ever see or change THEIR OWN notifications:
// every query below filters by  user: req.user._id.

import mongoose from 'mongoose';
import Notification from '../models/Notification.js';
import { AppError } from '../middleware/errorHandler.js';
import { sendProbationWarnings } from '../utils/probationWarning.js';
import { sendAdvisingReminders } from '../utils/advisingReminders.js';

// GET /api/notifications/me?limit=20&unreadOnly=true
// -> { items, total, unreadCount }
export async function getMyNotifications(req, res) {
  const limit = Math.min(Math.max(Number(req.query.limit) || 20, 1), 100);
  const filter = { user: req.user._id };
  if (req.query.unreadOnly === 'true') filter.isRead = false;

  const [items, total, unreadCount] = await Promise.all([
    Notification.find(filter).sort({ createdAt: -1 }).limit(limit),
    Notification.countDocuments(filter),
    Notification.countDocuments({ user: req.user._id, isRead: false }),
  ]);

  res.json({ items, total, unreadCount });
}

// PATCH /api/notifications/:id/read  -> the updated notification
export async function markAsRead(req, res) {
  if (!mongoose.isValidObjectId(req.params.id)) throw new AppError('Invalid notification id', 400);

  // Filtering by user too means someone else's notification looks "not found",
  // so nobody can mark (or even detect) another user's notifications.
  const notification = await Notification.findOneAndUpdate(
    { _id: req.params.id, user: req.user._id },
    { isRead: true },
    { new: true }
  );
  if (!notification) throw new AppError('Notification not found', 404);

  res.json(notification);
}

// PATCH /api/notifications/read-all  -> { updated }
export async function markAllAsRead(req, res) {
  const result = await Notification.updateMany({ user: req.user._id, isRead: false }, { isRead: true });
  res.json({ updated: result.modifiedCount });
}

// POST /api/notifications/probation-warnings  (Coordinator / Administrator)
// Req 118: runs the probation check now instead of waiting for the daily job.
// -> { items: [students who were emailed], total }
export async function runProbationWarnings(req, res) {
  const items = await sendProbationWarnings();
  res.json({ items, total: items.length });
}

// POST /api/notifications/advising-reminders  (Coordinator)
// Req 121: remind advisors and coordinators about open advising schedules NOW,
// instead of waiting for the daily job (which only sends in the last days).
// -> { items: [{ user, role, openSchedules }], total }
export async function runAdvisingReminders(req, res) {
  // the Coordinator clicked the button, so only the Advisors need reminding
  const items = await sendAdvisingReminders({ force: true, advisorsOnly: true });
  res.json({ items, total: items.length });
}
