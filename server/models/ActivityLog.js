// ActivityLog.js — who did what, and when
// Owner: Member 1 — Scrum & Integration
//
// Sprint 2 (Req 123-126: schedule processing/reopening history).
// Never create entries by hand: call utils/logActivity.js.
// The actor's and student's names are COPIED in, so the history survives
// even if that advisor is later removed (Req 12), and searching by student
// ID or staff name/email (Req 125) works without joins.

import mongoose from 'mongoose';
import { ACTIVITY_ACTIONS } from '../utils/constants.js';

const { Schema } = mongoose;

const activityLogSchema = new Schema(
  {
    actor: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    actorName: { type: String, required: true },
    actorEmail: { type: String, required: true, lowercase: true },
    actorRole: { type: String, required: true },
    action: { type: String, required: true, enum: Object.values(ACTIVITY_ACTIONS) },
    student: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    studentCode: { type: String, default: '' }, // e.g. 64-12345
    studentName: { type: String, default: '' },
    term: { type: Schema.Types.ObjectId, ref: 'Term', default: null },
    reason: { type: String, default: '' }, // Req 82: why a schedule was reopened
    scheduleVersion: { type: Number, default: null }, // Req 123: which processed version (1, 2, ...)
    details: { type: String, default: '' },
  },
  { timestamps: true }
);

activityLogSchema.index({ action: 1, createdAt: -1 });
activityLogSchema.index({ studentCode: 1 });

export default mongoose.model('ActivityLog', activityLogSchema);
