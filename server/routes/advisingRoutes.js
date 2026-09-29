// advisingRoutes.js — /api/advising — drafts, validate, process
// Owner: Member 6 — Advising Builder

import { Router } from 'express';
import asyncHandler from '../utils/asyncHandler.js';
import { protect, requireRole } from '../middleware/auth.js';

const router = Router();

// TODO (see docs/SPRINT1.md):
//   Req 50-53  GET /api/advising/students  (+ ?search= + filters), GET /api/advising/students/:id
//   Req 57     PUT /api/advising/preferences/me
//   Req 58     GET /api/advising/students/:id/preferences
//   Req 61     GET /api/advising/students/:id/mandatory-courses
//   Sprint 2: drafts, validate, process (Req 59-82)
//
// Example:
//   router.get('/', protect, requireRole('admin'), asyncHandler(listThings));

export default router;
