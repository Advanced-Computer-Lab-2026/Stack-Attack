import mongoose from 'mongoose';

/**
 * Slot Schema
 * Represents a specific time and location for a part of a course offering.
 */
const slotSchema = new mongoose.Schema({
  offering: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Offering',
    required: [true, 'A slot must belong to a course offering']
  },
  slotType: {
    type: String,
    required: [true, 'Slot type is required'],
    enum: {
      values: ['Lecture', 'Tutorial', 'Lab'],
      message: '{VALUE} is not a supported slot type'
    }
  },
  day: {
    type: String,
    required: [true, 'Day of the week is required'],
    enum: {
      values: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
      message: '{VALUE} is not a valid day'
    }
  },
  startTime: {
    type: String,
    required: [true, 'Start time is required'],
    match: [/^([01]\d|2[0-3]):([0-5]\d)$/, 'Time must be in HH:mm format (e.g., 08:30)']
  },
  endTime: {
    type: String,
    required: [true, 'End time is required'],
    match: [/^([01]\d|2[0-3]):([0-5]\d)$/, 'Time must be in HH:mm format (e.g., 09:30)']
  },
  room: {
    type: String,
    required: [true, 'Room identifier is required (e.g., Room 101)'],
    trim: true
  },
  group: {
    type: String,
    trim: true
  }
}, {
  timestamps: true
});

slotSchema.index({ offering: 1 });
slotSchema.index({ day: 1, startTime: 1, endTime: 1, room: 1 });

export default mongoose.model('Slot', slotSchema);
