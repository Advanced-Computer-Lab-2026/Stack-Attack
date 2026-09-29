// graduationRoutes.js — /api/graduation — plans, submit, review
// Owner: Member 7 — Requests, Payments & Graduation

import { Router } from 'express';
import asyncHandler from '../utils/asyncHandler.js';
import { protect, requireRole } from '../middleware/auth.js';

const router = Router();

// TODO (see docs/SPRINT1.md):
//   Req 54  GET /api/graduation/academic-history/:studentId  (or "me")
//   Req 55  GET /api/graduation/transcript/:studentId?year=2024/2025
//   Req 56  PDF download (can be generated in the front end, e.g. jsPDF)
//   Sprint 2: graduation plans (Req 103-114)
//
// Example:
//   router.get('/', protect, requireRole('admin'), asyncHandler(listThings));

export default router;
