// requestController.js — logic for /api/requests
// Owner: Member 7 — Requests, Payments & Graduation
//
// Slot-change requests (Req 40-48) — Member 4:
//   Req 40  submitSlotChangeRequest: an advising student asks to change one slot of
//           their Ready-for-Student-Review schedule before the advising deadline;
//           listMySlotChangeOptions gives the page the slots (and their ids) to pick from.
//   Req 41  listMySlotChangeRequests: the student's own requests, statuses and the
//           Advisor / Coordinator response (incl. the approved replacement slot).
//   Req 42  withdrawMySlotChangeRequest: withdraw my own request, only while Pending.
//   Req 43  listSlotChangeRequests: an Advisor sees the requests of the advising
//           students assigned to them; a Coordinator sees every advising
//           student's request.
//   Req 44  the same list, searched by student ID, student name or course code
//           (?search=).
//   Req 45  the same list, filtered by status, Advisor, course and submission
//           date (?status= &advisor= &course= &from= &to=).
//   Req 46  getSlotChangeRequest: open one request from those results.
//   Req 47  getSlotChangeAlternatives: the current GROUP next to every other group of the
//           same course and type (all sessions, remaining seats, timetable clashes).
//   Req 48  decideSlotChangeRequest: approve with the exact replacement group (every session
//           moved, seats taken / given back per session, undone on any error) or reject.
//
// Mandatory-course removal requests (Req 64-69) — Member 2:
//   Req 64  createRemovalRequest: an Advisor asks to remove one of an advising student's
//           mandatory courses this term, with a reason type and an explanation.
//   Req 65  listRemovalRequests: the Coordinator sees every request, newest first,
//   Req 66  ... searched by student ID, course code, Advisor name or GUC email (?search=),
//   Req 67  ... filtered by Advisor, status and submission date (?advisor= &status= &from= &to=).
//   Req 68  getRemovalRequest: open one request with what the Coordinator needs to decide.
//   Req 69  decideRemovalRequest: approve or reject with a response note. Approval removes the
//           course from the mandatory list (advisingController.mandatoryCandidates skips approved
//           removals) and from any unprocessed advising schedule; rejection leaves it mandatory.

import mongoose from 'mongoose';
import SlotChangeRequest from '../models/SlotChangeRequest.js';
import Offering from '../models/Offering.js';
import User from '../models/User.js';
import Course from '../models/Course.js';
import Term from '../models/Term.js';
import Schedule from '../models/Schedule.js';
import AcademicRecord from '../models/AcademicRecord.js';
import MandatoryRemovalRequest from '../models/MandatoryRemovalRequest.js';
import { ROLES, STUDENT_TYPES, SLOT_CHANGE_STATUSES, SLOT_TYPES, DAYS } from '../utils/constants.js';
import { slotsClash } from '../models/Slot.js';
import { setWorkflowStatus } from '../utils/workflow.js';
import { REMOVAL_STATUSES, REMOVAL_REASONS, NOTIFICATION_TYPES } from '../utils/constants.js';
import { AppError } from '../middleware/errorHandler.js';
import notify, { notifyMany } from '../utils/notify.js';
import { releaseEntrySeats, takeSeat, releaseSeat } from '../utils/seats.js';
import { mandatoryCandidates } from './advisingController.js';

// ---------- slot-change requests ----------

const slotInfo = (slot) =>
  slot
    ? { _id: slot._id, type: slot.type, groupNumber: slot.groupNumber, day: slot.day, startTime: slot.startTime, endTime: slot.endTime, room: slot.room }
    : null;

// sessions in week order
const byDayTime = (a, b) => DAYS.indexOf(a.day) - DAYS.indexOf(b.day) || a.startTime.localeCompare(b.startTime);

// every session of the group a slot belongs to (a group can meet more than once a week)
const groupOfSlot = (offering, slot) =>
  slot ? offering.slots.filter((s) => s.type === slot.type && s.groupNumber === slot.groupNumber).sort(byDayTime).map(slotInfo) : [];

// One output format for every slot-change list and detail response
function slotChangeResponse(request, offeringsById) {
  const offering = offeringsById.get(String(request.offering));
  const current = offering?.slots.id(request.currentSlotId);
  const approved = request.approvedSlotId ? offering?.slots.id(request.approvedSlotId) : null;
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
    currentSlot: slotInfo(current),
    currentGroupSessions: offering ? groupOfSlot(offering, current) : [],
    approvedSlot: slotInfo(approved),
    approvedGroupSessions: offering ? groupOfSlot(offering, approved) : [],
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

// GET /api/requests/slot-changes/my-slots  (Advising Student)
// Req 40 helper: the groups a student may ask to change (ONE row per course + type: a group can
// meet more than once a week, and Req 48 moves the whole group), with the ids the request needs,
// whether that group already has a pending request, and whether requests are open right now
// (Ready for Student Review + before the deadline).
export async function listMySlotChangeOptions(req, res) {
  const student = req.user;
  if (student.studentType !== STUDENT_TYPES.ADVISING) {
    throw new AppError('Only advising students can request a slot change', 403);
  }
  const term = await Term.findOne({ isCurrent: true });
  if (!term) throw new AppError('No active academic term found', 404);

  const schedule = await Schedule.findOne({ student: student._id, term: term._id, kind: 'advising' });
  const deadlinePassed = new Date() > term.advisingDeadline;
  const ready = schedule?.status === 'Ready for Student Review';
  let reason = null;
  if (!ready) reason = 'You can request a slot change only while your schedule is Ready for Student Review';
  else if (deadlinePassed) reason = 'The advising deadline has passed';

  // students only see their schedule once it is Ready for Student Review (Req 31)
  const visible = schedule && ['Ready for Student Review', 'Processed'].includes(schedule.status);
  const entries = visible ? schedule.entries : [];
  const [offerings, pending] = await Promise.all([
    Offering.find({ _id: { $in: entries.map((e) => e.offering) } }).populate('course', 'code name'),
    SlotChangeRequest.find({ student: student._id, status: 'Pending' }).select('course componentType'),
  ]);
  const byId = new Map(offerings.map((o) => [String(o._id), o]));
  // a pending request blocks the whole group (course + type), not just the session it named
  const pendingGroups = new Set(pending.map((r) => `${r.course}|${r.componentType}`));

  // one row per group: every session the student holds of that course + type, in week order
  const groups = new Map();
  for (const e of entries) {
    const offering = byId.get(String(e.offering));
    const slot = offering?.slots.id(e.slotId);
    if (!slot || !offering.course) continue;
    const key = `${offering.course._id}|${slot.type}`;
    if (!groups.has(key)) {
      groups.set(key, {
        course: { _id: offering.course._id, code: offering.course.code, name: offering.course.name },
        componentType: slot.type,
        sessions: [],
        hasPendingRequest: pendingGroups.has(key),
      });
    }
    groups.get(key).sessions.push(slot);
  }
  const slots = [...groups.values()].map((g) => {
    const sessions = g.sessions.sort(byDayTime).map(slotInfo);
    // currentSlot: the session id the request sends (any session of the group works)
    return { ...g, currentSlot: sessions[0], groupNumber: sessions[0].groupNumber, sessions };
  });

  res.json({
    canRequest: ready && !deadlinePassed,
    reason,
    advisingDeadline: term.advisingDeadline,
    scheduleStatus: schedule?.status ?? null,
    slots,
  });
}

// GET /api/requests/slot-changes/mine  (Advising Student)
// Req 41: my slot-change requests, newest first, with their status (Pending,
// Approved, Rejected, Withdrawn) and the Advisor or Coordinator response; an
// approved request shows the replacement slot.
export async function listMySlotChangeRequests(req, res) {
  if (req.user.studentType !== STUDENT_TYPES.ADVISING) {
    throw new AppError('Only advising students have slot-change requests', 403);
  }

  const requests = await SlotChangeRequest.find({ student: req.user._id })
    .populate('student', 'fullName studentId major currentSemester')
    .populate('advisor', 'fullName')
    .populate('respondedBy', 'fullName role')
    .populate('course', 'code name')
    .populate('term', 'season academicYear')
    .sort({ createdAt: -1 });

  const offerings = await Offering.find({ _id: { $in: requests.map((r) => r.offering) } }).select('slots');
  const offeringsById = new Map(offerings.map((o) => [String(o._id), o]));

  const items = requests.map((r) => ({
    ...slotChangeResponse(r, offeringsById),
    // who answered: "Advisor" or "Coordinator"
    respondedBy: r.respondedBy
      ? { _id: r.respondedBy._id, fullName: r.respondedBy.fullName, role: r.respondedBy.role === ROLES.COORDINATOR ? 'Coordinator' : 'Advisor' }
      : null,
    term: r.term ? `${r.term.season} ${r.term.academicYear}` : null,
  }));
  const counts = Object.fromEntries(SLOT_CHANGE_STATUSES.map((s) => [s, items.filter((i) => i.status === s).length]));
  res.json({ items, total: items.length, counts });
}

// PATCH /api/requests/slot-changes/:id/withdraw  (Advising Student)
// Req 42: withdraw my own PENDING request. An Approved, Rejected or already
// Withdrawn request cannot be withdrawn (again). The check and the change are
// one atomic update, so a withdrawal and an approval (Req 48) can't both win.
export async function withdrawMySlotChangeRequest(req, res) {
  const student = req.user;
  if (student.studentType !== STUDENT_TYPES.ADVISING) {
    throw new AppError('Only advising students have slot-change requests', 403);
  }
  if (!mongoose.isValidObjectId(req.params.id)) throw new AppError('Invalid request id', 400);

  const withdrawn = await SlotChangeRequest.findOneAndUpdate(
    { _id: req.params.id, student: student._id, status: 'Pending' },
    { status: 'Withdrawn', withdrawnAt: new Date() },
    { new: true }
  );

  if (!withdrawn) {
    // another student's request looks the same as a missing one
    const mine = await SlotChangeRequest.findOne({ _id: req.params.id, student: student._id }).select('status');
    if (!mine) throw new AppError('Slot-change request not found', 404);
    throw new AppError(`Only a pending request can be withdrawn; this one is ${mine.status}`, 409);
  }

  // nothing left waiting -> back to reviewing the schedule
  if (!(await SlotChangeRequest.exists({ student: student._id, status: 'Pending' }))) {
    const schedule = await Schedule.findById(withdrawn.schedule).select('status');
    if (schedule?.status === 'Ready for Student Review') await setWorkflowStatus(student, 'Ready for Student Review');
  }

  await withdrawn.populate([
    { path: 'student', select: 'fullName studentId major currentSemester' },
    { path: 'advisor', select: 'fullName' },
    { path: 'course', select: 'code name' },
  ]);
  if (withdrawn.advisor) {
    await notify(withdrawn.advisor._id, {
      title: 'Slot-change request withdrawn',
      message: `${student.fullName} (${student.studentId}) withdrew their ${withdrawn.course?.code ?? ''} ${withdrawn.componentType} slot-change request.`,
      type: NOTIFICATION_TYPES.SLOT_CHANGE,
      link: '/requests',
    });
  }

  const offering = await Offering.findById(withdrawn.offering).select('slots');
  res.json(slotChangeResponse(withdrawn, new Map(offering ? [[String(offering._id), offering]] : [])));
}

// POST /api/requests/slot-changes  (Advising Student)
// body { course, componentType, currentSlotId, preferenceNote? }
// Req 40: ask to change ONE assigned lecture / tutorial / lab slot of the
// completed schedule, only while it is 'Ready for Student Review' and before
// the advising deadline. The student never changes the slot: the request waits
// (Pending) for the Advisor or Coordinator (Req 48), and the Advisor is told.
export async function submitSlotChangeRequest(req, res) {
  const student = req.user;
  if (student.studentType !== STUDENT_TYPES.ADVISING) {
    throw new AppError('Only advising students can request a slot change', 403);
  }

  const { course, componentType, currentSlotId } = req.body;
  if (!mongoose.isValidObjectId(course)) throw new AppError('Choose the course', 400);
  if (!SLOT_TYPES.includes(componentType)) throw new AppError(`Choose the component type: ${SLOT_TYPES.join(', ')}`, 400);
  if (!mongoose.isValidObjectId(currentSlotId)) throw new AppError('Choose the slot you want to change', 400);
  const note = req.body.preferenceNote ?? '';
  if (typeof note !== 'string') throw new AppError('The preference note must be text', 400);
  if (note.trim().length > 500) throw new AppError('The preference note can be at most 500 characters', 400);

  const term = await Term.findOne({ isCurrent: true });
  if (!term) throw new AppError('No active academic term found', 404);
  if (new Date() > term.advisingDeadline) {
    throw new AppError('The advising deadline has passed, so slot changes can no longer be requested', 409);
  }

  const schedule = await Schedule.findOne({ student: student._id, term: term._id, kind: 'advising' });
  if (!schedule || schedule.status !== 'Ready for Student Review') {
    throw new AppError('You can request a slot change only while your schedule is Ready for Student Review', 409);
  }

  // the slot must be one of the student's own, for that course
  const entry = schedule.entries.find((e) => String(e.slotId) === String(currentSlotId) && String(e.course) === String(course));
  if (!entry) throw new AppError('That slot is not in your schedule for this course', 400);
  const offering = await Offering.findById(entry.offering).populate('course', 'code name');
  const slot = offering?.slots.id(currentSlotId);
  if (!slot) throw new AppError('That slot no longer exists', 400);
  if (slot.type !== componentType) {
    throw new AppError(`That slot is a ${slot.type}, not a ${componentType}`, 400);
  }

  // one pending request per group (course + type): every session of a group moves together (Req 48)
  if (await SlotChangeRequest.exists({ student: student._id, course: entry.course, componentType, status: 'Pending' })) {
    throw new AppError(`You already have a pending request for your ${offering.course?.code ?? 'course'} ${componentType}`, 409);
  }

  const request = await SlotChangeRequest.create({
    student: student._id,
    advisor: student.advisor ?? null,
    schedule: schedule._id,
    term: term._id,
    course: entry.course,
    offering: offering._id,
    componentType,
    currentSlotId: slot._id,
    preferenceNote: note.trim(),
  });

  await setWorkflowStatus(student, 'Change Request Pending');
  if (student.advisor) {
    await notify(student.advisor, {
      title: 'New slot-change request',
      message: `${student.fullName} (${student.studentId}) asked to change their ${offering.course.code} ${slot.type} (group ${slot.groupNumber}, ${slot.day} ${slot.startTime}).`,
      type: NOTIFICATION_TYPES.SLOT_CHANGE,
      link: '/requests',
    });
  }

  await request.populate([
    { path: 'student', select: 'fullName studentId major currentSemester' },
    { path: 'advisor', select: 'fullName' },
    { path: 'course', select: 'code name' },
  ]);
  res.status(201).json(slotChangeResponse(request, new Map([[String(offering._id), offering]])));
}

// ---------- whole groups (Req 47, 48) ----------
// A group (type + groupNumber) can meet more than once a week, and every meeting is its own slot
// (e.g. MATH 103 lecture group 1 = 2 sessions). A student always holds a WHOLE group, so Req 47
// compares groups and Req 48 moves every session together, the same way as changeSlot (Req 77).

const sessionLabel = (s) => `${s.type} group ${s.groupNumber} (${s.day} ${s.startTime}-${s.endTime})`;

const sessionInfo = (slot) => ({
  ...slotInfo(slot),
  capacity: slot.capacity,
  assignedCount: slot.assignedCount,
  remainingSeats: Math.max(0, slot.capacity - slot.assignedCount),
});

// Every session of one group, in week order
const groupSessions = (offering, type, groupNumber) =>
  offering.slots.filter((s) => s.type === type && s.groupNumber === groupNumber).sort(byDayTime);

// One group as the pages show it; a group has a seat only if EVERY session has one
function groupInfo(sessions, others = []) {
  const items = sessions.map((s) => ({
    ...sessionInfo(s),
    clashes: others
      .filter((o) => slotsClash(s, o.slot))
      .map((o) => ({ course: o.code, type: o.slot.type, groupNumber: o.slot.groupNumber, day: o.slot.day, startTime: o.slot.startTime, endTime: o.slot.endTime })),
  }));
  const remainingSeats = Math.min(...items.map((i) => i.remainingSeats));
  const clashes = items.flatMap((i) => i.clashes);
  return {
    _id: sessions[0]._id, // any session id of the group can be sent as approvedSlotId (Req 48)
    type: sessions[0].type,
    groupNumber: sessions[0].groupNumber,
    sessions: items,
    remainingSeats,
    full: remainingSeats === 0,
    clashes,
    available: remainingSeats > 0 && clashes.length === 0,
  };
}

// What Req 47 and 48 both need: the request, the schedule, the group the student holds now
// (every session of this course + type) and the student's OTHER classes.
async function loadSlotChangeContext(req, action) {
  if (!mongoose.isValidObjectId(req.params.id)) throw new AppError('Invalid request id', 400);

  const request = await SlotChangeRequest.findById(req.params.id)
    .populate('student', 'fullName studentId major currentSemester advisor')
    .populate('course', 'code name');
  if (!request) throw new AppError('Slot-change request not found', 404);
  if (req.user.role === ROLES.ADVISOR && String(request.student?.advisor) !== String(req.user._id)) {
    throw new AppError(`You can only ${action} requests from your own advising students`, 403);
  }

  const schedule = await Schedule.findById(request.schedule).select('entries status __v');
  const entries = schedule?.entries ?? [];
  const offerings = await Offering.find({ _id: { $in: [request.offering, ...entries.map((e) => e.offering)] } })
    .populate('course', 'code name');
  const byId = new Map(offerings.map((o) => [String(o._id), o]));
  const offering = byId.get(String(request.offering));
  if (!offering) throw new AppError('The offering of this request no longer exists', 404);

  const courseId = String(request.populated('course') ?? request.course);
  const held = entries
    .map((entry) => {
      const off = byId.get(String(entry.offering));
      const slot = off?.slots.id(entry.slotId);
      return slot ? { entry, slot, code: off.course?.code } : null;
    })
    .filter(Boolean);
  const currentGroup = held.filter((h) => String(h.entry.course) === courseId && h.slot.type === request.componentType);
  const others = held.filter((h) => !currentGroup.includes(h));

  return { request, schedule, offering, currentGroup, others };
}

// GET /api/requests/slot-changes/:id/alternatives  (Advisor, Coordinator)
// Req 47: compare the student's current GROUP with every other group of the same course
// and component type. Each group lists all its sessions with their remaining seats and
// timetable clashes with the student's OTHER classes (the group being left does not count).
// A group is available when every session has a free seat and none clashes.
// Same access rule as Req 43 / 46.
export async function getSlotChangeAlternatives(req, res) {
  const { request, schedule, offering, currentGroup, others } = await loadSlotChangeContext(req, 'open');

  const requested = offering.slots.id(request.currentSlotId);
  const currentNumber = currentGroup[0]?.slot.groupNumber ?? requested?.groupNumber;
  const numbers = [...new Set(offering.slots.filter((s) => s.type === request.componentType).map((s) => s.groupNumber))];

  const alternatives = numbers
    .filter((n) => n !== currentNumber)
    .map((n) => groupInfo(groupSessions(offering, request.componentType, n), others))
    .sort((a, b) => (b.available - a.available) || (a.groupNumber - b.groupNumber));

  const current = currentGroup.length
    ? groupInfo(currentGroup.map((h) => h.slot).sort(byDayTime))
    : requested && groupInfo(groupSessions(offering, request.componentType, requested.groupNumber));

  res.json({
    request: {
      _id: request._id,
      status: request.status,
      componentType: request.componentType,
      preferenceNote: request.preferenceNote,
      student: request.student && { _id: request.student._id, fullName: request.student.fullName, studentId: request.student.studentId },
      course: request.course && { _id: request.course._id, code: request.course.code, name: request.course.name },
    },
    scheduleStatus: schedule?.status ?? null,
    currentGroup: current ? { type: current.type, groupNumber: current.groupNumber, sessions: current.sessions, remainingSeats: current.remainingSeats } : null,
    alternatives,
    summary: {
      total: alternatives.length,
      available: alternatives.filter((a) => a.available).length,
      full: alternatives.filter((a) => a.full).length,
      clashing: alternatives.filter((a) => a.clashes.length > 0).length,
    },
  });
}

// PATCH /api/requests/slot-changes/:id/decision  (Advisor, Coordinator)
// body { decision: 'Approved' | 'Rejected', approvedSlotId (when approving), responseNote? }
// Req 48: approve with the exact replacement GROUP (approvedSlotId = any session of it), or
// reject; optional note. Approval revalidates seats and clashes for EVERY new session, then:
//   1. claims the request Pending -> Approved in one atomic step (a withdrawal or a second
//      decision at the same moment cannot also win),
//   2. takes a seat in every session of the new group (takeSeat, never past capacity),
//   3. swaps ALL sessions of the old group for the new group's in ONE schedule update
//      (only while still Ready for Student Review), so the student is never half in each,
//   4. gives back a seat in every session of the old group (releaseSeat).
// If step 2 or 3 fails or throws, the seats already taken are given back and the request
// goes back to Pending, so the same final seat is never assigned twice.
// The schedule stays Ready for Student Review.
export async function decideSlotChangeRequest(req, res) {
  const { decision, approvedSlotId } = req.body ?? {};
  if (!['Approved', 'Rejected'].includes(decision)) throw new AppError('decision must be Approved or Rejected', 400);
  const note = req.body.responseNote ?? '';
  if (typeof note !== 'string') throw new AppError('The response note must be text', 400);
  if (note.trim().length > 1000) throw new AppError('The response note can be at most 1000 characters', 400);
  if (decision === 'Approved' && !mongoose.isValidObjectId(approvedSlotId)) {
    throw new AppError('Choose the exact replacement group to approve', 400);
  }

  const { request, schedule, offering, currentGroup, others } = await loadSlotChangeContext(req, 'decide');
  if (request.status !== 'Pending') throw new AppError(`Only a pending request can be decided; this one is ${request.status}`, 409);
  if (schedule?.status !== 'Ready for Student Review') {
    throw new AppError('The schedule is no longer Ready for Student Review, so this request cannot be decided', 409);
  }

  const decided = { status: decision, responseNote: note.trim(), respondedBy: req.user._id, respondedAt: new Date() };
  const claim = (extra = {}) => SlotChangeRequest.findOneAndUpdate({ _id: request._id, status: 'Pending' }, { ...decided, ...extra }, { new: true });
  const unclaim = () => SlotChangeRequest.updateOne(
    { _id: request._id, status: 'Approved' },
    { status: 'Pending', responseNote: '', respondedBy: null, respondedAt: null, approvedSlotId: null }
  );
  const lost = 'This request was just withdrawn or decided by someone else';

  let result;
  let newGroup = [];
  if (decision === 'Rejected') {
    result = await claim();
    if (!result) throw new AppError(lost, 409);
  } else {
    const picked = offering.slots.id(approvedSlotId);
    if (!picked || picked.type !== request.componentType) {
      throw new AppError(`Choose another ${request.componentType} group of ${request.course?.code ?? 'this course'}`, 400);
    }
    if (!currentGroup.some((h) => String(h.entry.slotId) === String(request.currentSlotId))) {
      throw new AppError('The slot to replace is no longer in the student\'s schedule', 409);
    }
    const currentNumber = currentGroup[0].slot.groupNumber;
    if (picked.groupNumber === currentNumber) {
      throw new AppError(`The student is already in ${request.componentType} group ${currentNumber}`, 400);
    }
    newGroup = groupSessions(offering, picked.type, picked.groupNumber);

    // revalidate EVERY new session: clashes with the student's other classes, then seats
    for (const s of newGroup) {
      const hit = others.find((o) => slotsClash(s, o.slot));
      if (hit) {
        throw new AppError(`${sessionLabel(s)} clashes with ${hit.code} ${hit.slot.type} on ${hit.slot.day} ${hit.slot.startTime}-${hit.slot.endTime}`, 409);
      }
    }
    const fullSession = newGroup.find((s) => s.assignedCount >= s.capacity);
    if (fullSession) throw new AppError(`${sessionLabel(fullSession)} has no seats left`, 409);

    const oldIds = currentGroup.map((h) => h.slot._id);
    const courseId = currentGroup[0].entry.course;

    // 1. claim the request
    result = await claim({ approvedSlotId: newGroup[0]._id });
    if (!result) throw new AppError(lost, 409);

    const taken = [];
    try {
      // 2. a seat in every new session (atomic per session: never past capacity)
      for (const s of newGroup) {
        if (!(await takeSeat(offering._id, s))) throw new AppError(`${sessionLabel(s)} has no seats left`, 409);
        taken.push(s._id);
      }
      // 3. ONE update swaps every old session for the new group's sessions
      const moved = await Schedule.updateOne(
        { _id: schedule._id, status: 'Ready for Student Review', 'entries.slotId': { $all: oldIds } },
        [
          {
            $set: {
              __v: { $add: [{ $ifNull: ['$__v', 0] }, 1] },
              entries: {
                $concatArrays: [
                  {
                    $filter: {
                      input: '$entries',
                      cond: { $not: [{ $and: [{ $eq: ['$$this.course', courseId] }, { $in: ['$$this.slotId', oldIds] }] }] },
                    },
                  },
                  newGroup.map((s) => ({ offering: offering._id, course: courseId, slotId: s._id })),
                ],
              },
            },
          },
        ]
      );
      if (moved.modifiedCount !== 1) throw new AppError('The schedule changed while approving; please try again', 409);
    } catch (err) {
      // undo steps 1-2 whether the step failed or threw (e.g. a dropped connection)
      for (const id of taken) await releaseSeat(offering._id, id);
      await unclaim();
      throw err;
    }
    // 4. give back a seat in every old session
    for (const id of oldIds) await releaseSeat(offering._id, id);
  }

  // nothing left waiting -> back to reviewing the schedule (it stays Ready for Student Review)
  const student = await User.findById(request.student._id);
  if (student && !(await SlotChangeRequest.exists({ student: student._id, status: 'Pending' }))) {
    await setWorkflowStatus(student, 'Ready for Student Review');
  }

  await result.populate([
    { path: 'student', select: 'fullName studentId major currentSemester' },
    { path: 'advisor', select: 'fullName' },
    { path: 'respondedBy', select: 'fullName' },
    { path: 'course', select: 'code name' },
  ]);
  const fresh = await Offering.findById(result.offering).select('slots');
  const response = slotChangeResponse(result, new Map(fresh ? [[String(fresh._id), fresh]] : []));

  const what = `${response.course?.code ?? ''} ${result.componentType}`;
  const when = newGroup.map((s) => `${s.day} ${s.startTime}, ${s.room}`).join('; ');
  await notify(request.student._id, {
    title: decision === 'Approved' ? 'Slot change approved' : 'Slot change rejected',
    message: decision === 'Approved'
      ? `Your ${what} moved to group ${newGroup[0].groupNumber} (${when}).${result.responseNote ? ` Note: ${result.responseNote}` : ''}`
      : `Your request to change your ${what} slot was rejected.${result.responseNote ? ` Note: ${result.responseNote}` : ''}`,
    type: NOTIFICATION_TYPES.SLOT_CHANGE,
    link: '/my-schedule',
  });

  res.json(response);
}

// ---------- mandatory-course removal requests (Req 64-69) ----------

// A schedule is "unprocessed" until it is processed (Req 81); approval clears the course from it
const UNPROCESSED_SCHEDULE_STATUSES = ['Draft', 'Ready for Student Review', 'Reopened'];
const SECOND_MAKEUP_MAX_FAILED = 2; // a second makeup only with one or two failed courses
const DEFERRAL_MIN_HOURS = 157; // a deferral: the student completed MORE than 157 hours

async function currentTerm() {
  const term = await Term.findOne({ isCurrent: true });
  if (!term) throw new AppError('No current term is set yet. Ask the administrator to set one.', 409);
  return term;
}

// Facts the reason rules (Req 64) and the Coordinator's detail page (Req 68) use, all from the record:
//   failedCourses  courses with a failed attempt that were never passed afterwards
//   makeups        for this course, whether the first / second makeup of its latest year was used
async function removalFacts(student, courseId) {
  const records = await AcademicRecord.find({ student: student._id }).populate('course', 'code name');
  const passed = new Set(records.filter((r) => r.status === 'passed' && r.course).map((r) => String(r.course._id)));
  const failedCourses = [
    ...new Map(
      records
        .filter((r) => r.status === 'failed' && r.course && !passed.has(String(r.course._id)))
        .map((r) => [String(r.course._id), { code: r.course.code, name: r.course.name }])
    ).values(),
  ].sort((a, b) => a.code.localeCompare(b.code));

  const attempts = records
    .filter((r) => r.course && String(r.course._id) === String(courseId))
    .map((r) => ({ academicYear: r.academicYear, term: r.term, grade: r.grade, status: r.status }));
  const latestYear = attempts.map((a) => a.academicYear).sort().at(-1) ?? null;
  const inLatestYear = attempts.filter((a) => a.academicYear === latestYear);

  return {
    failedCourses,
    failedCourseCount: failedCourses.length,
    completedHours: student.completedHours ?? 0,
    attempts,
    makeups: {
      academicYear: latestYear,
      firstUsed: inLatestYear.some((a) => a.term === 'First Makeup'),
      secondUsed: inLatestYear.some((a) => a.term === 'Second Makeup'),
    },
  };
}

// Req 64: the cases the sheet lists as valid. The restricted CS / Math / Physics pair depends on the
// student's planned schedule, so it is accepted on the Advisor's explanation.
function checkReason(reasonType, facts) {
  switch (reasonType) {
    case 'First makeup eligible':
      if (facts.makeups.firstUsed) return `The first makeup of this course was already used (${facts.makeups.academicYear})`;
      return null;
    case 'Second makeup eligible':
      if (facts.failedCourseCount < 1 || facts.failedCourseCount > SECOND_MAKEUP_MAX_FAILED) {
        return `A second makeup is only available with one or two failed courses (the student has ${facts.failedCourseCount})`;
      }
      if (facts.makeups.secondUsed) return `The second makeup of this course was already used (${facts.makeups.academicYear})`;
      return null;
    case 'Completed more than 157 hours':
      if (facts.completedHours <= DEFERRAL_MIN_HOURS) {
        return `A deferral on this ground needs more than ${DEFERRAL_MIN_HOURS} completed hours (the student has ${facts.completedHours})`;
      }
      return null;
    default:
      return null;
  }
}

const personInfo = (u) => (u ? { _id: u._id, fullName: u.fullName, email: u.email } : null);

// One output format for the list, the detail page and the responses to Req 64 / 69
function removalResponse(r) {
  return {
    _id: r._id,
    status: r.status,
    submittedAt: r.createdAt,
    student: r.student?.fullName
      ? {
          _id: r.student._id,
          studentId: r.student.studentId,
          fullName: r.student.fullName,
          email: r.student.email,
          major: r.student.major,
          currentSemester: r.student.currentSemester,
        }
      : null,
    course: r.course?.code ? { _id: r.course._id, code: r.course.code, name: r.course.name, creditHours: r.course.creditHours } : null,
    term: r.term?.season ? { _id: r.term._id, name: `${r.term.season} ${r.term.academicYear}` } : null,
    advisor: personInfo(r.advisor?.fullName ? r.advisor : null),
    reasonType: r.reasonType,
    reason: r.reason,
    responseNote: r.responseNote,
    decidedBy: personInfo(r.decidedBy?.fullName ? r.decidedBy : null),
    decidedAt: r.decidedAt,
  };
}

const populateRemoval = (query) =>
  query
    .populate('student', 'studentId fullName email major currentSemester completedHours academicStanding advisor workflowStatus')
    .populate('course', 'code name creditHours')
    .populate('term', 'season academicYear')
    .populate('advisor', 'fullName email')
    .populate('decidedBy', 'fullName email');

// POST /api/requests/mandatory-removals/students/:studentId      (Advisor)
// body { courseId, reasonType, reason }
// Req 64: the course must be one of the student's mandatory courses this term (Req 61, 63),
// the reason type one of REMOVAL_REASONS, and the explanation is required. Every Coordinator is told.
export async function createRemovalRequest(req, res) {
  const student = req.targetStudent; // loaded and access-checked by loadAdvisingStudent
  const { courseId, reasonType } = req.body ?? {};
  const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : '';

  if (typeof courseId !== 'string' || !mongoose.isValidObjectId(courseId)) throw new AppError('courseId must be a course id', 400);
  if (!REMOVAL_REASONS.includes(reasonType)) {
    throw new AppError(`reasonType must be one of: ${REMOVAL_REASONS.join(', ')}`, 400);
  }
  if (!reason) throw new AppError('Explain the reason for the removal', 400);
  if (reason.length > 1000) throw new AppError('The reason is too long (1000 characters at most)', 400);

  const term = await currentTerm();
  // Same list as the draft's mandatory step; courses whose removal is already approved are not in it
  const candidate = (await mandatoryCandidates(student, term)).find((c) => String(c.courseId) === courseId);
  if (!candidate) {
    const approved = await MandatoryRemovalRequest.exists({ student: student._id, term: term._id, course: courseId, status: 'Approved' });
    throw new AppError(
      approved
        ? 'The removal of this course was already approved for this term'
        : 'This course is not a mandatory course for the student (no failed or unattended attempt that was not passed since)',
      approved ? 409 : 400
    );
  }

  const problem = checkReason(reasonType, await removalFacts(student, courseId));
  if (problem) throw new AppError(problem, 400);

  const pending = 'A removal request for this course is already waiting for the Coordinator';
  if (await MandatoryRemovalRequest.exists({ student: student._id, term: term._id, course: courseId, status: 'Pending' })) {
    throw new AppError(pending, 409);
  }

  let request;
  try {
    request = await MandatoryRemovalRequest.create({
      student: student._id,
      term: term._id,
      course: courseId,
      advisor: req.user._id,
      reasonType,
      reason,
    });
  } catch (err) {
    if (err.code === 11000) throw new AppError(pending, 409); // two clicks at once: the unique index lets one through
    throw err;
  }

  // Req 120: every Coordinator is told that a request needs action
  const coordinators = await User.find({ role: ROLES.COORDINATOR, isActive: true }).select('_id');
  await notifyMany(
    coordinators.map((c) => c._id),
    {
      title: 'Mandatory-course removal request',
      message: `${req.user.fullName} asked to remove ${candidate.code} from the mandatory courses of ${student.fullName} (${student.studentId}): ${reasonType}.`,
      type: NOTIFICATION_TYPES.REMOVAL,
      link: `/mandatory-removals/${request._id}`,
    }
  );

  res.status(201).json(removalResponse(await populateRemoval(MandatoryRemovalRequest.findById(request._id))));
}

// GET /api/requests/mandatory-removals/students/:studentId      (Advisor, Coordinator)
// The student's removal requests this term, so the draft page can show which are waiting or decided.
export async function listStudentRemovalRequests(req, res) {
  const term = await currentTerm();
  const requests = await populateRemoval(
    MandatoryRemovalRequest.find({ student: req.targetStudent._id, term: term._id }).sort({ createdAt: -1 })
  );
  res.json({ term: { _id: term._id, name: `${term.season} ${term.academicYear}` }, items: requests.map(removalResponse) });
}

// Req 67: ?status= &advisor= &from= &to=  (all optional, combined with AND)
function removalFilters(query) {
  const status = queryText(query.status, 'status');
  const advisor = queryText(query.advisor, 'advisor');
  const from = queryText(query.from, 'from');
  const to = queryText(query.to, 'to');
  const filter = {};

  if (status) {
    if (!REMOVAL_STATUSES.includes(status)) throw new AppError(`status must be one of: ${REMOVAL_STATUSES.join(', ')}`, 400);
    filter.status = status;
  }
  if (advisor) {
    if (!mongoose.isValidObjectId(advisor)) throw new AppError('Invalid advisor id', 400);
    filter.advisor = advisor;
  }
  if (from || to) {
    filter.createdAt = {};
    if (from) filter.createdAt.$gte = parseDay(from, 'from');
    if (to) filter.createdAt.$lte = parseDay(to, 'to', true);
    if (from && to && filter.createdAt.$gte > filter.createdAt.$lte) throw new AppError('from must be on or before to', 400);
  }
  return filter;
}

// GET /api/requests/mandatory-removals      (Coordinator)
// Req 65: every request, newest first.
// Req 66: ?search= part of the student ID, the course code ("csen701" finds "CSEN 701"),
//         the Advisor's name, or a GUC email (the student's or the Advisor's).
// Req 67: ?status= &advisor= &from= &to= (submission date, both days included).
// `filters` holds the choices for the drop-downs (statuses and the Advisors who sent requests).
export async function listRemovalRequests(req, res) {
  const conditions = [];
  const filters = removalFilters(req.query); // validate before any database work
  if (Object.keys(filters).length) conditions.push(filters);

  const search = queryText(req.query.search, 'search');
  if (search.length > 100) throw new AppError('The search text is too long', 400);
  if (search) {
    const text = new RegExp(escapeRegex(search), 'i');
    const code = new RegExp(search.replace(/\s+/g, '').split('').map(escapeRegex).join('\\s*'), 'i');
    const [students, advisors, courses] = await Promise.all([
      User.find({ role: ROLES.STUDENT, $or: [{ studentId: text }, { email: text }] }).distinct('_id'),
      User.find({ role: { $in: [ROLES.ADVISOR, ROLES.COORDINATOR] }, $or: [{ fullName: text }, { email: text }] }).distinct('_id'),
      Course.find({ code }).distinct('_id'),
    ]);
    conditions.push({ $or: [{ student: { $in: students } }, { advisor: { $in: advisors } }, { course: { $in: courses } }] });
  }

  const advisorIds = await MandatoryRemovalRequest.distinct('advisor');
  const advisorChoices = await User.find({ _id: { $in: advisorIds } }).select('fullName email').sort({ fullName: 1 });

  const requests = await populateRemoval(
    MandatoryRemovalRequest.find(conditions.length ? { $and: conditions } : {}).sort({ createdAt: -1 })
  );
  const items = requests.map(removalResponse);
  res.json({
    items,
    total: items.length,
    filters: { statuses: REMOVAL_STATUSES, advisors: advisorChoices.map(personInfo) },
  });
}

// GET /api/requests/mandatory-removals/:id      (Coordinator)
// Req 68: one request with what the Coordinator needs to decide: the student's standing, the
// course's attempts, the facts behind each valid reason and where the course is in the draft.
export async function getRemovalRequest(req, res) {
  if (!mongoose.isValidObjectId(req.params.id)) throw new AppError('Invalid request id', 400);
  const request = await populateRemoval(MandatoryRemovalRequest.findById(req.params.id));
  if (!request) throw new AppError('Mandatory-course removal request not found', 404);

  const student = request.student;
  const courseId = request.course?._id ?? request.course;
  const [facts, schedule] = await Promise.all([
    student ? removalFacts(student, courseId) : null,
    Schedule.findOne({ student: student?._id, term: request.term?._id ?? request.term, kind: 'advising' }).select('status courses entries'),
  ]);
  const item = schedule?.courses?.find((c) => String(c.course) === String(courseId));

  const details = removalResponse(request);
  res.json({
    ...details,
    student: details.student && {
      ...details.student,
      completedHours: student.completedHours ?? 0,
      academicStanding: student.academicStanding,
      workflowStatus: student.workflowStatus,
    },
    facts: facts && {
      failedCourseCount: facts.failedCourseCount,
      failedCourses: facts.failedCourses,
      completedHours: facts.completedHours,
      courseAttempts: facts.attempts,
      makeups: facts.makeups,
      // the rule result for the chosen reason, as it stands now
      reasonCheck: checkReason(request.reasonType, facts) ?? 'Meets the rule',
    },
    schedule: schedule
      ? {
          status: schedule.status,
          courseInSchedule: Boolean(item),
          slotsAssigned: schedule.entries.filter((e) => String(e.course) === String(courseId)).length,
        }
      : null,
  });
}

// Req 69: take the course (and its slots) out of the student's unprocessed advising schedule for
// that term, in one atomic update, then give the seats back. Returns what was removed.
// Only a course that is in the schedule AS MANDATORY is removed. The same failed course may have been
// bought as extra hours (Req 83, isExtra); the student paid for it, so it stays (keptAsExtra: true).
async function removeFromUnprocessedSchedule(request) {
  const before = await Schedule.findOneAndUpdate(
    {
      student: request.student,
      term: request.term,
      kind: 'advising',
      status: { $in: UNPROCESSED_SCHEDULE_STATUSES },
      courses: { $elemMatch: { course: request.course, isExtra: { $ne: true } } },
    },
    {
      $pull: { courses: { course: request.course, isExtra: { $ne: true } }, entries: { course: request.course } },
      $inc: { __v: 1 },
    },
    { new: false } // the schedule as it was, so we know exactly which seats to give back
  );
  if (!before) {
    const keptAsExtra = Boolean(
      await Schedule.exists({
        student: request.student,
        term: request.term,
        kind: 'advising',
        courses: { $elemMatch: { course: request.course, isExtra: true } },
      })
    );
    return { courseRemoved: false, slotsRemoved: 0, keptAsExtra };
  }
  const dropped = before.entries.filter((e) => String(e.course) === String(request.course));
  await releaseEntrySeats(dropped);
  return { courseRemoved: true, slotsRemoved: dropped.length };
}

// PATCH /api/requests/mandatory-removals/:id/decision      (Coordinator)
// body { decision: 'Approved' | 'Rejected', responseNote }
// Req 69: approval removes the course from the mandatory list and from any unprocessed schedule;
// rejection leaves it mandatory. A response note is required. Only a Pending request can be decided,
// once: two Coordinators deciding at the same moment cannot both succeed.
export async function decideRemovalRequest(req, res) {
  if (!mongoose.isValidObjectId(req.params.id)) throw new AppError('Invalid request id', 400);
  const { decision } = req.body ?? {};
  const rawNote = req.body?.responseNote ?? req.body?.note;
  const note = typeof rawNote === 'string' ? rawNote.trim() : '';
  if (!['Approved', 'Rejected'].includes(decision)) throw new AppError('decision must be Approved or Rejected', 400);
  if (!note) throw new AppError('Give a response note for the Advisor', 400);
  if (note.length > 1000) throw new AppError('The response note is too long (1000 characters at most)', 400);

  const decided = await MandatoryRemovalRequest.findOneAndUpdate(
    { _id: req.params.id, status: 'Pending' },
    { $set: { status: decision, responseNote: note, decidedBy: req.user._id, decidedAt: new Date() } },
    { new: true }
  );
  if (!decided) {
    const existing = await MandatoryRemovalRequest.findById(req.params.id).select('status');
    if (!existing) throw new AppError('Mandatory-course removal request not found', 404);
    throw new AppError(`This request is already ${existing.status.toLowerCase()}`, 409);
  }

  let outcome = { courseRemoved: false, slotsRemoved: 0 };
  if (decision === 'Approved') {
    try {
      outcome = await removeFromUnprocessedSchedule(decided);
    } catch (err) {
      // The course could not be taken out of the draft: put the request back to Pending so it is not
      // left "Approved" with the course still in the schedule, and the Coordinator can try again.
      await MandatoryRemovalRequest.updateOne(
        { _id: decided._id, status: 'Approved', decidedBy: req.user._id },
        { $set: { status: 'Pending', responseNote: '', decidedBy: null, decidedAt: null } }
      );
      console.error('Mandatory removal approval failed, request set back to Pending:', err.message);
      throw new AppError('The course could not be removed from the student\'s schedule, so the request is still pending. Please try again.', 409);
    }
  }

  const request = await populateRemoval(MandatoryRemovalRequest.findById(decided._id));
  const what = `${request.course?.code ?? 'the course'} for ${request.student?.fullName} (${request.student?.studentId})`;
  await notify(request.advisor?._id ?? decided.advisor, {
    title: `Mandatory-course removal ${decision.toLowerCase()}`,
    message:
      decision === 'Approved'
        ? `The removal of ${what} was approved. It is no longer mandatory this term. Note: ${note}`
        : `The removal of ${what} was rejected, so it stays mandatory. Note: ${note}`,
    type: NOTIFICATION_TYPES.REMOVAL,
    link: `/advising/students/${request.student?._id ?? decided.student}`,
  });

  res.json({ ...removalResponse(request), schedule: outcome });
}
