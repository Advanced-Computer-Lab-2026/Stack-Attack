// extraHoursRoutes.js — /api/extra-hours — advising overview and extra-hours requests
// Owner: Member 3 — Extra hours & payments
//
//   Req 59  GET   /api/extra-hours/students/:studentId/overview  allowance, schedule status, bachelor eligibility
//                                                               (Advisor / Coordinator / Administrator)
//   Req 83  GET   /api/extra-hours/students/:studentId/options   limits + courses that can be requested
//           GET   /api/extra-hours/students/:studentId           the student's requests this term
//           POST  /api/extra-hours/students/:studentId           body { courses: [{ courseId, hours }] }: an Advisor requests
//   Req 60  GET    /api/extra-hours/students/:studentId/bachelor  eligibility, season, courses that can be added
//           PUT    /api/extra-hours/students/:studentId/bachelor  body { season, courseIds }: add the bachelor project;
//                                                                 the courses become a 'Bachelor project' extra-hours request
//           DELETE /api/extra-hours/students/:studentId/bachelor  take the project off the draft
//                                                                 (Advisor / Coordinator)
//   Req 96  PATCH /api/extra-hours/:requestId/withdraw           the requesting Advisor withdraws a pending request
//   Req 84-86 GET /api/extra-hours                               every request (?search, advisor, decision,
//                                                               settlementOption, settlementStatus) — Coordinator
//             GET /api/extra-hours/filters                       the choices for the filter drop-downs
//   Req 87  PATCH /api/extra-hours/:requestId/decision           body { decision, note }: approve or reject (note required)
//   Req 88  GET   /api/extra-hours/me                            the student's requests, payments, wallet balance
//   Req 91  POST  /api/extra-hours/me/:requestId/wallet          pay now from the wallet
//   Req 91, 93 POST /api/extra-hours/me/:requestId/gateway       start (or retry) a sandbox gateway checkout
//           GET   /api/extra-hours/me/payments/:paymentId        the checkout page's payment
//           POST  /api/extra-hours/me/payments/:paymentId/result body { outcome }: success / failed / cancelled
//   Req 92  POST  /api/extra-hours/me/:requestId/defer           add the amount to the next installment
//   Req 97  GET   /api/extra-hours/me/payments                   payment and deferred-charge history
//   Req 94  GET   /api/extra-hours/me/payments/:paymentId/document  receipt or deferred-payment confirmation
//   Req 95  the `history` of every request (in all the responses above), for student, Advisor and Coordinator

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
  getMyExtraHours,
  payWithWallet,
  startGatewayPayment,
  getMyPayment,
  finishGatewayPayment,
  deferToInstallment,
  listMyPayments,
  getPaymentDocument,
  getBachelorProject,
  saveBachelorProject,
  removeBachelorProject,
} from '../controllers/extraHoursController.js';

const router = Router();

// Req 88, 90-93: the logged-in advising student's own requests (the controller checks
// that they are an advising student and that the request is theirs)
const student = [protect, requireRole(ROLES.STUDENT)];
router.get('/me', ...student, asyncHandler(getMyExtraHours));
router.post('/me/:requestId/wallet', ...student, asyncHandler(payWithWallet));
router.post('/me/:requestId/gateway', ...student, asyncHandler(startGatewayPayment));
router.post('/me/:requestId/defer', ...student, asyncHandler(deferToInstallment));
router.get('/me/payments', ...student, asyncHandler(listMyPayments)); // Req 97
router.get('/me/payments/:paymentId', ...student, asyncHandler(getMyPayment));
router.get('/me/payments/:paymentId/document', ...student, asyncHandler(getPaymentDocument)); // Req 94
router.post('/me/payments/:paymentId/result', ...student, asyncHandler(finishGatewayPayment));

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

// Req 60: an Advisor or Coordinator adds the bachelor project to the draft
router.get('/students/:studentId/bachelor', ...staffForStudent, asyncHandler(getBachelorProject));
router.put('/students/:studentId/bachelor', ...staffForStudent, asyncHandler(saveBachelorProject));
router.delete('/students/:studentId/bachelor', ...staffForStudent, asyncHandler(removeBachelorProject));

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
