// seats.js — take or give back ONE seat in a slot, in a single atomic database step
// Owner: Member 7 — Requests, Payments & Graduation
//
// Why not `slot.assignedCount += 1; await offering.save()`?
// That reads the count, adds 1 in JavaScript and writes the result back. Two requests at the same
// moment both read 4 and both write 5, so the last seat is sold twice. Here the database itself checks
// "assignedCount < capacity" and adds 1 in ONE step, so only one of two simultaneous requests wins.
//
//   import { takeSeat, releaseSeat, releaseEntrySeats } from '../utils/seats.js';

import Offering from '../models/Offering.js';

// Takes one seat. Returns true if it worked, false if the slot is full.
// `slot` is the slot subdocument you already loaded (only its _id and capacity are used).
export async function takeSeat(offeringId, slot) {
  const result = await Offering.updateOne(
    { _id: offeringId, slots: { $elemMatch: { _id: slot._id, assignedCount: { $lt: slot.capacity } } } },
    { $inc: { 'slots.$.assignedCount': 1 } }
  );
  return result.modifiedCount === 1;
}

// Gives one seat back. The count never goes below 0.
export async function releaseSeat(offeringId, slotId) {
  await Offering.updateOne(
    { _id: offeringId, slots: { $elemMatch: { _id: slotId, assignedCount: { $gt: 0 } } } },
    { $inc: { 'slots.$.assignedCount': -1 } }
  );
}

// Gives back the seat of every schedule entry ({ offering, slotId }).
// Call it AFTER the entries were removed from the schedule, e.g. when a course leaves a draft.
export async function releaseEntrySeats(entries) {
  for (const entry of entries) await releaseSeat(entry.offering, entry.slotId);
}