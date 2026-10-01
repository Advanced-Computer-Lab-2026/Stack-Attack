import mongoose from 'mongoose';

/**
 * Offering Schema
 * Represents a specific instance of a Course being taught in a specific Term.
 */
const offeringSchema = new mongoose.Schema({
  course: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Course',
    required: [true, 'An offering must be linked to a course in the catalogue']
  },
  term: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Term',
    required: [true, 'An offering must be linked to an academic term']
  },
  section: {
    type: String,
    required: [true, 'Section identifier is required (e.g., Sec 1, Sec A)'],
    trim: true
  },
  isPublished: {
    type: Boolean,
    default: false
  },
  totalCapacity: {
    type: Number,
    required: [true, 'Total seat capacity is required'],
    min: [1, 'Capacity must be at least 1']
  },
  instructor: {
    type: String,
    trim: true
  }
}, {
  timestamps: true
});

offeringSchema.index({ course: 1, term: 1, section: 1 }, { unique: true });

export default mongoose.model('Offering', offeringSchema);
