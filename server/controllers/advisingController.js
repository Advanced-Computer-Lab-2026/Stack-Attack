// advisingController.js — logic for /api/advising
// Owner: Member 6 — Advising Builder
//
// Req 50  list of advising students
// Req 51  search by student ID, full name or GUC email

import User from '../models/User.js';
import { AppError } from '../middleware/errorHandler.js';
import { ROLES, STUDENT_TYPES } from '../utils/constants.js';

// Makes text safe inside a regular expression, so a search for "a.b" means exactly "a.b"
const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// A query-string value as trimmed text. Rejects tricks like ?search[$ne]=x
function queryText(value, name) {
  if (value === undefined || value === '') return undefined;
  if (typeof value !== 'string') throw new AppError(`${name} must be a single text value`, 400);
  return value.trim() || undefined;
}

// GET /api/advising/students            (?search=)
// Every advisor (and coordinator) sees ALL advising students, not only their own.
export const listStudents = async (req, res) => {
  const search = queryText(req.query.search, 'search');

  const filter = { role: ROLES.STUDENT, studentType: STUDENT_TYPES.ADVISING };

  // Req 51: the text may appear in the student ID, the full name or the email
  if (search) {
    const safe = escapeRegex(search);
    filter.$or = [
      { studentId: { $regex: safe, $options: 'i' } },
      { fullName: { $regex: safe, $options: 'i' } },
      { email: { $regex: safe, $options: 'i' } },
    ];
  }

  const students = await User.find(filter)
    .select('studentId fullName email major currentSemester advisor workflowStatus blockingStep workflowUpdatedAt isActive')
    .populate('advisor', 'fullName email')
    .sort({ fullName: 1 });

  res.json({ items: students, total: students.length });
};