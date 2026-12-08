// riskRoutes.js — /api/risk — Sprint 3 extra feature: early-warning system
// Owner: Member 3
//
// Advisor / Coordinator (an Advisor only sees their own assigned students)
//   GET  /api/risk/cases                  list; ?search= &level= &status= (Active|Open|...) &advisor= &rule=
//   GET  /api/risk/filters                choices for the filter picker
//   GET  /api/risk/cases/:id              one case: reasons, history, actions, warning templates
//   POST /api/risk/cases/:id/warning      body { template, subject, message }: notify + email the student
//   POST /api/risk/cases/:id/actions      body { type, note, nextFollowUp }: record a follow-up action
//   POST /api/risk/cases/:id/close        body { outcome, note }
// Coordinator
//   GET  /api/risk/caseload               open cases per Advisor
//   GET  /api/risk/settings               rules, points, thresholds
//   PUT  /api/risk/settings               body { rules: [{ key, enabled, points }], thresholds: { medium, high } }
//   POST /api/risk/recalculate            re-score every advising student now
// Advising student
//   GET  /api/risk/me                     my academic warning (once my Advisor sent it), or null
//   POST /api/risk/me/acknowledge
//   POST /api/risk/me/meeting             body { note }

import { Router } from 'express';
import asyncHandler from '../utils/asyncHandler.js';
import { protect, requireRole } from '../middleware/auth.js';
import { requireActiveAdvisor } from '../middleware/advisingAccess.js';
import { ROLES } from '../utils/constants.js';
import {
  listCases,
  getFilters,
  getCase,
  sendWarning,
  addAction,
  closeCase,
  getCaseload,
  getSettings,
  updateSettings,
  recalculate,
  getMyWarning,
  acknowledgeWarning,
  requestMeeting,
} from '../controllers/riskController.js';

const router = Router();

const staff = [protect, requireRole(ROLES.ADVISOR, ROLES.COORDINATOR), requireActiveAdvisor];
const coordinator = [protect, requireRole(ROLES.COORDINATOR)];
const student = [protect, requireRole(ROLES.STUDENT)];

router.get('/cases', ...staff, asyncHandler(listCases));
router.get('/filters', ...staff, asyncHandler(getFilters));
router.get('/cases/:id', ...staff, asyncHandler(getCase));
router.post('/cases/:id/warning', ...staff, asyncHandler(sendWarning));
router.post('/cases/:id/actions', ...staff, asyncHandler(addAction));
router.post('/cases/:id/close', ...staff, asyncHandler(closeCase));

router.get('/caseload', ...coordinator, asyncHandler(getCaseload));
router.get('/settings', ...coordinator, asyncHandler(getSettings));
router.put('/settings', ...coordinator, asyncHandler(updateSettings));
router.post('/recalculate', ...coordinator, asyncHandler(recalculate));

router.get('/me', ...student, asyncHandler(getMyWarning));
router.post('/me/acknowledge', ...student, asyncHandler(acknowledgeWarning));
router.post('/me/meeting', ...student, asyncHandler(requestMeeting));

export default router;
