// scheduleController.js — logic for accessing and managing schedules
// Owner: Member 5 — Schedules & Swaps

import mongoose from 'mongoose';
import Schedule from '../models/Schedule.js';
import Offering from '../models/Offering.js';
import Course from '../models/Course.js';
import Term from '../models/Term.js';
import ScheduleTemplate from '../models/ScheduleTemplate.js';
import User from '../models/User.js';
import { setWorkflowStatus } from '../utils/workflow.js';
import { AppError } from '../middleware/errorHandler.js';
import { ROLES, STUDENT_TYPES, DAYS } from '../utils/constants.js';
import { slotsClash } from '../models/Slot.js';

// helper to build calendar view from schedule entries
async function buildCalendarView(schedule, currentTerm) {
  const fullSlots = [];
  for (const entry of schedule.entries) {
    const offering = await Offering.findById(entry.offering).populate('course');
    if (!offering) continue;

    const slot = offering.slots.id(entry.slotId);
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

  return { calendar, daysOff };
}

// --- COORDINATOR FUNCTIONS ---

// @desc    Get list of standard group schedule templates
// @route   GET /api/schedules/templates
export const getTemplates = async (req, res) => {
  const { term, major, semester } = req.query;
  const filter = {};
  if (term) filter.term = term;
  if (major) filter.major = major;
  if (semester) filter.semester = semester;

  const templates = await ScheduleTemplate.find(filter);
  res.json({
    items: templates,
    total: templates.length
  });
};

// @desc    Get a specific template with populated slot details
// @route   GET /api/schedules/templates/:id
export const getTemplateById = async (req, res) => {
  const template = await ScheduleTemplate.findById(req.params.id);
  if (!template) throw new AppError('Template not found', 404);

  const detailedEntries = [];
  for (const entry of template.entries) {
    const offering = await Offering.findById(entry.offering).populate('course');
    if (!offering) continue;
    const slot = offering.slots.id(entry.slotId);
    if (!slot) continue;

    detailedEntries.push({
      ...entry.toObject(),
      course: offering.course,
      day: slot.day,
      time: { start: slot.startTime, end: slot.endTime },
      room: slot.room
    });
  }

  res.json({
    ...template.toObject(),
    entries: detailedEntries
  });
};

// @desc    Create a standard group schedule template
// @route   POST /api/schedules/templates
export const createTemplate = async (req, res) => {
  const { major, semester, groupNumber, term, entries } = req.body;

  if (!major || !semester || !groupNumber || !term) {
    throw new AppError('major, semester, groupNumber and term are required', 400);
  }
  if (!entries || entries.length === 0) throw new AppError('At least one slot is required', 400);

  const resolvedEntries = [];

  for (const s of entries) {
    const offering = await Offering.findById(s.offering);
    if (!offering) throw new AppError(`Offering ${s.offering} not found`, 404);
    if (!offering.isPublished) throw new AppError(`Offering ${offering.course} must be published`, 400);
    if (!offering.term.equals(term)) throw new AppError(`Offering ${offering.course} does not belong to the specified term`, 400);

    const slot = offering.slots.id(s.slotId);
    if (!slot) throw new AppError(`Slot ${s.slotId} not found in offering`, 404);

    // Check for time overlaps with slots already added to this template
    for (const existing of resolvedEntries) {
      const existingOff = await Offering.findById(existing.offering);
      const existingSlot = existingOff.slots.id(existing.slotId);

      if (slotsClash(slot, existingSlot)) {
        throw new AppError(`Slot ${slot.type} on ${slot.day} overlaps with another slot in the template`, 400);
      }
    }

    // The course comes from the offering, never from the client
    resolvedEntries.push({ offering: offering._id, course: offering.course, slotId: slot._id });
  }

  const template = await ScheduleTemplate.create({
    major,
    semester,
    groupNumber,
    term,
    entries: resolvedEntries,
    isPublished: false
  });

  res.status(201).json(template);
};
// @desc    Update a standard group schedule template
// @route   PUT /api/schedules/templates/:id
export const updateTemplate = async (req, res) => {
  const template = await ScheduleTemplate.findById(req.params.id);
  if (!template) throw new AppError('Template not found', 404);

  const assignedCount = await Schedule.countDocuments({ template: template._id });

  if (assignedCount > 0) {
    // If students are assigned, we cannot change the courses (slots)
    // because that would break their existing processed schedules.
    if (req.body.entries) {
      throw new AppError('Cannot change slots or courses in a template that has assigned students', 400);
    }
  }

  const updatedTemplate = await ScheduleTemplate.findByIdAndUpdate(
    req.params.id,
    req.body,
    { new: true, runValidators: true }
  );

  res.json(updatedTemplate);
};

// @desc    Assign a template to a student (Upsert)
// @route   POST /api/schedules/assign
export const assignTemplate = async (req, res) => {
  const { studentId, templateId } = req.body;

  if (!mongoose.isValidObjectId(studentId) || !mongoose.isValidObjectId(templateId)) {
    throw new AppError('A valid studentId and templateId are required', 400);
  }

  const student = await User.findById(studentId);
  if (!student) throw new AppError('Student not found', 404);

  const template = await ScheduleTemplate.findById(templateId);
  if (!template) throw new AppError('Template not found', 404);

  // Only normal students get a standard schedule
  if (student.role !== ROLES.STUDENT || student.studentType !== STUDENT_TYPES.NORMAL) {
    throw new AppError('Only normal students can be assigned standard templates', 400);
  }
  // Major and semester must match the template
  if (student.major !== template.major || student.currentSemester !== template.semester) {
    throw new AppError('Student major or semester does not match the template', 400);
  }
  // Template must be published
  if (!template.isPublished) throw new AppError('Cannot assign an unpublished template', 400);

  const oldSchedule = await Schedule.findOne({ student: studentId, term: template.term });

  // Already in this group: nothing to change
  if (oldSchedule && oldSchedule.template && String(oldSchedule.template) === String(template._id)) {
    return res.json({ message: 'Student is already in this group', schedule: oldSchedule });
  }

  // A slot is identified by offering + slotId
  const key = (e) => `${e.offering}:${e.slotId}`;
  const oldEntries = oldSchedule && oldSchedule.kind === 'standard' ? oldSchedule.entries : [];
  const oldKeys = new Set(oldEntries.map(key));
  const newKeys = new Set(template.entries.map(key));

  const increments = [];
  let schedule;

  try {
    // A. Take the NEW seats first. Slots the student already holds are skipped.
    //    If one is full we throw 409 and nothing about the old schedule has changed yet.
    for (const entry of template.entries) {
      if (oldKeys.has(key(entry))) continue;

      const offering = await Offering.findById(entry.offering);
      if (!offering) throw new AppError(`Offering ${entry.offering} not found`, 404);

      const slot = offering.slots.id(entry.slotId);
      if (!slot) throw new AppError(`Slot ${entry.slotId} not found in offering`, 404);

      if (slot.assignedCount >= slot.capacity) {
        throw new AppError('Group is full', 409);
      }

      slot.assignedCount += 1;
      await offering.save();
      increments.push({ offeringId: offering._id, slotId: slot._id });
    }

    // B. Save the schedule (create it, or replace the old one)
    schedule = await Schedule.findOneAndUpdate(
      { student: studentId, term: template.term },
      {
        kind: 'standard',
        template: templateId,
        entries: template.entries.map((e) => ({
          offering: e.offering,
          course: e.course,
          slotId: e.slotId,
        })),
        status: 'Processed',
        processedAt: new Date(),
      },
      { upsert: true, new: true }
    );
  } catch (error) {
    // Anything failed: give the new seats back. The old schedule is untouched.
    for (const inc of increments) {
      const off = await Offering.findById(inc.offeringId);
      const s = off && off.slots.id(inc.slotId);
      if (s) {
        s.assignedCount = Math.max(0, s.assignedCount - 1);
        await off.save();
      }
    }
    throw error;
  }

  // C. Only now release the OLD seats (skipping slots the new group also uses)
  for (const entry of oldEntries) {
    if (newKeys.has(key(entry))) continue;

    const offering = await Offering.findById(entry.offering);
    const slot = offering && offering.slots.id(entry.slotId);
    if (slot) {
      slot.assignedCount = Math.max(0, slot.assignedCount - 1);
      await offering.save();
    }
  }

  // D. Workflow status
  await setWorkflowStatus(student, 'Schedule Assigned');

  res.json({ message: 'Schedule assigned successfully', schedule });
};

// --- STUDENT FUNCTIONS ---

// @desc    Get a printable version of the logged-in student's schedule
// @route   GET /api/schedules/me/print
export const printSchedule = async (req, res) => {
  const currentTerm = await Term.findOne({ isCurrent: true });
  if (!currentTerm) throw new AppError('No active academic term found', 404);

  const schedule = await Schedule.findOne({
    student: req.user._id,
    term: currentTerm._id
  }).populate('template', 'groupNumber major semester');

  if (!schedule) throw new AppError('No schedule found for printing', 404);

  res.json({
    term: currentTerm,
    groupNumber: schedule.template ? schedule.template.groupNumber : null,
    slots: schedule.entries,
    student: req.user,
  });
};

// @desc    Get logged-in student's schedule for current term
// @route   GET /api/schedules/me
export const getMySchedule = async (req, res) => {
  const currentTerm = await Term.findOne({ isCurrent: true });
  if (!currentTerm) throw new AppError('No active academic term found', 404);

  const schedule = await Schedule.findOne({
    student: req.user._id,
    term: currentTerm._id
  }).populate('template', 'groupNumber major semester');

  if (!schedule) throw new AppError('You have not been assigned a schedule for this term', 404);

  const { calendar, daysOff } = await buildCalendarView(schedule, currentTerm);

  res.json({
    term: currentTerm,
    groupNumber: schedule.template ? schedule.template.groupNumber : null,
    calendar,
    daysOff,
  });
};

// @desc    Get a specific student's schedule (for staff)
// @route   GET /api/schedules/student/:studentId
export const getStudentSchedule = async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.studentId)) {
    throw new AppError('Invalid student id', 400);
  }
  const currentTerm = await Term.findOne({ isCurrent: true });
  if (!currentTerm) throw new AppError('No active academic term found', 404);

  const schedule = await Schedule.findOne({
    student: req.params.studentId,
    term: currentTerm._id
  }).populate('template', 'groupNumber major semester');

  if (!schedule) throw new AppError('No schedule found for this student', 404);

  const { calendar, daysOff } = await buildCalendarView(schedule, currentTerm);

  res.json({
    term: currentTerm,
    groupNumber: schedule.template ? schedule.template.groupNumber : null,
    calendar,
    daysOff,
  });
};

// @desc    Get templates available for swap (same course set)
// @route   GET /api/schedules/swap-groups
export const getSwapGroups = async (req, res) => {
  const currentTerm = await Term.findOne({ isCurrent: true });
  if (!currentTerm) throw new AppError('No active academic term found', 404);

  const schedule = await Schedule.findOne({
    student: req.user._id,
    term: currentTerm._id
  });
  if (!schedule) throw new AppError('No schedule found to determine swap groups', 404);

  // Get course IDs of current schedule
  const myCourseIds = new Set(schedule.entries.map(e => e.course.toString()));

  // Find all published templates for this term
  const allTemplates = await ScheduleTemplate.find({
    term: currentTerm._id,
    isPublished: true
  });

  const swapGroups = [];
  for (const template of allTemplates) {
    // Exclude own template
    if (schedule.template && template._id.equals(schedule.template)) continue;

    const templateCourseIds = new Set(template.entries.map(e => e.course.toString()));

    // Check if sets are exactly equal (same size and all elements match)
    if (myCourseIds.size === templateCourseIds.size &&
        [...myCourseIds].every(id => templateCourseIds.has(id))) {

      const { calendar, daysOff } = await buildCalendarView({
        entries: template.entries
      }, currentTerm);

      swapGroups.push({
        groupNumber: template.groupNumber,
        calendar,
        daysOff
      });
    }
  }

  res.json({
    items: swapGroups,
    total: swapGroups.length
  });
};

// @desc    Get list of registered courses and total credit hours
// @route   GET /api/schedules/me/courses
export const getMyCourses = async (req, res) => {
  const currentTerm = await Term.findOne({ isCurrent: true });
  if (!currentTerm) throw new AppError('No active academic term found', 404);

  const schedule = await Schedule.findOne({
    student: req.user._id,
    term: currentTerm._id
  });
  if (!schedule) throw new AppError('No schedule found for current term', 404);

  // One offering can appear several times (lecture + tutorial + lab), so de-duplicate
  const offeringIds = [...new Set(schedule.entries.map(s => String(s.offering)))];
  const offerings = await Offering.find({ _id: { $in: offeringIds } }).populate('course');

  let totalCredits = 0;
  const courses = [];

  for (const off of offerings) {
    if (!off.course) continue; // course was deleted, skip it instead of crashing
    totalCredits += off.course.creditHours;
    courses.push({
      courseId: off.course._id,
      code: off.course.code,
      name: off.course.name,
      creditHours: off.course.creditHours,
    });
  }

  res.json({
    items: courses,
    total: courses.length,
    totalCreditHours: totalCredits,
  });
};
// @desc    Get detailed slots for a specific registered course
// @route   GET /api/schedules/me/courses/:courseId
export const getCourseDetails = async (req, res) => {
  const { courseId } = req.params;

  // 400 for an invalid id instead of a Mongoose cast error (500)
  if (!mongoose.isValidObjectId(courseId)) {
    throw new AppError('Invalid course id', 400);
  }

  const currentTerm = await Term.findOne({ isCurrent: true });
  if (!currentTerm) throw new AppError('No active academic term found', 404);

  const schedule = await Schedule.findOne({
    student: req.user._id,
    term: currentTerm._id
  });
  if (!schedule) throw new AppError('No schedule found for current term', 404);

  // Only the entries of THIS course in THIS student's schedule
  const myEntries = schedule.entries.filter(e => String(e.course) === courseId);
  if (myEntries.length === 0) {
    throw new AppError('This course is not part of your registered schedule', 404);
  }

  // Use the offering the student is actually registered in
  const offering = await Offering.findById(myEntries[0].offering).populate('course');
  if (!offering) throw new AppError('Offering details not found', 404);

  // Keep only the slots (lecture / tutorial / lab) assigned to this student
  const myCourseSlots = offering.slots.filter(slot =>
    myEntries.some(e => e.slotId.equals(slot._id))
  );

  res.json({
    course: offering.course,
    slots: myCourseSlots,
  });
};