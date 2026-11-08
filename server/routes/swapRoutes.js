// swapRoutes.js — /api/swaps — request, accept, withdraw
// Owner: Member 5 — Schedules & Swaps

import { Router } from 'express';
import asyncHandler from '../utils/asyncHandler.js';
import { protect, requireRole } from '../middleware/auth.js';
import { ROLES } from '../utils/constants.js';
import {
  createSwapRequest,
  getOpenSwapRequests,
  completeSwap,
  getMySwapRequests,
  withdrawSwapRequest,
} from '../controllers/swapController.js';

const router = Router();

// Only students can use swaps (the controller also checks that the student is a NORMAL student)
const studentOnly = [protect, requireRole(ROLES.STUDENT)];

router.post('/', studentOnly, asyncHandler(createSwapRequest)); // Req 35
router.get('/open', studentOnly, asyncHandler(getOpenSwapRequests)); // Req 36
router.get('/mine', studentOnly, asyncHandler(getMySwapRequests)); // Req 38
router.post('/:id/complete', studentOnly, asyncHandler(completeSwap)); // Req 37
router.patch('/:id/withdraw', studentOnly, asyncHandler(withdrawSwapRequest)); // Req 39

export default router;
