// advisorRoutes.js — /api/advisors — add, remove, assign
// Owner: Member 3 — Student & Advisor Admin

import { Router } from 'express';
import asyncHandler from '../utils/asyncHandler.js';
import { protect, requireRole } from '../middleware/auth.js';
import { ROLES } from '../utils/constants.js';
import {
  addAdvisor,
  removeAdvisor,
  assignAdvisor,
  getMyAdvisor,
  lookupAdvisor,
} from '../controllers/advisorController.js';

const router = Router();

// Req 15: Advising student views their assigned advisor
router.get(
  '/mine',
  protect,
  requireRole(ROLES.STUDENT),
  asyncHandler(getMyAdvisor)
);

// Req 14: Assign or reassign an advisor to an advising student
router.patch(
  '/assign',
  protect,
  requireRole(ROLES.COORDINATOR),
  asyncHandler(assignAdvisor)
);

// Req 11: show the advisor's name while the Coordinator types the email (before adding)
router.get(
  '/lookup',
  protect,
  requireRole(ROLES.COORDINATOR),
  asyncHandler(lookupAdvisor)
);

// Req 11: Add advisor to the advising system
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