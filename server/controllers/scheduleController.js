// scheduleController.js — logic for accessing a student's schedule
// Owner: Member 5 — Schedules & Swaps

import mongoose from 'mongoose';
import Schedule from '../models/Schedule.js';
import Offering from '../models/Offering.js';
import Course from '../models/Course.js';
import Term from '../models/Term.js';
import { AppError } from '../middleware/errorHandler.js';
import { DAYS } from '../utils/constants.js';
import asyncHandler from 'express-async-handler';

// @desc    Get logged-in student's schedule for current term
// @route   GET /api/schedules/me
export const getMySchedule = asyncHandler(async (req, res) => {
  // 1. Find current term
  const currentTerm = await Term.findOne({ isCurrent: true });
  if (!currentTerm) throw new AppError('No active academic term found', 404);

  // 2. Find student's schedule for this term
  const schedule = await Schedule.findOne({
    student: req.user._id,
    term: currentTerm._id
  });

  if (!schedule) throw new AppError('You have not been assigned a schedule for this term', 404);

  // 3. Resolve slot details
  const fullSlots = [];
  for (const slotRef of schedule.slots) {
    const offering = await Offering.findById(slotRef.offering).populate('course');
    if (!offering) continue;

    const slot = offering.slots.id(slotRef.slotId);
    if (!slot) continue;

    fullSlots.push({
      courseCode: offering.course.code,
      courseName: offering.course.name,
      type: slot.type,
      day: slot.day,
      startTime: slot.startTime,
      endTime: slot.endTime,
      room: slot.room,
      instructors: offering.instructors,
    });
  }

  // 4. Group by day
  const calendar = {};
  DAYS.forEach(day => {
    calendar[day] = fullSlots.filter(s => s.day === day);
  });

  // 5. Identify days off (days with no slots)
  const daysOff = DAYS.filter(day => calendar[day].length === 0);

  res.json({
    term: currentTerm,
    groupNumber: schedule.groupNumber,
    calendar,
    daysOff,
  });
});

// @desc    Get list of registered courses and total credit hours
// @route   GET /api/schedules/me/courses
export const getMyCourses = asyncHandler(async (req, res) => {
  const currentTerm = await Term.findOne({ isCurrent: true });
  if (!currentTerm) throw new AppError('No active academic term found', 404);

  const schedule = await Schedule.findOne({
    student: req.user._id,
    term: currentTerm._id
  });

  if (!schedule) throw new AppError('No schedule found for current term', 404);

  // Extract unique offerings to get course details
  const offeringIds = [...new Set(schedule.slots.map(s => s.offering))];
  const offerings = await Offering.find({ _id: { $in: offeringIds } }).populate('course');

  let totalCredits = 0;
  const courses = offerings.map(off => {
    totalCredits += off.course.creditHours;
    return {
      courseId: off.course._id,
      code: off.course.code,
      name: off.course.name,
      creditHours: off.course.creditHours,
    };
  });

  res.json({
    items: courses,
    totalCreditHours: totalCredits,
  });
});

// @desc    Get detailed slots for a specific registered course
// @route   GET /api/schedules/me/courses/:courseId
export const getCourseDetails = asyncHandler(async (req, res) => {
  const currentTerm = await Term.findOne({ isCurrent: true });
  if (!currentTerm) throw new AppError('No active academic term found', 404);

  const schedule = await Schedule.findOne({
    student: req.user._id,
    term: currentTerm._id
  });

  if (!schedule) throw new AppError('No schedule found for current term', 404);

  // Check if this course is actually in the student's schedule
  const hasCourse = await Course.findOne({
    _id: req.params.courseId,
    code: { $in: schedule.courseCodes }
  });

  if (!hasCourse) throw new AppError('This course is not part of your registered schedule', 404);

  // Find the offering for this course in this term
  const offering = await Offering.findOne({
    course: req.params.courseId,
    term: currentTerm._id
  }).populate('course');

  if (!offering) throw new AppError('Offering details not found', 404);

  // Filter slots that belong to this student's schedule
  const myCourseSlots = offering.slots.filter(slot =>
    schedule.slots.some(s =>
      s.offering.equals(offering._id) && s.slotId.equals(slot._id)
    )
  );

  res.json({
    course: offering.course,
    slots: myCourseSlots,
  });
});
