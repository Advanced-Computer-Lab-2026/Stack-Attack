// scheduleRoutes.js — routes for student schedule access
// Owner: Member 5 — Schedules & Swaps

import express from 'express';
import { protect, requireRole } from '../middleware/auth.js';
import { ROLES } from '../utils/constants.js';
import * as ctrl from '../controllers/scheduleController.js';
import asyncHandler from '../utils/asyncHandler.js';

const router = express.Router();

// Coordinator routes
router.get('/templates', [protect, requireRole(ROLES.COORDINATOR)], asyncHandler(ctrl.getTemplates));
router.get('/templates/:id', [protect, requireRole(ROLES.COORDINATOR)], asyncHandler(ctrl.getTemplateById));
router.post('/templates', [protect, requireRole(ROLES.COORDINATOR)], asyncHandler(ctrl.createTemplate));
router.patch('/templates/:id', [protect, requireRole(ROLES.COORDINATOR)], asyncHandler(ctrl.updateTemplate));
router.post('/assign', [protect, requireRole(ROLES.COORDINATOR)], asyncHandler(ctrl.assignTemplate));

// Staff routes
router.get('/student/:studentId', [protect, requireRole(ROLES.ADVISOR, ROLES.COORDINATOR, ROLES.ADMIN)], asyncHandler(ctrl.getStudentSchedule));

// Student routes
const studentOnly = [
  protect,
  requireRole(ROLES.STUDENT)
];

router.get('/me', studentOnly, asyncHandler(ctrl.getMySchedule));
router.get('/me/print', studentOnly, asyncHandler(ctrl.printSchedule));
router.get('/me/courses', studentOnly, asyncHandler(ctrl.getMyCourses));
router.get('/me/courses/:courseId', studentOnly, asyncHandler(ctrl.getCourseDetails));
// Sprint 3 extra feature: other lecture (and tutorial) times of my courses
router.get('/me/other-sessions', studentOnly, asyncHandler(ctrl.getOtherSessions));
router.get('/swap-groups', studentOnly, asyncHandler(ctrl.getSwapGroups));

export default router;
