// scheduleRoutes.js — routes for student schedule access
// Owner: Member 5 — Schedules & Swaps

import express from 'express';
import { protect, requireRole } from '../middleware/auth.js';
import { ROLES } from '../utils/constants.js';
import * as ctrl from '../controllers/scheduleController.js';

const router = express.Router();

// Coordinator routes
router.post('/templates', [protect, requireRole(ROLES.COORDINATOR)], ctrl.createTemplate);
router.put('/templates/:id', [protect, requireRole(ROLES.COORDINATOR)], ctrl.updateTemplate);
router.post('/assign', [protect, requireRole(ROLES.COORDINATOR)], ctrl.assignTemplate);

// Student routes
const studentOnly = [
  protect,
  requireRole(ROLES.STUDENT)
];

router.get('/me', studentOnly, ctrl.getMySchedule);
router.get('/me/print', studentOnly, ctrl.printSchedule);
router.get('/me/courses', studentOnly, ctrl.getMyCourses);
router.get('/me/courses/:courseId', studentOnly, ctrl.getCourseDetails);

export default router;
