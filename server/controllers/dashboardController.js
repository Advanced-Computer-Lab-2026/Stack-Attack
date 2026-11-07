// dashboardController.js — logic for /api/dashboard
// Owner: Member 1 — Scrum & Integration
//
// Req 122 (Coordinator): a pending-work dashboard showing every student's
// workflow status, blocking step and requests awaiting action, grouped by
// student type, request type and Advisor.
//
// Nothing here is stored or typed in: statuses come from User.workflowStatus
// (set only by utils/workflow.js) and the request counts are counted live from
// each feature's model, so the page fills up on its own as features create data.

import User from '../models/User.js';
import SwapRequest from '../models/SwapRequest.js';
import SlotChangeRequest from '../models/SlotChangeRequest.js';
import MandatoryRemovalRequest from '../models/MandatoryRemovalRequest.js';
import ExtraHoursRequest from '../models/ExtraHoursRequest.js';
import GraduationPlan from '../models/GraduationPlan.js';
import ExitExamRequest from '../models/ExitExamRequest.js';
import { ROLES, STUDENT_TYPES, NORMAL_WORKFLOW, ADVISING_WORKFLOW } from '../utils/constants.js';

// Every kind of request that can be waiting for someone, how to find the
// waiting ones, and which field holds the student. Private graduation-plan
// drafts are left out on purpose (Req 106): only Submitted plans count.
const REQUEST_TYPES = [
  { key: 'swaps', label: 'Group swap requests', awaiting: 'Another student', studentType: STUDENT_TYPES.NORMAL,
    model: SwapRequest, studentField: 'requester', filter: { status: 'Open' } },
  { key: 'slotChanges', label: 'Slot-change requests', awaiting: 'Advisor / Coordinator', studentType: STUDENT_TYPES.ADVISING,
    model: SlotChangeRequest, studentField: 'student', filter: { status: 'Pending' } },
  { key: 'removals', label: 'Mandatory-course removals', awaiting: 'Coordinator', studentType: STUDENT_TYPES.ADVISING,
    model: MandatoryRemovalRequest, studentField: 'student', filter: { status: 'Pending' } },
  { key: 'extraHours', label: 'Extra-hours approvals', awaiting: 'Coordinator', studentType: STUDENT_TYPES.ADVISING,
    model: ExtraHoursRequest, studentField: 'student', filter: { decision: 'Pending' } },
  { key: 'paymentChoices', label: 'Extra-hours payment choices', awaiting: 'Student', studentType: STUDENT_TYPES.ADVISING,
    model: ExtraHoursRequest, studentField: 'student', filter: { decision: 'Approved', settlementStatus: 'Awaiting Payment Choice' } },
  { key: 'graduationPlans', label: 'Graduation plans', awaiting: 'Coordinator', studentType: STUDENT_TYPES.ADVISING,
    model: GraduationPlan, studentField: 'student', filter: { status: 'Submitted' } },
  { key: 'exitExams', label: 'Exit-exam requests', awaiting: 'Coordinator', studentType: STUDENT_TYPES.ADVISING,
    model: ExitExamRequest, studentField: 'student', filter: { status: 'Pending' } },
];

// { studentId -> count } of waiting requests of one type
async function countByStudent(type) {
  const rows = await type.model.aggregate([
    { $match: type.filter },
    { $group: { _id: `$${type.studentField}`, count: { $sum: 1 } } },
  ]);
  return new Map(rows.map((r) => [String(r._id), r.count]));
}

// statuses in the order the requirements sheet lists them, each with its count
function statusCounts(students, statuses) {
  const counts = Object.fromEntries(statuses.map((s) => [s, 0]));
  students.forEach((s) => {
    if (s.workflowStatus) counts[s.workflowStatus] = (counts[s.workflowStatus] || 0) + 1;
  });
  return Object.entries(counts).map(([status, count]) => ({ status, count }));
}

// GET /api/dashboard
// -> {
//   generatedAt,
//   byStudentType: [{ studentType, total, statuses: [{ status, count }], waitingRequests }],
//   byRequestType: [{ key, label, awaiting, studentType, count }],
//   byAdvisor:     [{ advisor: { _id, fullName, email } | null, students, waitingRequests, statuses }],
//   students:      { items: [one row per student, with pending counts], total },
// }
export async function getDashboard(req, res) {
  const [students, ...perType] = await Promise.all([
    User.find({ role: ROLES.STUDENT })
      .select('studentId fullName email studentType major currentSemester advisor workflowStatus blockingStep workflowUpdatedAt isActive')
      .populate('advisor', 'fullName email')
      .sort({ studentType: 1, fullName: 1 })
      .lean(),
    ...REQUEST_TYPES.map(countByStudent),
  ]);

  const rows = students.map((s) => {
    const pending = {};
    let totalPending = 0;
    REQUEST_TYPES.forEach((type, i) => {
      const n = perType[i].get(String(s._id)) || 0;
      pending[type.key] = n;
      totalPending += n;
    });
    return { ...s, pending, totalPending };
  });

  // Grouped by student type
  const byStudentType = [
    { studentType: STUDENT_TYPES.NORMAL, statuses: NORMAL_WORKFLOW },
    { studentType: STUDENT_TYPES.ADVISING, statuses: ADVISING_WORKFLOW },
  ].map(({ studentType, statuses }) => {
    const group = rows.filter((r) => r.studentType === studentType);
    return {
      studentType,
      total: group.length,
      statuses: statusCounts(group, statuses),
      waitingRequests: group.reduce((sum, r) => sum + r.totalPending, 0),
    };
  });

  // Grouped by request type
  const byRequestType = REQUEST_TYPES.map((type, i) => ({
    key: type.key,
    label: type.label,
    awaiting: type.awaiting,
    studentType: type.studentType,
    count: [...perType[i].values()].reduce((a, b) => a + b, 0),
  }));

  // Grouped by Advisor (advising students only; those with no Advisor yet form their own group)
  const advisorGroups = new Map();
  rows
    .filter((r) => r.studentType === STUDENT_TYPES.ADVISING)
    .forEach((r) => {
      const id = r.advisor ? String(r.advisor._id) : 'none';
      if (!advisorGroups.has(id)) advisorGroups.set(id, { advisor: r.advisor || null, members: [] });
      advisorGroups.get(id).members.push(r);
    });
  const byAdvisor = [...advisorGroups.values()]
    .map(({ advisor, members }) => ({
      advisor,
      students: members.length,
      waitingRequests: members.reduce((sum, r) => sum + r.totalPending, 0),
      statuses: statusCounts(members, ADVISING_WORKFLOW).filter((s) => s.count > 0),
    }))
    .sort((a, b) => {
      if (!a.advisor || !b.advisor) return a.advisor ? -1 : b.advisor ? 1 : 0; // "no advisor yet" goes last
      return a.advisor.fullName.localeCompare(b.advisor.fullName);
    });

  res.json({
    generatedAt: new Date(),
    byStudentType,
    byRequestType,
    byAdvisor,
    students: { items: rows, total: rows.length },
  });
}
