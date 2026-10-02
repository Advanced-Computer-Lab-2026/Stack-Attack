import express from 'express';
const router = express.Router();
import * as courseController from '../controllers/courseController.js';
import * as offeringController from '../controllers/offeringController.js';
import * as importController from '../controllers/importController.js';

/**
 * Course and Term Routes
 * These routes provide the API endpoints for the Course Catalogue.
 */

// ================= TERM ROUTES =================
router.get('/terms', courseController.getAllTerms);
router.post('/terms', courseController.createTerm);
router.put('/terms/:id', courseController.updateTerm);

// ================= COURSE ROUTES =================
router.get('/courses', courseController.getAllCourses);
router.post('/courses', courseController.createCourse);
router.get('/courses/:id', courseController.getCourseById);
router.put('/courses/:id', courseController.updateCourse);
router.delete('/courses/:id', courseController.deleteCourse);

// ================= OFFERING ROUTES =================
router.post('/offerings', offeringController.createOffering);
router.get('/offerings/term/:termId', offeringController.getOfferingsByTerm);
router.put('/offerings/:id/publish', offeringController.publishOffering);

// ================= SLOT ROUTES =================
router.post('/slots', offeringController.createSlot);

// ================= IMPORT ROUTES =================
router.post('/import/courses', importController.bulkImportCourses);

export default router;
