// requestRoutes.js — /api/requests — slot changes, exit exams
// Owner: Member 7 — Requests, Payments & Graduation

import { Router } from 'express';
import asyncHandler from '../utils/asyncHandler.js';
import { protect, requireRole } from '../middleware/auth.js';
import { protect, restrictTo } from '../middleware/auth.js';
import { ROLES } from '../utils/constants.js';
import { createRemovalRequest, listRemovalRequests, getRemovalRequest, decideRemovalRequest } from '../controllers/requestController.js';

router.post('/mandatory-removals', protect, restrictTo(ROLES.ADVISOR), wrap(createRemovalRequest));
router.get('/mandatory-removals', protect, restrictTo(ROLES.COORDINATOR), wrap(listRemovalRequests));
router.get('/mandatory-removals/:id', protect, restrictTo(ROLES.COORDINATOR), wrap(getRemovalRequest));
router.patch('/mandatory-removals/:id/decision', protect, restrictTo(ROLES.COORDINATOR), wrap(decideRemovalRequest));
const router = Router();

// TODO (see docs/SPRINT1.md):
//   Sprint 2 (Req 40-48, 64-69, 108-109)
//
// Example:
//   router.get('/', protect, requireRole('admin'), asyncHandler(listThings));

export default router;
