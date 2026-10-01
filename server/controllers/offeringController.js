import Offering from '../models/Offering.js';
import Slot from '../models/Slot.js';

/**
 * OfferingController
 * Handles logic for Course Offerings and Time Slots
 */

export const createOffering = async (req, res) => {
  try {
    const offering = new Offering(req.body);
    await offering.save();

    if (req.body.slots && Array.isArray(req.body.slots)) {
      const slotPromises = req.body.slots.map(slotData => {
        return new Slot({
          ...slotData,
          offering: offering._id
        }).save();
      });
      await Promise.all(slotPromises);
    }

    res.status(201).json({ success: true, data: offering });
  } catch (error) {
    res.status(400).json({ success: false, error: error.message });
  }
};

export const publishOffering = async (req, res) => {
  try {
    const offering = await Offering.findByIdAndUpdate(
      req.params.id,
      { isPublished: true },
      { new: true }
    );
    if (!offering) return res.status(404).json({ success: false, error: 'Offering not found' });
    res.status(200).json({ success: true, data: offering });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
};

export const createSlot = async (req, res) => {
  try {
    const { day, startTime, endTime, room, offering } = req.body;

    const overlap = await Slot.findOne({
      day: day,
      room: room,
      $or: [
        {
          startTime: { $lt: endTime },
          endTime: { $gt: startTime }
        }
      ]
    });

    if (overlap) {
      return res.status(400).json({
        success: false,
        error: `Room ${room} is already occupied on ${day} from ${overlap.startTime} to ${overlap.endTime}`
      });
    }

    const slot = new Slot(req.body);
    await slot.save();
    res.status(201).json({ success: true, data: slot });
  } catch (error) {
    res.status(400).json({ success: false, error: error.message });
  }
};

export const getOfferingsByTerm = async (req, res) => {
  try {
    const { termId } = req.params;
    const offerings = await Offering.find({ term: termId }).populate('course');
    res.status(200).json({ success: true, data: offerings });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
};
