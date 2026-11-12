// requestRoutes.js — /api/requests — slot changes, exit exams
// Owner: Member 7 — Requests, Payments & Graduation
//
// Done here:
//   Req 60      bachelor project
//   Req 61/69   mandatory list with approved removals applied
//   Req 64-69   mandatory-course removal requests
//   Req 75-78   slots of an advising student's draft (mounted from routes/slotAssignmentRoutes.js)
//
// TODO (see docs/SPRINT1.md): slot-change requests (Req 40-48) and exit exams (Req 108-109) go in this
// same file. Keep each group of routes together, like the groups below.

import { Router } from 'express';
import asyncHandler from '../utils/asyncHandler.js';
import { protect, requireRole } from '../middleware/auth.js';
import { requireActiveAdvisor } from '../middleware/advisingAccess.js';
import { ROLES } from '../utils/constants.js';
import slotAssignmentRoutes from './slotAssignmentRoutes.js';
import {
  getBachelorProjectInfo,
  addBachelorProject,
  createRemovalRequest,
  listRemovalRequests,
  getRemovalRequest,
  decideRemovalRequest,
  getEffectiveMandatoryCourses,
} from '../controllers/requestController.js';

const router = Router();

// An advisor removed from the advising system is refused (Req 12)
const advisor = [protect, requireRole(ROLES.ADVISOR), requireActiveAdvisor];
const staff = [protect, requireRole(ROLES.ADVISOR, ROLES.COORDINATOR), requireActiveAdvisor];
const coordinator = [protect, requireRole(ROLES.COORDINATOR)];

// Req 75-78 — slots of an advising student's draft: /api/requests/advising-schedules/...
router.use('/advising-schedules', slotAssignmentRoutes);

// Req 60 — bachelor project
router.get('/bachelor-projects/:studentId', ...staff, asyncHandler(getBachelorProjectInfo));
router.post('/bachelor-projects', ...staff, asyncHandler(addBachelorProject));

// Req 61 + 69 — mandatory list with approved removals applied
router.get('/mandatory-courses/:studentId', ...staff, asyncHandler(getEffectiveMandatoryCourses));

// Req 64-69 — mandatory-course removal requests
router.post('/mandatory-removals', ...advisor, asyncHandler(createRemovalRequest)); // 64
router.get('/mandatory-removals', ...coordinator, asyncHandler(listRemovalRequests)); // 65, 66, 67
router.get('/mandatory-removals/:id', ...coordinator, asyncHandler(getRemovalRequest)); // 68
router.patch('/mandatory-removals/:id/decision', ...coordinator, asyncHandler(decideRemovalRequest)); // 69

export default router;