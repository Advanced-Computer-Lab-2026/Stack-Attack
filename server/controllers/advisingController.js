// advisingController.js — logic for /api/advising
// Owner: Member 6 — Advising Builder
//
// Req 50  list of advising students

import User from '../models/User.js';
import { ROLES, STUDENT_TYPES } from '../utils/constants.js';

// GET /api/advising/students
// Every advisor (and coordinator) sees ALL advising students, not only their own.
export const listStudents = async (req, res) => {
  const students = await User.find({ role: ROLES.STUDENT, studentType: STUDENT_TYPES.ADVISING })
    .select('studentId fullName email major currentSemester advisor workflowStatus blockingStep workflowUpdatedAt isActive')
    .populate('advisor', 'fullName email')
    .sort({ fullName: 1 });

  res.json({ items: students, total: students.length });
};