import mongoose from 'mongoose';

/**
 * Term Schema
 * Represents an academic term (e.g., "Winter 2026").
 */
const termSchema = new mongoose.Schema({
  name: {
    type: String,
    required: [true, 'Term name is required (e.g., Winter 2026)'],
    unique: true,
    trim: true
  },
  academicYear: {
    type: String,
    required: [true, 'Academic year is required (e.g., 2025/2026)'],
    match: /^\d{4}\/\d{4}$/
  },
  season: {
    type: String,
    required: [true, 'Season is required'],
    enum: ['Winter', 'Spring', 'Summer']
  },
  startDate: {
    type: Date,
    required: [true, 'Start date is required']
  },
  endDate: {
    type: Date,
    required: [true, 'End date is required']
  },
  advisingDeadline: {
    type: Date,
    required: [true, 'Advising deadline is required']
  },
  swapDeadline: {
    type: Date,
    required: [true, 'Swap deadline is required']
  },
  isActive: {
    type: Boolean,
    default: true
  }
}, {
  timestamps: true
});

termSchema.pre('save', function(next) {
  if (this.startDate >= this.endDate) {
    return next(new Error('Start date must be before the end date.'));
  }
  if (this.advisingDeadline < this.startDate) {
    return next(new Error('Advising deadline cannot be before the term starts.'));
  }
  next();
});

export default mongoose.model('Term', termSchema);
