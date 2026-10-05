// advisingRoutes.js — /api/advising — drafts, validate, process
// Owner: Member 6 — Advising Builder
//
// Sprint 1 (Member 6):
//   Req 50  GET /api/advising/students     list of advising students
//   (coming: Req 51-52 search and filters, Req 53 details, Req 57-58 preferences)
// Req 54-56 and 61 are in routes/academicRoutes.js (Member 1).
// Sprint 2: drafts, validate, process (Req 59-82)

import { Router } from 'express';
import asyncHandler from '../utils/asyncHandler.js';
import { protect, requireRole } from '../middleware/auth.js';
import { requireActiveAdvisor } from '../middleware/advisingAccess.js';
import { ROLES } from '../utils/constants.js';
import { listStudents } from '../controllers/advisingController.js';

const router = Router();

// Advisor / Coordinator. An advisor removed from the advising system is refused.
const staff = [protect, requireRole(ROLES.ADVISOR, ROLES.COORDINATOR), requireActiveAdvisor];

// Req 50
router.get('/students', ...staff, asyncHandler(listStudents));

export default router;