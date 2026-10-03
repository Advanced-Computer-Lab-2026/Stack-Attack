// ScheduleTemplate.js — a standard group schedule (e.g. CSEN Sem 7 Group 1)
// Owner: Member 5 — Schedules & Swaps
//
// Req 28-30. Coordinators create these. Students are assigned to one.
// A template is essentially a collection of Slots that form a valid group schedule.

import mongoose from 'mongoose';

const { Schema } = mongoose;

const scheduleTemplateSchema = new Schema(
  {
    major: { type: String, required: true },
    semester: { type: Number, required: true, min: 1, max: 10 },
    groupNumber: { type: Number, required: true, min: 1 },
    term: { type: Schema.Types.ObjectId, ref: 'Term', required: true },

    // References to individual slots within Offerings.
    // Format: [{ offering: offeringId, slotId: slotId }]
    slots: [
      {
        offering: { type: Schema.Types.ObjectId, ref: 'Offering', required: true },
        slotId: { type: Schema.Types.ObjectId, required: true },
      }
    ],

    // Derived list of course codes in this schedule, sorted alphabetically
    courseCodes: { type: [String], default: [] },

    status: {
      type: String,
      enum: ['Draft', 'Published'],
      default: 'Draft',
      required: true
    },
  },
  { timestamps: true }
);

// Unique index: Only one group number per major/semester/term
scheduleTemplateSchema.index({ term: 1, major: 1, semester: 1, groupNumber: 1 }, { unique: true });

export default mongoose.model('ScheduleTemplate', scheduleTemplateSchema);
