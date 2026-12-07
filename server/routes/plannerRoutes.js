// plannerRoutes.js — /api/planner — the What-if planner (private to the student)

import { Router } from 'express';
import asyncHandler from '../utils/asyncHandler.js';
import { protect, requireRole } from '../middleware/auth.js';
import { ROLES } from '../utils/constants.js';
import { getPlannerData, evaluate, getScenario } from '../controllers/plannerController.js';

const router = Router();

// Only students, and only their own plan: there is no student id in the URL
router.get('/me', protect, requireRole(ROLES.STUDENT), asyncHandler(getPlannerData));
router.get('/me/scenario', protect, requireRole(ROLES.STUDENT), asyncHandler(getScenario));
router.post('/me/evaluate', protect, requireRole(ROLES.STUDENT), asyncHandler(evaluate));

export default router;
