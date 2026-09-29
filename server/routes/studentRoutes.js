// studentRoutes.js — /api/students — search, filter, activate
// Owner: Member 3 — Student & Advisor Admin

import { Router } from 'express';
import asyncHandler from '../utils/asyncHandler.js';
import { protect, requireRole } from '../middleware/auth.js';

const router = Router();

// TODO (see docs/SPRINT1.md):
//   Req 6-9  GET /api/students  (list + ?search= + filters), GET /api/students/:id
//   (Req 10 activate/deactivate lives in authRoutes.js, Member 2; the button can sit on StudentDetailPage)
//
// Example:
//   router.get('/', protect, requireRole('admin'), asyncHandler(listThings));

export default router;
