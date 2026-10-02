import Offering from '../models/Offering.js';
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
  const offering = await Offering.create(req.body);
  res.status(201).json(offering);
}

export async function updateOffering(req, res) {
  const offering = await findOffering(req.params.id);

  if (req.body.isPublished === false) {
    const ids = await Offering.find({ term: offering.term }).distinct('_id');
    if (await Schedule.exists({ 'entries.offering': { $in: ids } })) {
      throw new AppError('Some offerings are used in student schedules, so they cannot be unpublished', 409);
    }
  }

  offering.set(req.body);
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
  await checkRoomClash(offering.term, req.body);

  offering.slots.push(req.body);
  await offering.save();
  res.status(201).json(offering);
}

export async function updateSlot(req, res) {
  const offering = await findOffering(req.params.id);
  const slot = offering.slots.id(req.params.slotId);
  if (!slot) throw new AppError('Slot not found', 404);

  slot.set(req.body);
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
