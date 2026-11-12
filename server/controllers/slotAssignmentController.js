// slotAssignmentController.js — slots of an advising student's draft schedule
// Req 75 view a course's slots + remaining capacity
// Req 76 assign lecture / tutorial / lab slots
// Req 77 change an assigned slot
// Req 78 remove an assigned slot
//
// Base path: /api/requests/advising-schedules (mounted by routes/requestRoutes.js)
//
// A draft is the student's Schedule document (kind 'advising', status 'Draft' or 'Reopened').
// Its `entries` are { offering, course, slotId } — one entry per assigned slot.
//
// GROUPS: a lecture / tutorial / lab GROUP can meet more than once a week (a 4-hour tutorial is two
// sessions). The seed stores each session as its own slot with the SAME type and groupNumber.
// A student always holds a WHOLE group, one group per type per course, so every endpoint here
// works on whole groups: pass any one slot of a group and the controller takes all of its sessions.
//
// Concurrency: every write to the schedule carries a VERSION LOCK (`__v`, bumped by each write), so a
// decision made on stale data (a clash check, "no group of this type yet") is rejected with 409 instead of
// being applied. Remove / change also match the exact entries they replace.
//
// Seats: every seat change goes through utils/seats.js (one atomic database step).
// A seat is TAKEN before the schedule is written, and RELEASED after it changed. If anything
// fails half-way we give back the seats we took, so a failure never leaves a counted seat
// for a student who does not have it.

import mongoose from 'mongoose';
import Course from '../models/Course.js';
import Offering from '../models/Offering.js';
import Schedule from '../models/Schedule.js';
import Term from '../models/Term.js';
import User from '../models/User.js';
import { slotsClash } from '../models/Slot.js';
import { AppError } from '../middleware/errorHandler.js';
import { ROLES, STUDENT_TYPES } from '../utils/constants.js';
import { takeSeat, releaseSeat } from '../utils/seats.js';

const EDITABLE_STATUSES = ['Draft', 'Reopened'];
const isId = (v) => mongoose.isValidObjectId(v);
const same = (a, b) => String(a) === String(b);

const describeSlot = (s) => ({
  id: s._id,
  type: s.type,
  groupNumber: s.groupNumber,
  day: s.day,
  startTime: s.startTime,
  endTime: s.endTime,
  room: s.room,
  capacity: s.capacity,
  assignedCount: s.assignedCount,
  remainingCapacity: s.capacity - s.assignedCount,
  isFull: s.assignedCount >= s.capacity,
});

const label = (s) => `${s.type} group ${s.groupNumber} (${s.day} ${s.startTime}-${s.endTime})`;

// All sessions of one group of an offering
const groupSlots = (offering, type, groupNumber) =>
  offering.slots.filter((s) => s.type === type && s.groupNumber === groupNumber);

async function findOffering(offeringId, { mustBePublished = false } = {}) {
  if (!isId(offeringId)) throw new AppError('A valid offeringId is required', 400);
  const offering = await Offering.findById(offeringId);
  if (!offering) throw new AppError('Offering not found', 404);
  if (mustBePublished && !offering.isPublished) {
    throw new AppError('This course offering is not published, so it cannot be scheduled', 400);
  }
  return offering;
}

// The student's editable advising draft for a term
async function loadAdvisingDraft(studentId, termId) {
  if (!isId(studentId)) throw new AppError('Invalid student id', 400);

  const student = await User.findById(studentId);
  if (!student || student.role !== ROLES.STUDENT) throw new AppError('Student not found', 404);
  if (student.studentType !== STUDENT_TYPES.ADVISING) {
    throw new AppError('Only advising students have an advising schedule', 400);
  }

  const schedule = await Schedule.findOne({ student: studentId, term: termId });
  if (!schedule || schedule.kind !== 'advising') {
    throw new AppError('This student has no draft schedule for this term yet', 404);
  }
  if (!EDITABLE_STATUSES.includes(schedule.status)) {
    throw new AppError(`The schedule is "${schedule.status}" and can no longer be edited here`, 409);
  }
  return { student, schedule };
}

// Turns schedule entries into [{ entry, slot }] so we can compare times
async function heldSlots(entries) {
  const ids = [...new Set(entries.map((e) => String(e.offering)))];
  const offerings = await Offering.find({ _id: { $in: ids } });
  const byId = new Map(offerings.map((o) => [String(o._id), o]));
  const out = [];
  for (const entry of entries) {
    const slot = byId.get(String(entry.offering))?.slots.id(entry.slotId);
    if (slot) out.push({ entry, slot });
  }
  return out;
}

const heldOfType = (held, offering, type) =>
  held.filter((h) => same(h.entry.offering, offering._id) && h.slot.type === type);

function assertNoClash(slot, others) {
  const hit = others.find((o) => slotsClash(slot, o));
  if (hit) throw new AppError(`${label(slot)} overlaps with ${label(hit)}`, 400);
}

// Matches the schedule only if nobody changed it since we read it. A schedule inserted by hand
// (Compass, mongosh) may have no __v at all, so that case is matched too.
const versionLock = (schedule) => (schedule.__v === undefined ? { __v: { $exists: false } } : { __v: schedule.__v });

const toEntry = (offering, slot) => ({ offering: offering._id, course: offering.course, slotId: slot._id });

// Takes a seat in every slot, all or nothing. Returns the slots it took (to give back on a later failure).
async function takeSeats(offering, slots) {
  const taken = [];
  try {
    for (const slot of slots) {
      if (!(await takeSeat(offering._id, slot))) throw new AppError(`${label(slot)} is full`, 409);
      taken.push(slot._id);
    }
  } catch (err) {
    for (const id of taken) await releaseSeat(offering._id, id);
    throw err;
  }
  return taken;
}

const releaseSeats = async (offering, slotIds) => {
  for (const id of slotIds) await releaseSeat(offering._id, id);
};

// ---------------------------------------------------------------- Req 75

// Slots of an offering with capacity; with a student, also which ones are held or would clash
async function buildSlotView(offering, studentId) {
  let held = [];
  if (studentId) {
    if (!isId(studentId)) throw new AppError('Invalid student id', 400);
    const schedule = await Schedule.findOne({ student: studentId, term: offering.term });
    if (schedule) held = await heldSlots(schedule.entries);
  }

  const slotsByType = {};
  const groupsByType = {};
  for (const slot of offering.slots) {
    const item = describeSlot(slot);
    if (studentId) {
      item.assignedToStudent = held.some((h) => same(h.entry.offering, offering._id) && same(h.entry.slotId, slot._id));
      // The slots the student holds in THIS type of this course would be replaced, so they are not clashes
      const others = held.filter((h) => !(same(h.entry.offering, offering._id) && h.slot.type === slot.type)).map((h) => h.slot);
      item.clashesWithSchedule = others.some((o) => slotsClash(slot, o));
    }
    (slotsByType[slot.type] ||= []).push(item);

    const groups = (groupsByType[slot.type] ||= []);
    let group = groups.find((g) => g.groupNumber === slot.groupNumber);
    if (!group) groups.push((group = { groupNumber: slot.groupNumber, slots: [] }));
    group.slots.push(item);
  }

  for (const groups of Object.values(groupsByType)) {
    groups.sort((a, b) => a.groupNumber - b.groupNumber);
    for (const g of groups) {
      g.remainingCapacity = Math.min(...g.slots.map((s) => s.remainingCapacity)); // the fullest session decides
      g.isFull = g.slots.some((s) => s.isFull);
      if (studentId) {
        g.assignedToStudent = g.slots.every((s) => s.assignedToStudent);
        g.clashesWithSchedule = g.slots.some((s) => s.clashesWithSchedule);
      }
    }
  }
  return { slotsByType, groupsByType };
}

async function respondWithSlots(res, offering, studentId) {
  await offering.populate({ path: 'course', model: Course, select: 'code name creditHours courseType' });
  res.json({
    offering: { id: offering._id, course: offering.course, term: offering.term, instructors: offering.instructors },
    ...(await buildSlotView(offering, studentId)),
  });
}

// @desc    View one course offering's slots with remaining capacity (Req 75)
//          slotsByType: every slot.   groupsByType: the same slots gathered into groups (what a student attends).
//          Add ?studentId=... to also flag slots / groups already assigned or clashing with the student's schedule.
// @route   GET /api/advising-schedules/offerings/:offeringId/slots
export const getOfferingSlots = async (req, res) => {
  const offering = await findOffering(req.params.offeringId, { mustBePublished: true });
  await respondWithSlots(res, offering, req.query.studentId);
};

// @desc    Same as above, starting from a course instead of an offering (current term unless ?termId=)
// @route   GET /api/advising-schedules/courses/:courseId/slots
export const getCourseSlots = async (req, res) => {
  const { courseId } = req.params;
  const { termId } = req.query;
  if (!isId(courseId)) throw new AppError('Invalid course id', 400);
  if (termId && !isId(termId)) throw new AppError('Invalid term id', 400);

  const term = termId ? await Term.findById(termId) : await Term.findOne({ isCurrent: true });
  if (!term) throw new AppError(termId ? 'Term not found' : 'No active academic term found', 404);

  const offering = await Offering.findOne({ course: courseId, term: term._id });
  if (!offering) throw new AppError('This course has no offering in that term', 404);
  if (!offering.isPublished) throw new AppError('This course offering is not published, so it cannot be scheduled', 400);

  await respondWithSlots(res, offering, req.query.studentId);
};

// ---------------------------------------------------------------- Req 76

// @desc    Assign a group of each given type of a course to a student (Req 76)
//          Pass at least one slotId per group; every session of that group is assigned.
//          You may assign lecture, tutorial and lab together or one type at a time;
//          completeness is checked in Req 79/80.
// @route   POST /api/advising-schedules/students/:studentId/slots
// @body    { offeringId, slotIds: [ ... ] }
export const assignSlots = async (req, res) => {
  const { studentId } = req.params;
  const { offeringId, slotIds } = req.body ?? {};

  if (!Array.isArray(slotIds) || slotIds.length === 0 || !slotIds.every(isId)) {
    throw new AppError('slotIds must be a non-empty list of valid slot ids', 400);
  }

  const offering = await findOffering(offeringId, { mustBePublished: true });

  // type -> the one group number the student is taking
  const wanted = new Map();
  for (const id of slotIds) {
    const slot = offering.slots.id(id);
    if (!slot) throw new AppError(`Slot ${id} does not belong to this offering`, 404);
    if (wanted.has(slot.type) && wanted.get(slot.type) !== slot.groupNumber) {
      throw new AppError(`Choose only one ${slot.type} group per course`, 400);
    }
    wanted.set(slot.type, slot.groupNumber);
  }
  const newSlots = [...wanted].flatMap(([type, groupNumber]) => groupSlots(offering, type, groupNumber));

  const { schedule } = await loadAdvisingDraft(studentId, offering.term);
  const held = await heldSlots(schedule.entries);

  for (const type of wanted.keys()) {
    if (heldOfType(held, offering, type).length > 0) {
      throw new AppError(`A ${type} group is already assigned for this course. Use the change endpoint instead`, 409);
    }
  }
  // Overlaps with what the student already has, and between the new sessions themselves
  newSlots.forEach((slot, i) => {
    assertNoClash(slot, [...held.map((h) => h.slot), ...newSlots.filter((_, j) => j !== i)]);
  });

  const taken = await takeSeats(offering, newSlots);
  try {
    // Version lock: the update only matches if nobody changed this schedule since we read it.
    const updated = await Schedule.findOneAndUpdate(
      { _id: schedule._id, status: { $in: EDITABLE_STATUSES }, ...versionLock(schedule) },
      { $push: { entries: { $each: newSlots.map((s) => toEntry(offering, s)) } }, $inc: { __v: 1 } },
      { new: true }
    );
    if (!updated) throw new AppError('The schedule was changed by someone else. Reload it and try again', 409);

    const fresh = await Offering.findById(offering._id);
    res.status(201).json({
      message: 'Slots assigned',
      schedule: updated,
      slots: newSlots.map((s) => describeSlot(fresh.slots.id(s._id))),
    });
  } catch (err) {
    await releaseSeats(offering, taken);
    throw err;
  }
};

// ---------------------------------------------------------------- Req 77

// @desc    Move a student from the group they hold to another group of the SAME type (Req 77)
//          oldSlotId: any slot of the current group.   newSlotId: any slot of the new group.
//          All sessions move together: either everything changes or nothing does.
// @route   PUT /api/advising-schedules/students/:studentId/slots
// @body    { offeringId, oldSlotId, newSlotId }
export const changeSlot = async (req, res) => {
  const { studentId } = req.params;
  const { offeringId, oldSlotId, newSlotId } = req.body ?? {};

  if (!isId(oldSlotId) || !isId(newSlotId)) throw new AppError('oldSlotId and newSlotId are required', 400);

  const offering = await findOffering(offeringId);
  const oldSlot = offering.slots.id(oldSlotId);
  const newSlot = offering.slots.id(newSlotId);
  if (!oldSlot || !newSlot) throw new AppError('Both slots must belong to this offering', 404);
  if (oldSlot.type !== newSlot.type) {
    throw new AppError(`A ${oldSlot.type} slot can only be replaced by another ${oldSlot.type} slot`, 400);
  }
  if (oldSlot.groupNumber === newSlot.groupNumber) {
    throw new AppError(`The student is already in ${oldSlot.type} group ${oldSlot.groupNumber}`, 400);
  }

  const { schedule } = await loadAdvisingDraft(studentId, offering.term);
  const held = await heldSlots(schedule.entries);

  const current = heldOfType(held, offering, oldSlot.type); // the group being left
  if (!current.some((h) => same(h.entry.slotId, oldSlotId))) {
    throw new AppError('The student is not assigned to the slot you want to change', 404);
  }
  const newGroup = groupSlots(offering, newSlot.type, newSlot.groupNumber);

  const others = held.filter((h) => !current.includes(h)).map((h) => h.slot);
  newGroup.forEach((slot, i) => assertNoClash(slot, [...others, ...newGroup.filter((_, j) => j !== i)]));

  const taken = await takeSeats(offering, newGroup); // new seats first: if one is full nothing has changed
  const oldIds = current.map((h) => h.slot._id);
  try {
    // ONE update replaces the old group's entries with the new group's, so the schedule is never half-changed
    const updated = await Schedule.findOneAndUpdate(
      { _id: schedule._id, status: { $in: EDITABLE_STATUSES }, ...versionLock(schedule) },
      [
        {
          $set: {
            __v: { $add: [{ $ifNull: ['$__v', 0] }, 1] },
            entries: {
              $concatArrays: [
                {
                  $filter: {
                    input: '$entries',
                    cond: { $not: [{ $and: [{ $eq: ['$$this.offering', offering._id] }, { $in: ['$$this.slotId', oldIds] }] }] },
                  },
                },
                newGroup.map((s) => toEntry(offering, s)),
              ],
            },
          },
        },
      ],
      { new: true }
    );
    if (!updated) throw new AppError('The schedule was changed by someone else. Reload it and try again', 409);

    await releaseSeats(offering, oldIds); // only now give the old seats back

    const fresh = await Offering.findById(offering._id);
    res.json({
      message: 'Slot changed',
      schedule: updated,
      oldSlots: oldIds.map((id) => describeSlot(fresh.slots.id(id))),
      newSlots: newGroup.map((s) => describeSlot(fresh.slots.id(s._id))),
    });
  } catch (err) {
    await releaseSeats(offering, taken);
    throw err;
  }
};

// ---------------------------------------------------------------- Req 78

// @desc    Remove the group of one assigned slot from a student's draft (Req 78)
//          Every session of that group is removed together, so a student never keeps half a group.
// @route   DELETE /api/advising-schedules/students/:studentId/slots/:offeringId/:slotId
export const removeSlot = async (req, res) => {
  const { studentId, offeringId, slotId } = req.params;
  if (!isId(slotId)) throw new AppError('Invalid slot id', 400);

  const offering = await findOffering(offeringId);
  const slot = offering.slots.id(slotId);
  if (!slot) throw new AppError('Slot not found in this offering', 404);

  const { schedule } = await loadAdvisingDraft(studentId, offering.term);
  const held = await heldSlots(schedule.entries);

  const group = heldOfType(held, offering, slot.type);
  if (!group.some((h) => same(h.entry.slotId, slotId))) {
    throw new AppError('The student is not assigned to that slot', 404);
  }
  const removeIds = group.map((h) => h.slot._id);

  // `new: false` returns the schedule as it was, so we know exactly which seats to give back,
  // even when two people remove the same group at the same moment (the second one matches nothing).
  const before = await Schedule.findOneAndUpdate(
    {
      _id: schedule._id,
      status: { $in: EDITABLE_STATUSES },
      entries: { $elemMatch: { offering: offering._id, slotId: { $in: removeIds } } },
    },
    { $pull: { entries: { offering: offering._id, slotId: { $in: removeIds } } }, $inc: { __v: 1 } },
    { new: false }
  );
  if (!before) throw new AppError('The student is not assigned to that slot', 404);

  const removedIds = before.entries
    .filter((e) => same(e.offering, offering._id) && removeIds.some((id) => same(id, e.slotId)))
    .map((e) => e.slotId);
  await releaseSeats(offering, removedIds);

  const fresh = await Offering.findById(offering._id);
  res.json({
    message: 'Slot removed',
    removed: removedIds.map((id) => describeSlot(fresh.slots.id(id))),
    schedule: await Schedule.findById(schedule._id),
  });
};