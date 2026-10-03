// calendarRoutes.js — Google Calendar sync routes
// Owner: Member 5 — Schedules & Swaps

import express from 'express';
import { protect } from '../middleware/auth.js';
import * as ctrl from '../controllers/calendarController.js';

const router = express.Router();

router.get('/google/connect', protect, ctrl.connectGoogle);
router.get('/google/callback', protect, ctrl.googleCallback);
router.post('/google/sync', protect, ctrl.syncCalendar);

export default router;
