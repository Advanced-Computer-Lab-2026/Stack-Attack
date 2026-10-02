// studentRoutes.js — /api/students — search, filter, activate
// Owner: Member 3 — Student & Advisor Admin

import { Router } from 'express';
import asyncHandler from '../utils/asyncHandler.js';
import { protect, requireRole } from '../middleware/auth.js';
import { ROLES } from '../utils/constants.js';

import {
  getAllStudents,
  getStudentById,
} from '../controllers/studentController.js';

const router = Router();

// Req 6-9: List/search/filter students
router.get(
  '/',
  protect,
  requireRole(ROLES.ADMIN, ROLES.COORDINATOR),
  asyncHandler(getAllStudents)
);

// Req 6-9: View one student's details
router.get(
  '/:id',
  protect,
  requireRole(ROLES.ADMIN, ROLES.COORDINATOR),
  asyncHandler(getStudentById)
);

export default router;