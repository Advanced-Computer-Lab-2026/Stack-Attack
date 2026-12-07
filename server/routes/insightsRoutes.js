// insightsRoutes.js — /api/insights — Coordinator Insights (grade trends)
//
// Only Coordinators can open it.

import { Router } from 'express';
import asyncHandler from '../utils/asyncHandler.js';
import { protect, requireRole } from '../middleware/auth.js';
import { ROLES } from '../utils/constants.js';
import { getInsights, getSemesterInsights } from '../controllers/insightsController.js';

const router = Router();

router.get('/', protect, requireRole(ROLES.COORDINATOR), asyncHandler(getInsights));

router.get('/semester', protect, requireRole(ROLES.COORDINATOR), asyncHandler(getSemesterInsights));

export default router;
