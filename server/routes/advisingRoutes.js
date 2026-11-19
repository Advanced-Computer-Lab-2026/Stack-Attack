// advisingRoutes.js — /api/advising — drafts, validate, process
// Owner: Member 6 — Advising Builder
//
// Sprint 1 (Member 6):
//   Req 50-52  GET /api/advising/students                list + ?search= + filters
//              GET /api/advising/filters                 choices for the filter drop-downs
//   Req 53     GET /api/advising/students/:studentId    one student's advising details
//   Req 57     PUT /api/advising/students/:studentId/preferences           a student saves their preferences
//              GET /api/advising/students/:studentId/preferences/options   courses and groups to choose from
//   Req 57-58  GET /api/advising/students/:studentId/preferences           view preferences: a student their own,
//                                                                          an advisor or coordinator any student's
//              (":studentId" is "me" for a student; students can only use their own)
// Req 54-56 and 61 are in routes/academicRoutes.js (Member 1).
//
// Sprint 2 (Member 6):
//   Req 62     GET  /api/advising/students/:studentId/draft   the student's advising draft for the current term
//              POST /api/advising/students/:studentId/draft   create it (advisor or coordinator)
//   Req 63     GET  /api/advising/students/:studentId/draft/mandatory   mandatory candidates + which are in the draft
//              PUT  /api/advising/students/:studentId/draft/mandatory   body { courseIds }: set the draft's mandatory courses
//   Req 70     GET    /api/advising/students/:studentId/draft/courses             eligible courses + those already added
//   Req 71     POST   /api/advising/students/:studentId/draft/courses             body { courseId }: add one
//   Req 72     DELETE /api/advising/students/:studentId/draft/courses/:courseId   remove a non-mandatory course
//   Req 74     POST   /api/advising/students/:studentId/draft/save                save the incomplete schedule as a draft
//   Req 79     GET    /api/advising/students/:studentId/draft/validation          every validation issue in the schedule
//   Req 80-81  GET    /api/advising/students/:studentId/draft/next-steps          can 80 / 81 happen now, and what blocks them
//   Req 80     POST   /api/advising/students/:studentId/draft/ready               mark Ready for Student Review
//   Req 81     POST   /api/advising/students/:studentId/draft/process             process (finalize) the schedule
//   Req 82     POST   /api/advising/students/:studentId/draft/reopen              reopen a processed schedule (body: reason)

import { Router } from 'express';
import asyncHandler from '../utils/asyncHandler.js';
import { protect, requireRole } from '../middleware/auth.js';
import { requireActiveAdvisor, loadAdvisingStudent } from '../middleware/advisingAccess.js';
import { ROLES } from '../utils/constants.js';
import {
  listStudents,
  getFilterOptions,
  getStudentDetails,
  getPreferences,
  savePreferences,
  getPreferenceOptions,
  getDraft,
  createDraft,
  getMandatorySelection,
  saveMandatorySelection,
  getOtherCourses,
  addOtherCourse,
  removeOtherCourse,
  saveDraft,
  getValidation,
  getNextSteps,
  markReadyForReview,
  processSchedule,
  reopenSchedule,
} from '../controllers/advisingController.js';

const router = Router();

// Advisor / Coordinator. An advisor removed from the advising system is refused.
const staff = [protect, requireRole(ROLES.ADVISOR, ROLES.COORDINATOR), requireActiveAdvisor];
// The same, and the advising student named by :studentId is loaded (req.targetStudent)
const staffForStudent = [...staff, loadAdvisingStudent];
// An advising student, and only their own data (loadAdvisingStudent checks that)
const ownStudent = [protect, requireRole(ROLES.STUDENT), loadAdvisingStudent];
// Advising student (own data only) / Advisor / Coordinator
const studentOrStaff = [
  protect,
  requireRole(ROLES.STUDENT, ROLES.ADVISOR, ROLES.COORDINATOR),
  requireActiveAdvisor,
  loadAdvisingStudent,
];

// Req 50-52
router.get('/students', ...staff, asyncHandler(listStudents));
router.get('/filters', ...staff, asyncHandler(getFilterOptions));

// Req 53
router.get('/students/:studentId', ...staffForStudent, asyncHandler(getStudentDetails));

// Req 57: only a student saves their preferences (never use the staff list for the PUT)
router.get('/students/:studentId/preferences/options', ...ownStudent, asyncHandler(getPreferenceOptions));
router.put('/students/:studentId/preferences', ...ownStudent, asyncHandler(savePreferences));

// Req 57-58: a student views their own, an advisor or coordinator views any advising student's
router.get('/students/:studentId/preferences', ...studentOrStaff, asyncHandler(getPreferences));

// Req 62: an advisor or coordinator views and creates the draft
router.get('/students/:studentId/draft', ...staffForStudent, asyncHandler(getDraft));
router.post('/students/:studentId/draft', ...staffForStudent, asyncHandler(createDraft));

// Req 63: an advisor or coordinator chooses the draft's mandatory courses
router.get('/students/:studentId/draft/mandatory', ...staffForStudent, asyncHandler(getMandatorySelection));
router.put('/students/:studentId/draft/mandatory', ...staffForStudent, asyncHandler(saveMandatorySelection));

// Req 70-72: an advisor or coordinator views, adds and removes the other courses
router.get('/students/:studentId/draft/courses', ...staffForStudent, asyncHandler(getOtherCourses));
router.post('/students/:studentId/draft/courses', ...staffForStudent, asyncHandler(addOtherCourse));
router.delete('/students/:studentId/draft/courses/:courseId', ...staffForStudent, asyncHandler(removeOtherCourse));

// Req 74: an advisor or coordinator saves the incomplete schedule as a draft
router.post('/students/:studentId/draft/save', ...staffForStudent, asyncHandler(saveDraft));

// Req 79: an advisor or coordinator views the validation issues
router.get('/students/:studentId/draft/validation', ...staffForStudent, asyncHandler(getValidation));

// Req 80-81: an advisor or coordinator marks the schedule Ready for Student Review, then processes it
router.get('/students/:studentId/draft/next-steps', ...staffForStudent, asyncHandler(getNextSteps));
router.post('/students/:studentId/draft/ready', ...staffForStudent, asyncHandler(markReadyForReview));
router.post('/students/:studentId/draft/process', ...staffForStudent, asyncHandler(processSchedule));
// Req 82: an advisor or coordinator reopens a processed schedule, with a reason
router.post('/students/:studentId/draft/reopen', ...staffForStudent, asyncHandler(reopenSchedule));

export default router;