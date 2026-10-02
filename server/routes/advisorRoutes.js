// advisorRoutes.js — /api/advisors — add, remove, reassign
// Owner: Member 3 — Student & Advisor Admin


import { Router } from 'express';
import asyncHandler from '../utils/asyncHandler.js';
import { protect, requireRole } from '../middleware/auth.js';
import { ROLES } from '../utils/constants.js';

import {
  assignAdvisor,
  getMyAdvisor,
} from '../controllers/advisorController.js';

const router = Router();

// Req 14: Assign or reassign advisor to an advising student
router.patch(
  '/assign',
  protect,
  requireRole(ROLES.COORDINATOR),
  asyncHandler(assignAdvisor)
);

// Req 15: Advising student views their assigned advisor
router.get(
  '/mine',
  protect,
  requireRole(ROLES.STUDENT),
  asyncHandler(getMyAdvisor)
);

export default router;
