// authRoutes.js — /api/auth — login, logout, reset password
// Owner: Member 2 — Login & Accounts

import { Router } from 'express';
import asyncHandler from '../utils/asyncHandler.js';
import { protect, requireRole } from '../middleware/auth.js';

const router = Router();

// TODO (see docs/SPRINT1.md):
//   Req 1  POST /api/auth/login
//   Req 2  POST /api/auth/forgot-password  and  POST /api/auth/reset-password
//   Req 3  POST /api/auth/logout
//   Req 4  GET  /api/auth/me   (my profile)
//   Req 10 PATCH /api/auth/users/:id/active  { isActive }  (admin only)
//
// Example:
//   router.get('/', protect, requireRole('admin'), asyncHandler(listThings));

export default router;
