// requestRoutes.js — /api/requests — slot changes, exit exams
// Owner: Member 7 — Requests, Payments & Graduation

import { Router } from 'express';
import asyncHandler from '../utils/asyncHandler.js';
import { protect, requireRole } from '../middleware/auth.js';

const router = Router();

// TODO (see docs/SPRINT1.md):
//   Sprint 2 (Req 40-48, 64-69, 108-109)
//
// Example:
//   router.get('/', protect, requireRole('admin'), asyncHandler(listThings));

export default router;
