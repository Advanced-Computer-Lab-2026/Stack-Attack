// paymentRoutes.js — /api/payments — extra hours, pay, refund
// Owner: Member 7 — Requests, Payments & Graduation

import { Router } from 'express';
import asyncHandler from '../utils/asyncHandler.js';
import { protect, requireRole } from '../middleware/auth.js';
import { ROLES } from '../utils/constants.js';
import {
  getMyWallet,
  listFinancialRecords,
  exportFinancialRecords,
  getFinancialRecord,
  reverseFinancialRecord,
} from '../controllers/paymentController.js';

const router = Router();

// Req 89: View the logged-in student's wallet balance and transactions
router.get(
  '/wallet/me',
  protect,
  requireRole(ROLES.STUDENT),
  asyncHandler(getMyWallet)
);

// Req 98-102, 127: extra-hours financial records (Coordinator, Administrator)
const financeStaff = [protect, requireRole(ROLES.COORDINATOR, ROLES.ADMIN)];
router.get('/records', ...financeStaff, asyncHandler(listFinancialRecords)); // Req 98-100
router.get('/records/export', ...financeStaff, asyncHandler(exportFinancialRecords)); // Req 127 (before /:id)
router.get('/records/:id', ...financeStaff, asyncHandler(getFinancialRecord)); // Req 101
router.patch('/records/:id/reversal', ...financeStaff, asyncHandler(reverseFinancialRecord)); // Req 102

export default router;
