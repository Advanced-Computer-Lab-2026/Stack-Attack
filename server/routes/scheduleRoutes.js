// scheduleRoutes.js — routes for student schedule access
// Owner: Member 5 — Schedules & Swaps

import express from 'express';
import { protect, requireRole } from '../middleware/auth.js';
import { ROLES } from '../utils/constants.js';
import * as ctrl from '../controllers/scheduleController.js';

const router = express.Router();

// All schedule routes are for students only
const studentOnly = [
  protect,
  requireRole(ROLES.STUDENT)
];

router.get('/me', studentOnly, ctrl.getMySchedule);
router.get('/me/courses', studentOnly, ctrl.getMyCourses);
router.get('/me/courses/:courseId', studentOnly, ctrl.getCourseDetails);

export default router;
