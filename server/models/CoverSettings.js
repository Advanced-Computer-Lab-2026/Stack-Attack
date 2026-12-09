// CoverSettings.js — the Coordinator's limits for advisor cover (one document, key 'default')
// Owner: Member 3 — Sprint 3 extra feature: advisor cover

import mongoose from 'mongoose';
import { COVER_DEFAULTS } from '../utils/constants.js';

const { Schema } = mongoose;

const coverSettingsSchema = new Schema(
  {
    key: { type: String, default: 'default', unique: true },
    maxCoverLoad: { type: Number, min: 1, max: 50, default: COVER_DEFAULTS.maxCoverLoad }, // students one Advisor may cover at once
    declineWindowHours: { type: Number, min: 1, max: 168, default: COVER_DEFAULTS.declineWindowHours },
    updatedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);

export default mongoose.model('CoverSettings', coverSettingsSchema);
