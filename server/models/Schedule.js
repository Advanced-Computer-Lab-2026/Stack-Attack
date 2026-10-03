// Schedule.js — a student's actual schedule for a term
// Owner: Member 5 — Schedules & Swaps
//
// Req 31-33. A student's schedule is a snapshot of the template they were assigned.
// It contains a copy of the slot references to allow for individual modifications
// (though normally it mirrors the template).

import mongoose from 'mongoose';

const { Schema } = mongoose;

const scheduleSchema = new Schema(
  {
    student: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    term: { type: Schema.Types.ObjectId, ref: 'Term', required: true },
    groupNumber: { type: Number, required: true, min: 1 },
    templateGroup: { type: Schema.Types.ObjectId, ref: 'ScheduleTemplate', required: true },

    // References to the specific slots assigned to this student.
    // Format: [{ offering: offeringId, slotId: slotId }]
    slots: [
      {
        offering: { type: Schema.Types.ObjectId, ref: 'Offering', required: true },
        slotId: { type: Schema.Types.ObjectId, required: true },
      }
    ],

    // List of course codes in this schedule, sorted alphabetically
    courseCodes: { type: [String], default: [] },

    status: {
      type: String,
      enum: ['Processed'],
      default: 'Processed',
      required: true
    },
  },
  { timestamps: true }
);

// Unique index: A student can only have one schedule per term
scheduleSchema.index({ student: 1, term: 1 }, { unique: true });

export default mongoose.model('Schedule', scheduleSchema);
