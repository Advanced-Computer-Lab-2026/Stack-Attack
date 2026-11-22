import mongoose from 'mongoose';
import Offering from '../models/Offering.js';
import Course from '../models/Course.js';
import Term from '../models/Term.js';
import Schedule from '../models/Schedule.js';
import ScheduleTemplate from '../models/ScheduleTemplate.js';
import { slotsClash } from '../models/Slot.js';
import { AppError } from '../middleware/errorHandler.js';
import { TERM_SEASONS } from '../utils/constants.js';

async function checkRoomClash(termId, slot, ignoreSlotId) {
  const others = await Offering.find({ term: termId, 'slots.room': slot.room });
  for (const off of others) {
    for (const s of off.slots) {
      if (String(s._id) !== String(ignoreSlotId) && s.room === slot.room && slotsClash(s, slot)) {
        throw new AppError(`Room ${slot.room} is already used on ${s.day} ${s.startTime}-${s.endTime}`, 409);
      }
    }
  }
}

// Req 25: a slot that students (or a group schedule) already use may only move to a time
// that does not clash with anything else in those timetables.
async function checkTimetableClash(offering, slot) {
  const has = { entries: { $elemMatch: { offering: offering._id, slotId: slot._id } } };
  const [schedules, templates] = await Promise.all([
    Schedule.find(has).select('student entries').populate('student', 'fullName studentId'),
    ScheduleTemplate.find(has).select('major semester groupNumber entries'),
  ]);
  if (schedules.length === 0 && templates.length === 0) return;

  // every other slot those timetables hold, looked up once
  const otherIds = new Set();
  for (const doc of [...schedules, ...templates]) doc.entries.forEach((e) => otherIds.add(String(e.offering)));
  const offerings = await Offering.find({ _id: { $in: [...otherIds] } }).populate('course', 'code');
  const slotOf = new Map();
  for (const off of offerings) {
    for (const s of off.slots) slotOf.set(`${off._id}:${s._id}`, { slot: s, code: off.course?.code ?? 'another course' });
  }

  const firstClash = (doc) => {
    for (const e of doc.entries) {
      if (String(e.offering) === String(offering._id) && String(e.slotId) === String(slot._id)) continue;
      const other = slotOf.get(`${e.offering}:${e.slotId}`);
      if (other && slotsClash(other.slot, slot)) return other;
    }
    return null;
  };
  const when = `${slot.day} ${slot.startTime}-${slot.endTime}`;
  for (const schedule of schedules) {
    const other = firstClash(schedule);
    if (other) {
      const who = schedule.student ? `${schedule.student.fullName} (${schedule.student.studentId})` : 'a student';
      throw new AppError(`Moving this slot to ${when} clashes with ${other.code} ${other.slot.type} in the timetable of ${who}`, 409);
    }
  }
  for (const template of templates) {
    const other = firstClash(template);
    if (other) {
      throw new AppError(
        `Moving this slot to ${when} clashes with ${other.code} ${other.slot.type} in the ${template.major} semester ${template.semester} group ${template.groupNumber} schedule`,
        409
      );
    }
  }
}

// assignedCount only changes when students are assigned, never from a request
const cleanSlot = ({ assignedCount, _id, ...slot } = {}) => slot;

async function findOffering(id) {
  const offering = await Offering.findById(id);
  if (!offering) throw new AppError('Offering not found', 404);
  return offering;
}

export async function listOfferings(req, res) {
  const filter = req.query.term ? { term: req.query.term } : {};
  const items = await Offering.find(filter)
    .populate('course', 'code name creditHours')
    .populate('copiedFrom', 'academicYear season') // Req 24
    .sort({ createdAt: 1 });
  res.json({ items, total: items.length });
}

export async function getOfferingById(req, res) {
  const offering = await findOffering(req.params.id);
  const populatedOffering = await Offering.findById(offering._id).populate('course', 'code name creditHours');
  res.json(populatedOffering);
}

export async function createOffering(req, res) {
  const { course, term, instructors, eligibleGroups, slots = [] } = req.body;
  if (!mongoose.isValidObjectId(course) || !mongoose.isValidObjectId(term)) {
    throw new AppError('A valid course and term are required', 400);
  }
  if (!(await Course.exists({ _id: course }))) throw new AppError('Course not found', 404);
  if (!(await Term.exists({ _id: term }))) throw new AppError('Term not found', 404);

  // Slots sent with the offering get the same room check as slots added later
  const cleanSlots = (Array.isArray(slots) ? slots : []).map(cleanSlot);
  for (let i = 0; i < cleanSlots.length; i += 1) {
    await checkRoomClash(term, cleanSlots[i]);
    for (let j = 0; j < i; j += 1) {
      if (cleanSlots[i].room === cleanSlots[j].room && slotsClash(cleanSlots[i], cleanSlots[j])) {
        throw new AppError(`Room ${cleanSlots[i].room} is used twice at the same time`, 409);
      }
    }
  }

  const offering = await Offering.create({ course, term, instructors, eligibleGroups, slots: cleanSlots });
  res.status(201).json(offering);
}

export async function updateOffering(req, res) {
  const offering = await findOffering(req.params.id);

  // Req 27: block unpublishing only if THIS offering is in a student's schedule
  if (req.body.isPublished === false && (await Schedule.exists({ 'entries.offering': offering._id }))) {
    throw new AppError('This offering is used in student schedules, so it cannot be unpublished', 409);
  }

  // Only these can be edited here; slots have their own routes (with room checks)
  const { instructors, eligibleGroups, isPublished } = req.body;
  if (instructors !== undefined) offering.instructors = instructors;
  if (eligibleGroups !== undefined) offering.eligibleGroups = eligibleGroups;
  if (isPublished !== undefined) offering.isPublished = isPublished;
  await offering.save();
  res.json(offering);
}

export async function deleteOffering(req, res) {
  const offering = await findOffering(req.params.id);

  const hasAssigned = offering.slots.some(s => s.assignedCount > 0);
  if (hasAssigned) {
    throw new AppError('Some slots have students assigned. Move them first.', 409);
  }

  await offering.deleteOne();
  res.json({ message: 'Offering deleted' });
}

export async function publishOffering(req, res) {
  const { termId, isPublished } = req.body;
  if (!termId || typeof isPublished !== 'boolean') {
    throw new AppError('termId and isPublished are required', 400);
  }

  if (!isPublished) {
    const ids = await Offering.find({ term: termId }).distinct('_id');
    if (await Schedule.exists({ 'entries.offering': { $in: ids } })) {
      throw new AppError('Some offerings are used in student schedules, so they cannot be unpublished', 409);
    }
  }

  const result = await Offering.updateMany({ term: termId }, { isPublished });
  res.json({ updated: result.modifiedCount });
}

// ---------- Req 24: duplicate offerings from a previous term ----------
//
// POST /api/offerings/duplicate  { academicYear, season, targetTermId }
//
// Copies every offering of the source term (academicYear + season) into the
// target term as an UNPUBLISHED draft. Copied: course, instructors, eligible
// major/semester groups, and each lecture/tutorial/lab slot's group, day,
// times, room and maximum capacity. NOT copied: students (assignedCount
// starts at 0, so remaining capacity = the copied capacity again), schedule
// entries, swap/change requests, publication status or history.
// A course that is already offered in the target term is skipped, never
// overwritten. Room and instructor clashes are flagged, not blocked: the
// Administrator reviews and publishes the drafts afterwards (Req 27).

const slotLabel = (s) => `${s.day} ${s.startTime}-${s.endTime}`;

export async function duplicateOfferings(req, res) {
  const { academicYear, season, targetTermId } = req.body;

  if (!/^\d{4}\/\d{4}$/.test(academicYear || '')) {
    throw new AppError('Choose the source academic year, e.g. 2025/2026', 400);
  }
  if (!TERM_SEASONS.includes(season)) {
    throw new AppError(`Choose the source season: ${TERM_SEASONS.join(', ')}`, 400);
  }
  if (!mongoose.isValidObjectId(targetTermId)) throw new AppError('Choose a valid target term', 400);

  const [source, target] = await Promise.all([
    Term.findOne({ academicYear, season }),
    Term.findById(targetTermId),
  ]);
  if (!source) throw new AppError(`There is no ${season} ${academicYear} term`, 404);
  if (!target) throw new AppError('Target term not found', 404);
  if (String(source._id) === String(target._id)) {
    throw new AppError('The source and target terms must be different', 400);
  }
  if (source.startDate >= target.startDate) {
    throw new AppError('The source must be a previous term (it has to start before the target term)', 400);
  }

  const sourceOfferings = await Offering.find({ term: source._id }).populate('course', 'code name');
  if (sourceOfferings.length === 0) {
    throw new AppError(`${season} ${academicYear} has no course offerings to copy`, 404);
  }

  // What is already in the target term: skip those courses, and check the
  // copies against their slots for room / instructor conflicts.
  const existing = await Offering.find({ term: target._id }).populate('course', 'code');
  const alreadyOffered = new Set(existing.map((o) => String(o.course._id)));

  // Every slot that will be in the target term, used for the clash checks.
  // Each entry: { code, instructors, slot }
  const placed = existing.flatMap((o) =>
    o.slots.map((slot) => ({ code: o.course.code, instructors: o.instructors, slot }))
  );

  const skipped = [];
  const toCreate = [];
  const conflicts = [];

  for (const off of sourceOfferings) {
    if (!off.course) continue; // course was deleted from the catalogue
    const { code, name } = off.course;
    if (alreadyOffered.has(String(off.course._id))) {
      skipped.push({ code, name, reason: 'Already offered in the target term' });
      continue;
    }

    // Only the slot structure is copied. assignedCount defaults to 0.
    const slots = off.slots.map((s) => ({
      type: s.type,
      groupNumber: s.groupNumber,
      day: s.day,
      startTime: s.startTime,
      endTime: s.endTime,
      room: s.room,
      capacity: s.capacity,
    }));

    const warnings = [];
    for (const slot of slots) {
      for (const other of placed) {
        if (!slotsClash(slot, other.slot)) continue;
        if (slot.room === other.slot.room) {
          const text = `Room ${slot.room} on ${slotLabel(slot)} is also used by ${other.code} ${other.slot.type} group ${other.slot.groupNumber}`;
          warnings.push(text);
          conflicts.push({ type: 'room', code, otherCode: other.code, room: slot.room, day: slot.day, time: `${slot.startTime}-${slot.endTime}`, text });
        }
        // An instructor gives the lectures, so two lectures that share an
        // instructor cannot run at the same time.
        if (slot.type === 'lecture' && other.slot.type === 'lecture') {
          for (const person of off.instructors.filter((i) => other.instructors.includes(i))) {
            const text = `${person} lectures ${code} and ${other.code} at the same time (${slotLabel(slot)})`;
            warnings.push(text);
            conflicts.push({ type: 'instructor', code, otherCode: other.code, instructor: person, day: slot.day, time: `${slot.startTime}-${slot.endTime}`, text });
          }
        }
      }
    }

    toCreate.push({
      course: off.course._id,
      term: target._id,
      instructors: off.instructors,
      eligibleGroups: off.eligibleGroups,
      isPublished: false, // every copy is a draft
      slots,
      copiedFrom: source._id,
      copyWarnings: warnings,
    });
    // later copies are checked against this one too
    slots.forEach((slot) => placed.push({ code, instructors: off.instructors, slot }));
  }

  const created = toCreate.length ? await Offering.insertMany(toCreate) : [];
  const codeOf = new Map(sourceOfferings.filter((o) => o.course).map((o) => [String(o.course._id), o.course]));

  res.status(201).json({
    source: { _id: source._id, name: `${source.season} ${source.academicYear}` },
    target: { _id: target._id, name: `${target.season} ${target.academicYear}` },
    created: created.map((o) => ({
      _id: o._id,
      code: codeOf.get(String(o.course)).code,
      name: codeOf.get(String(o.course)).name,
      slots: o.slots.length,
      warnings: o.copyWarnings.length,
    })),
    skipped,
    conflicts,
  });
}

export async function addSlot(req, res) {
  const offering = await findOffering(req.params.id);
  const slot = cleanSlot(req.body);
  await checkRoomClash(offering.term, slot);

  offering.slots.push(slot);
  await offering.save();
  res.status(201).json(offering);
}

export async function updateSlot(req, res) {
  const offering = await findOffering(req.params.id);
  const slot = offering.slots.id(req.params.slotId);
  if (!slot) throw new AppError('Slot not found', 404);

  slot.set(cleanSlot(req.body));
  await checkRoomClash(offering.term, slot, slot._id);
  // only a new day or time can create a clash for the students already in this slot
  if (slot.isModified('day') || slot.isModified('startTime') || slot.isModified('endTime')) {
    await checkTimetableClash(offering, slot);
  }
  await offering.save();
  res.json(offering);
}

export async function deleteSlot(req, res) {
  const offering = await findOffering(req.params.id);
  const slot = offering.slots.id(req.params.slotId);
  if (!slot) throw new AppError('Slot not found', 404);

  if (slot.assignedCount > 0) {
    throw new AppError('Students are assigned to this slot. Move them first.', 409);
  }

  slot.deleteOne();
  await offering.save();
  res.json(offering);
}
