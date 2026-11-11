// MandatoryCourseRemoval.js — an advisor asks to remove a mandatory course from a student's schedule
// Owner: Member 7 — Requests, Payments & Graduation (Req 64-69)
//
// (Named MandatoryCourseRemoval on purpose, so it can never clash with another member's model or collection.)
//
// A course is "mandatory" for a student when they failed or did not attend it (AcademicRecord, Req 61).
// An APPROVED request lifts that obligation for ONE term. We never edit the academic record:
// the mandatory list is "failed/unattended courses MINUS approved removals for the term"
// (see utils/mandatoryRemovals.js: getMandatoryCandidates).

import mongoose from 'mongoose';

const { Schema } = mongoose;

export const REMOVAL_STATUSES = Object.freeze(['Pending', 'Approved', 'Rejected']);

// The valid cases listed in Req 64
export const REMOVAL_REASON_TYPES = Object.freeze([
  'first_makeup', // student always gets a first makeup
  'second_makeup', // only with one or two failed courses
  'deferral_157_hours', // student completed more than 157 hours
  'deferral_restricted_pair', // would take a restricted CS / Math / Physics pair in the same term
]);

const removalSchema = new Schema(
  {
    student: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    course: { type: Schema.Types.ObjectId, ref: 'Course', required: true },
    term: { type: Schema.Types.ObjectId, ref: 'Term', required: true },
    advisor: { type: Schema.Types.ObjectId, ref: 'User', required: true }, // who asked

    reasonType: { type: String, enum: REMOVAL_REASON_TYPES, required: true },
    note: { type: String, required: true, trim: true, maxlength: 1000 }, // the advisor's reason

    // Facts at the moment of the request, so the coordinator sees what the advisor saw
    snapshot: {
      type: new Schema({ failedCourseCount: Number, completedHours: Number }, { _id: false }),
      default: undefined,
    },

    status: { type: String, enum: REMOVAL_STATUSES, default: 'Pending' },
    responseNote: { type: String, trim: true, maxlength: 1000 },
    respondedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    respondedAt: { type: Date },
  },
  { timestamps: true } // createdAt = submission date (Req 67)
);

// Only one OPEN request per student + course + term
removalSchema.index(
  { student: 1, course: 1, term: 1 },
  { unique: true, partialFilterExpression: { status: 'Pending' } }
);
removalSchema.index({ status: 1, createdAt: -1 });

export default mongoose.model('MandatoryCourseRemoval', removalSchema);