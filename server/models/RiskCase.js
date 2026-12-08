// RiskCase.js — one at-risk advising student, and what was done about it
// Owner: Member 3 — Sprint 3 extra feature: early-warning system
//
// utils/riskRules.js scores every active advising student each night. A student whose
// score reaches the Medium threshold gets a case (at most one case that is not Closed
// per student and term). The case keeps the latest score and reasons, and the
// Advisor's work on it:
//
//   Open -> Contacted (warning sent) -> Acknowledged (student read it) -> Closed (with an outcome)
//
// If the student's score later drops below the threshold the case stays open with
// level 'Low', so the Advisor can close it as 'Improved' and nothing disappears silently.

import mongoose from 'mongoose';
import { RISK_LEVELS, RISK_CASE_STATUSES, RISK_OUTCOMES, RISK_ACTION_TYPES } from '../utils/constants.js';

const { Schema } = mongoose;

const reasonSchema = new Schema(
  {
    rule: { type: String, required: true }, // key from utils/riskRules.js, e.g. 'failingThisTerm'
    points: { type: Number, required: true },
    text: { type: String, required: true }, // e.g. "CSEN 501: 42% average so far this term"
  },
  { _id: false }
);

const actionSchema = new Schema(
  {
    type: { type: String, enum: RISK_ACTION_TYPES, required: true },
    note: { type: String, trim: true, maxlength: 2000, default: '' },
    nextFollowUp: { type: Date, default: null }, // the Advisor is reminded on this date
    followUpRemindedAt: { type: Date, default: null },
    by: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    at: { type: Date, default: Date.now },
  },
  { timestamps: false }
);

const historySchema = new Schema(
  {
    event: { type: String, required: true }, // Flagged, Level changed, Warning sent, Acknowledged, ...
    note: { type: String, default: '' },
    by: { type: Schema.Types.ObjectId, ref: 'User', default: null }, // null = the system
    at: { type: Date, default: Date.now },
  },
  { _id: false }
);

const riskCaseSchema = new Schema(
  {
    student: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    advisor: { type: Schema.Types.ObjectId, ref: 'User', default: null }, // the student's Advisor (kept up to date)
    term: { type: Schema.Types.ObjectId, ref: 'Term', required: true },

    score: { type: Number, required: true, min: 0 },
    level: { type: String, enum: RISK_LEVELS, required: true },
    peakLevel: { type: String, enum: RISK_LEVELS, required: true }, // highest level this case reached
    reasons: { type: [reasonSchema], default: [] },
    lastEvaluatedAt: { type: Date, default: Date.now },

    status: { type: String, enum: RISK_CASE_STATUSES, default: 'Open' },

    // the warning the Advisor sent (edited from a template)
    warning: {
      template: { type: String, default: null },
      subject: { type: String, default: null },
      message: { type: String, default: null },
      sentAt: { type: Date, default: null },
      sentBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    },
    acknowledgedAt: { type: Date, default: null },
    meetingRequest: {
      note: { type: String, default: null },
      at: { type: Date, default: null },
    },

    actions: { type: [actionSchema], default: [] },

    outcome: { type: String, enum: [...RISK_OUTCOMES, null], default: null },
    closingNote: { type: String, default: '' },
    closedAt: { type: Date, default: null },
    closedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },

    history: { type: [historySchema], default: [] },
  },
  { timestamps: true } // createdAt = when the student was first flagged
);

riskCaseSchema.index({ student: 1, term: 1, status: 1 });
riskCaseSchema.index({ advisor: 1, status: 1 });
riskCaseSchema.index({ level: 1, status: 1 });

export default mongoose.model('RiskCase', riskCaseSchema);
