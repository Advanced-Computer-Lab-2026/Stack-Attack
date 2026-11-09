// extraHoursRoutes.js — /api/extra-hours — advising overview and extra-hours requests
// Owner: Member 3 — Extra hours & payments
//
//   Req 59  GET   /api/extra-hours/students/:studentId/overview  allowance, schedule status, bachelor eligibility
//                                                               (Advisor / Coordinator / Administrator)
//   Req 83  GET   /api/extra-hours/students/:studentId/options   limits + courses that can be requested
//           GET   /api/extra-hours/students/:studentId           the student's requests this term
//           POST  /api/extra-hours/students/:studentId           body { courses: [{ courseId, hours }] }: an Advisor requests
//   Req 96  PATCH /api/extra-hours/:requestId/withdraw           the requesting Advisor withdraws a pending request
//   Req 84-86 GET /api/extra-hours                               every request (?search, advisor, decision,
//                                                               settlementOption, settlementStatus) — Coordinator
//             GET /api/extra-hours/filters                       the choices for the filter drop-downs
//   Req 87  PATCH /api/extra-hours/:requestId/decision           body { decision, note }: approve or reject

import { Router } from 'express';
import asyncHandler from '../utils/asyncHandler.js';
import { protect, requireRole } from '../middleware/auth.js';
import { requireActiveAdvisor, loadAdvisingStudent } from '../middleware/advisingAccess.js';
import { ROLES } from '../utils/constants.js';
import {
  getAdvisingOverview,
  getRequestOptions,
  listStudentRequests,
  createRequest,
  withdrawRequest,
  listRequests,
  getListFilters,
  decideRequest,
} from '../controllers/extraHoursController.js';

const router = Router();

// Req 84-87: Coordinators only
const coordinator = [protect, requireRole(ROLES.COORDINATOR)];
router.get('/', ...coordinator, asyncHandler(listRequests));
router.get('/filters', ...coordinator, asyncHandler(getListFilters));
router.patch('/:requestId/decision', ...coordinator, asyncHandler(decideRequest));

// Advisor / Coordinator, for one advising student (an advisor removed from advising is refused)
const staffForStudent = [
  protect,
  requireRole(ROLES.ADVISOR, ROLES.COORDINATOR),
  requireActiveAdvisor,
  loadAdvisingStudent,
];
// Only Advisors make and withdraw requests
const advisorForStudent = [protect, requireRole(ROLES.ADVISOR), requireActiveAdvisor, loadAdvisingStudent];

// Req 59: administrators may view this too (read-only)
router.get(
  '/students/:studentId/overview',
  protect,
  requireRole(ROLES.ADVISOR, ROLES.COORDINATOR, ROLES.ADMIN),
  requireActiveAdvisor,
  loadAdvisingStudent,
  asyncHandler(getAdvisingOverview)
);

// Req 83
router.get('/students/:studentId/options', ...staffForStudent, asyncHandler(getRequestOptions));
router.get('/students/:studentId', ...staffForStudent, asyncHandler(listStudentRequests));
router.post('/students/:studentId', ...advisorForStudent, asyncHandler(createRequest));

// Req 96
router.patch(
  '/:requestId/withdraw',
  protect,
  requireRole(ROLES.ADVISOR),
  requireActiveAdvisor,
  asyncHandler(withdrawRequest)
);

export default router;
