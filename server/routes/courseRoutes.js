import { Router } from 'express';
import asyncHandler from '../utils/asyncHandler.js';
import { protect, requireRole } from '../middleware/auth.js';
import * as courseController from '../controllers/courseController.js';
import * as offeringController from '../controllers/offeringController.js';
import { bulkImportCourses as importCourses } from '../controllers/importController.js';

const router = Router();

// Permissions
const admin = [protect, requireRole('admin')];
const staff = [protect, requireRole('admin', 'coordinator', 'advisor')];

// ================= TERM ROUTES =================
router.get('/terms', ...staff, asyncHandler(courseController.getAllTerms));
router.post('/terms', ...admin, asyncHandler(courseController.createTerm));
router.patch('/terms/:id', ...admin, asyncHandler(courseController.updateTerm));

// ================= COURSE ROUTES =================
// Import must come BEFORE /:id
router.post('/courses/import', ...admin, asyncHandler(importCourses));
router.get('/courses', ...staff, asyncHandler(courseController.getAllCourses));
router.post('/courses', ...admin, asyncHandler(courseController.createCourse));
router.get('/courses/:id', ...staff, asyncHandler(courseController.getCourseById));
router.patch('/courses/:id', ...admin, asyncHandler(courseController.updateCourse));
router.delete('/courses/:id', ...admin, asyncHandler(courseController.deleteCourse));

// ================= OFFERING ROUTES =================
// Publish and duplicate must come BEFORE /:id
router.patch('/offerings/publish', ...admin, asyncHandler(offeringController.publishOffering));
router.post('/offerings/duplicate', ...admin, asyncHandler(offeringController.duplicateOfferings)); // Req 24
router.get('/offerings', ...staff, asyncHandler(offeringController.listOfferings));
router.post('/offerings', ...admin, asyncHandler(offeringController.createOffering));
router.get('/offerings/:id', ...staff, asyncHandler(offeringController.getOfferingById));
router.patch('/offerings/:id', ...admin, asyncHandler(offeringController.updateOffering));
router.delete('/offerings/:id', ...admin, asyncHandler(offeringController.deleteOffering));

// ================= SLOT ROUTES =================
router.post('/offerings/:id/slots', ...admin, asyncHandler(offeringController.addSlot));
router.patch('/offerings/:id/slots/:slotId', ...admin, asyncHandler(offeringController.updateSlot));
router.delete('/offerings/:id/slots/:slotId', ...admin, asyncHandler(offeringController.deleteSlot));

export default router;
