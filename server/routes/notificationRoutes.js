// notificationRoutes.js — /api/notifications — list & mark read
// Owner: Member 1 — Scrum & Integration
//
// Req 5. Every role has notifications, so these only need `protect`
// (logged in), not requireRole.

import { Router } from 'express';
import asyncHandler from '../utils/asyncHandler.js';
import { protect, requireRole } from '../middleware/auth.js';
import { ROLES } from '../utils/constants.js';
import {
  getMyNotifications,
  markAsRead,
  markAllAsRead,
  runProbationWarnings,
  runAdvisingReminders,
} from '../controllers/notificationController.js';

const router = Router();

router.use(protect);

router.get('/me', asyncHandler(getMyNotifications));
router.patch('/read-all', asyncHandler(markAllAsRead));
router.patch('/:id/read', asyncHandler(markAsRead));

// Req 118: run the probation-warning check now (it also runs daily on its own)
router.post('/probation-warnings', requireRole(ROLES.COORDINATOR, ROLES.ADMIN), asyncHandler(runProbationWarnings));

// Req 121: send advising-deadline reminders now (they also go out daily near the deadline)
router.post('/advising-reminders', requireRole(ROLES.COORDINATOR), asyncHandler(runAdvisingReminders));

export default router;
