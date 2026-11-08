// advisingController.js — logic for /api/advising
// Owner: Member 6 — Advising Builder
//
// Req 50  list of advising students
// Req 51  search by student ID, full name or GUC email
// Req 52  combinable filters (advisor, major, advising reason, schedule status, pending request)
// Req 53  one student's advising details
// Req 57-58  scheduling preferences: a student saves them before the advising deadline; advisors view them
// Req 62  create a student's advising draft (a Schedule with kind 'advising') for the current term

import mongoose from 'mongoose';
import User from '../models/User.js';
import Term from '../models/Term.js';
import Offering from '../models/Offering.js';
import Preferences from '../models/Preferences.js';
import Schedule from '../models/Schedule.js';
import { AppError } from '../middleware/errorHandler.js';
import { ROLES, STUDENT_TYPES, MAJORS, ADVISING_WORKFLOW, DAYS } from '../utils/constants.js';
import { cleanPreferenceItems } from '../utils/preferenceValidation.js';
import { setWorkflowStatus } from '../utils/workflow.js';

// Req 52 "pending-request type". Slot-change and extra-hours requests are built in
// Sprint 2, so for now a request counts as pending when the student's workflow
// status says so (see utils/workflow.js).
const PENDING_REQUEST_STATUS = {
  'Slot change request': 'Change Request Pending',
  'Extra hours request': 'Pending Approval',
};

// Makes text safe inside a regular expression, so a search for "a.b" means exactly "a.b"
const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// A query-string value as trimmed text. Rejects tricks like ?search[$ne]=x
function queryText(value, name) {
  if (value === undefined || value === '') return undefined;
  if (typeof value !== 'string') throw new AppError(`${name} must be a single text value`, 400);
  return value.trim() || undefined;
}

// GET /api/advising/students
//   ?search=              student ID, full name or GUC email (part of it is enough)
//   &advisor=             an advisor's id, or "me" for "My assigned students"
//   &major=               CSEN or DMET
//   &advisingReason=      exactly one of the reasons stored for students
//   &scheduleStatus=      a workflow status, for example "Not Started"
//   &pendingRequestType=  "Slot change request" or "Extra hours request"
// Filters combine: a student must match all of the ones you give.
// Every advisor (and coordinator) sees ALL advising students, not only their own.
export const listStudents = async (req, res) => {
  const search = queryText(req.query.search, 'search');
  const advisor = queryText(req.query.advisor, 'advisor');
  const major = queryText(req.query.major, 'major');
  const advisingReason = queryText(req.query.advisingReason, 'advisingReason');
  const scheduleStatus = queryText(req.query.scheduleStatus, 'scheduleStatus');
  const pendingRequestType = queryText(req.query.pendingRequestType, 'pendingRequestType');

  const filter = { role: ROLES.STUDENT, studentType: STUDENT_TYPES.ADVISING };

  // Req 51: the text may appear in the student ID, the full name or the email
  if (search) {
    const safe = escapeRegex(search);
    filter.$or = [
      { studentId: { $regex: safe, $options: 'i' } },
      { fullName: { $regex: safe, $options: 'i' } },
      { email: { $regex: safe, $options: 'i' } },
    ];
  }

  // Req 52: "me" means the logged-in advisor, so "My assigned students" is this filter
  if (advisor) {
    const advisorId = advisor === 'me' ? req.user._id : advisor;
    if (!mongoose.isValidObjectId(advisorId)) throw new AppError('advisor is not a valid id', 400);
    filter.advisor = advisorId;
  }

  if (major) {
    if (!MAJORS.includes(major)) throw new AppError(`major must be one of: ${MAJORS.join(', ')}`, 400);
    filter.major = major;
  }

  if (advisingReason) filter.advisingReason = advisingReason;

  if (scheduleStatus) {
    if (!ADVISING_WORKFLOW.includes(scheduleStatus)) {
      throw new AppError('scheduleStatus is not a valid schedule status', 400);
    }
    filter.workflowStatus = scheduleStatus;
  }

  if (pendingRequestType) {
    const status = PENDING_REQUEST_STATUS[pendingRequestType];
    if (!status) {
      throw new AppError(`pendingRequestType must be one of: ${Object.keys(PENDING_REQUEST_STATUS).join(', ')}`, 400);
    }
    // A student has one status, so two different statuses can never match together
    if (filter.workflowStatus && filter.workflowStatus !== status) {
      return res.json({ items: [], total: 0 });
    }
    filter.workflowStatus = status;
  }

  const students = await User.find(filter)
    .select('studentId fullName email major currentSemester advisor advisingReason workflowStatus blockingStep workflowUpdatedAt isActive')
    .populate('advisor', 'fullName email -_id')
    .sort({ fullName: 1 });

  res.json({ items: students, total: students.length });
};

// GET /api/advising/filters — the choices for the filter drop-downs
export const getFilterOptions = async (req, res) => {
  const [advisors, advisingReasons] = await Promise.all([
    User.find({ role: ROLES.ADVISOR, inAdvisingSystem: true }).select('fullName email').sort({ fullName: 1 }),
    User.distinct('advisingReason', {
      role: ROLES.STUDENT,
      studentType: STUDENT_TYPES.ADVISING,
      advisingReason: { $nin: [null, ''] },
    }),
  ]);

  res.json({
    advisors: advisors.map((a) => ({ _id: a._id, fullName: a.fullName, email: a.email })),
    majors: MAJORS,
    advisingReasons: [...advisingReasons].sort(),
    scheduleStatuses: ADVISING_WORKFLOW,
    pendingRequestTypes: Object.keys(PENDING_REQUEST_STATUS),
  });
};


// GET /api/advising/students/:studentId
// The student is already loaded and checked by loadAdvisingStudent
// (middleware/advisingAccess.js): any advising student, for an advisor who is
// still in the advising system or for a coordinator.
export const getStudentDetails = async (req, res) => {
  const student = req.targetStudent;
  await student.populate('advisor', 'fullName email');
  await student.populate('advisorHistory.advisor', 'fullName email');

  // Only the fields the details page needs (no passwords, wallet or tokens)
  res.json({
    _id: student._id,
    studentId: student.studentId,
    fullName: student.fullName,
    email: student.email,
    isActive: student.isActive,
    faculty: student.faculty,
    major: student.major,
    currentSemester: student.currentSemester,
    gpa: student.gpa ?? null,
    completedHours: student.completedHours ?? 0,
    academicStanding: student.academicStanding,
    advisingReason: student.advisingReason ?? null,
    advisor: student.advisor ? { fullName: student.advisor.fullName, email: student.advisor.email } : null,
    advisorHistory: student.advisorHistory.map((h) => ({
      advisor: h.advisor ? { fullName: h.advisor.fullName, email: h.advisor.email } : null,
      assignedAt: h.assignedAt,
      unassignedAt: h.unassignedAt,
    })),
    workflowStatus: student.workflowStatus,
    blockingStep: student.blockingStep ?? null,
    workflowUpdatedAt: student.workflowUpdatedAt ?? null,
  });
};


// ---------- Req 57: a student's scheduling preferences ----------

const termName = (term) => `${term.season} ${term.academicYear}`;

// The current term: the one the preferences belong to
async function getCurrentTerm() {
  const term = await Term.findOne({ isCurrent: true });
  if (!term) throw new AppError('No current term is set yet. Ask the administrator to set one.', 409);
  return term;
}

// The advising deadline is stored as a date. If it has no time (midnight),
// that whole day still counts as "before the deadline".
function deadlineEnd(term) {
  const end = new Date(term.advisingDeadline);
  if (end.getUTCHours() === 0 && end.getUTCMinutes() === 0 && end.getUTCSeconds() === 0 && end.getUTCMilliseconds() === 0) {
    end.setUTCHours(23, 59, 59, 999);
  }
  return end;
}

// A saved Preferences document (or nothing yet) as the response the screens use
function preferencesResponse(student, doc, term) {
  const items = doc ? [...doc.items].sort((a, b) => a.priority - b.priority).map((i) => i.toObject()) : [];
  return {
    studentId: student.studentId,
    term: { name: termName(term), academicYear: term.academicYear, season: term.season },
    advisingDeadline: term.advisingDeadline,
    isOpen: new Date() <= deadlineEnd(term),
    submitted: Boolean(doc),
    items,
    note: doc?.note ?? '',
    updatedAt: doc?.updatedAt ?? null,
  };
}

// GET /api/advising/students/:studentId/preferences
// A student views their own (":studentId" is "me"); an advisor or coordinator views any
// advising student's. The student is loaded by loadAdvisingStudent.
// A student who has not saved anything yet gets submitted: false, not an error.
export const getPreferences = async (req, res) => {
  const student = req.targetStudent;
  const term = await getCurrentTerm();
  const doc = await Preferences.findOne({ student: student._id, term: term._id }).populate('items.course', 'code name');
  res.json(preferencesResponse(student, doc, term));
};

// PUT /api/advising/students/:studentId/preferences     body: { items: [...], note: '...' }
// Saving again replaces the earlier version. Closed after the advising deadline.
export const savePreferences = async (req, res) => {
  const student = req.targetStudent;
  const term = await getCurrentTerm();

  if (new Date() > deadlineEnd(term)) {
    throw new AppError('The advising deadline has passed, so preferences can no longer be changed', 403);
  }

  // Each preference is checked (day, times, group, priority); at least one is required
  const { items, errors } = cleanPreferenceItems(req.body?.items);
  if (errors.length > 0) throw new AppError(errors.join('. '), 400);

  const rawNote = req.body?.note;
  if (rawNote !== undefined && rawNote !== null && typeof rawNote !== 'string') {
    throw new AppError('The note must be text', 400);
  }
  const note = (rawNote ?? '').trim();
  if (note.length > 1000) throw new AppError('The note can be at most 1000 characters', 400);

  // A preferred group must really exist in this term's published offering of that course
  const groupItems = items.filter((i) => i.kind === 'preferredGroup');
  if (groupItems.length > 0) {
    const courseIds = [...new Set(groupItems.map((i) => i.course))];
    const offerings = await Offering.find({ term: term._id, isPublished: true, course: { $in: courseIds } });
    for (const item of groupItems) {
      const offering = offerings.find((o) => String(o.course) === item.course);
      if (!offering || !offering.slots.some((s) => s.groupNumber === item.groupNumber)) {
        throw new AppError(`Group ${item.groupNumber} is not offered for that course this term`, 400);
      }
    }
  }

  // One document per student per term: create it the first time, replace it after that
  const doc = await Preferences.findOneAndUpdate(
    { student: student._id, term: term._id },
    { $set: { items, note } },
    { upsert: true, new: true, runValidators: true, setDefaultsOnInsert: true }
  ).populate('items.course', 'code name');

  res.json(preferencesResponse(student, doc, term));
};

// GET /api/advising/students/:studentId/preferences/options
// The courses and groups a student can choose from (a student cannot read /api/courses).
export const getPreferenceOptions = async (req, res) => {
  const student = req.targetStudent;
  const term = await getCurrentTerm();
  const offerings = await Offering.find({ term: term._id, isPublished: true }).populate('course', 'code name majors');

  const courses = offerings
    .filter((o) => o.course && o.course.majors.includes(student.major))
    .map((o) => ({
      _id: o.course._id,
      code: o.course.code,
      name: o.course.name,
      groups: [...new Set(o.slots.map((s) => s.groupNumber))].sort((a, b) => a - b),
    }))
    .filter((c) => c.groups.length > 0)
    .sort((a, b) => a.code.localeCompare(b.code));

  res.json({ days: DAYS, courses });
};


// ---------- Req 62: the advising draft ----------
// An advising draft is a Schedule with kind 'advising' (models/Schedule.js).
// One per student per term. The preferences (Req 58) are shown next to it on
// the page, as wishes only: they never block creating or building a draft.

const termInfo = (term) => ({ name: termName(term), academicYear: term.academicYear, season: term.season });

// A draft as the response the builder page uses
function draftResponse(schedule) {
  return {
    _id: schedule._id,
    status: schedule.status,
    advisor: schedule.advisor ? { fullName: schedule.advisor.fullName, email: schedule.advisor.email } : null,
    courseCount: schedule.courses?.length ?? 0,
    createdAt: schedule.createdAt,
    updatedAt: schedule.updatedAt,
  };
}

// GET /api/advising/students/:studentId/draft
// The student's advising draft for the current term, or draft: null if none yet.
export const getDraft = async (req, res) => {
  const student = req.targetStudent;
  const term = await getCurrentTerm();
  const schedule = await Schedule.findOne({ student: student._id, term: term._id, kind: 'advising' }).populate(
    'advisor',
    'fullName email'
  );
  res.json({ term: termInfo(term), draft: schedule ? draftResponse(schedule) : null });
};

// POST /api/advising/students/:studentId/draft
// Creates an empty draft for the current term. An advisor or coordinator may do it;
// `advisor` records whoever is building it (the logged-in user).
// Courses are added afterwards (Req 63, 71). Refused if the student already has
// a schedule for this term.
export const createDraft = async (req, res) => {
  const student = req.targetStudent;
  const term = await getCurrentTerm();
  const alreadyExists = `${student.fullName} already has a schedule for ${termName(term)}`;

  if (await Schedule.exists({ student: student._id, term: term._id })) {
    throw new AppError(alreadyExists, 409);
  }

  let schedule;
  try {
    schedule = await Schedule.create({
      student: student._id,
      term: term._id,
      kind: 'advising',
      status: 'Draft',
      advisor: req.user._id,
      courses: [],
      entries: [],
    });
  } catch (err) {
    // Two clicks at the same moment: the unique index (student + term) stops the second one
    if (err.code === 11000) throw new AppError(alreadyExists, 409);
    throw err;
  }

  // The coordinator dashboard status follows the schedule's status
  await setWorkflowStatus(student, 'Draft');
  await schedule.populate('advisor', 'fullName email');

  res.status(201).json({
    term: termInfo(term),
    draft: draftResponse(schedule),
    student: {
      workflowStatus: student.workflowStatus,
      blockingStep: student.blockingStep ?? null,
      workflowUpdatedAt: student.workflowUpdatedAt,
    },
  });
};