// paymentRoutes.js — /api/payments — extra hours, pay, refund
// Owner: Member 7 — Requests, Payments & Graduation

import { Router } from 'express';
import asyncHandler from '../utils/asyncHandler.js';
import { protect, requireRole } from '../middleware/auth.js';
import { ROLES } from '../utils/constants.js';
import { getMyWallet } from '../controllers/paymentController.js';

const router = Router();

// Req 89: View the logged-in student's wallet balance and transactions
// Sprint 2: extra hours, pay, refund (Req 83-102) still to do
router.get(
  '/wallet/me',
  protect,
  requireRole(ROLES.STUDENT),
  asyncHandler(getMyWallet)
);

export default router;
