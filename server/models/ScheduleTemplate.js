// ScheduleTemplate.js — the standard schedule of one study group
// Owner: Member 5 — Schedules & Swaps
//
// Req 28-30. Normal students do not get individual schedules built by an
// advisor: the coordinator builds ONE template per major + semester + group
// number (e.g. CSEN, semester 5, group 3), then assigns students to it.
// Assigning a student copies the template into their Schedule (Req 30).
//
// Each entry is one slot of one offering:  { offering, slotId }
// Look the slot up with  offering.slots.id(entry.slotId).

import mongoose from 'mongoose';
import { MAJORS } from '../utils/constants.js';

const { Schema } = mongoose;

export const scheduleEntrySchema = new Schema(
  {
    offering: { type: Schema.Types.ObjectId, ref: 'Offering', required: true },
    course: { type: Schema.Types.ObjectId, ref: 'Course', required: true },
    slotId: { type: Schema.Types.ObjectId, required: true }, // _id of a slot inside offering.slots
  },
  { _id: false }
);

const scheduleTemplateSchema = new Schema(
  {
    term: { type: Schema.Types.ObjectId, ref: 'Term', required: true },
    major: { type: String, enum: MAJORS, required: true },
    semester: { type: Number, required: true, min: 1, max: 10 },
    groupNumber: { type: Number, required: true, min: 1 },
    entries: { type: [scheduleEntrySchema], default: [] },
    isPublished: { type: Boolean, default: false },
  },
  { timestamps: true }
);

scheduleTemplateSchema.index({ term: 1, major: 1, semester: 1, groupNumber: 1 }, { unique: true });

export default mongoose.model('ScheduleTemplate', scheduleTemplateSchema);
