// authRoutes.js — /api/auth — login, logout, reset password
// Owner: Member 2 — Login & Accounts

import { Router } from 'express';
import asyncHandler from '../utils/asyncHandler.js';
import { protect, requireRole } from '../middleware/auth.js';
import {
  login,
  forgotPassword,
  resetPassword,
  logout,
  getMe,
  updateAccountStatus,
} from '../controllers/authController.js';

const router = Router();

// Req 1: Login
router.post('/login', asyncHandler(login));

// Req 2: Password Reset
router.post('/forgot-password', asyncHandler(forgotPassword));
router.post('/reset-password', asyncHandler(resetPassword));

// Req 3: Logout
router.post('/logout', protect, asyncHandler(logout));

// Req 4: Own Profile
router.get('/me', protect, asyncHandler(getMe));

// Req 10: Account Activation (Admin Only)
// This would call a controller like updateAccountStatus
// router.patch('/users/:id/active', protect, requireRole('admin'), asyncHandler(updateAccountStatus));
router.patch(
  '/users/:id/active',
  protect,
  requireRole('admin'),
  asyncHandler(updateAccountStatus)
);
export default router;
