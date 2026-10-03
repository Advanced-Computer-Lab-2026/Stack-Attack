// academicRoutes.js — /api/academic — academic history, transcript, mandatory courses
// Owner: Member 1 (Req 54-56, 61)
//
// :studentId is a student _id, or "me" for an advising student's own data.
//
//   Req 54  GET /api/academic/history/:studentId
//   Req 55  GET /api/academic/transcript/:studentId            (list of attended years)
//           GET /api/academic/transcript/:studentId?year=2024/2025
//   Req 56  PDF download is made in the front end from the Req 55 response
//   Req 61  GET /api/academic/mandatory-courses/:studentId     (advisor, coordinator)

import { Router } from 'express';
import asyncHandler from '../utils/asyncHandler.js';
import { protect, requireRole } from '../middleware/auth.js';
import { requireActiveAdvisor, loadAdvisingStudent } from '../middleware/advisingAccess.js';
import { ROLES } from '../utils/constants.js';
import { getAcademicHistory, getTranscript, getMandatoryCourses } from '../controllers/academicController.js';

const router = Router();

// Advising Student (own only) / Advisor / Coordinator
const studentOrStaff = [
  protect,
  requireRole(ROLES.STUDENT, ROLES.ADVISOR, ROLES.COORDINATOR),
  requireActiveAdvisor,
  loadAdvisingStudent,
];

// Advisor / Coordinator only
const staffOnly = [
  protect,
  requireRole(ROLES.ADVISOR, ROLES.COORDINATOR),
  requireActiveAdvisor,
  loadAdvisingStudent,
];

router.get('/history/:studentId', ...studentOrStaff, asyncHandler(getAcademicHistory));
router.get('/transcript/:studentId', ...studentOrStaff, asyncHandler(getTranscript));
router.get('/mandatory-courses/:studentId', ...staffOnly, asyncHandler(getMandatoryCourses));

export default router;
