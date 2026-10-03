// swapRoutes.js — /api/swaps — request, accept, withdraw
// Owner: Member 5 — Schedules & Swaps

import { Router } from 'express';
import asyncHandler from '../utils/asyncHandler.js';
import { protect, requireRole } from '../middleware/auth.js';

const router = Router();

// TODO (see docs/SPRINT1.md):
//   Sprint 2 (Req 35-39)
//
// Example:
//   router.get('/', protect, requireRole('admin'), asyncHandler(listThings));

export default router;
