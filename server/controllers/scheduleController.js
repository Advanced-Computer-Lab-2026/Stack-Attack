// scheduleController.js — logic for accessing and managing schedules
// Owner: Member 5 — Schedules & Swaps

import mongoose from 'mongoose';
import Schedule from '../models/Schedule.js';
import Offering from '../models/Offering.js';
import Course from '../models/Course.js';
import Term from '../models/Term.js';
import ScheduleTemplate from '../models/ScheduleTemplate.js';
import User from '../models/User.js';
import { AppError } from '../middleware/errorHandler.js';
import { DAYS } from '../utils/constants.js';
import asyncHandler from 'express-async-handler';
import { slotsClash } from '../models/Slot.js';

// --- COORDINATOR FUNCTIONS ---

// @desc    Create a standard group schedule template
// @route   POST /api/schedules/templates
export const createTemplate = asyncHandler(async (req, res) => {
  const { major, semester, groupNumber, term, slots } = req.body;

  if (!slots || slots.length === 0) throw new AppError('At least one slot is required', 400);

  const courseCodes = [];
  const resolvedSlots = [];

  for (const s of slots) {
    const offering = await Offering.findById(s.offering);
    if (!offering) throw new AppError(`Offering ${s.offering} not found`, 404);
    if (!offering.isPublished) throw new AppError(`Offering ${offering.course} must be published`, 400);
    if (!offering.term.equals(term)) throw new AppError(`Offering ${offering.course} does not belong to the specified term`, 400);

    const slot = offering.slots.id(s.slotId);
    if (!slot) throw new AppError(`Slot ${s.slotId} not found in offering`, 404);

    // Check for time overlaps with slots already added to this template
    for (const existing of resolvedSlots) {
      const existingOff = await Offering.findById(existing.offering);
      const existingSlot = existingOff.slots.id(existing.slotId);

      if (slotsClash(slot, existingSlot)) {
        throw new AppError(`Slot ${slot.type} on ${slot.day} overlaps with another slot in the template`, 400);
      }
    }

    resolvedSlots.push({ offering: s.offering, slotId: s.slotId });

    const course = await Course.findById(offering.course);
    if (course && !courseCodes.includes(course.code)) {
      courseCodes.push(course.code);
    }
  }

  const template = await ScheduleTemplate.create({
    major,
    semester,
    groupNumber,
    term,
    slots: resolvedSlots,
    courseCodes: courseCodes.sort(),
    status: 'Draft'
  });

  res.status(201).json(template);
});

// @desc    Update a standard group schedule template
// @route   PUT /api/schedules/templates/:id
export const updateTemplate = asyncHandler(async (req, res) => {
  const template = await ScheduleTemplate.findById(req.params.id);
  if (!template) throw new AppError('Template not found', 404);

  const assignedCount = await Schedule.countDocuments({ templateGroup: template._id });

  if (assignedCount > 0) {
    // If students are assigned, we cannot change the courses (slots)
    // because that would break their existing processed schedules.
    if (req.body.slots || req.body.courseCodes) {
      throw new AppError('Cannot change slots or courses in a template that has assigned students', 400);
    }
  }

  const updatedTemplate = await ScheduleTemplate.findByIdAndUpdate(
    req.params.id,
    req.body,
    { new: true, runValidators: true }
  );

  res.json(updatedTemplate);
});

// @desc    Assign a template to a student (Upsert)
// @route   POST /api/schedules/assign
export const assignTemplate = asyncHandler(async (req, res) => {
  const { studentId, templateId } = req.body;

  const student = await User.findById(studentId);
  if (!student) throw new AppError('Student not found', 404);
  if (student.role !== 'student') throw new AppError('Only students can be assigned schedules', 400);

  const template = await ScheduleTemplate.findById(templateId);
  if (!template) throw new AppError('Template not found', 404);
  if (template.status !== 'Published') throw new AppError('Cannot assign an unpublished template', 400);

  const scheduleData = {
    student: studentId,
    term: template.term,
    groupNumber: template.groupNumber,
    templateGroup: templateId,
    slots: template.slots,
    courseCodes: template.courseCodes,
    status: 'Processed'
  };

  const schedule = await Schedule.findOneAndUpdate(
    { student: studentId, term: template.term },
    scheduleData,
    { upsert: true, new: true }
  );

  student.studyGroup = templateId;
  await student.save();

  res.json({
    message: 'Schedule assigned successfully',
    schedule
  });
});

// --- STUDENT FUNCTIONS ---

// @desc    Get a printable version of the logged-in student's schedule
// @route   GET /api/schedules/me/print
export const printSchedule = asyncHandler(async (req, res) => {
  const currentTerm = await Term.findOne({ isCurrent: true });
  if (!currentTerm) throw new AppError('No active academic term found', 404);

  const schedule = await Schedule.findOne({
    student: req.user._id,
    term: currentTerm._id
  });

  if (!schedule) throw new AppError('No schedule found for printing', 404);

  res.json({
    term: currentTerm,
    groupNumber: schedule.groupNumber,
    slots: schedule.slots,
    student: req.user,
  });
});

// @desc    Get logged-in student's schedule for current term
// @route   GET /api/schedules/me
export const getMySchedule = asyncHandler(async (req, res) => {
  const currentTerm = await Term.findOne({ isCurrent: true });
  if (!currentTerm) throw new AppError('No active academic term found', 404);

  const schedule = await Schedule.findOne({
    student: req.user._id,
    term: currentTerm._id
  });

  if (!schedule) throw new AppError('You have not been assigned a schedule for this term', 404);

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

  const calendar = {};
  DAYS.forEach(day => {
    calendar[day] = fullSlots.filter(s => s.day === day);
  });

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

  const hasCourse = await Course.findOne({
    _id: req.params.courseId,
    code: { $in: schedule.courseCodes }
  });

  if (!hasCourse) throw new AppError('This course is not part of your registered schedule', 404);

  const offering = await Offering.findOne({
    course: req.params.courseId,
    term: currentTerm._id
  }).populate('course');

  if (!offering) throw new AppError('Offering details not found', 404);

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
