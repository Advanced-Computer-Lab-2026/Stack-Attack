// notificationRoutes.js — /api/notifications — list & mark read
// Owner: Member 1 — Scrum & Integration

import { Router } from 'express';
import asyncHandler from '../utils/asyncHandler.js';
import { protect, requireRole } from '../middleware/auth.js';

const router = Router();

// TODO (see docs/SPRINT1.md):
//   Req 5  GET /api/notifications/me,  PATCH /api/notifications/:id/read,  PATCH /api/notifications/read-all
//
// Example:
//   router.get('/', protect, requireRole('admin'), asyncHandler(listThings));

export default router;
