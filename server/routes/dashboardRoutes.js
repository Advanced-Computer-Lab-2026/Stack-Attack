// dashboardRoutes.js — /api/dashboard — the Coordinator's pending-work dashboard
// Owner: Member 1 — Scrum & Integration
//
// Req 122 names only the Coordinator, so only Coordinators can open it.

import { Router } from 'express';
import asyncHandler from '../utils/asyncHandler.js';
import { protect, requireRole } from '../middleware/auth.js';
import { ROLES } from '../utils/constants.js';
import { getDashboard } from '../controllers/dashboardController.js';

const router = Router();

router.get('/', protect, requireRole(ROLES.COORDINATOR), asyncHandler(getDashboard));

export default router;
