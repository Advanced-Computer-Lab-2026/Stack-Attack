// slotAssignmentController.js — logic for the slots of an advising draft
// Owner: Member 2 — Slot assignment (built on Member 6's draft builder)
//
// Req 75  view a chosen course's lecture, tutorial and lab slots with remaining capacity
// Req 76  assign a student's lecture, tutorial and lab slots for a course
// Req 77  change an assigned slot
// Req 78  remove an assigned slot
//
// Routes: routes/slotAssignmentRoutes.js, mounted at /api/advising
//   GET    /students/:studentId/draft/courses/:courseId/slots
//   POST   /students/:studentId/draft/courses/:courseId/slots           body { slotIds: [...] }
//   PUT    /students/:studentId/draft/courses/:courseId/slots           body { oldSlotId, newSlotId }
//   DELETE /students/:studentId/draft/courses/:courseId/slots/:slotId
//
// The draft is the student's Schedule (kind 'advising', models/Schedule.js):
//   schedule.courses  the chosen courses (Req 63, 71), each with its offering
//   schedule.entries  the assigned slots: { offering, course, slotId }
// Slots can only be assigned for a course that is already in the draft, and only while the draft is
// still 'Draft', or 'Reopened' after Req 82 (the same rule as Req 63, 71, 72).
//
// GROUPS. A lecture, tutorial or lab GROUP can meet more than once a week (a 4-hour tutorial is two
// sessions). Each session is its own slot, and the sessions of one group share type + groupNumber.
// A student always holds a WHOLE group, one group per type per course, which is exactly what the
// Req 79 check counts (ceil(hours / 2) slots of each type). So every endpoint here works on whole
// groups: give any one slot of a group and all of its sessions are assigned, changed or removed.
//
// SEATS. A seat is taken (utils/seats.js, one atomic step) BEFORE the schedule is written and given
// back after it changes. If anything fails half-way the seats already taken are returned, so a failure
// never leaves a counted seat for a student who does not hold it. Every write to the schedule also
// carries a version lock (`__v`), so a decision made on data someone else just changed is refused with
// 409 instead of being applied.

import Term from '../models/Term.js';
import Schedule from '../models/Schedule.js';
import Offering from '../models/Offering.js';
import Course from '../models/Course.js';
import { slotsClash } from '../models/Slot.js';
import { AppError } from '../middleware/errorHandler.js';
import { SLOT_TYPES, EDITABLE_SCHEDULE_STATUSES, isEditableSchedule } from '../utils/constants.js';
import { takeSeat, releaseSeat } from '../utils/seats.js';

// "2 hours = 1 lecture or 1 tutorial or 1 lab" (curriculum sheet), the same rule Req 79 uses
const SESSION_HOURS = 2;

// Strict: exactly 24 hex characters, so a number, an object or a 12-letter string is refused
const isId = (value) => typeof value === 'string' && /^[0-9a-fA-F]{24}$/.test(value);
const sameId = (a, b) => String(a) === String(b);
const termName = (term) => `${term.season} ${term.academicYear}`;

const describeSlot = (s) => ({
  _id: s._id,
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

// ---------- loading ----------

async function getCurrentTerm() {
  const term = await Term.findOne({ isCurrent: true });
  if (!term) throw new AppError('No current term is set yet. Ask the administrator to set one.', 409);
  return term;
}

// Everything the four endpoints need: the draft, the chosen course and its offering
async function loadContext(req) {
  const student = req.targetStudent; // loaded and access-checked by loadAdvisingStudent
  const { courseId } = req.params;
  if (!isId(courseId)) throw new AppError('Invalid course id', 400);

  const term = await getCurrentTerm();
  const schedule = await Schedule.findOne({ student: student._id, term: term._id, kind: 'advising' });
  if (!schedule) throw new AppError('Create the draft schedule first', 404);

  const item = (schedule.courses ?? []).find((c) => sameId(c.course, courseId));
  if (!item) throw new AppError('This course is not in the schedule. Add it to the draft first', 404);

  const [course, offering] = await Promise.all([
    Course.findById(courseId).select('code name lectureHours tutorialHours labHours'),
    Offering.findById(item.offering),
  ]);
  if (!course) throw new AppError('Course not found', 404);
  if (!offering) throw new AppError(`${course.code} has no offering this term anymore`, 409);

  return { student, term, schedule, course, offering };
}

// Same rule as Req 63, 71, 72: only a schedule in 'Draft' (or 'Reopened', Req 82) can be changed
function assertEditable(schedule) {
  if (!isEditableSchedule(schedule)) {
    throw new AppError(`The schedule is "${schedule.status}", so its slots can no longer be changed`, 409);
  }
}

// Req 27: a course without a published offering cannot be scheduled
function assertPublished(course, offering) {
  if (!offering.isPublished) {
    throw new AppError(`${course.code}'s offering is not published, so it cannot be scheduled`, 409);
  }
}

// ---------- slots and groups ----------

// All sessions of one group
const groupSlots = (offering, type, groupNumber) =>
  offering.slots.filter((s) => s.type === type && s.groupNumber === groupNumber);

// The schedule's entries as [{ entry, slot }] so their times can be compared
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

// The slots this student already holds for ONE type of this course
const heldOfType = (held, courseId, type) =>
  held.filter((h) => sameId(h.entry.course, courseId) && h.slot.type === type);

function assertNoClash(slot, others) {
  const hit = others.find((o) => slotsClash(slot, o));
  if (hit) throw new AppError(`${label(slot)} overlaps with ${label(hit)}`, 400);
}

// How many slots of each type the course needs, and how many the student holds (Req 79 counts the same way)
async function progress(course, offering, schedule) {
  const held = await heldSlots(schedule.entries.filter((e) => sameId(e.course, course._id)));
  const result = {};
  for (const type of SLOT_TYPES) {
    const required = Math.ceil((course[`${type}Hours`] ?? 0) / SESSION_HOURS);
    const assigned = held.filter((h) => h.slot.type === type).length;
    if (required > 0 || assigned > 0) result[type] = { required, assigned, complete: assigned >= required };
  }
  return result;
}

const draftInfo = (schedule) => ({ _id: schedule._id, status: schedule.status, editable: isEditableSchedule(schedule) });
const courseInfo = (course) => ({ _id: course._id, code: course.code, name: course.name });

// ---------- seats and the schedule write ----------

// Takes a seat in every slot, all or nothing. Returns the slot ids it took.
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

// Matches the schedule only if nobody changed it since we read it. A schedule inserted by hand
// (Compass, mongosh) may have no __v at all, so that case is matched too.
const versionLock = (schedule) => (schedule.__v === undefined ? { __v: { $exists: false } } : { __v: schedule.__v });

const toEntry = (offering, course, slot) => ({ offering: offering._id, course: course._id, slotId: slot._id });

const CHANGED_BY_SOMEONE = 'The schedule was changed by someone else. Reload it and try again';

// ---------- Req 75 ----------

// GET /api/advising/students/:studentId/draft/courses/:courseId/slots
// The course's slots, grouped, with remaining capacity. Also shows what the student holds now,
// which groups would clash with their schedule, and how many slots of each type are still missing.
export const getCourseSlots = async (req, res) => {
  const { student, term, schedule, course, offering } = await loadContext(req);
  assertPublished(course, offering);

  const held = await heldSlots(schedule.entries);
  const slotsByType = {};
  const groupsByType = {};

  for (const slot of offering.slots) {
    const item = describeSlot(slot);
    item.assignedToStudent = held.some((h) => sameId(h.entry.course, course._id) && sameId(h.entry.slotId, slot._id));
    // The slots the student holds in THIS type of this course would be replaced, so they are not clashes
    const others = held.filter((h) => !(sameId(h.entry.course, course._id) && h.slot.type === slot.type)).map((h) => h.slot);
    item.clashesWithSchedule = others.some((o) => slotsClash(slot, o));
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
      g.assignedToStudent = g.slots.every((s) => s.assignedToStudent);
      g.clashesWithSchedule = g.slots.some((s) => s.clashesWithSchedule);
    }
  }

  res.json({
    term: { name: termName(term), academicYear: term.academicYear, season: term.season },
    student: { _id: student._id, studentId: student.studentId, fullName: student.fullName },
    course: courseInfo(course),
    draft: draftInfo(schedule),
    progress: await progress(course, offering, schedule),
    slotsByType,
    groupsByType,
  });
};

// ---------- Req 76 ----------

// POST /api/advising/students/:studentId/draft/courses/:courseId/slots     body: { slotIds: ['<slot _id>', ...] }
// Assigns a group of each type given. Give at least one slot id per group; every session of that group is
// assigned. You may assign lecture, tutorial and lab together or one type at a time (Req 79 reports what is missing).
export const assignSlots = async (req, res) => {
  const { schedule, course, offering } = await loadContext(req);
  assertEditable(schedule);
  assertPublished(course, offering);

  const { slotIds } = req.body ?? {};
  if (!Array.isArray(slotIds) || slotIds.length === 0 || slotIds.some((id) => !isId(id))) {
    throw new AppError('slotIds must be a list of slot ids', 400);
  }

  // type -> the one group number the student is taking
  const wanted = new Map();
  for (const id of slotIds) {
    const slot = offering.slots.id(id);
    if (!slot) throw new AppError('One of the slots does not belong to this course', 404);
    if (wanted.has(slot.type) && wanted.get(slot.type) !== slot.groupNumber) {
      throw new AppError(`Choose only one ${slot.type} group per course`, 400);
    }
    wanted.set(slot.type, slot.groupNumber);
  }
  const newSlots = [...wanted].flatMap(([type, groupNumber]) => groupSlots(offering, type, groupNumber));

  const held = await heldSlots(schedule.entries);
  for (const type of wanted.keys()) {
    if (heldOfType(held, course._id, type).length > 0) {
      throw new AppError(`A ${type} group is already assigned for ${course.code}. Change it instead`, 409);
    }
  }
  // Overlaps with what the student already has, and between the new sessions themselves
  newSlots.forEach((slot, i) => {
    assertNoClash(slot, [...held.map((h) => h.slot), ...newSlots.filter((_, j) => j !== i)]);
  });

  const taken = await takeSeats(offering, newSlots);
  try {
    const updated = await Schedule.findOneAndUpdate(
      { _id: schedule._id, status: { $in: EDITABLE_SCHEDULE_STATUSES }, ...versionLock(schedule) },
      { $push: { entries: { $each: newSlots.map((s) => toEntry(offering, course, s)) } }, $inc: { __v: 1 } },
      { new: true }
    );
    if (!updated) throw new AppError(CHANGED_BY_SOMEONE, 409);

    const fresh = await Offering.findById(offering._id);
    res.status(201).json({
      message: 'Slots assigned',
      course: courseInfo(course),
      draft: draftInfo(updated),
      slots: newSlots.map((s) => describeSlot(fresh.slots.id(s._id))),
      progress: await progress(course, offering, updated),
    });
  } catch (err) {
    await releaseSeats(offering, taken);
    throw err;
  }
};

// ---------- Req 77 ----------

// PUT /api/advising/students/:studentId/draft/courses/:courseId/slots     body: { oldSlotId, newSlotId }
// Moves the student from the group they hold to another group of the SAME type. oldSlotId is any slot of the
// current group, newSlotId any slot of the new one. All sessions move together: everything changes or nothing does.
export const changeSlot = async (req, res) => {
  const { schedule, course, offering } = await loadContext(req);
  assertEditable(schedule);
  assertPublished(course, offering);

  const { oldSlotId, newSlotId } = req.body ?? {};
  if (!isId(oldSlotId) || !isId(newSlotId)) throw new AppError('oldSlotId and newSlotId must be slot ids', 400);

  const oldSlot = offering.slots.id(oldSlotId);
  const newSlot = offering.slots.id(newSlotId);
  if (!oldSlot || !newSlot) throw new AppError('Both slots must belong to this course', 404);
  if (oldSlot.type !== newSlot.type) {
    throw new AppError(`A ${oldSlot.type} slot can only be replaced by another ${oldSlot.type} slot`, 400);
  }
  if (oldSlot.groupNumber === newSlot.groupNumber) {
    throw new AppError(`The student is already in ${oldSlot.type} group ${oldSlot.groupNumber}`, 400);
  }

  const held = await heldSlots(schedule.entries);
  const current = heldOfType(held, course._id, oldSlot.type); // the group being left
  if (!current.some((h) => sameId(h.entry.slotId, oldSlotId))) {
    throw new AppError('The student is not assigned to the slot you want to change', 404);
  }
  const newGroup = groupSlots(offering, newSlot.type, newSlot.groupNumber);

  const others = held.filter((h) => !current.includes(h)).map((h) => h.slot);
  newGroup.forEach((slot, i) => assertNoClash(slot, [...others, ...newGroup.filter((_, j) => j !== i)]));

  const taken = await takeSeats(offering, newGroup); // new seats first: if one is full nothing has changed
  const oldIds = current.map((h) => h.slot._id);
  try {
    // ONE update swaps the old group's entries for the new group's, so the schedule is never half-changed
    const updated = await Schedule.findOneAndUpdate(
      { _id: schedule._id, status: { $in: EDITABLE_SCHEDULE_STATUSES }, ...versionLock(schedule) },
      [
        {
          $set: {
            __v: { $add: [{ $ifNull: ['$__v', 0] }, 1] },
            entries: {
              $concatArrays: [
                {
                  $filter: {
                    input: '$entries',
                    cond: { $not: [{ $and: [{ $eq: ['$$this.course', course._id] }, { $in: ['$$this.slotId', oldIds] }] }] },
                  },
                },
                newGroup.map((s) => toEntry(offering, course, s)),
              ],
            },
          },
        },
      ],
      { new: true }
    );
    if (!updated) throw new AppError(CHANGED_BY_SOMEONE, 409);

    await releaseSeats(offering, oldIds); // only now give the old seats back

    const fresh = await Offering.findById(offering._id);
    res.json({
      message: 'Slot changed',
      course: courseInfo(course),
      draft: draftInfo(updated),
      oldSlots: oldIds.map((id) => describeSlot(fresh.slots.id(id))),
      newSlots: newGroup.map((s) => describeSlot(fresh.slots.id(s._id))),
      progress: await progress(course, offering, updated),
    });
  } catch (err) {
    await releaseSeats(offering, taken);
    throw err;
  }
};

// ---------- Req 78 ----------

// DELETE /api/advising/students/:studentId/draft/courses/:courseId/slots/:slotId
// Removes the group the slot belongs to. Every session of that group goes together, so a student never keeps half a group.
export const removeSlot = async (req, res) => {
  const { schedule, course, offering } = await loadContext(req);
  assertEditable(schedule);

  const { slotId } = req.params;
  if (!isId(slotId)) throw new AppError('Invalid slot id', 400);
  const slot = offering.slots.id(slotId);
  if (!slot) throw new AppError('Slot not found in this course', 404);

  const held = await heldSlots(schedule.entries);
  const group = heldOfType(held, course._id, slot.type);
  if (!group.some((h) => sameId(h.entry.slotId, slotId))) {
    throw new AppError('The student is not assigned to that slot', 404);
  }
  const removeIds = group.map((h) => h.slot._id);

  // `new: false` returns the schedule as it was, so we know exactly which seats to give back, even when two
  // people remove the same group at the same moment (the second one matches nothing).
  const before = await Schedule.findOneAndUpdate(
    {
      _id: schedule._id,
      status: { $in: EDITABLE_SCHEDULE_STATUSES },
      entries: { $elemMatch: { course: course._id, slotId: { $in: removeIds } } },
    },
    { $pull: { entries: { course: course._id, slotId: { $in: removeIds } } }, $inc: { __v: 1 } },
    { new: false }
  );
  if (!before) throw new AppError('The student is not assigned to that slot', 404);

  const removedIds = before.entries
    .filter((e) => sameId(e.course, course._id) && removeIds.some((id) => sameId(id, e.slotId)))
    .map((e) => e.slotId);
  await releaseSeats(offering, removedIds);

  const updated = await Schedule.findById(schedule._id);
  const fresh = await Offering.findById(offering._id);
  res.json({
    message: 'Slot removed',
    course: courseInfo(course),
    draft: draftInfo(updated),
    removed: removedIds.map((id) => describeSlot(fresh.slots.id(id))),
    progress: await progress(course, offering, updated),
  });
};