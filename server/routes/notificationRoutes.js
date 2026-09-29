// notificationRoutes.js — /api/notifications — list & mark read
// Owner: Member 1 — Scrum & Integration
//
// Req 5. Every role has notifications, so these only need `protect`
// (logged in), not requireRole.

import { Router } from 'express';
import asyncHandler from '../utils/asyncHandler.js';
import { protect } from '../middleware/auth.js';
import { getMyNotifications, markAsRead, markAllAsRead } from '../controllers/notificationController.js';

const router = Router();

router.use(protect);

router.get('/me', asyncHandler(getMyNotifications));
router.patch('/read-all', asyncHandler(markAllAsRead));
router.patch('/:id/read', asyncHandler(markAsRead));

export default router;
