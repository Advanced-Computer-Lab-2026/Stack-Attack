import mongoose from 'mongoose';

/**
 * Course Schema
 * Represents a course in the university's general catalogue.
 */
const courseSchema = new mongoose.Schema({
  code: {
    type: String,
    required: [true, 'Course code is required (e.g., CSEN 101)'],
    unique: true,
    trim: true,
    uppercase: true
  },
  name: {
    type: String,
    required: [true, 'Course name is required'],
    trim: true
  },
  creditHours: {
    type: Number,
    required: [true, 'Credit hours are required'],
    min: [0, 'Credit hours cannot be negative'],
    max: [12, 'Credit hours exceed maximum limit']
  },
  type: {
    type: String,
    required: [true, 'Course type is required'],
    enum: {
      values: ['Core', 'Elective', 'General'],
      message: '{VALUE} is not a supported course type'
    }
  },
  major: {
    type: String,
    required: [true, 'Major is required'],
    trim: true
  },
  semester: {
    type: String,
    required: [true, 'Recommended semester is required'],
    trim: true
  },
  prerequisites: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Course'
  }]
}, {
  timestamps: true
});

courseSchema.index({ name: 'text' });

export default mongoose.model('Course', courseSchema);
