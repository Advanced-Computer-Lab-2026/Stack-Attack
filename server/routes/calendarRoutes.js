// calendarRoutes.js — /api/calendar — Google Calendar sync (Req 116)
// Owner: Member 4

import { Router } from 'express';
import asyncHandler from '../utils/asyncHandler.js';
import { protect, requireRole } from '../middleware/auth.js';
import * as calendarController from '../controllers/calendarController.js';

const router = Router();

// Normal and advising students (the role check covers both student types)
const student = [protect, requireRole('student')];

router.get('/', ...student, asyncHandler(calendarController.getCalendarStatus));
router.get('/google/connect', ...student, asyncHandler(calendarController.connectGoogle));
// Google redirects the browser here; the signed `state` identifies the student
router.get('/google/callback', asyncHandler(calendarController.googleCallback));
router.post('/google/sync', ...student, asyncHandler(calendarController.syncGoogle));
router.delete('/google', ...student, asyncHandler(calendarController.disconnectGoogle));

export default router;
