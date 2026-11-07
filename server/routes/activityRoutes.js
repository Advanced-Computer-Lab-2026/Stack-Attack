// activityRoutes.js — /api/activity — history log, search, export
// Owner: Member 1 — Scrum & Integration
//
// Req 123-126. Only Coordinators and Administrators can see the history.
// There is deliberately no POST/PATCH/DELETE: entries are written by
// utils/logActivity.js and can never be edited.

import { Router } from 'express';
import asyncHandler from '../utils/asyncHandler.js';
import { protect, requireRole } from '../middleware/auth.js';
import { ROLES } from '../utils/constants.js';
import { listActivity, listActivityActions, exportActivity } from '../controllers/activityController.js';

const router = Router();

router.use(protect, requireRole(ROLES.COORDINATOR, ROLES.ADMIN));

router.get('/', asyncHandler(listActivity));
router.get('/actions', asyncHandler(listActivityActions));
router.get('/export', asyncHandler(exportActivity));

export default router;
