// requestRoutes.js — /api/requests — slot changes, exit exams
// Owner: Member 7 — Requests, Payments & Graduation

import { Router } from 'express';
import asyncHandler from '../utils/asyncHandler.js';
import { protect, requireRole } from '../middleware/auth.js';
import { requireActiveAdvisor } from '../middleware/advisingAccess.js';
import * as requestController from '../controllers/requestController.js';
import { loadAdvisingStudent } from '../middleware/advisingAccess.js';

const router = Router();

// Advisors still in the advising system (Req 12) and Coordinators
const staffAdvising = [protect, requireRole('advisor', 'coordinator'), requireActiveAdvisor];

// ================= SLOT-CHANGE REQUESTS (Req 40-48) =================
// Req 40: an advising student asks to change one slot  body { course, componentType, currentSlotId, preferenceNote }
router.post('/slot-changes', protect, requireRole('student'), asyncHandler(requestController.submitSlotChangeRequest));
// Req 40 helper: my slots with their ids, and whether I can ask now (must come BEFORE /slot-changes/:id)
router.get('/slot-changes/my-slots', protect, requireRole('student'), asyncHandler(requestController.listMySlotChangeOptions));
// Req 41: my requests, their statuses and the Advisor / Coordinator response (BEFORE /slot-changes/:id)
router.get('/slot-changes/mine', protect, requireRole('student'), asyncHandler(requestController.listMySlotChangeRequests));
// Req 42: withdraw my own request, only while it is Pending
router.patch('/slot-changes/:id/withdraw', protect, requireRole('student'), asyncHandler(requestController.withdrawMySlotChangeRequest));
// Req 43: Advisor -> requests of their assigned advising students; Coordinator -> all
// Req 44: ?search= student ID, student name or course code
// Req 45: ?status= &advisor= &course= &from= &to= (submission date, YYYY-MM-DD)
router.get('/slot-changes', ...staffAdvising, asyncHandler(requestController.listSlotChangeRequests));
// Req 46: open one request from the results (same Advisor / Coordinator rule)
router.get('/slot-changes/:id', ...staffAdvising, asyncHandler(requestController.getSlotChangeRequest));
// Req 47: current group vs. the other groups (all sessions, remaining seats, timetable clashes)
router.get('/slot-changes/:id/alternatives', ...staffAdvising, asyncHandler(requestController.getSlotChangeAlternatives));
// Req 48: approve (approvedSlotId = any session of the replacement group; the whole group moves) or reject
//         body { decision, approvedSlotId, responseNote }
router.patch('/slot-changes/:id/decision', ...staffAdvising, asyncHandler(requestController.decideSlotChangeRequest));

// ================= MANDATORY-COURSE REMOVAL REQUESTS (Req 64-69) =================
// Req 64: an Advisor (still in the advising system) asks to remove a mandatory course
//         POST /mandatory-removals/students/:studentId   body { courseId, reasonType, reason }
//         GET  /mandatory-removals/students/:studentId   the student's requests this term (Advisor / Coordinator)
// Req 65-67: GET   /mandatory-removals   ?search= &status= &advisor= &from= &to=   (Coordinator)
// Req 68:    GET   /mandatory-removals/:id                                         (Coordinator)
// Req 69:    PATCH /mandatory-removals/:id/decision   body { decision, responseNote } (Coordinator)
const advisorForStudent = [protect, requireRole('advisor'), requireActiveAdvisor, loadAdvisingStudent];
const staffForStudent = [...staffAdvising, loadAdvisingStudent];
const coordinatorOnly = [protect, requireRole('coordinator')];
router.post('/mandatory-removals/students/:studentId', ...advisorForStudent, asyncHandler(requestController.createRemovalRequest));
router.get('/mandatory-removals/students/:studentId', ...staffForStudent, asyncHandler(requestController.listStudentRemovalRequests));
router.get('/mandatory-removals', ...coordinatorOnly, asyncHandler(requestController.listRemovalRequests));
router.get('/mandatory-removals/:id', ...coordinatorOnly, asyncHandler(requestController.getRemovalRequest));
router.patch('/mandatory-removals/:id/decision', ...coordinatorOnly, asyncHandler(requestController.decideRemovalRequest));

// TODO (see docs/SPRINT1.md):
//   Sprint 2 (Req 108-109)

export default router;
