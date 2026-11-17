// graduationRoutes.js — /api/graduation — graduation plans and exit exams
// Owner: Member 5 — Graduation plans & exit exams (Req 103-109, 115)
//        Member 7 — Reviewing submitted plans (Req 110-114)

import { Router } from 'express';
import asyncHandler from '../utils/asyncHandler.js';
import { protect, requireRole } from '../middleware/auth.js';
import { requireActiveAdvisor, loadAdvisingStudent } from '../middleware/advisingAccess.js';
import { ROLES } from '../utils/constants.js';
import {
  getPlanningInfo,
  createPlan,
  updatePlan,
  deletePlan,
  submitPlan,
  getPlan,
  createExitExam,
  listExitExams,
  decideExitExam,
  getMyExitExams,
} from '../controllers/graduationController.js';
import {
  listGraduationPlans,
  decideGraduationPlan,
  getMyGraduationPlan,
} from '../controllers/graduationReviewController.js';

const router = Router();

// Advisors (who are still in the advising system)
const advisorOnly = [protect, requireRole(ROLES.ADVISOR), requireActiveAdvisor];
// Same, but also loads the advising student from :studentId into req.targetStudent
const advisorForStudent = [...advisorOnly, loadAdvisingStudent];
const coordinatorOnly = [protect, requireRole(ROLES.COORDINATOR)];
const advisorOrCoordinator = [protect, requireRole(ROLES.ADVISOR, ROLES.COORDINATOR), requireActiveAdvisor];
const studentOnly = [protect, requireRole(ROLES.STUDENT)];

// ----- graduation plans (Advisor) -----
router.get('/students/:studentId/planning-info', ...advisorForStudent, asyncHandler(getPlanningInfo));
router.post('/students/:studentId/plans', ...advisorForStudent, asyncHandler(createPlan)); // Req 103, 106
router.patch('/plans/:id', ...advisorOnly, asyncHandler(updatePlan)); // Req 104
router.delete('/plans/:id', ...advisorOnly, asyncHandler(deletePlan)); // Req 105
router.post('/plans/:id/submit', ...advisorOnly, asyncHandler(submitPlan)); // Req 107
router.get('/plans/:id', ...advisorOrCoordinator, asyncHandler(getPlan));

// ----- reviewing submitted plans (Member 7) -----
router.get('/plans', ...advisorOrCoordinator, asyncHandler(listGraduationPlans)); // Req 110-112
router.patch('/plans/:id/decision', ...coordinatorOnly, asyncHandler(decideGraduationPlan)); // Req 113
router.get('/my-plan', ...studentOnly, asyncHandler(getMyGraduationPlan)); // Req 114

// ----- exit exams -----
router.post('/students/:studentId/exit-exams', ...advisorForStudent, asyncHandler(createExitExam)); // Req 108
router.get('/exit-exams/mine', ...studentOnly, asyncHandler(getMyExitExams)); // Req 115 (before :id routes)
router.get('/exit-exams', ...advisorOrCoordinator, asyncHandler(listExitExams));
router.patch('/exit-exams/:id/decision', ...coordinatorOnly, asyncHandler(decideExitExam)); // Req 109

export default router;
