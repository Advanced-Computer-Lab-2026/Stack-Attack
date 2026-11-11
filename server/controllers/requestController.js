// requestController.js — logic for /api/requests
// Owner: Member 7 — Requests, Payments & Graduation
//
// Bachelor project (Req 60):
//   GET    /api/requests/bachelor-projects/:studentId   eligibility + current project (for the screen)
//   POST   /api/requests/bachelor-projects              add the project, choose Winter or Spring
//
// Mandatory list after removals (Req 61 + 69):
//   GET    /api/requests/mandatory-courses/:studentId   failed/unattended courses MINUS approved removals
//
// Mandatory-course removal requests (Req 64-69):
//   64  advisor submits a request           POST   /api/requests/mandatory-removals
//   65  coordinator lists requests          GET    /api/requests/mandatory-removals
//   66  ...with search  (?search=)          (same endpoint)
//   67  ...with filters (?status= &advisor= &from= &to=)
//   68  coordinator opens one request       GET    /api/requests/mandatory-removals/:id
//   69  coordinator approves / rejects      PATCH  /api/requests/mandatory-removals/:id/decision
//
// Slot-change and extra-hours requests will also live in this file; keep each group together.

import mongoose from 'mongoose';
import AcademicRecord from '../models/AcademicRecord.js';
import BachelorProjectChoice from '../models/BachelorProjectChoice.js';
import Course from '../models/Course.js';
import MandatoryCourseRemoval, {
  REMOVAL_STATUSES,
  REMOVAL_REASON_TYPES,
} from '../models/MandatoryCourseRemoval.js';
import Schedule from '../models/Schedule.js';
import Term from '../models/Term.js';
import User from '../models/User.js';
import { AppError } from '../middleware/errorHandler.js';
import { ROLES, STUDENT_TYPES } from '../utils/constants.js';
import { getCourseOutcomes } from '../utils/academicOutcomes.js';
import {
  BACHELOR_PROJECT_SEASONS,
  MAX_COURSES_WITH_PROJECT,
  checkBachelorCourseLimits,
  getBachelorProjectEligibility,
} from '../utils/bachelorProject.js';
import { parseDateBoundary } from '../utils/cairoDates.js';
import { getMandatoryCandidates } from '../utils/mandatoryRemovals.js';
import notify from '../utils/notify.js';
import { releaseSeat } from '../utils/seats.js';

// A schedule counts as "unprocessed" until a staff member processes it (Req 81)
const UNPROCESSED_SCHEDULE_STATUSES = ['Draft', 'Reopened', 'Ready for Student Review'];
// Staff may only build a schedule while it is a draft (same rule as Req 76-78)
const EDITABLE_SCHEDULE_STATUSES = ['Draft', 'Reopened'];

const isId = (v) => mongoose.isValidObjectId(v);
const str = (v) => (typeof v === 'string' ? v.trim() : ''); // rejects objects like { "$ne": "" }
const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

async function currentTerm() {
  const term = await Term.findOne({ isCurrent: true });
  if (!term) throw new AppError('No active academic term found', 404);
  return term;
}

async function findAdvisingStudent(studentId) {
  if (!isId(studentId)) throw new AppError('A valid student is required', 400);
  const student = await User.findById(studentId);
  if (!student || student.role !== ROLES.STUDENT) throw new AppError('Student not found', 404);
  if (student.studentType !== STUDENT_TYPES.ADVISING) {
    throw new AppError('Only advising students have an advising schedule', 400);
  }
  return student;
}

// ======================================================================
// Req 60 — bachelor project
// ======================================================================

// @desc    Eligibility and current project of an advising student (what the Req 60 screen needs)
// @route   GET /api/requests/bachelor-projects/:studentId
export const getBachelorProjectInfo = async (req, res) => {
  const student = await findAdvisingStudent(req.params.studentId);
  const term = await currentTerm();
  const [eligibility, project] = await Promise.all([
    getBachelorProjectEligibility(student),
    BachelorProjectChoice.findOne({ student: student._id, term: term._id }),
  ]);
  res.json({ eligibility, bachelorProject: project, seasons: BACHELOR_PROJECT_SEASONS, limitsWithProject: MAX_COURSES_WITH_PROJECT });
};

// @desc    Add the bachelor project to an eligible student's draft schedule and choose Winter or Spring.
//          Calling it again with another season changes the season (the draft must still be editable).
//          Courses taken with the project count as EXTRA hours (extra-hours approval + payment flow).
// @route   POST /api/requests/bachelor-projects
// @body    { student: <user _id>, season: 'Winter' | 'Spring' }
export const addBachelorProject = async (req, res) => {
  const { student: studentId, season } = req.body ?? {};
  if (!BACHELOR_PROJECT_SEASONS.includes(season)) {
    throw new AppError(`season must be one of: ${BACHELOR_PROJECT_SEASONS.join(', ')}`, 400);
  }

  const student = await findAdvisingStudent(studentId);
  const term = await currentTerm();

  const schedule = await Schedule.findOne({ student: student._id, term: term._id, kind: 'advising' });
  if (!schedule) throw new AppError('This student has no draft schedule for this term yet', 404);
  if (!EDITABLE_SCHEDULE_STATUSES.includes(schedule.status)) {
    throw new AppError(`The schedule is "${schedule.status}" and can no longer be edited here`, 409);
  }

  const eligibility = await getBachelorProjectEligibility(student);
  if (!eligibility.eligible) {
    return res.status(400).json({ message: 'The student is not eligible for the bachelor project', eligibility });
  }

  // With the project: at most 2 core + 2 humanities, 4 courses in total (checked on what is in the draft now)
  const courseIds = [...new Set(schedule.entries.map((e) => String(e.course)))];
  const courses = await Course.find({ _id: { $in: courseIds } }).select('code courseType');
  const limits = checkBachelorCourseLimits(courses);
  if (!limits.ok) {
    return res.status(400).json({
      message: `The draft has too many courses to add the bachelor project: ${limits.problems.join('; ')}`,
      limits,
    });
  }

  const upsert = () =>
    BachelorProjectChoice.findOneAndUpdate(
      { student: student._id, term: term._id },
      { $set: { season, addedBy: req.user._id } },
      { upsert: true, new: true, setDefaultsOnInsert: true, includeResultMetadata: true }
    );
  let result;
  try {
    result = await upsert();
  } catch (err) {
    if (err.code !== 11000) throw err; // two simultaneous first-time adds: retry once, it now updates
    result = await upsert();
  }
  const created = !result.lastErrorObject?.updatedExisting;

  res.status(created ? 201 : 200).json({
    message: created ? 'Bachelor project added' : 'Bachelor project season updated',
    bachelorProject: result.value,
    note: 'Courses taken with the project are treated as extra hours (extra-hours approval and payment flow)',
  });
};

// ======================================================================
// Req 61 + 69 — the mandatory list AFTER approved removals
// ======================================================================

// @desc    Failed / unattended courses the student must still take, WITHOUT the ones whose removal the
//          coordinator approved for the current term (Req 69). Use this list when building the draft
//          (Req 63): GET /api/academic/mandatory-courses is the raw Sprint 1 list and still shows them.
// @route   GET /api/requests/mandatory-courses/:studentId
export const getEffectiveMandatoryCourses = async (req, res) => {
  const student = await findAdvisingStudent(req.params.studentId);
  const term = await Term.findOne({ isCurrent: true }); // no current term: nothing can have been removed
  const { items, removedByApproval } = await getMandatoryCandidates(student, term?._id);
  res.json({ term: term && { id: term._id, academicYear: term.academicYear, season: term.season }, items, total: items.length, removedByApproval });
};

// ======================================================================
// Req 64-69 — mandatory-course removal requests
// ======================================================================

const populateRequest = (query) =>
  query
    .populate({ path: 'student', model: User, select: 'fullName email studentId major currentSemester completedHours gpa academicStanding' })
    .populate({ path: 'course', model: Course, select: 'code name creditHours courseType' })
    .populate({ path: 'advisor', model: User, select: 'fullName email' })
    .populate({ path: 'respondedBy', model: User, select: 'fullName email' })
    .populate({ path: 'term', model: Term, select: 'academicYear season' });

// Has the student already used the first / second makeup for this course in its latest attempt year?
// (A makeup used in an older attempt does not count: a new failed attempt earns new makeups.)
async function makeupsUsed(studentId, courseId) {
  const attempts = await AcademicRecord.find({ student: studentId, course: courseId }).select('academicYear term');
  if (attempts.length === 0) return { first: false, second: false, year: null };
  const year = attempts.map((a) => a.academicYear).sort().at(-1);
  const inYear = attempts.filter((a) => a.academicYear === year);
  return {
    first: inYear.some((a) => a.term === 'First Makeup'),
    second: inYear.some((a) => a.term === 'Second Makeup'),
    year,
  };
}

// Req 120: tell every active coordinator. Best effort: a notification problem must never
// undo a request that was already saved.
async function notifyCoordinators(student, course, advisor) {
  try {
    const coordinators = await User.find({ role: ROLES.COORDINATOR, isActive: true }).select('_id');
    await Promise.all(
      coordinators.map((c) =>
        notify(c._id, {
          title: 'Mandatory-course removal request',
          message: `${advisor.fullName} asked to remove ${course.code} from the mandatory courses of ${student.fullName} (${student.studentId}).`,
          type: 'advising',
        })
      )
    );
  } catch (err) {
    console.error('Could not create coordinator notifications:', err.message);
  }
}

// Req 69: approval removes the course from any unprocessed draft schedule of that term.
// Each slot is pulled atomically and its seat given back (same rule as Req 78).
async function removeCourseFromUnprocessedDraft(request) {
  const schedule = await Schedule.findOne({
    student: request.student,
    term: request.term,
    kind: 'advising',
    status: { $in: UNPROCESSED_SCHEDULE_STATUSES },
  });
  if (!schedule) return 0;

  let removed = 0;
  for (const entry of schedule.entries.filter((e) => String(e.course) === String(request.course))) {
    const pulled = await Schedule.findOneAndUpdate(
      {
        _id: schedule._id,
        status: { $in: UNPROCESSED_SCHEDULE_STATUSES }, // never touch a schedule processed in the meantime
        entries: { $elemMatch: { offering: entry.offering, slotId: entry.slotId } },
      },
      { $pull: { entries: { offering: entry.offering, slotId: entry.slotId } }, $inc: { __v: 1 } } // bump: invalidates concurrent Req 76/77 decisions
    );
    if (pulled) {
      await releaseSeat(entry.offering, entry.slotId);
      removed += 1;
    }
  }
  return removed;
}

// @desc    Advisor requests the removal of a mandatory course (Req 64)
// @route   POST /api/requests/mandatory-removals
// @body    { student: <user _id>, course: <course _id>, reasonType, note }
export const createRemovalRequest = async (req, res) => {
  const { student: studentId, course: courseId, reasonType } = req.body ?? {};
  const note = str(req.body?.note);

  if (!isId(courseId)) throw new AppError('A valid student and course are required', 400);
  if (!REMOVAL_REASON_TYPES.includes(reasonType)) {
    throw new AppError(`reasonType must be one of: ${REMOVAL_REASON_TYPES.join(', ')}`, 400);
  }
  if (!note) throw new AppError('A reason is required', 400);
  if (note.length > 1000) throw new AppError('The reason must be at most 1000 characters', 400);

  const student = await findAdvisingStudent(studentId);

  const course = await Course.findById(courseId);
  if (!course) throw new AppError('Course not found', 404);

  const term = await currentTerm();

  // The course must really be a mandatory candidate (failed or unattended, not passed since)
  const outcomes = await getCourseOutcomes(student._id);
  const cid = String(course._id);
  if (!outcomes.failed.has(cid) && !outcomes.unattended.has(cid)) {
    throw new AppError('This course is not a mandatory course for the student (they have no failed or unattended record for it)', 400);
  }

  // Rules written in Req 64
  const failedCourseCount = outcomes.failedCounted.size;
  const completedHours = student.completedHours ?? 0;
  if (reasonType === 'first_makeup' || reasonType === 'second_makeup') {
    const used = await makeupsUsed(student._id, course._id);
    if (reasonType === 'first_makeup' && used.first) {
      throw new AppError(`The first makeup of this course was already used (${used.year})`, 400);
    }
    if (reasonType === 'second_makeup') {
      if (!(failedCourseCount >= 1 && failedCourseCount <= 2)) {
        throw new AppError('A second makeup is only available to students with one or two failed courses', 400);
      }
      if (used.second) throw new AppError(`The second makeup of this course was already used (${used.year})`, 400);
    }
  }
  if (reasonType === 'deferral_157_hours' && !(completedHours > 157)) {
    throw new AppError('A deferral on this ground requires more than 157 completed hours', 400);
  }

  const existing = await MandatoryCourseRemoval.findOne({
    student: student._id,
    course: course._id,
    term: term._id,
    status: { $in: ['Pending', 'Approved'] },
  });
  if (existing) {
    throw new AppError(
      existing.status === 'Pending'
        ? 'A removal request for this course is already waiting for the coordinator'
        : 'The removal of this course was already approved for this term',
      409
    );
  }

  let request;
  try {
    request = await MandatoryCourseRemoval.create({
      student: student._id,
      course: course._id,
      term: term._id,
      advisor: req.user._id,
      reasonType,
      note,
      snapshot: { failedCourseCount, completedHours },
    });
  } catch (err) {
    // two simultaneous submissions: the unique index lets only one through
    if (err.code === 11000) throw new AppError('A removal request for this course is already waiting for the coordinator', 409);
    throw err;
  }

  await notifyCoordinators(student, course, req.user);

  res.status(201).json({ message: 'Removal request submitted', request });
};

// @desc    List / search / filter removal requests (Req 65, 66, 67)
// @route   GET /api/requests/mandatory-removals
// @query   search   student ID, course code, or advisor name / GUC email (partial matches work)
//          status   Pending | Approved | Rejected
//          advisor  the requesting advisor's user _id
//          from, to submission date range. 'YYYY-MM-DD' means a whole Cairo calendar day.
//          page, limit
export const listRemovalRequests = async (req, res) => {
  const { status, advisor, from, to } = req.query;
  const page = Math.max(1, parseInt(req.query.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 20));
  // Only requests of terms that still exist. After `npm run seed` the old terms are gone, so requests
  // left over from before the reseed never show up (no change to seed.js needed).
  const filter = { term: { $in: await Term.distinct('_id') } };

  if (status) {
    if (!REMOVAL_STATUSES.includes(status)) throw new AppError(`status must be one of: ${REMOVAL_STATUSES.join(', ')}`, 400);
    filter.status = status;
  }
  if (advisor) {
    if (!isId(advisor)) throw new AppError('Invalid advisor id', 400);
    filter.advisor = advisor;
  }
  if (from || to) {
    filter.createdAt = {};
    if (from) {
      const d = parseDateBoundary(from, 'start');
      if (!d) throw new AppError('Invalid "from" date (use YYYY-MM-DD)', 400);
      filter.createdAt.$gte = d;
    }
    if (to) {
      const d = parseDateBoundary(to, 'end');
      if (!d) throw new AppError('Invalid "to" date (use YYYY-MM-DD)', 400);
      filter.createdAt.$lte = d;
    }
  }

  const q = str(req.query.search);
  if (q) {
    const text = new RegExp(escapeRegex(q), 'i');
    // "csen102" must find "CSEN 102": allow optional spaces between letters and digits
    const code = new RegExp(escapeRegex(q).replace(/\s+/g, '\\s*').replace(/([a-z])(\d)/gi, '$1\\s*$2'), 'i');
    const [students, advisors, courses] = await Promise.all([
      User.find({ role: ROLES.STUDENT, studentId: text }).select('_id'),
      User.find({ role: ROLES.ADVISOR, $or: [{ fullName: text }, { email: text }] }).select('_id'),
      Course.find({ code }).select('_id'),
    ]);
    filter.$or = [
      { student: { $in: students.map((u) => u._id) } },
      { advisor: { $in: advisors.map((u) => u._id) } },
      { course: { $in: courses.map((c) => c._id) } },
    ];
  }

  const [docs, total] = await Promise.all([
    populateRequest(MandatoryCourseRemoval.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit)),
    MandatoryCourseRemoval.countDocuments(filter),
  ]);

  res.json({
    items: docs.map((r) => ({
      id: r._id,
      student: r.student && { id: r.student._id, fullName: r.student.fullName, studentId: r.student.studentId },
      course: r.course && { id: r.course._id, code: r.course.code, name: r.course.name },
      advisor: r.advisor && { id: r.advisor._id, fullName: r.advisor.fullName, email: r.advisor.email },
      term: r.term && { id: r.term._id, academicYear: r.term.academicYear, season: r.term.season },
      reasonType: r.reasonType,
      status: r.status,
      submittedAt: r.createdAt,
      respondedAt: r.respondedAt,
    })),
    total,
    page,
    limit,
  });
};

// @desc    Open one removal request with everything the coordinator needs (Req 68)
// @route   GET /api/requests/mandatory-removals/:id
export const getRemovalRequest = async (req, res) => {
  if (!isId(req.params.id)) throw new AppError('Invalid request id', 400);
  const request = await populateRequest(MandatoryCourseRemoval.findById(req.params.id));
  if (!request) throw new AppError('Request not found', 404);
  res.json(request);
};

// @desc    Coordinator approves or rejects a removal request (Req 69)
//          Approval: the course stops being mandatory for that term and leaves unprocessed drafts.
//          Rejection: the course stays mandatory.
// @route   PATCH /api/requests/mandatory-removals/:id/decision
// @body    { decision: 'approve' | 'reject', note }   (the response note is required)
export const decideRemovalRequest = async (req, res) => {
  if (!isId(req.params.id)) throw new AppError('Invalid request id', 400);

  const decision = str(req.body?.decision).toLowerCase();
  if (!['approve', 'reject'].includes(decision)) throw new AppError('decision must be "approve" or "reject"', 400);
  const note = str(req.body?.note);
  if (!note) throw new AppError('A response note is required', 400);
  if (note.length > 1000) throw new AppError('The response note must be at most 1000 characters', 400);

  const status = decision === 'approve' ? 'Approved' : 'Rejected';

  // Only a Pending request can be decided, and only once: if two coordinators click at the
  // same time, the database lets the first update match and the second one finds nothing.
  const request = await MandatoryCourseRemoval.findOneAndUpdate(
    { _id: req.params.id, status: 'Pending' },
    { $set: { status, responseNote: note, respondedBy: req.user._id, respondedAt: new Date() } },
    { new: true }
  );
  if (!request) {
    const exists = await MandatoryCourseRemoval.exists({ _id: req.params.id });
    throw exists ? new AppError('This request has already been decided', 409) : new AppError('Request not found', 404);
  }

  let removedSlots = 0;
  let warning;
  if (status === 'Approved') {
    try {
      removedSlots = await removeCourseFromUnprocessedDraft(request);
    } catch (err) {
      // The approval is saved. If the draft could not be cleaned, an advisor can remove the slots (Req 78).
      console.error('Draft cleanup after approval failed:', err.message);
      warning = 'The request was approved, but the course could not be removed from the draft automatically. Remove its slots from the draft manually.';
    }
  }

  res.json({ message: `Request ${status.toLowerCase()}`, request, removedSlots, ...(warning && { warning }) });
};