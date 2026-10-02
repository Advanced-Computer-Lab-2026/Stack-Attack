// advisorRoutes.js — /api/advisors — add, remove, reassign
// Owner: Member 3 — Student & Advisor Admin

import { Router } from 'express';
import asyncHandler from '../utils/asyncHandler.js';
import { protect, requireRole } from '../middleware/auth.js';
import { ROLES } from '../utils/constants.js';

import {
  addAdvisor,
  removeAdvisor,
} from '../controllers/advisorController.js';

const router = Router();

// Req 11: Add advisor to advising system
router.post(
  '/',
  protect,
  requireRole(ROLES.COORDINATOR),
  asyncHandler(addAdvisor)
);

// Req 12 + 13: Remove advisor and notify by email
router.delete(
  '/:email',
  protect,
  requireRole(ROLES.COORDINATOR),
  asyncHandler(removeAdvisor)
);

export default router;