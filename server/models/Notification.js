// Notification.js — one alert for one user
// Owner: Member 1 — Scrum & Integration
//
// Req 5 (Sprint 1): list my notifications and mark them read.
// Sprint 2 (Req 117-121): other features CREATE notifications with the
// helper in utils/notify.js, so every feature sends them the same way.

import mongoose from 'mongoose';

const { Schema } = mongoose;

const notificationSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    title: { type: String, required: true, trim: true },
    message: { type: String, required: true, trim: true },
    type: { type: String, default: 'general' }, // e.g. 'swap', 'schedule', 'payment'
    link: { type: String, default: null }, // front-end path to open, e.g. '/my-schedule'
    isRead: { type: Boolean, default: false },
  },
  { timestamps: true }
);

notificationSchema.index({ user: 1, isRead: 1, createdAt: -1 });

export default mongoose.model('Notification', notificationSchema);
