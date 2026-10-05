// advisingController.js — logic for /api/advising
// Owner: Member 6 — Advising Builder
//
// Req 50  list of advising students
// Req 51  search by student ID, full name or GUC email
// Req 52  combinable filters (advisor, major, advising reason, schedule status, pending request)
// Req 53  one student's advising details

import mongoose from 'mongoose';
import User from '../models/User.js';
import { AppError } from '../middleware/errorHandler.js';
import { ROLES, STUDENT_TYPES, MAJORS, ADVISING_WORKFLOW } from '../utils/constants.js';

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