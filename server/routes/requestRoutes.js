// requestRoutes.js — /api/requests (already mounted in server.js)
// Req 60, 64-69. If this file already contains other routes, copy only the lines you are missing.

import { Router } from 'express';
import asyncHandler from '../utils/asyncHandler.js';
import { protect, requireRole } from '../middleware/auth.js';
import { requireActiveAdvisor } from '../middleware/advisingAccess.js';
import { ROLES } from '../utils/constants.js';
import {
  getBachelorProjectInfo,
  addBachelorProject,
  createRemovalRequest,
  listRemovalRequests,
  getRemovalRequest,
  decideRemovalRequest,
} from '../controllers/requestController.js';

const router = Router();

// An advisor removed from the advising system is refused (Req 12)
const advisor = [protect, requireRole(ROLES.ADVISOR), requireActiveAdvisor];
const staff = [protect, requireRole(ROLES.ADVISOR, ROLES.COORDINATOR), requireActiveAdvisor];
const coordinator = [protect, requireRole(ROLES.COORDINATOR)];

// Req 60 — bachelor project
router.get('/bachelor-projects/:studentId', ...staff, asyncHandler(getBachelorProjectInfo));
router.post('/bachelor-projects', ...staff, asyncHandler(addBachelorProject));

// Req 64-69 — mandatory-course removal requests
router.post('/mandatory-removals', ...advisor, asyncHandler(createRemovalRequest)); // 64
router.get('/mandatory-removals', ...coordinator, asyncHandler(listRemovalRequests)); // 65, 66, 67
router.get('/mandatory-removals/:id', ...coordinator, asyncHandler(getRemovalRequest)); // 68
router.patch('/mandatory-removals/:id/decision', ...coordinator, asyncHandler(decideRemovalRequest)); // 69

export default router;
