// RiskSettings.js — the Coordinator's settings for the early-warning rules
// Owner: Member 3 — Sprint 3 extra feature: early-warning system
//
// One document only (key 'default'). For every rule in utils/riskRules.js it says
// whether the rule is on and how many points it adds; the two thresholds turn a score
// into Medium or High. getRiskSettings() in riskRules.js creates it with the defaults.

import mongoose from 'mongoose';

const { Schema } = mongoose;

const ruleSettingSchema = new Schema(
  {
    enabled: { type: Boolean, default: true },
    points: { type: Number, min: 0, max: 10, required: true },
  },
  { _id: false }
);

const riskSettingsSchema = new Schema(
  {
    key: { type: String, default: 'default', unique: true },
    rules: { type: Map, of: ruleSettingSchema, default: {} },
    thresholds: {
      medium: { type: Number, min: 1, max: 50, required: true },
      high: { type: Number, min: 1, max: 50, required: true },
    },
    updatedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);

export default mongoose.model('RiskSettings', riskSettingsSchema);
