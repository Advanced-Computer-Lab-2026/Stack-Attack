// coverController.js — logic for /api/cover (Sprint 3 extra feature: advisor cover, Member 3)
//
// Advisor
//   - mark themselves away (sick leave, planned leave, busy period), with handover notes
//   - edit the notes, end the absence when back, cancel one not started yet
//   - see who covers each of their students, and the students they cover for others
//   - open a handover pack; decline a cover within the window; write a return summary;
//     ask the original Advisor to withdraw a pending extra-hours request (only they may, Req 96)
// Coordinator
//   - see every absence, every cover and every Advisor's workload
//   - mark an Advisor away for them, end an absence, move a student to a chosen Advisor
//   - set the cover limit per Advisor and the decline window
// Advising student
//   - see who covers them, for whom and until when (the absence reason stays private)

import mongoose from 'mongoose';
import User from '../models/User.js';
import AdvisorAbsence from '../models/AdvisorAbsence.js';
import CoverAssignment from '../models/CoverAssignment.js';
import ExtraHoursRequest from '../models/ExtraHoursRequest.js';
import { AppError } from '../middleware/errorHandler.js';
import notify from '../utils/notify.js';
import { cairoToday } from '../utils/riskRules.js';
import {
  getCoverSettings,
  workloads,
  startAbsence,
  endAbsence,
  declineCover,
  moveCover,
  buildHandover,
  coverChain,
  dayDate,
  untilText,
} from '../utils/advisorCover.js';
import { ROLES, STUDENT_TYPES, NOTIFICATION_TYPES, ABSENCE_TYPES } from '../utils/constants.js';

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const dayText = (d) => (d ? new Date(d).toISOString().slice(0, 10) : null);
const person = (u) => (u ? { _id: u._id, fullName: u.fullName, email: u.email } : null);

function absenceResponse(a) {
  return {
    _id: a._id,
    advisor: person(a.advisor),
    type: a.type,
    startDate: dayText(a.startDate),
    endDate: dayText(a.endDate),
    reason: a.reason,
    status: a.status,
    generalNote: a.generalNote,
    studentNotes: Object.fromEntries(a.studentNotes ?? []),
    createdBy: a.createdBy?.fullName ?? null,
    startedAt: a.startedAt,
    endedAt: a.endedAt,
  };
}

function assignmentResponse(c) {
  return {
    _id: c._id,
    absence: c.absence?._id ?? c.absence,
    student: c.student ? { _id: c.student._id, studentId: c.student.studentId, fullName: c.student.fullName } : null,
    originalAdvisor: person(c.originalAdvisor),
    coveringAdvisor: person(c.coveringAdvisor),
    status: c.status,
    assignedAt: c.assignedAt,
    declineDeadline: c.declineDeadline,
    canDecline: c.status === 'Active' && Boolean(c.declineDeadline) && new Date(c.declineDeadline) > new Date(),
    declineReason: c.declineReason,
    returnSummary: c.returnSummary,
    returnedAt: c.returnedAt,
    history: (c.history ?? []).map((h) => ({ event: h.event, note: h.note, by: h.by?.fullName ?? null, at: h.at })),
  };
}

const POP_ASSIGNMENT = [
  { path: 'student', select: 'studentId fullName' },
  { path: 'originalAdvisor', select: 'fullName email' },
  { path: 'coveringAdvisor', select: 'fullName email' },
  { path: 'history.by', select: 'fullName' },
];

// ---------- dates ----------

function parseDays({ startDate, endDate, type }) {
  const today = cairoToday();
  const start = startDate ? String(startDate).slice(0, 10) : today;
  if (!DAY_RE.test(start)) throw new AppError('Invalid start date', 400);
  if (start < today) throw new AppError('The start date cannot be in the past', 400);
  let end = null;
  if (endDate) {
    end = String(endDate).slice(0, 10);
    if (!DAY_RE.test(end)) throw new AppError('Invalid end date', 400);
    if (end < start) throw new AppError('The end date must be on or after the start date', 400);
  } else if (type !== 'Sick leave') {
    throw new AppError('Choose the last day you will be away', 400);
  }
  return { start, end };
}

async function cleanNotes(advisorId, body) {
  const generalNote = typeof body.generalNote === 'string' ? body.generalNote.trim() : '';
  if (generalNote.length > 2000) throw new AppError('The general note is too long', 400);
  const notes = new Map();
  const mine = new Set(
    (await User.find({ role: ROLES.STUDENT, studentType: STUDENT_TYPES.ADVISING, advisor: advisorId }).select('_id')).map((s) =>
      String(s._id)
    )
  );
  for (const n of Array.isArray(body.studentNotes) ? body.studentNotes : []) {
    const note = typeof n?.note === 'string' ? n.note.trim() : '';
    if (!note) continue;
    if (note.length > 2000) throw new AppError('A student note is too long', 400);
    if (!mine.has(String(n.student))) throw new AppError('You can only leave notes for your own students', 400);
    notes.set(String(n.student), note);
  }
  return { generalNote, notes };
}

// ---------- the Advisor's own absences ----------

// GET /api/cover/me — my absences, my students' covers, and the students I cover for others
export const getMine = async (req, res) => {
  const me = req.user._id;
  const [absences, coveringMine, coveringOthers, myStudents, settings] = await Promise.all([
    AdvisorAbsence.find({ advisor: me }).sort({ createdAt: -1 }).limit(10).populate('createdBy', 'fullName'),
    CoverAssignment.find({ originalAdvisor: me, status: { $in: ['Active', 'Needs cover'] } }).populate(POP_ASSIGNMENT),
    CoverAssignment.find({ coveringAdvisor: me, status: { $in: ['Active', 'Returned', 'Ended'] } })
      .sort({ assignedAt: -1 })
      .limit(30)
      .populate(POP_ASSIGNMENT),
    User.find({ role: ROLES.STUDENT, studentType: STUDENT_TYPES.ADVISING, advisor: me, isActive: { $ne: false } })
      .select('studentId fullName')
      .sort({ fullName: 1 }),
    getCoverSettings(),
  ]);
  res.json({
    absences: absences.map(absenceResponse),
    current: absenceResponse(absences.find((a) => ['Active', 'Scheduled'].includes(a.status)) ?? { status: null }),
    myStudentsCovered: coveringMine.map(assignmentResponse),
    coveringForOthers: coveringOthers.map(assignmentResponse),
    myStudents: myStudents.map((s) => ({ _id: s._id, studentId: s.studentId, fullName: s.fullName })),
    types: ABSENCE_TYPES,
    declineWindowHours: settings.declineWindowHours,
    today: cairoToday(),
  });
};

// POST /api/cover/absences      body { type, startDate, endDate, reason, generalNote, studentNotes: [{ student, note }], advisorId? }
// An Advisor for themselves; a Coordinator for an Advisor (advisorId). Starts at once if it starts today.
export const createAbsence = async (req, res) => {
  const isCoordinator = req.user.role === ROLES.COORDINATOR;
  const advisorId = isCoordinator ? req.body.advisorId : req.user._id;
  if (!mongoose.isValidObjectId(advisorId)) throw new AppError('Choose the advisor who is away', 400);
  const advisor = await User.findOne({ _id: advisorId, role: ROLES.ADVISOR, inAdvisingSystem: true });
  if (!advisor) throw new AppError('Advisor not found in the advising system', 404);

  const { type } = req.body;
  if (!ABSENCE_TYPES.includes(type)) throw new AppError('Choose sick leave, planned leave or busy period', 400);
  const { start, end } = parseDays({ ...req.body, type });
  const reason = typeof req.body.reason === 'string' ? req.body.reason.trim().slice(0, 500) : '';
  if (await AdvisorAbsence.exists({ advisor: advisor._id, status: { $in: ['Scheduled', 'Active'] } })) {
    throw new AppError('There is already an absence for this advisor. End or cancel it first.', 409);
  }
  const { generalNote, notes } = await cleanNotes(advisor._id, req.body);

  const absence = await AdvisorAbsence.create({
    advisor: advisor._id,
    type,
    startDate: dayDate(start),
    endDate: end ? dayDate(end) : null,
    reason,
    generalNote,
    studentNotes: notes,
    createdBy: req.user._id,
  });

  let result = null;
  if (start <= cairoToday()) result = await startAbsence(absence);
  if (isCoordinator) {
    await notify(advisor._id, {
      title: 'You were marked as away',
      message: `${req.user.fullName} marked you away (${type}) from ${start} ${untilText(absence)}. Your students are covered meanwhile.`,
      type: NOTIFICATION_TYPES.COVER,
      link: '/availability',
    });
  }
  await absence.populate([{ path: 'advisor', select: 'fullName email' }, { path: 'createdBy', select: 'fullName' }]);
  res.status(201).json({ absence: absenceResponse(absence), result });
};

async function loadAbsence(req) {
  const a = mongoose.isValidObjectId(req.params.id) ? await AdvisorAbsence.findById(req.params.id) : null;
  if (!a) throw new AppError('Absence not found', 404);
  if (req.user.role === ROLES.ADVISOR && String(a.advisor) !== String(req.user._id)) {
    throw new AppError('This is not your absence', 403);
  }
  return a;
}

// PUT /api/cover/absences/:id/notes      body { generalNote, studentNotes }
export const updateNotes = async (req, res) => {
  const absence = await loadAbsence(req);
  if (absence.status === 'Ended' || absence.status === 'Cancelled') throw new AppError('This absence is over', 409);
  // notes are about the absent Advisor's own students (also those currently covered by others)
  const covered = await CoverAssignment.find({ absence: absence._id }).select('student');
  const { generalNote, notes } = await cleanNotes(absence.advisor, {
    ...req.body,
    studentNotes: (req.body.studentNotes ?? []).filter(
      (n) => !covered.some((c) => String(c.student) === String(n.student))
    ),
  });
  for (const n of req.body.studentNotes ?? []) {
    if (covered.some((c) => String(c.student) === String(n.student)) && typeof n.note === 'string') {
      notes.set(String(n.student), n.note.trim().slice(0, 2000));
    }
  }
  absence.generalNote = generalNote;
  absence.studentNotes = notes;
  await absence.save();
  await absence.populate([{ path: 'advisor', select: 'fullName email' }, { path: 'createdBy', select: 'fullName' }]);
  res.json({ absence: absenceResponse(absence) });
};

// POST /api/cover/absences/:id/end — I am back (or the Coordinator ends it)
export const endMyAbsence = async (req, res) => {
  const absence = await loadAbsence(req);
  if (absence.status !== 'Active') throw new AppError('Only an absence that has started can be ended', 409);
  const result = await endAbsence(absence, req.user._id);
  res.json({ result });
};

// POST /api/cover/absences/:id/cancel — an absence that has not started yet
export const cancelAbsence = async (req, res) => {
  const absence = await loadAbsence(req);
  if (absence.status !== 'Scheduled') throw new AppError('Only an absence that has not started can be cancelled', 409);
  absence.status = 'Cancelled';
  absence.endedAt = new Date();
  absence.endedBy = req.user._id;
  await absence.save();
  res.json({ ok: true });
};

// ---------- one cover assignment ----------

async function loadAssignment(req) {
  const c = mongoose.isValidObjectId(req.params.id) ? await CoverAssignment.findById(req.params.id) : null;
  if (!c) throw new AppError('Cover not found', 404);
  if (req.user.role === ROLES.ADVISOR) {
    const involved = [c.coveringAdvisor, c.originalAdvisor].some((id) => String(id) === String(req.user._id));
    if (!involved) throw new AppError('You are not part of this cover', 403);
  }
  return c;
}

const assertCovering = (c, user) => {
  if (String(c.coveringAdvisor) !== String(user._id)) throw new AppError('Only the covering advisor can do this', 403);
  if (c.status !== 'Active') throw new AppError('This cover is not active', 409);
};

// GET /api/cover/assignments/:id — the handover pack
export const getAssignment = async (req, res) => {
  const c = await loadAssignment(req);
  // the REAL advisor's absence, also when a covering advisor went away too and handed the student on
  const root = (await coverChain(c)).at(-1);
  const absence = await AdvisorAbsence.findById(root.absence).populate('advisor', 'fullName email');
  await c.populate(POP_ASSIGNMENT);
  res.json({
    assignment: assignmentResponse(c),
    absence: {
      type: absence.type,
      startDate: dayText(absence.startDate),
      endDate: dayText(absence.endDate),
      status: absence.status,
      advisor: person(absence.advisor),
    },
    handover: await buildHandover(c),
    isCovering: String(c.coveringAdvisor?._id) === String(req.user._id),
  });
};

// POST /api/cover/assignments/:id/decline      body { reason }
export const decline = async (req, res) => {
  const c = await loadAssignment(req);
  assertCovering(c, req.user);
  if (!c.declineDeadline || new Date(c.declineDeadline) <= new Date()) {
    throw new AppError('The time to decline this cover has passed. Ask the Coordinator to move the student.', 409);
  }
  const reason = typeof req.body.reason === 'string' ? req.body.reason.trim() : '';
  if (!reason) throw new AppError('Give a short reason', 400);
  const next = await declineCover(c, reason.slice(0, 500), req.user);
  if (!next) throw new AppError('No other advisor is free to take this student. Ask the Coordinator.', 409);
  await next.populate(POP_ASSIGNMENT);
  res.json({ next: assignmentResponse(next) });
};

// PUT /api/cover/assignments/:id/return-summary      body { summary }
export const saveReturnSummary = async (req, res) => {
  const c = await loadAssignment(req);
  assertCovering(c, req.user);
  const summary = typeof req.body.summary === 'string' ? req.body.summary.trim() : '';
  if (summary.length > 3000) throw new AppError('The summary is too long', 400);
  c.returnSummary = summary;
  await c.save();
  await c.populate(POP_ASSIGNMENT);
  res.json({ assignment: assignmentResponse(c) });
};

// POST /api/cover/assignments/:id/suggest-withdraw      body { requestId, note }
// Req 96 stays as it is: only the Advisor who made an extra-hours request may withdraw it, so the
// covering Advisor asks them to (an in-app notification to the original Advisor).
export const suggestWithdraw = async (req, res) => {
  const c = await loadAssignment(req);
  assertCovering(c, req.user);
  const request = mongoose.isValidObjectId(req.body.requestId) ? await ExtraHoursRequest.findById(req.body.requestId) : null;
  if (!request || String(request.student) !== String(c.student)) throw new AppError('Extra-hours request not found', 404);
  if (request.decision !== 'Pending') throw new AppError('Only a pending request can be withdrawn', 409);
  if (String(request.advisor) !== String(c.originalAdvisor)) {
    throw new AppError("This request was not made by the student's own advisor", 409);
  }
  const note = typeof req.body.note === 'string' ? req.body.note.trim().slice(0, 1000) : '';
  const student = await User.findById(c.student).select('fullName studentId');
  await notify(c.originalAdvisor, {
    title: `Please withdraw an extra-hours request for ${student.fullName}`,
    message: `${req.user.fullName}, who is covering ${student.fullName} (${student.studentId}), suggests withdrawing your pending ${request.requestedHours}-hour extra-hours request${
      note ? `: "${note}"` : '.'
    } Only you can withdraw it.`,
    type: NOTIFICATION_TYPES.COVER,
    link: `/advising/students/${student._id}`,
  });
  c.history.push({ event: 'Asked the original advisor to withdraw an extra-hours request', note, by: req.user._id });
  await c.save();
  res.json({ ok: true });
};

// ---------- Coordinator ----------

// GET /api/cover/overview — absences, covers and every Advisor's workload
export const getOverview = async (req, res) => {
  const [absences, assignments, advisors, settings] = await Promise.all([
    AdvisorAbsence.find({ $or: [{ status: { $in: ['Scheduled', 'Active'] } }, { endedAt: { $gte: new Date(Date.now() - 30 * 864e5) } }] })
      .sort({ startDate: -1 })
      .populate([{ path: 'advisor', select: 'fullName email' }, { path: 'createdBy', select: 'fullName' }]),
    CoverAssignment.find({ status: { $in: ['Active', 'Needs cover'] } }).populate(POP_ASSIGNMENT),
    User.find({ role: ROLES.ADVISOR, inAdvisingSystem: true, isActive: { $ne: false } }).select('fullName email').sort({ fullName: 1 }),
    getCoverSettings(),
  ]);
  const load = await workloads(advisors.map((a) => a._id));
  const awayNow = new Map(absences.filter((a) => a.status === 'Active').map((a) => [String(a.advisor._id), a.type]));
  res.json({
    absences: absences.map(absenceResponse),
    assignments: assignments.map(assignmentResponse),
    workload: advisors.map((a) => ({
      advisor: person(a),
      ...load.get(String(a._id)),
      away: awayNow.get(String(a._id)) ?? null,
      atLimit: (load.get(String(a._id))?.covering ?? 0) >= settings.maxCoverLoad,
    })),
    settings: { maxCoverLoad: settings.maxCoverLoad, declineWindowHours: settings.declineWindowHours },
    types: ABSENCE_TYPES,
  });
};

// POST /api/cover/assignments/:id/move      body { advisorId }
export const moveAssignment = async (req, res) => {
  const c = await loadAssignment(req);
  if (!['Active', 'Needs cover'].includes(c.status)) throw new AppError('This cover is over', 409);
  const advisor = mongoose.isValidObjectId(req.body.advisorId)
    ? await User.findOne({ _id: req.body.advisorId, role: ROLES.ADVISOR, inAdvisingSystem: true, isActive: { $ne: false } })
    : null;
  if (!advisor) throw new AppError('Choose an advisor in the advising system', 400);
  if (String(advisor._id) === String(c.originalAdvisor)) throw new AppError('That is the absent advisor', 400);
  if (String(advisor._id) === String(c.coveringAdvisor)) throw new AppError('That advisor is already covering this student', 400);
  if (await AdvisorAbsence.exists({ advisor: advisor._id, status: 'Active' })) throw new AppError('That advisor is away too', 409);
  const next = await moveCover(c, advisor, req.user);
  await next.populate(POP_ASSIGNMENT);
  res.json({ next: assignmentResponse(next) });
};

// GET/PUT /api/cover/settings      body { maxCoverLoad, declineWindowHours }
export const getSettings = async (req, res) => {
  const s = await getCoverSettings();
  res.json({ maxCoverLoad: s.maxCoverLoad, declineWindowHours: s.declineWindowHours });
};
export const updateSettings = async (req, res) => {
  const s = await getCoverSettings();
  const max = Number(req.body.maxCoverLoad);
  const hours = Number(req.body.declineWindowHours);
  if (!Number.isInteger(max) || max < 1 || max > 50) throw new AppError('The cover limit must be a whole number from 1 to 50', 400);
  if (!Number.isInteger(hours) || hours < 1 || hours > 168) throw new AppError('The decline window must be 1 to 168 hours', 400);
  s.maxCoverLoad = max;
  s.declineWindowHours = hours;
  s.updatedBy = req.user._id;
  await s.save();
  res.json({ maxCoverLoad: s.maxCoverLoad, declineWindowHours: s.declineWindowHours });
};

// ---------- the advising student ----------

// GET /api/cover/student — who covers me right now (the absence reason stays private)
export const getMyCover = async (req, res) => {
  if (req.user.role !== ROLES.STUDENT || req.user.studentType !== STUDENT_TYPES.ADVISING) {
    throw new AppError('Only advising students have advisors', 403);
  }
  const c = await CoverAssignment.findOne({ student: req.user._id, status: 'Active' }).populate([
    { path: 'coveringAdvisor', select: 'fullName email' },
    { path: 'originalAdvisor', select: 'fullName' },
    { path: 'absence', select: 'endDate' },
  ]);
  // when the covering advisor went away too, the date that matters is the real advisor's return
  const away = c ? await AdvisorAbsence.findOne({ advisor: c.originalAdvisor?._id, status: 'Active' }).select('endDate') : null;
  res.json({
    cover: c
      ? {
          coveringAdvisor: person(c.coveringAdvisor),
          originalAdvisor: { fullName: c.originalAdvisor?.fullName },
          until: dayText((away ?? c.absence)?.endDate),
        }
      : null,
  });
};
