// advisingAccess.js — who may see an advising student's data
// Owner: Member 1 (shared by Member 6's advising routes and the academic routes)
//
// Rules from the requirements sheet (Req 50-61):
//  - An Advising Student may only see THEIR OWN data.
//  - Advisors may see ANY advising student, but only while they are in the
//    advising system (a removed advisor keeps their account but loses access).
//  - Coordinators may see any advising student.
//
// Use after `protect` (and usually after requireRole):
//
//   router.get('/students', protect, requireRole('advisor', 'coordinator'),
//     requireActiveAdvisor, asyncHandler(listAdvisingStudents));
//
//   router.get('/history/:studentId', protect, requireRole('student', 'advisor', 'coordinator'),
//     requireActiveAdvisor, loadAdvisingStudent, asyncHandler(getAcademicHistory));
//
// loadAdvisingStudent reads req.params.studentId ("me" or a student _id) and
// puts the student document on req.targetStudent.

import mongoose from 'mongoose';
import User from '../models/User.js';
import { ROLES, STUDENT_TYPES } from '../utils/constants.js';
import { AppError } from './errorHandler.js';

// Advisors removed from the advising system (Req 12) cannot use advising features.
export const requireActiveAdvisor = (req, res, next) => {
  if (req.user.role === ROLES.ADVISOR && !req.user.inAdvisingSystem) {
    return next(new AppError('You are no longer in the advising system', 403));
  }
  next();
};

const isAdvisingStudent = (user) =>
  user.role === ROLES.STUDENT && user.studentType === STUDENT_TYPES.ADVISING;

export const loadAdvisingStudent = async (req, res, next) => {
  try {
    const { studentId } = req.params;
    const me = req.user;

    // Students: only their own data, and only advising students
    if (me.role === ROLES.STUDENT) {
      if (!isAdvisingStudent(me)) {
        throw new AppError('Only advising students can view this', 403);
      }
      if (studentId !== 'me' && studentId !== String(me._id)) {
        throw new AppError('You can only view your own data', 403);
      }
      req.targetStudent = me;
      return next();
    }

    // Advisors and coordinators: any advising student
    if (studentId === 'me') {
      throw new AppError('Use a student id', 400);
    }
    if (!mongoose.isValidObjectId(studentId)) {
      throw new AppError('Invalid student id', 400);
    }
    const student = await User.findOne({
      _id: studentId,
      role: ROLES.STUDENT,
      studentType: STUDENT_TYPES.ADVISING,
    });
    if (!student) {
      throw new AppError('Advising student not found', 404);
    }
    req.targetStudent = student;
    next();
  } catch (err) {
    next(err);
  }
};
