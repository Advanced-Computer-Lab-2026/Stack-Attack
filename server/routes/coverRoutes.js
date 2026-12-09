// coverRoutes.js — /api/cover — Sprint 3 extra feature: advisor cover (Member 3)
//
// Advisor (in the advising system) or Coordinator
//   GET  /api/cover/me                                my absences, my students' covers, students I cover
//   POST /api/cover/absences                          body { type, startDate, endDate, reason, generalNote, studentNotes, advisorId? }
//   PUT  /api/cover/absences/:id/notes                body { generalNote, studentNotes: [{ student, note }] }
//   POST /api/cover/absences/:id/end                  I am back: students return
//   POST /api/cover/absences/:id/cancel               not started yet
//   GET  /api/cover/assignments/:id                   the handover pack
//   POST /api/cover/assignments/:id/decline           body { reason } (covering advisor, within the window)
//   PUT  /api/cover/assignments/:id/return-summary    body { summary } (covering advisor)
//   POST /api/cover/assignments/:id/suggest-withdraw  body { requestId, note } (ask the original advisor, Req 96)
// Coordinator
//   GET  /api/cover/overview                          absences, covers, workload of every advisor
//   POST /api/cover/assignments/:id/move              body { advisorId }
//   GET  /api/cover/settings, PUT /api/cover/settings body { maxCoverLoad, declineWindowHours }
// Advising student
//   GET  /api/cover/student                           who covers me, for whom, until when

import { Router } from 'express';
import asyncHandler from '../utils/asyncHandler.js';
import { protect, requireRole } from '../middleware/auth.js';
import { requireActiveAdvisor } from '../middleware/advisingAccess.js';
import { ROLES } from '../utils/constants.js';
import {
  getMine,
  createAbsence,
  updateNotes,
  endMyAbsence,
  cancelAbsence,
  getAssignment,
  decline,
  saveReturnSummary,
  suggestWithdraw,
  getOverview,
  moveAssignment,
  getSettings,
  updateSettings,
  getMyCover,
} from '../controllers/coverController.js';

const router = Router();

const advisor = [protect, requireRole(ROLES.ADVISOR), requireActiveAdvisor];
const staff = [protect, requireRole(ROLES.ADVISOR, ROLES.COORDINATOR), requireActiveAdvisor];
const coordinator = [protect, requireRole(ROLES.COORDINATOR)];

router.get('/me', ...advisor, asyncHandler(getMine));
router.post('/absences', ...staff, asyncHandler(createAbsence));
router.put('/absences/:id/notes', ...staff, asyncHandler(updateNotes));
router.post('/absences/:id/end', ...staff, asyncHandler(endMyAbsence));
router.post('/absences/:id/cancel', ...staff, asyncHandler(cancelAbsence));

router.get('/assignments/:id', ...staff, asyncHandler(getAssignment));
router.post('/assignments/:id/decline', ...advisor, asyncHandler(decline));
router.put('/assignments/:id/return-summary', ...advisor, asyncHandler(saveReturnSummary));
router.post('/assignments/:id/suggest-withdraw', ...advisor, asyncHandler(suggestWithdraw));

router.get('/overview', ...coordinator, asyncHandler(getOverview));
router.post('/assignments/:id/move', ...coordinator, asyncHandler(moveAssignment));
router.get('/settings', ...coordinator, asyncHandler(getSettings));
router.put('/settings', ...coordinator, asyncHandler(updateSettings));

router.get('/student', protect, requireRole(ROLES.STUDENT), asyncHandler(getMyCover));

export default router;
