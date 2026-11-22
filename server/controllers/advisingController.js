// advisingController.js — logic for /api/advising
// Owner: Member 6 — Advising Builder
//
// Req 50  list of advising students
// Req 51  search by student ID, full name or GUC email
// Req 52  combinable filters (advisor, major, advising reason, schedule status, pending request)
// Req 53  one student's advising details
// Req 57-58  scheduling preferences: a student saves them before the advising deadline; advisors view them
// Req 62  create a student's advising draft (a Schedule with kind 'advising') for the current term
// Req 63  select the mandatory courses to include in the draft (before any other course)
// Req 70-72  eligible non-mandatory courses: view, add, remove
// Req 73  selected / allowed / extra / remaining credit hours (returned as `hours` with the draft)
// Req 74  save an incomplete schedule as a draft and continue editing it later
// Req 79  all validation issues in the schedule
// Req 80  mark a complete and valid schedule as Ready for Student Review
// Req 81  process a valid schedule (blocked by pending requests or unresolved approvals / payments)
// Req 82  (Member 1) reopen a processed schedule with a reason, so it can be edited again

import mongoose from 'mongoose';
import User from '../models/User.js';
import Term from '../models/Term.js';
import Offering from '../models/Offering.js';
import Preferences from '../models/Preferences.js';
import Schedule from '../models/Schedule.js';
import Course from '../models/Course.js';
import { slotsClash } from '../models/Slot.js';
import AcademicRecord from '../models/AcademicRecord.js';
import MandatoryRemovalRequest from '../models/MandatoryRemovalRequest.js';
import ExtraHoursRequest from '../models/ExtraHoursRequest.js';
import SlotChangeRequest from '../models/SlotChangeRequest.js';
import { AppError } from '../middleware/errorHandler.js';
import {
  ROLES,
  STUDENT_TYPES,
  MAJORS,
  ADVISING_WORKFLOW,
  DAYS,
  RECORD_TERMS,
  PROBATION_HOUR_REDUCTION,
  standardAllowance,
  ACTIVITY_ACTIONS,
  NOTIFICATION_TYPES,
  isEditableSchedule,
} from '../utils/constants.js';
import { cleanPreferenceItems } from '../utils/preferenceValidation.js';
import { setWorkflowStatus } from '../utils/workflow.js';
import logActivity from '../utils/logActivity.js';
import notify from '../utils/notify.js';
import { releaseEntrySeats } from '../utils/seats.js';
import { bachelorLimitProblem, isReversed } from './extraHoursController.js';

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
    mandatoryReviewedAt: schedule.mandatoryReviewedAt ?? null, // Req 63: set once the mandatory step is saved
    readyForReviewAt: schedule.readyForReviewAt ?? null, // Req 80
    processedAt: schedule.processedAt ?? null, // Req 81
    reopenedAt: schedule.reopenedAt ?? null, // Req 82
    reopenReason: schedule.reopenReason || null, // Req 82
    createdAt: schedule.createdAt,
    updatedAt: schedule.updatedAt,
  };
}

// GET /api/advising/students/:studentId/draft
// The student's advising draft for the current term, or draft: null if none yet.
export const getDraft = async (req, res) => {
  const student = req.targetStudent;
  const term = await getCurrentTerm();
  const schedule = await Schedule.findOne({ student: student._id, term: term._id, kind: 'advising' })
    .populate('advisor', 'fullName email')
    .populate('courses.course', 'code name creditHours');
  res.json({
    term: termInfo(term),
    draft: schedule ? draftResponse(schedule) : null,
    hours: schedule ? await hoursSummary(student, term, schedule) : null, // Req 73
  });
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
    hours: await hoursSummary(student, term, schedule), // Req 73
    student: {
      workflowStatus: student.workflowStatus,
      blockingStep: student.blockingStep ?? null,
      workflowUpdatedAt: student.workflowUpdatedAt,
    },
  });
};


// ---------- Req 63: the mandatory courses in the draft ----------
// Failed and unattended courses that were never passed afterwards are mandatory
// (same rule as Req 61), unless a removal request was approved this term (Req 64-69).
// They are chosen BEFORE any other course and use up the student's credit hours first.

const isProbation = (student) => student.academicStanding?.toLowerCase().includes('probation');

// The student's credit-hour allowance for the term.
// Probation: 25% fewer hours, rounded up, never more than the standard allowance.
// Approved extra hours (Razan's ExtraHoursRequest, Req 83) are added in Req 73.
function allowedHours(student) {
  const standard = standardAllowance(student.currentSemester);
  const allowed = isProbation(student)
    ? Math.min(standard, Math.ceil(standard * (1 - PROBATION_HOUR_REDUCTION)))
    : standard;
  return { standard, allowed, probation: Boolean(isProbation(student)) };
}

// The student's advising draft for the current term, or a clear error if there is none yet
async function loadDraft(student, term) {
  const schedule = await Schedule.findOne({ student: student._id, term: term._id, kind: 'advising' })
    .populate('advisor', 'fullName email')
    .populate('courses.course', 'code name creditHours');
  if (!schedule) throw new AppError('Create the draft schedule first', 404);
  return schedule;
}

// Order records the way a transcript reads: oldest year first, then term order
const recordOrder = (a, b) =>
  a.academicYear.localeCompare(b.academicYear) || RECORD_TERMS.indexOf(a.term) - RECORD_TERMS.indexOf(b.term);

// The mandatory-course candidates for this term, each with this term's offering (if any)
async function mandatoryCandidates(student, term) {
  const records = (
    await AcademicRecord.find({ student: student._id }).populate('course', 'code name creditHours offeringSeason')
  )
    .filter((r) => r.course)
    .sort(recordOrder);

  const byCourse = new Map();
  for (const r of records) {
    const id = String(r.course._id);
    if (!byCourse.has(id)) byCourse.set(id, { course: r.course, attempts: [] });
    byCourse.get(id).attempts.push(r);
  }

  // Courses whose removal was approved for this term are no longer mandatory (Req 69)
  const removed = new Set(
    (
      await MandatoryRemovalRequest.find({ student: student._id, term: term._id, status: 'Approved' }).select('course')
    ).map((r) => String(r.course))
  );

  const candidates = [];
  for (const [id, { course, attempts }] of byCourse) {
    if (removed.has(id)) continue;
    if (attempts.some((a) => a.status === 'passed')) continue;
    const failed = attempts.filter((a) => a.status === 'failed' || a.status === 'unattended');
    if (failed.length === 0) continue;
    const last = failed[failed.length - 1];
    candidates.push({ course, failed, last });
  }

  const offerings = await Offering.find({ term: term._id, course: { $in: candidates.map((c) => c.course._id) } });
  const offeringOf = new Map(offerings.map((o) => [String(o.course), o]));

  return candidates
    .map(({ course, failed, last }) => {
      const offering = offeringOf.get(String(course._id));
      const published = Boolean(offering?.isPublished);
      return {
        courseId: course._id,
        code: course.code,
        name: course.name,
        creditHours: course.creditHours,
        reason: last.status, // 'failed' or 'unattended'
        lastAttempt: { academicYear: last.academicYear, term: last.term, grade: last.grade },
        attempts: failed.length,
        offeringId: published ? offering._id : null,
        // Only a course with a PUBLISHED offering this term can be scheduled (Req 27)
        canSelect: published,
        notSelectableReason: published ? null : offering ? 'Offering not published yet' : 'Not offered this term',
      };
    })
    .sort((a, b) => a.code.localeCompare(b.code));
}

// The response the mandatory-courses card uses
async function mandatoryResponse(student, term, schedule) {
  const candidates = await mandatoryCandidates(student, term);
  const chosen = new Set(schedule.courses.filter((c) => c.isMandatory).map((c) => String(c.course?._id ?? c.course)));

  return {
    term: termInfo(term),
    draft: draftResponse(schedule),
    editable: isEditableSchedule(schedule),
    items: candidates.map((c) => ({ ...c, selected: chosen.has(String(c.courseId)) })),
    hours: await hoursSummary(student, term, schedule), // Req 73
  };
}

// GET /api/advising/students/:studentId/draft/mandatory
// The mandatory-course candidates, which ones are in the draft, and the hours they use.
export const getMandatorySelection = async (req, res) => {
  const student = req.targetStudent;
  const term = await getCurrentTerm();
  const schedule = await loadDraft(student, term);
  res.json(await mandatoryResponse(student, term, schedule));
};

// PUT /api/advising/students/:studentId/draft/mandatory     body: { courseIds: ['<course _id>', ...] }
// Replaces the draft's mandatory courses with exactly these. Unchosen ones are taken out
// (with any slots already assigned to them). An empty list is allowed: Req 79 will then
// report the missing mandatory courses. Saving marks the mandatory step as done.
export const saveMandatorySelection = async (req, res) => {
  const student = req.targetStudent;
  const term = await getCurrentTerm();
  const schedule = await loadDraft(student, term);

  if (!isEditableSchedule(schedule)) {
    throw new AppError(`The schedule is "${schedule.status}", so its courses can no longer be changed`, 409);
  }

  const { courseIds } = req.body ?? {};
  if (!Array.isArray(courseIds) || courseIds.some((id) => typeof id !== 'string' || !mongoose.isValidObjectId(id))) {
    throw new AppError('courseIds must be a list of course ids', 400);
  }
  const wanted = [...new Set(courseIds)];

  // Every chosen course must be a selectable mandatory candidate for this term
  const candidates = await mandatoryCandidates(student, term);
  const byId = new Map(candidates.map((c) => [String(c.courseId), c]));
  for (const id of wanted) {
    const c = byId.get(id);
    if (!c) throw new AppError('One of the chosen courses is not a mandatory course for this student', 400);
    if (!c.canSelect) throw new AppError(`${c.code} cannot be added: ${c.notSelectableReason.toLowerCase()}`, 400);
  }

  const mandatory = wanted.map((id) => ({
    course: byId.get(id).courseId,
    offering: byId.get(id).offeringId,
    isMandatory: true,
    isExtra: false,
  }));
  const wantedSet = new Set(wanted);
  const courseIdOf = (c) => String(c.course?._id ?? c.course);

  // Other courses stay (unless the same course is now chosen as mandatory). Mandatory ones go first.
  const others = schedule.courses.filter((c) => !c.isMandatory && !wantedSet.has(courseIdOf(c)));
  schedule.courses = [...mandatory, ...others];

  // Drop slots of courses that are no longer in the draft
  const kept = new Set(schedule.courses.map(courseIdOf));
  const dropped = schedule.entries.filter((e) => !kept.has(String(e.course)));
  schedule.entries = schedule.entries.filter((e) => kept.has(String(e.course)));

  schedule.mandatoryReviewedAt = new Date();
  await schedule.save();
  await releaseEntrySeats(dropped); // their seats go back to the slots (Req 78 rule)
  await schedule.populate('courses.course', 'code name creditHours');

  res.json(await mandatoryResponse(student, term, schedule));
};


// ---------- Req 70-72: the other (non-mandatory) courses in the draft ----------
// 70: list the courses the student is eligible for this term
// 71: add one to the draft (only after the mandatory step, Req 63, and within the hours)
// 72: remove a non-mandatory course (mandatory ones are changed in the Req 63 list)

// Req 73: approved extra hours for this term (ExtraHoursRequest, Req 83-92).
// Only requests that are approved AND applied count: approval alone does not add
// hours (Req 87); they are applied once the student pays or defers (Req 91, 92).
async function approvedExtraHours(student, term) {
  const requests = await ExtraHoursRequest.find({
    student: student._id,
    term: term._id,
    decision: 'Approved',
    hoursApplied: true,
  }).select('requestedHours');
  return requests.reduce((t, r) => t + (r.requestedHours || 0), 0);
}

// Req 73: the four numbers the sheet names, for a draft whose courses are populated
//   selected  = hours of every course in the draft (mandatory + other)
//   allowed   = the standard allowance (25% less on probation)
//   extra     = approved and applied extra hours
//   remaining = allowed + extra - selected (never below 0)
// `total` (allowed + extra) is the real limit used when adding courses.
async function hoursSummary(student, term, schedule) {
  const base = allowedHours(student);
  const extra = await approvedExtraHours(student, term);
  const sum = (list) => list.reduce((t, c) => t + (c.course?.creditHours ?? 0), 0);
  const selected = sum(schedule.courses);
  const total = base.allowed + extra;
  return {
    ...base, // standard, allowed, probation
    extra,
    total,
    mandatory: sum(schedule.courses.filter((c) => c.isMandatory)),
    selected,
    remaining: Math.max(0, total - selected),
    over: selected > total,
  };
}

const COURSE_INFO = 'code name creditHours courseType majors recommendedSemester prerequisites offeringSeason';

// Req 70: the non-mandatory courses this student may take this term
async function eligibleCourses(student, term, schedule) {
  const records = (await AcademicRecord.find({ student: student._id }).populate('course', 'code')).filter(
    (r) => r.course
  );
  const passedCodes = new Set(records.filter((r) => r.status === 'passed').map((r) => r.course.code));
  const currentIds = new Set(records.filter((r) => r.status === 'current').map((r) => String(r.course._id)));
  // Failed / unattended and never passed: these are the mandatory courses (Req 61, 63), not "other" courses
  const failedIds = new Set(
    records
      .filter((r) => (r.status === 'failed' || r.status === 'unattended') && !passedCodes.has(r.course.code))
      .map((r) => String(r.course._id))
  );
  const inDraft = new Set(schedule.courses.map((c) => String(c.course?._id ?? c.course)));

  const offerings = await Offering.find({ term: term._id, isPublished: true }).populate('course', COURSE_INFO);

  return offerings
    .filter((o) => {
      const c = o.course;
      if (!c) return false;
      const id = String(c._id);
      return (
        c.majors.includes(student.major) && // the student's major
        !passedCodes.has(c.code) && // not completed
        !currentIds.has(id) && // not being taken now
        !failedIds.has(id) && // mandatory courses are chosen in Req 63
        c.prerequisites.every((p) => passedCodes.has(p)) && // prerequisites met
        ['Any', term.season].includes(c.offeringSeason) && // offered in this season
        (c.recommendedSemester == null || c.recommendedSemester <= student.currentSemester) // semester progression
      );
    })
    .map((o) => ({
      courseId: o.course._id,
      offeringId: o._id,
      code: o.course.code,
      name: o.course.name,
      creditHours: o.course.creditHours,
      courseType: o.course.courseType,
      recommendedSemester: o.course.recommendedSemester ?? null,
      inDraft: inDraft.has(String(o.course._id)),
    }))
    .sort((a, b) => (a.recommendedSemester ?? 99) - (b.recommendedSemester ?? 99) || a.code.localeCompare(b.code));
}

// The response the "Other courses" card uses
async function otherCoursesResponse(student, term, schedule) {
  const eligible = await eligibleCourses(student, term, schedule);
  const added = schedule.courses
    .filter((c) => !c.isMandatory && c.course)
    .map((c) => ({
      courseId: c.course._id,
      code: c.course.code,
      name: c.course.name,
      creditHours: c.course.creditHours,
      isExtra: c.isExtra,
    }));

  return {
    term: termInfo(term),
    draft: draftResponse(schedule),
    editable: isEditableSchedule(schedule),
    mandatoryDone: Boolean(schedule.mandatoryReviewedAt),
    added,
    eligible: eligible.filter((c) => !c.inDraft),
    hours: await hoursSummary(student, term, schedule),
  };
}

function assertEditable(schedule) {
  if (!isEditableSchedule(schedule)) {
    throw new AppError(`The schedule is "${schedule.status}", so its courses can no longer be changed`, 409);
  }
}

// GET /api/advising/students/:studentId/draft/courses
// Req 70: the eligible courses, and the non-mandatory courses already in the draft
export const getOtherCourses = async (req, res) => {
  const student = req.targetStudent;
  const term = await getCurrentTerm();
  const schedule = await loadDraft(student, term);
  res.json(await otherCoursesResponse(student, term, schedule));
};

// POST /api/advising/students/:studentId/draft/courses     body: { courseId }
// Req 71: add one eligible course. Mandatory courses must be chosen first (Req 63), and the
// course must fit in the remaining hours unless extra hours are approved.
export const addOtherCourse = async (req, res) => {
  const student = req.targetStudent;
  const term = await getCurrentTerm();
  const schedule = await loadDraft(student, term);
  assertEditable(schedule);

  if (!schedule.mandatoryReviewedAt) {
    throw new AppError('Save the mandatory courses first. They are chosen before any other course.', 409);
  }

  const { courseId } = req.body ?? {};
  if (typeof courseId !== 'string' || !mongoose.isValidObjectId(courseId)) {
    throw new AppError('courseId must be a course id', 400);
  }

  const eligible = await eligibleCourses(student, term, schedule);
  const course = eligible.find((c) => String(c.courseId) === courseId);
  if (!course) throw new AppError('This course is not one the student is eligible for this term', 400);
  if (course.inDraft) throw new AppError(`${course.code} is already in the schedule`, 409);

  const hours = await hoursSummary(student, term, schedule);
  if (course.creditHours > hours.remaining) {
    throw new AppError(
      `${course.code} needs ${course.creditHours} credit hours but only ${hours.remaining} remain. ` +
        'Approved extra hours are needed to add it.',
      400
    );
  }

  // Req 60: with the bachelor project the schedule holds at most four courses (two core, two humanities)
  const bachelorProblem = await bachelorLimitProblem(schedule._id, [course.courseId]);
  if (bachelorProblem) throw new AppError(bachelorProblem, 400);

  schedule.courses.push({ course: course.courseId, offering: course.offeringId, isMandatory: false, isExtra: false });
  await schedule.save();
  await schedule.populate('courses.course', 'code name creditHours');

  res.status(201).json(await otherCoursesResponse(student, term, schedule));
};

// DELETE /api/advising/students/:studentId/draft/courses/:courseId
// Req 72: remove a non-mandatory course, and any slots already assigned to it
export const removeOtherCourse = async (req, res) => {
  const student = req.targetStudent;
  const term = await getCurrentTerm();
  const schedule = await loadDraft(student, term);
  assertEditable(schedule);

  const { courseId } = req.params;
  const courseIdOf = (c) => String(c.course?._id ?? c.course);
  const item = schedule.courses.find((c) => courseIdOf(c) === courseId);
  if (!item) throw new AppError('This course is not in the schedule', 404);
  if (item.isMandatory) {
    throw new AppError('Mandatory courses are changed in the mandatory courses list, not here', 400);
  }

  schedule.courses = schedule.courses.filter((c) => courseIdOf(c) !== courseId);
  const dropped = schedule.entries.filter((e) => String(e.course) === courseId);
  schedule.entries = schedule.entries.filter((e) => String(e.course) !== courseId);
  await schedule.save();
  await releaseEntrySeats(dropped); // their seats go back to the slots (Req 78 rule)

  res.json(await otherCoursesResponse(student, term, schedule));
};



// ---------- Req 74: save an incomplete schedule as a draft ----------
// Every change above is already stored, so the draft can always be left and opened again
// later (by the same advisor, another advisor or a coordinator) to continue editing.
// This is the explicit "Save draft" action: it keeps the schedule in 'Draft' (or 'Reopened'), records the
// save time (updatedAt, shown as "Last saved") and confirms it on the page.

// POST /api/advising/students/:studentId/draft/save
export const saveDraft = async (req, res) => {
  const student = req.targetStudent;
  const term = await getCurrentTerm();
  const schedule = await loadDraft(student, term);

  if (!isEditableSchedule(schedule)) {
    throw new AppError(`The schedule is "${schedule.status}", so it can no longer be saved as a draft`, 409);
  }

  // Nothing else changed, so mark the courses as touched: Mongoose then saves and updates updatedAt
  schedule.markModified('courses');
  await schedule.save();

  res.json({ draft: draftResponse(schedule), hours: await hoursSummary(student, term, schedule) });
};


// ---------- Req 79: all validation issues in the schedule ----------
// Each issue is { type, message, blocking }. A blocking issue stops the schedule from
// being marked Ready for Student Review (Req 80) and from being processed (Req 81).
// The checks are the ones the sheet lists: missing mandatory courses, missing required
// slots, prerequisites, unpublished offerings, timetable clashes, capacity, credit hours.

// "2 hours = 1 lecture or 1 tutorial or 1 lab" (curriculum sheet)
const SESSION_HOURS = 2;
const COMPONENTS = [
  { type: 'lecture', hoursField: 'lectureHours' },
  { type: 'tutorial', hoursField: 'tutorialHours' },
  { type: 'lab', hoursField: 'labHours' },
];
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
const describeSlot = (slot) => `${slot.type} group ${slot.groupNumber}, ${slot.day} ${slot.startTime}-${slot.endTime}`;

async function validationIssues(student, term, schedule) {
  const issues = [];
  const add = (type, message, blocking = true) => issues.push({ type, message, blocking });
  const courseIdOf = (c) => String(c.course?._id ?? c.course);

  // ----- Missing mandatory courses (Req 61, 63) -----
  if (!schedule.mandatoryReviewedAt) add('Mandatory courses', 'The mandatory courses have not been saved yet.');
  const inSchedule = new Set(schedule.courses.map(courseIdOf));
  for (const m of await mandatoryCandidates(student, term)) {
    if (inSchedule.has(String(m.courseId))) continue;
    if (m.canSelect) add('Mandatory courses', `${m.code} is mandatory but not in the schedule.`);
    else add('Mandatory courses', `${m.code} is mandatory but cannot be taken this term (${m.notSelectableReason.toLowerCase()}).`, false);
  }

  if (schedule.courses.length === 0) {
    add('Courses', 'The schedule has no courses.');
    return issues;
  }

  // The courses (with their hours and prerequisites) and offerings (with their slots)
  const courseIds = schedule.courses.map(courseIdOf);
  const [courses, offerings, passedRecords] = await Promise.all([
    Course.find({ _id: { $in: courseIds } }).select('code lectureHours tutorialHours labHours prerequisites'),
    Offering.find({ _id: { $in: schedule.courses.map((c) => c.offering) } }),
    AcademicRecord.find({ student: student._id, status: 'passed' }).populate('course', 'code'),
  ]);
  const courseById = new Map(courses.map((c) => [String(c._id), c]));
  const offeringById = new Map(offerings.map((o) => [String(o._id), o]));
  const passedCodes = new Set(passedRecords.filter((r) => r.course).map((r) => r.course.code));

  for (const item of schedule.courses) {
    const course = courseById.get(courseIdOf(item));
    const code = course?.code ?? 'A course';
    const offering = offeringById.get(String(item.offering));

    // ----- Unpublished offerings (Req 27) -----
    if (!offering) {
      add('Offerings', `${code} has no offering this term anymore.`);
      continue;
    }
    if (!offering.isPublished) add('Offerings', `${code}'s offering is not published.`);

    // ----- Prerequisites -----
    const missing = (course?.prerequisites ?? []).filter((p) => !passedCodes.has(p));
    if (missing.length > 0) add('Prerequisites', `${code} needs ${missing.join(', ')}, not passed yet.`);

    // ----- Missing required slots (lecture / tutorial / lab) -----
    const entries = schedule.entries.filter((e) => String(e.course) === courseIdOf(item));
    for (const { type, hoursField } of COMPONENTS) {
      const needed = Math.ceil((course?.[hoursField] ?? 0) / SESSION_HOURS);
      if (needed === 0) continue;
      const assigned = entries.filter((e) => offering.slots.id(e.slotId)?.type === type).length;
      if (assigned < needed) {
        add('Slots', `${code} is missing ${plural(needed - assigned, type)} (${assigned} of ${needed} assigned).`);
      }
    }
  }

  // The assigned slots themselves (for clashes and capacity)
  const assignedSlots = [];
  for (const entry of schedule.entries) {
    const offering = offeringById.get(String(entry.offering));
    const slot = offering?.slots.id(entry.slotId);
    const code = courseById.get(String(entry.course))?.code ?? 'A course';
    if (!slot) {
      add('Slots', `${code} has an assigned slot that no longer exists.`);
      continue;
    }
    assignedSlots.push({ code, slot });

    // ----- Capacity -----
    if (slot.assignedCount > slot.capacity) {
      add('Capacity', `${code} ${describeSlot(slot)} is over capacity (${slot.assignedCount} of ${slot.capacity} seats).`);
    }
  }

  // ----- Timetable clashes -----
  for (let i = 0; i < assignedSlots.length; i += 1) {
    for (let j = i + 1; j < assignedSlots.length; j += 1) {
      const a = assignedSlots[i];
      const b = assignedSlots[j];
      if (slotsClash(a.slot, b.slot)) {
        add('Clashes', `${a.code} ${describeSlot(a.slot)} clashes with ${b.code} ${describeSlot(b.slot)}.`);
      }
    }
  }

  // ----- Allowed or approved credit hours (Req 59, 73) -----
  const hours = await hoursSummary(student, term, schedule);
  if (hours.over) {
    add('Credit hours', `The courses use ${hours.selected} credit hours but only ${hours.total} are allowed.`);
  }

  return issues;
}

// GET /api/advising/students/:studentId/draft/validation
// Req 79: every validation issue, and whether any of them blocks the next steps.
export const getValidation = async (req, res) => {
  const student = req.targetStudent;
  const term = await getCurrentTerm();
  const schedule = await loadDraft(student, term);
  const issues = await validationIssues(student, term, schedule);
  const blocking = issues.filter((i) => i.blocking).length;
  res.json({ issues, blocking, valid: blocking === 0 });
};


// ---------- Req 80 and 81: Ready for Student Review, then Process ----------
// Draft (or Reopened) --80--> Ready for Student Review --81--> Processed
//
// 80 is allowed only when every course has all its lecture, tutorial and lab slots and no
//    blocking validation issue remains (Req 79 checks both). The student can then see the
//    schedule (read-only) and send pre-processing slot-change requests (Req 40).
// 81 finalizes the schedule. Besides Req 79, it is blocked while a slot-change request is
//    Pending, or a required approval or payment choice is unresolved.

const CAN_MARK_READY = ['Draft', 'Reopened'];
const CAN_PROCESS = ['Ready for Student Review'];
// Approved extra hours that are not paid or deferred yet (same list as extraHoursController.js)
const UNSETTLED_EXTRA_HOURS = ['Awaiting Payment Choice', 'Failed', 'Cancelled'];

// Req 80: what stops "Ready for Student Review"
async function readyBlockers(student, term, schedule) {
  if (!CAN_MARK_READY.includes(schedule.status)) {
    return [`The schedule is "${schedule.status}", so it cannot be marked Ready for Student Review.`];
  }
  const issues = await validationIssues(student, term, schedule);
  return issues.filter((i) => i.blocking).map((i) => i.message);
}

// Req 81: what stops processing
async function processBlockers(student, term, schedule) {
  if (!CAN_PROCESS.includes(schedule.status)) {
    return schedule.status === 'Processed'
      ? ['The schedule is already processed.']
      : ['Mark the schedule Ready for Student Review first.'];
  }

  const blockers = [];
  const forTerm = { student: student._id, term: term._id };
  const [pendingSlotChanges, pendingExtra, unsettledExtra, pendingRemovals] = await Promise.all([
    SlotChangeRequest.countDocuments({ schedule: schedule._id, status: 'Pending' }),
    ExtraHoursRequest.countDocuments({ ...forTerm, decision: 'Pending' }),
    // Approved but not paid or deferred yet: no choice made, or the online payment failed or was cancelled
    ExtraHoursRequest.find({
      ...forTerm,
      decision: 'Approved',
      hoursApplied: false,
      settlementStatus: { $in: UNSETTLED_EXTRA_HOURS },
    }).select('settlementStatus'),
    MandatoryRemovalRequest.countDocuments({ ...forTerm, status: 'Pending' }),
  ]);
  if (pendingSlotChanges > 0) blockers.push(`${plural(pendingSlotChanges, 'slot-change request')} still pending.`);
  if (pendingExtra > 0) blockers.push('An extra-hours request is still waiting for approval.');

  // Same rule as extraHoursController.js: a request refunded or cancelled by the coordinator
  // (isReversed) is over and no longer blocks; a failed or cancelled checkout can still be retried
  const unpaid = [];
  for (const r of unsettledExtra) if (!(await isReversed(r))) unpaid.push(r);
  if (unpaid.some((r) => r.settlementStatus === 'Awaiting Payment Choice')) {
    blockers.push("Approved extra hours are still waiting for the student's payment choice.");
  }
  if (unpaid.some((r) => r.settlementStatus !== 'Awaiting Payment Choice')) {
    blockers.push("The student's payment for approved extra hours failed or was cancelled, so they are still unpaid.");
  }

  if (pendingRemovals > 0) blockers.push('A mandatory-course removal request is still waiting for a decision.');

  // A slot-change approval may have changed the slots since Req 80, so check everything again
  const issues = await validationIssues(student, term, schedule);
  for (const issue of issues.filter((i) => i.blocking)) blockers.push(issue.message);

  return blockers;
}

const studentStatus = (student) => ({
  workflowStatus: student.workflowStatus,
  blockingStep: student.blockingStep ?? null,
  workflowUpdatedAt: student.workflowUpdatedAt,
});

// GET /api/advising/students/:studentId/draft/next-steps
// Whether 80 and 81 are allowed right now, and what stops each of them.
export const getNextSteps = async (req, res) => {
  const student = req.targetStudent;
  const term = await getCurrentTerm();
  const schedule = await loadDraft(student, term);
  const [ready, process] = await Promise.all([
    readyBlockers(student, term, schedule),
    processBlockers(student, term, schedule),
  ]);
  res.json({
    status: schedule.status,
    readyForReviewAt: schedule.readyForReviewAt ?? null,
    processedAt: schedule.processedAt ?? null,
    ready: { allowed: ready.length === 0, blockers: ready },
    process: { allowed: process.length === 0, blockers: process },
    // Req 82: only a processed schedule can be reopened
    reopen: { allowed: schedule.status === 'Processed', reopenedAt: schedule.reopenedAt ?? null, reason: schedule.reopenReason || null },
  });
};

// POST /api/advising/students/:studentId/draft/ready
// Req 80: mark the complete, valid schedule Ready for Student Review and tell the student.
export const markReadyForReview = async (req, res) => {
  const student = req.targetStudent;
  const term = await getCurrentTerm();
  const schedule = await loadDraft(student, term);

  const blockers = await readyBlockers(student, term, schedule);
  if (blockers.length > 0) throw new AppError(`Not ready for review yet: ${blockers.join(' ')}`, 409);

  schedule.status = 'Ready for Student Review';
  schedule.readyForReviewAt = new Date();
  await schedule.save();

  await setWorkflowStatus(student, 'Ready for Student Review');
  await notify(student._id, {
    title: 'Schedule ready to review',
    message: `Your ${termName(term)} schedule is ready to review.`,
    type: NOTIFICATION_TYPES.SCHEDULE,
    link: '/my-schedule',
  });

  res.json({ draft: draftResponse(schedule), hours: await hoursSummary(student, term, schedule), student: studentStatus(student) });
};

// POST /api/advising/students/:studentId/draft/process
// Req 81: finalize the schedule, record it in the activity history (Req 123-126) and tell the student.
export const processSchedule = async (req, res) => {
  const student = req.targetStudent;
  const term = await getCurrentTerm();
  const schedule = await loadDraft(student, term);

  const blockers = await processBlockers(student, term, schedule);
  if (blockers.length > 0) throw new AppError(`The schedule cannot be processed yet: ${blockers.join(' ')}`, 409);

  schedule.status = 'Processed';
  schedule.processedAt = new Date();
  schedule.processedBy = req.user._id;
  schedule.version = (schedule.version ?? 0) + 1; // Req 123: v1 the first time, v2 after a reopen...
  await schedule.save();

  await setWorkflowStatus(student, 'Processed');
  await logActivity(req.user, ACTIVITY_ACTIONS.SCHEDULE_PROCESSED, {
    student,
    term: schedule.term,
    scheduleVersion: schedule.version,
    details: `${termName(term)} schedule processed`,
  });
  await notify(student._id, {
    title: 'Schedule processed',
    message: `Your ${termName(term)} schedule is final.`,
    type: NOTIFICATION_TYPES.SCHEDULE,
    link: '/my-schedule',
  });

  res.json({ draft: draftResponse(schedule), hours: await hoursSummary(student, term, schedule), student: studentStatus(student) });
};

// ---------- Req 82 (Member 1): reopen a processed schedule ----------
// Processed --82--> Reopened --(edit, Req 63-79)--> Ready for Student Review (80) --> Processed (81)
// A reason is required; it is kept on the schedule and in the activity history (Req 123-126),
// and the student is told. The courses, slots and seats stay as they were until the
// advisor changes them.

const REOPEN_REASON_MAX = 500;

// POST /api/advising/students/:studentId/draft/reopen   body: { reason }
export const reopenSchedule = async (req, res) => {
  const student = req.targetStudent;
  const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : '';
  if (!reason) throw new AppError('Write why the schedule is being reopened', 400);
  if (reason.length > REOPEN_REASON_MAX) throw new AppError(`The reason can be at most ${REOPEN_REASON_MAX} characters`, 400);

  const term = await getCurrentTerm();
  const schedule = await loadDraft(student, term);

  // Only from Processed, and only once even if two people click at the same time
  const reopened = await Schedule.findOneAndUpdate(
    { _id: schedule._id, status: 'Processed' },
    { $set: { status: 'Reopened', reopenedAt: new Date(), reopenReason: reason } },
    { new: true }
  );
  if (!reopened) {
    throw new AppError(`Only a processed schedule can be reopened. This one is "${schedule.status}".`, 409);
  }

  await setWorkflowStatus(student, 'Reopened', 'Advisor is changing the processed schedule');
  await logActivity(req.user, ACTIVITY_ACTIONS.SCHEDULE_REOPENED, {
    student,
    term: reopened.term,
    scheduleVersion: reopened.version || null, // the processed version that was reopened
    reason,
    details: `${termName(term)} schedule reopened`,
  });
  await notify(student._id, {
    title: 'Schedule reopened',
    message: `Your ${termName(term)} schedule was reopened for changes. Reason: ${reason}`,
    type: NOTIFICATION_TYPES.SCHEDULE,
    link: '/my-schedule',
  });

  const draft = await loadDraft(student, term);
  res.json({ draft: draftResponse(draft), hours: await hoursSummary(student, term, draft), student: studentStatus(student) });
};

// Req 64: the removal requests (requestController.js) use the same mandatory list as Req 63
export { mandatoryCandidates };