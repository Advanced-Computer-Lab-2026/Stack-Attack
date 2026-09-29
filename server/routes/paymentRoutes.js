// paymentRoutes.js — /api/payments — extra hours, pay, refund
// Owner: Member 7 — Requests, Payments & Graduation

import { Router } from 'express';
import asyncHandler from '../utils/asyncHandler.js';
import { protect, requireRole } from '../middleware/auth.js';

const router = Router();

// TODO (see docs/SPRINT1.md):
//   Req 89  GET /api/payments/wallet/me  (balance + transactions)
//   Sprint 2: extra hours, pay, refund (Req 83-102)
//
// Example:
//   router.get('/', protect, requireRole('admin'), asyncHandler(listThings));

export default router;
