// requestController.js — logic for /api/requests
// Owner: Member 7 — Requests, Payments & Graduation
//
// Slot-change requests (Req 40-48) — Member 4:
//   Req 43  listSlotChangeRequests: an Advisor sees the requests of the advising
//           students assigned to them; a Coordinator sees every advising
//           student's request.
//   Req 44  the same list, searched by student ID, student name or course code
//           (?search=).
//   Req 45  the same list, filtered by status, Advisor, course and submission
//           date (?status= &advisor= &course= &from= &to=).
//   Req 46  getSlotChangeRequest: open one request from those results.

import mongoose from 'mongoose';
import SlotChangeRequest from '../models/SlotChangeRequest.js';
import Offering from '../models/Offering.js';
import User from '../models/User.js';
import Course from '../models/Course.js';
import { ROLES, STUDENT_TYPES, SLOT_CHANGE_STATUSES } from '../utils/constants.js';
import { AppError } from '../middleware/errorHandler.js';

// ---------- slot-change requests ----------

const slotInfo = (slot) =>
  slot
    ? { _id: slot._id, type: slot.type, groupNumber: slot.groupNumber, day: slot.day, startTime: slot.startTime, endTime: slot.endTime, room: slot.room }
    : null;

// One output format for every slot-change list and detail response
function slotChangeResponse(request, offeringsById) {
  const offering = offeringsById.get(String(request.offering));
  const student = request.student;
  return {
    _id: request._id,
    status: request.status,
    submittedAt: request.createdAt,
    student: student
      ? { _id: student._id, fullName: student.fullName, studentId: student.studentId, major: student.major, currentSemester: student.currentSemester }
      : null,
    advisor: request.advisor ? { _id: request.advisor._id, fullName: request.advisor.fullName } : null,
    course: request.course ? { _id: request.course._id, code: request.course.code, name: request.course.name } : null,
    componentType: request.componentType,
    currentSlot: slotInfo(offering?.slots.id(request.currentSlotId)),
    approvedSlot: slotInfo(request.approvedSlotId ? offering?.slots.id(request.approvedSlotId) : null),
    preferenceNote: request.preferenceNote,
    responseNote: request.responseNote,
    respondedBy: request.respondedBy ? { _id: request.respondedBy._id, fullName: request.respondedBy.fullName } : null,
    respondedAt: request.respondedAt,
    withdrawnAt: request.withdrawnAt,
  };
}

// text the user typed, safe to put inside a RegExp
const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// one query value as text ("" when absent); ?status=a&status=b is refused
function queryText(value, name) {
  if (value === undefined) return '';
  if (typeof value !== 'string') throw new AppError(`Give ${name} only once`, 400);
  return value.trim();
}

// "2026-11-07" -> the start (or end) of that day; same rules as the activity history (Req 124)
function parseDay(value, name, endOfDay = false) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new AppError(`${name} must be a date like 2026-11-07`, 400);
  const date = new Date(`${value}T${endOfDay ? '23:59:59.999' : '00:00:00.000'}`);
  const [y, m, d] = value.split('-').map(Number);
  if (Number.isNaN(date.getTime()) || date.getFullYear() !== y || date.getMonth() + 1 !== m || date.getDate() !== d) {
    throw new AppError(`${name} is not a real date`, 400);
  }
  return date;
}

// Req 45: ?status= &advisor= &course= &from= &to=  (all optional, combined with AND)
function slotChangeFilters(query) {
  const status = queryText(query.status, 'status');
  const advisor = queryText(query.advisor, 'advisor');
  const course = queryText(query.course, 'course');
  const from = queryText(query.from, 'from');
  const to = queryText(query.to, 'to');
  const filter = {};

  if (status) {
    if (!SLOT_CHANGE_STATUSES.includes(status)) {
      throw new AppError(`status must be one of: ${SLOT_CHANGE_STATUSES.join(', ')}`, 400);
    }
    filter.status = status;
  }
  if (advisor) {
    if (!mongoose.isValidObjectId(advisor)) throw new AppError('Invalid advisor id', 400);
    filter.advisor = advisor;
  }
  if (course) {
    if (!mongoose.isValidObjectId(course)) throw new AppError('Invalid course id', 400);
    filter.course = course;
  }
  if (from || to) {
    filter.createdAt = {};
    if (from) filter.createdAt.$gte = parseDay(from, 'from');
    if (to) filter.createdAt.$lte = parseDay(to, 'to', true);
    if (from && to && filter.createdAt.$gte > filter.createdAt.$lte) {
      throw new AppError('from must be on or before to', 400);
    }
  }
  return filter;
}

// GET /api/requests/slot-changes  (Advisor, Coordinator)
// Req 43: Advisor -> only requests from the advising students assigned to them;
//         Coordinator -> every advising student's request. Newest first.
// Req 44: ?search=  matches part of the student ID, the student's name or the
//         course code (case-insensitive; "csen701" also finds "CSEN 701").
// Req 45: ?status= &advisor= &course= &from= &to= (submission date, both days included).
// The response also has `filters`: the statuses, and the advisors and courses
// that appear in the requests this user may see (for the filter dropdowns).
export async function listSlotChangeRequests(req, res) {
  const conditions = [];
  const filters = slotChangeFilters(req.query); // validate before any database work

  if (req.user.role === ROLES.ADVISOR) {
    const myStudents = await User.find({
      role: ROLES.STUDENT,
      studentType: STUDENT_TYPES.ADVISING,
      advisor: req.user._id,
    }).distinct('_id');
    conditions.push({ student: { $in: myStudents } });
  }

  const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
  if (search.length > 100) throw new AppError('The search text is too long', 400);
  if (search) {
    const text = new RegExp(escapeRegex(search), 'i');
    // spaces are optional inside a course code: "csen701", "CSEN 701", "csen 7"
    const code = new RegExp(search.replace(/\s+/g, '').split('').map(escapeRegex).join('\\s*'), 'i');
    const [students, courses] = await Promise.all([
      User.find({ role: ROLES.STUDENT, $or: [{ studentId: text }, { fullName: text }] }).distinct('_id'),
      Course.find({ code }).distinct('_id'),
    ]);
    conditions.push({ $or: [{ student: { $in: students } }, { course: { $in: courses } }] });
  }

  // dropdown choices come from everything this user may see, before search/filters
  const visible = req.user.role === ROLES.ADVISOR ? conditions[0] : {};
  const [advisorIds, courseIds] = await Promise.all([
    SlotChangeRequest.distinct('advisor', visible),
    SlotChangeRequest.distinct('course', visible),
  ]);
  const [advisorChoices, courseChoices] = await Promise.all([
    User.find({ _id: { $in: advisorIds } }).select('fullName').sort({ fullName: 1 }),
    Course.find({ _id: { $in: courseIds } }).select('code name').sort({ code: 1 }),
  ]);

  if (Object.keys(filters).length) conditions.push(filters);
  const filter = conditions.length ? { $and: conditions } : {};
  const requests = await SlotChangeRequest.find(filter)
    .populate('student', 'fullName studentId major currentSemester')
    .populate('advisor', 'fullName')
    .populate('respondedBy', 'fullName')
    .populate('course', 'code name')
    .sort({ createdAt: -1 });

  // the slot details (day, time, room) live inside the offering
  const offerings = await Offering.find({ _id: { $in: requests.map((r) => r.offering) } }).select('slots');
  const offeringsById = new Map(offerings.map((o) => [String(o._id), o]));

  const items = requests.map((r) => slotChangeResponse(r, offeringsById));
  res.json({
    items,
    total: items.length,
    filters: {
      statuses: SLOT_CHANGE_STATUSES,
      advisors: advisorChoices.map((a) => ({ _id: a._id, fullName: a.fullName })),
      courses: courseChoices.map((c) => ({ _id: c._id, code: c.code, name: c.name })),
    },
  });
}

// GET /api/requests/slot-changes/:id  (Advisor, Coordinator)
// Req 46: open one request picked from the search / filter results (Req 44, 45).
// Same rule as the list (Req 43): an Advisor may open only requests from the
// advising students assigned to them; a Coordinator may open any.
export async function getSlotChangeRequest(req, res) {
  if (!mongoose.isValidObjectId(req.params.id)) throw new AppError('Invalid request id', 400);

  const request = await SlotChangeRequest.findById(req.params.id)
    .populate('student', 'fullName studentId major currentSemester email academicStanding workflowStatus advisor')
    .populate('advisor', 'fullName')
    .populate('respondedBy', 'fullName')
    .populate('course', 'code name')
    .populate('term', 'season academicYear')
    .populate('schedule', 'status');
  if (!request) throw new AppError('Slot-change request not found', 404);

  if (req.user.role === ROLES.ADVISOR && String(request.student?.advisor) !== String(req.user._id)) {
    throw new AppError('You can only open requests from your own advising students', 403);
  }

  const offering = await Offering.findById(request.offering).select('slots');
  const offeringsById = new Map(offering ? [[String(offering._id), offering]] : []);
  const details = slotChangeResponse(request, offeringsById);
  const { student, term, schedule } = request;

  res.json({
    ...details,
    student: details.student && {
      ...details.student,
      email: student.email,
      academicStanding: student.academicStanding,
      workflowStatus: student.workflowStatus,
    },
    term: term ? { _id: term._id, name: `${term.season} ${term.academicYear}` } : null,
    scheduleStatus: schedule?.status ?? null,
  });
}
