// slotAssignmentRoutes.js — /api/advising — the slots of an advising draft
// Owner: Member 7 — Requests, Payments & Graduation
//
// Mounted in server.js at /api/advising, right after advisingRoutes (Member 6):
//   Req 75   GET    /api/advising/students/:studentId/draft/courses/:courseId/slots
//   Req 76   POST   /api/advising/students/:studentId/draft/courses/:courseId/slots           body { slotIds }
//   Req 77   PUT    /api/advising/students/:studentId/draft/courses/:courseId/slots           body { oldSlotId, newSlotId }
//   Req 78   DELETE /api/advising/students/:studentId/draft/courses/:courseId/slots/:slotId
// :courseId is a course that is already in the student's draft (Req 63, 71).

import { Router } from 'express';
import asyncHandler from '../utils/asyncHandler.js';
import { protect, requireRole } from '../middleware/auth.js';
import { requireActiveAdvisor, loadAdvisingStudent } from '../middleware/advisingAccess.js';
import { ROLES } from '../utils/constants.js';
import { getCourseSlots, assignSlots, changeSlot, removeSlot } from '../controllers/slotAssignmentController.js';

const router = Router();

// Advisor / Coordinator (an advisor removed from the advising system is refused), and the advising student
// named by :studentId is loaded (req.targetStudent). The same chain as the draft routes in advisingRoutes.js.
const staffForStudent = [protect, requireRole(ROLES.ADVISOR, ROLES.COORDINATOR), requireActiveAdvisor, loadAdvisingStudent];

router.get('/students/:studentId/draft/courses/:courseId/slots', ...staffForStudent, asyncHandler(getCourseSlots));
router.post('/students/:studentId/draft/courses/:courseId/slots', ...staffForStudent, asyncHandler(assignSlots));
router.put('/students/:studentId/draft/courses/:courseId/slots', ...staffForStudent, asyncHandler(changeSlot));
router.delete('/students/:studentId/draft/courses/:courseId/slots/:slotId', ...staffForStudent, asyncHandler(removeSlot));

export default router;