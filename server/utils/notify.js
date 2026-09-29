// notify.js — create an in-app notification from any feature
// Owner: Member 1 — Scrum & Integration
//
//   import notify from '../utils/notify.js';
//   await notify(student._id, {
//     title: 'Schedule processed',
//     message: 'Your Winter 2026/2027 schedule is final.',
//     type: 'schedule',
//     link: '/my-schedule',
//   });

import Notification from '../models/Notification.js';

export default function notify(userId, { title, message, type = 'general', link = null }) {
  return Notification.create({ user: userId, title, message, type, link });
}
