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
  const { major, semester, groupNumber, term, slots } = req.body;

  if (!slots || slots.length === 0) throw new AppError('At least one slot is required', 400);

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
  }
  }

  const template = await ScheduleTemplate.create({
    major,
    semester,
    groupNumber,
    term,
    slots: resolvedSlots,
    status: 'Draft'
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

  const student = await User.findById(studentId);
  if (!student) throw new AppError('Student not found', 404);
  if (student.role !== 'student') throw new AppError('Only students can be assigned schedules', 400);

  // 1. Student must be 'normal' and match template major/semester
  const template = await ScheduleTemplate.findById(templateId);
  if (!template) throw new AppError('Template not found', 404);

  if (student.studentType !== 'normal') {
    throw new AppError('Only normal students can be assigned standard templates', 400);
  }
  if (student.major !== template.major || student.currentSemester !== template.semester) {
    throw new AppError('Student major or semester does not match the template', 400);
  }

  // 2. Template must be published
  if (!template.isPublished) throw new AppError('Cannot assign an unpublished template', 400);

  const oldSchedule = await Schedule.findOne({ student: studentId, term: template.term });
  const increments = [];

  try {
    // 3. If student had a standard schedule, release the seats (decrement assignedCount)
    // We decrement because the student is moving from one group/template to another
    if (oldSchedule && oldSchedule.kind === 'standard') {
      for (const entry of oldSchedule.entries) {
        const offering = await Offering.findById(entry.offering);
        if (offering) {
          const slot = offering.slots.id(entry.slotId);
          if (slot) {
            slot.assignedCount = Math.max(0, slot.assignedCount - 1);
            await offering.save();
          }
        }
      }
    }

    // 4. Occupy new seats. If any slot is full, roll back all increments and throw 409.
    // We increment assignedCount to track current occupancy against the slot's capacity.
    for (const entry of template.entries) {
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

    // 5. Upsert the Schedule
    const schedule = await Schedule.findOneAndUpdate(
      { student: studentId, term: template.term },
      {
        kind: 'standard',
        template: templateId,
        entries: template.entries,
        status: 'Processed',
        processedAt: new Date()
      },
      { upsert: true, new: true }
    );

    // 6. Update workflow status
    await setWorkflowStatus(student, 'Schedule Assigned');

    res.json({
      message: 'Schedule assigned successfully',
      schedule
    });

  } catch (error) {
    // Roll back increments if a capacity error or other failure occurred
    for (const inc of increments) {
      const off = await Offering.findById(inc.offeringId);
      if (off) {
        const s = off.slots.id(inc.slotId);
        if (s) {
          s.assignedCount = Math.max(0, s.assignedCount - 1);
          await off.save();
        }
      }
    }
    throw error;
  }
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
  });

  if (!schedule) throw new AppError('No schedule found for printing', 404);

  res.json({
    term: currentTerm,
    groupNumber: schedule.groupNumber,
    slots: schedule.slots,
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
  });

  if (!schedule) throw new AppError('You have not been assigned a schedule for this term', 404);

  const { calendar, daysOff } = await buildCalendarView(schedule, currentTerm);

  res.json({
    term: currentTerm,
    groupNumber: schedule.groupNumber,
    calendar,
    daysOff,
  });
};

// @desc    Get a specific student's schedule (for staff)
// @route   GET /api/schedules/student/:studentId
export const getStudentSchedule = async (req, res) => {
  const currentTerm = await Term.findOne({ isCurrent: true });
  if (!currentTerm) throw new AppError('No active academic term found', 404);

  const schedule = await Schedule.findOne({
    student: req.params.studentId,
    term: currentTerm._id
  });

  if (!schedule) throw new AppError('No schedule found for this student', 404);

  const { calendar, daysOff } = await buildCalendarView(schedule, currentTerm);

  res.json({
    term: currentTerm,
    groupNumber: schedule.groupNumber,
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
};

// @desc    Get detailed slots for a specific registered course
// @route   GET /api/schedules/me/courses/:courseId
export const getCourseDetails = async (req, res) => {
  const currentTerm = await Term.findOne({ isCurrent: true });
  if (!currentTerm) throw new AppError('No active academic term found', 404);

  const schedule = await Schedule.findOne({
    student: req.user._id,
    term: currentTerm._id
  });

  if (!schedule) throw new AppError('No schedule found for current term', 404);

  const hasCourse = await Course.findOne({
    _id: req.params.courseId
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
};
