// scheduleRoutes.js — /api/schedules — templates, my schedule, print
// Owner: Member 5 — Schedules & Swaps

import { Router } from 'express';
import asyncHandler from '../utils/asyncHandler.js';
import { protect, requireRole } from '../middleware/auth.js';

const router = Router();

// TODO (see docs/SPRINT1.md):
//   Req 28-29  /api/schedules/templates   POST, GET, PATCH /:id
//   Req 30     PATCH /api/schedules/templates/:id/students  (assign normal students to a group)
//   Req 31     GET /api/schedules/me   and  GET /api/schedules/student/:studentId
//   Req 32-33  GET /api/schedules/me/courses
//   Req 34     GET /api/schedules/swap-groups   (eligible destination groups)
//   Req 49     download/print (can be done in the front end with window.print())
//
// Example:
//   router.get('/', protect, requireRole('admin'), asyncHandler(listThings));

export default router;
