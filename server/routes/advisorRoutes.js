// advisorRoutes.js — /api/advisors — add, remove, reassign
// Owner: Member 3 — Student & Advisor Admin

import { Router } from 'express';
import asyncHandler from '../utils/asyncHandler.js';
import { protect, requireRole } from '../middleware/auth.js';

const router = Router();

// TODO (see docs/SPRINT1.md):
//   Req 11  POST   /api/advisors            { email }
//   Req 12  DELETE /api/advisors/:email
//   Req 13  email the advisor on add/remove (utils/sendEmail.js)
//   Req 14  PATCH  /api/advisors/assign     { studentId, advisorId }
//   Req 15  GET    /api/advisors/mine       (advising student sees their advisor)
//
// Example:
//   router.get('/', protect, requireRole('admin'), asyncHandler(listThings));

export default router;
