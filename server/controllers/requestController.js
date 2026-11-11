// requestController.js — logic for /api/requests
// Owner: Member 7 — Requests, Payments & Graduation
//
// Slot-change requests (Req 40-48) — Member 4:
//   Req 43  listSlotChangeRequests: an Advisor sees the requests of the advising
//           students assigned to them; a Coordinator sees every advising
//           student's request.

import SlotChangeRequest from '../models/SlotChangeRequest.js';
import Offering from '../models/Offering.js';
import User from '../models/User.js';
import { ROLES, STUDENT_TYPES } from '../utils/constants.js';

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

// GET /api/requests/slot-changes  (Advisor, Coordinator)
// Req 43: Advisor -> only requests from the advising students assigned to them;
//         Coordinator -> every advising student's request. Newest first.
export async function listSlotChangeRequests(req, res) {
  const filter = {};

  if (req.user.role === ROLES.ADVISOR) {
    const myStudents = await User.find({
      role: ROLES.STUDENT,
      studentType: STUDENT_TYPES.ADVISING,
      advisor: req.user._id,
    }).distinct('_id');
    filter.student = { $in: myStudents };
  }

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
  res.json({ items, total: items.length });
}
