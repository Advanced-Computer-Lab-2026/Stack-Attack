// swapRoutes.js — routes for schedule swapping
// Owner: Member 5 — Schedules & Swaps

import express from 'express';
import { protect, requireRole } from '../middleware/auth.js';
import { ROLES } from '../utils/constants.js';
import * as ctrl from '../controllers/swapController.js';

const router = express.Router();

const studentOnly = [
  protect,
  requireRole(ROLES.STUDENT)
];

router.get('/eligible-groups', studentOnly, ctrl.getEligibleGroups);
router.get('/open', studentOnly, ctrl.getOpenRequests);
router.patch('/:id/complete', studentOnly, ctrl.completeSwap);
router.post('/withdraw/:requestId', studentOnly, ctrl.withdrawRequest);

export default router;
