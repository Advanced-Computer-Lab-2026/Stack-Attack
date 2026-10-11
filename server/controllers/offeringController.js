import mongoose from 'mongoose';
import Offering from '../models/Offering.js';
import Course from '../models/Course.js';
import Term from '../models/Term.js';
import Schedule from '../models/Schedule.js';
import { slotsClash } from '../models/Slot.js';
import { AppError } from '../middleware/errorHandler.js';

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

// assignedCount only changes when students are assigned, never from a request
const cleanSlot = ({ assignedCount, _id, ...slot } = {}) => slot;

async function findOffering(id) {
  const offering = await Offering.findById(id);
  if (!offering) throw new AppError('Offering not found', 404);
  return offering;
}

export async function listOfferings(req, res) {
  const filter = req.query.term ? { term: req.query.term } : {};
  const items = await Offering.find(filter).populate('course', 'code name creditHours').sort({ createdAt: 1 });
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
