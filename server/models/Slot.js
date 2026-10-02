// Slot.js — one lecture, tutorial or lab: day, time, room, seats
// Owner: Member 4 — Terms, Courses & Offerings
//
// Slots are NOT their own collection: they live inside an Offering
// (offering.slots). Each slot still gets its own _id, so a schedule can
// point at one with { offering: offeringId, slotId }.
//
//   const slot = offering.slots.id(slotId);   // find one slot
//   slot.remainingCapacity                     // virtual, calculated

import mongoose from 'mongoose';
import { DAYS, SLOT_TYPES } from '../utils/constants.js';

const { Schema } = mongoose;

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

export const slotSchema = new Schema(
  {
    type: { type: String, enum: SLOT_TYPES, required: true },
    groupNumber: { type: Number, required: true, min: 1 }, // e.g. tutorial group 3
    day: { type: String, enum: DAYS, required: true },
    startTime: { type: String, required: true, match: [TIME, 'Use HH:mm, e.g. 08:15'] },
    endTime: { type: String, required: true, match: [TIME, 'Use HH:mm, e.g. 09:45'] },
    room: { type: String, required: true, trim: true },
    capacity: { type: Number, required: true, min: 1 },
    assignedCount: { type: Number, default: 0, min: 0 },
  },
  { toJSON: { virtuals: true }, toObject: { virtuals: true } }
);

// Req 22: remaining capacity is calculated, never typed in
slotSchema.virtual('remainingCapacity').get(function remaining() {
  return this.capacity - this.assignedCount;
});

slotSchema.pre('validate', function checkSlot(next) {
  if (this.startTime && this.endTime && this.startTime >= this.endTime) {
    this.invalidate('endTime', 'End time must be after start time');
  }
  // Req 25: capacity cannot go below the number of students already assigned
  if (this.capacity < this.assignedCount) {
    this.invalidate('capacity', `Capacity cannot be less than the ${this.assignedCount} students already assigned`);
  }
  next();
});

// true if two slots are on the same day and their times overlap
export function slotsClash(a, b) {
  return a.day === b.day && a.startTime < b.endTime && b.startTime < a.endTime;
}
