// plannerRoutes.js — /api/planner — the What-if planner (private to the student until they share a plan)

import { Router } from 'express';
import asyncHandler from '../utils/asyncHandler.js';
import { protect, requireRole } from '../middleware/auth.js';
import { ROLES } from '../utils/constants.js';
import { getPlannerData, evaluate, getScenario, listSaved, saveScenario, renameScenario, deleteScenario } from '../controllers/plannerController.js';
import { shareScenario, unshareScenario, listShared, getShared, respond } from '../controllers/plannerSharingController.js';
import { requireActiveAdvisor } from '../middleware/advisingAccess.js';

const router = Router();

// Only students, and only their own plan: there is no student id in the URL
router.get('/me', protect, requireRole(ROLES.STUDENT), asyncHandler(getPlannerData));
router.get('/me/scenario', protect, requireRole(ROLES.STUDENT), asyncHandler(getScenario));
router.post('/me/evaluate', protect, requireRole(ROLES.STUDENT), asyncHandler(evaluate));

// Saved plans (Phase 2): keep a plan, list them with fresh results, rename, delete
router.get('/me/scenarios', protect, requireRole(ROLES.STUDENT), asyncHandler(listSaved));
router.post('/me/scenarios', protect, requireRole(ROLES.STUDENT), asyncHandler(saveScenario));
router.patch('/me/scenarios/:id', protect, requireRole(ROLES.STUDENT), asyncHandler(renameScenario));
router.delete('/me/scenarios/:id', protect, requireRole(ROLES.STUDENT), asyncHandler(deleteScenario));

// Sharing (Phase 3): the student shares or stops sharing; advisors and coordinators read; only advisors respond
router.post('/me/scenarios/:id/share', protect, requireRole(ROLES.STUDENT), asyncHandler(shareScenario));
router.delete('/me/scenarios/:id/share', protect, requireRole(ROLES.STUDENT), asyncHandler(unshareScenario));
const staff = [protect, requireRole(ROLES.ADVISOR, ROLES.COORDINATOR), requireActiveAdvisor];
router.get('/shared', ...staff, asyncHandler(listShared));
router.get('/shared/:id', ...staff, asyncHandler(getShared));
router.post('/shared/:id/respond', protect, requireRole(ROLES.ADVISOR), requireActiveAdvisor, asyncHandler(respond));

export default router;
