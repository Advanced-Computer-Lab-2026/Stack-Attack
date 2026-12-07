// PlannerScenario.js — a what-if plan a student chose to keep
//
// Only the student's own choices are stored (which term each course sits in). The impact
// numbers are never stored: they are worked out again from the current rules each time, so a
// saved plan never shows stale results.

import mongoose from 'mongoose';

const { Schema } = mongoose;

// What an advisor said about a shared plan
const responseSchema = new Schema(
  {
    by: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    byName: { type: String, required: true },
    status: { type: String, enum: ['comment', 'approved', 'changes'], required: true }, // changes = suggested changes
    text: { type: String, default: '', trim: true, maxlength: 1000 },
    at: { type: Date, default: Date.now },
  },
  { _id: false }
);

const plannerScenarioSchema = new Schema(
  {
    student: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    name: { type: String, required: true, trim: true, maxlength: 60 },
    terms: { type: String, enum: ['6', 'all'], default: '6' }, // how many terms the plan was made for
    placements: { type: Schema.Types.Mixed, required: true }, // { courseId: termIndex }
    // Phase 3: an advising student may share a plan. null = private. A saved plan's choices
    // never change after saving, so the advisor always sees exactly what was shared.
    sharedAt: { type: Date, default: null },
    responses: { type: [responseSchema], default: [] },
  },
  { timestamps: true }
);

plannerScenarioSchema.index({ student: 1, createdAt: -1 });
plannerScenarioSchema.index({ sharedAt: -1 });

export default mongoose.model('PlannerScenario', plannerScenarioSchema);
