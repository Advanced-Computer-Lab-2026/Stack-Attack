// requestRoutes.js — /api/requests — slot changes, exit exams
// Owner: Member 7 — Requests, Payments & Graduation

import { Router } from 'express';
import asyncHandler from '../utils/asyncHandler.js';
import { protect, requireRole } from '../middleware/auth.js';
import { requireActiveAdvisor } from '../middleware/advisingAccess.js';
import * as requestController from '../controllers/requestController.js';

const router = Router();

// Advisors still in the advising system (Req 12) and Coordinators
const staffAdvising = [protect, requireRole('advisor', 'coordinator'), requireActiveAdvisor];

// ================= SLOT-CHANGE REQUESTS (Req 40-48) =================
// Req 43: Advisor -> requests of their assigned advising students; Coordinator -> all
// Req 44: ?search= student ID, student name or course code
// Req 45: ?status= &advisor= &course= &from= &to= (submission date, YYYY-MM-DD)
router.get('/slot-changes', ...staffAdvising, asyncHandler(requestController.listSlotChangeRequests));
// Req 46: open one request from the results (same Advisor / Coordinator rule)
router.get('/slot-changes/:id', ...staffAdvising, asyncHandler(requestController.getSlotChangeRequest));

// TODO (see docs/SPRINT1.md):
//   Sprint 2 (Req 40-42, 47-48, 64-69, 108-109)

export default router;
