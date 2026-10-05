// advisingRoutes.js — /api/advising — drafts, validate, process
// Owner: Member 6 — Advising Builder
//
// Sprint 1 (Member 6):
//   Req 50-52  GET /api/advising/students                list + ?search= + filters
//              GET /api/advising/filters                 choices for the filter drop-downs
//   Req 53     GET /api/advising/students/:studentId     one student's advising details
//   (coming: Req 57-58 preferences)
// Req 54-56 and 61 are in routes/academicRoutes.js (Member 1).
// Sprint 2: drafts, validate, process (Req 59-82)

import { Router } from 'express';
import asyncHandler from '../utils/asyncHandler.js';
import { protect, requireRole } from '../middleware/auth.js';
import { requireActiveAdvisor, loadAdvisingStudent } from '../middleware/advisingAccess.js';
import { ROLES } from '../utils/constants.js';
import { listStudents, getFilterOptions, getStudentDetails } from '../controllers/advisingController.js';

const router = Router();

// Advisor / Coordinator. An advisor removed from the advising system is refused.
const staff = [protect, requireRole(ROLES.ADVISOR, ROLES.COORDINATOR), requireActiveAdvisor];
// The same, and the advising student named by :studentId is loaded (req.targetStudent)
const staffForStudent = [...staff, loadAdvisingStudent];

// Req 50-52
router.get('/students', ...staff, asyncHandler(listStudents));
router.get('/filters', ...staff, asyncHandler(getFilterOptions));

// Req 53
router.get('/students/:studentId', ...staffForStudent, asyncHandler(getStudentDetails));

export default router;