// courseRoutes.js — /api/terms, /api/courses, /api/offerings
// Owner: Member 4 — Terms, Courses & Offerings

import { Router } from 'express';
import asyncHandler from '../utils/asyncHandler.js';
import { protect, requireRole } from '../middleware/auth.js';

const router = Router();

// TODO (see docs/SPRINT1.md):
//   Req 16-17  /api/terms        POST, GET, PATCH /:id
//   Req 18-21  /api/courses      POST, GET, GET /:id, PATCH /:id, DELETE /:id
//   Req 128    POST /api/courses/import  (CSV)  -> Member 7
//   Req 22-27  /api/offerings    POST, GET ?term=, GET /:id, PATCH /:id, DELETE /:id,
//              slots: POST/PATCH/DELETE /api/offerings/:id/slots/:slotId, PATCH /api/offerings/publish
//
// Example:
//   router.get('/', protect, requireRole('admin'), asyncHandler(listThings));

export default router;
