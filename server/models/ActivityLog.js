// ActivityLog.js — who did what, and when
// Owner: Member 1 — Scrum & Integration
//
// Mainly Sprint 2 (Req 123-126: schedule processing/reopening history).
// The actor's name and email are COPIED in, so the history survives even
// if that advisor is later removed (Req 12).

import mongoose from 'mongoose';

const { Schema } = mongoose;

const activityLogSchema = new Schema(
  {
    actor: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    actorName: { type: String, required: true },
    actorEmail: { type: String, required: true },
    actorRole: { type: String, required: true },
    action: { type: String, required: true }, // e.g. 'schedule.processed', 'schedule.reopened'
    student: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    details: { type: String, default: '' },
  },
  { timestamps: true }
);

activityLogSchema.index({ action: 1, createdAt: -1 });

export default mongoose.model('ActivityLog', activityLogSchema);
