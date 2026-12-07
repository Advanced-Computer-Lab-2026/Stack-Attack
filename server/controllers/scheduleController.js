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
export async function buildCalendarView(schedule, currentTerm) {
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

// Statuses an advising student may see (Req 31): incomplete drafts stay hidden
const STUDENT_VISIBLE_STATUSES = ['Ready for Student Review', 'Processed'];

// Returns the current term or throws 404
async function getCurrentTermOrFail() {
  const term = await Term.findOne({ isCurrent: true });
  if (!term) throw new AppError('No active academic term found', 404);
  return term;
}

// Finds the schedule the LOGGED-IN student is allowed to see (Req 31-33, 49)
//  - normal student: only their own processed standard schedule
//  - advising student: only once it is Ready for Student Review or Processed
// Anything else is hidden, so we answer 404 as if it does not exist.
async function findMyVisibleSchedule(student, term) {
  const schedule = await Schedule.findOne({
    student: student._id,
    term: term._id,
  }).populate('template', 'groupNumber major semester');

  if (!schedule) throw new AppError('You do not have a schedule for this term yet', 404);

  if (student.studentType === STUDENT_TYPES.NORMAL) {
    if (schedule.kind !== 'standard' || schedule.status !== 'Processed') {
      throw new AppError('You do not have a processed schedule for this term yet', 404);
    }
  } else if (schedule.status === 'Reopened') {
    // Req 82: hidden while the advisor changes it; the student is told why
    throw new AppError(
      `Your advisor reopened your schedule to make changes${schedule.reopenReason ? ` (${schedule.reopenReason})` : ''}. You will see it again when it is ready for review.`,
      404
    );
  } else if (!STUDENT_VISIBLE_STATUSES.includes(schedule.status)) {
    throw new AppError('Your schedule is not ready for review yet', 404);
  }
  return schedule;
}

// One output format for /me, /student/:id and /me/print (no duplicated logic)
async function buildScheduleResponse(schedule, term) {
  const { calendar, daysOff } = await buildCalendarView(schedule, term);
  return {
    term,
    kind: schedule.kind,
    status: schedule.status,
    groupNumber: schedule.template ? schedule.template.groupNumber : null,
    calendar,
    daysOff,
  };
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

  // Which students already have each group's schedule, so the coordinator is not offered them again
  const assigned = await Schedule.find({ template: { $in: templates.map((t) => t._id) } }).select('student template').lean();
  const items = templates.map((t) => ({
    ...t.toObject(),
    assignedStudents: assigned.filter((a) => String(a.template) === String(t._id)).map((a) => String(a.student)),
  }));

  res.json({
    items,
    total: items.length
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

// Checks a list of { offering, slotId } and returns the entries to save.
// Used by BOTH createTemplate and updateTemplate so the rules are identical.
async function resolveEntries(entries, termId) {
  if (!Array.isArray(entries) || entries.length === 0) {
    throw new AppError('At least one slot is required', 400);
  }
  const resolved = [];
  const picked = []; // slots already accepted, for the clash check
  for (const e of entries) {
    if (!mongoose.isValidObjectId(e?.offering) || !mongoose.isValidObjectId(e?.slotId)) {
      throw new AppError('Each slot needs a valid offering and slotId', 400);
    }
    const offering = await Offering.findById(e.offering).populate('course', 'code');
    if (!offering) throw new AppError('Offering not found', 404);
    const code = offering.course?.code ?? 'This course';
    if (!offering.isPublished) throw new AppError(`${code} is not published`, 400);
    if (!offering.term.equals(termId)) throw new AppError(`${code} is not offered in this term`, 400);
    const slot = offering.slots.id(e.slotId);
    if (!slot) throw new AppError(`Slot not found in ${code}`, 404);
    const clash = picked.find((p) => slotsClash(p.slot, slot));
    if (clash) {
      throw new AppError(
        `${code} ${slot.type} (${slot.day} ${slot.startTime}) clashes with ${clash.code} ${clash.slot.type}`,
        400
      );
    }
    picked.push({ slot, code });
    // The course always comes from the offering, never from the client
    resolved.push({ offering: offering._id, course: offering.course._id, slotId: slot._id });
  }
  return resolved;
}

// @desc    Create a standard group schedule template
// @route   POST /api/schedules/templates
export const createTemplate = async (req, res) => {
  const { major, semester, groupNumber, term, entries } = req.body;
  if (!major || !semester || !groupNumber || !term) {
    throw new AppError('major, semester, groupNumber and term are required', 400);
  }
  if (!mongoose.isValidObjectId(term)) throw new AppError('term must be a valid id', 400);
  const resolvedEntries = await resolveEntries(entries, term);
  const template = await ScheduleTemplate.create({
    major, semester, groupNumber, term, entries: resolvedEntries, isPublished: false,
  });
  res.status(201).json(template);
};

// @desc    Update a standard group schedule template (Req 29)
// @route   PATCH /api/schedules/templates/:id
export const updateTemplate = async (req, res) => {
  const template = await ScheduleTemplate.findById(req.params.id);
  if (!template) throw new AppError('Template not found', 404);

  const hasStudents = (await Schedule.countDocuments({ template: template._id })) > 0;
  const { major, semester, groupNumber, term, isPublished, entries } = req.body;

  // isPublished must be a real true/false: the text "false" would otherwise slip past the lock below
  if (isPublished !== undefined && typeof isPublished !== 'boolean') {
    throw new AppError('isPublished must be true or false', 400);
  }
  if (term !== undefined && !mongoose.isValidObjectId(term)) {
    throw new AppError('term must be a valid id', 400);
  }

  // Students already copied this template: its slots, term, major and semester are locked
  if (hasStudents && (entries !== undefined || term !== undefined || major !== undefined || semester !== undefined)) {
    throw new AppError('Students are assigned to this group, so its slots, term, major and semester cannot change', 400);
  }
  if (hasStudents && isPublished === false) {
    throw new AppError('Students are assigned to this group, so it cannot be unpublished', 400);
  }

  // Only these fields can be changed (anything else in the body is ignored)
  if (major !== undefined) template.major = major;
  if (semester !== undefined) template.semester = semester;
  if (groupNumber !== undefined) template.groupNumber = groupNumber;
  if (term !== undefined) template.term = term;
  if (isPublished !== undefined) template.isPublished = isPublished;

  // New slots get exactly the same checks as when creating.
  // If only the term changed, the existing slots are re-checked against the new term.
  if (entries !== undefined || term !== undefined) {
    const toCheck = entries !== undefined
      ? entries
      : template.entries.map((e) => ({ offering: e.offering, slotId: e.slotId }));
    template.entries = await resolveEntries(toCheck, template.term);
  }

  // Group numbers are unique per term + major + semester
  const duplicate = await ScheduleTemplate.exists({
    _id: { $ne: template._id },
    term: template.term,
    major: template.major,
    semester: template.semester,
    groupNumber: template.groupNumber,
  });
  if (duplicate) {
    throw new AppError(`Group ${template.groupNumber} already exists for ${template.major} semester ${template.semester}`, 409);
  }

  await template.save(); // runs the model validation (bad major, semester out of range -> 400)
  res.json(template);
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

// @desc    Printable version of the logged-in student's schedule (Req 49)
// @route   GET /api/schedules/me/print
export const printSchedule = async (req, res) => {
  const currentTerm = await getCurrentTermOrFail();
  const schedule = await findMyVisibleSchedule(req.user, currentTerm);
  const data = await buildScheduleResponse(schedule, currentTerm);

  res.json({
    ...data,
    student: {
      fullName: req.user.fullName,
      studentId: req.user.studentId,
      major: req.user.major,
      currentSemester: req.user.currentSemester,
    },
    generatedAt: new Date(),
  });
};

// @desc    Get logged-in student's schedule for current term (Req 31)
// @route   GET /api/schedules/me
export const getMySchedule = async (req, res) => {
  const currentTerm = await getCurrentTermOrFail();
  const schedule = await findMyVisibleSchedule(req.user, currentTerm);
  res.json(await buildScheduleResponse(schedule, currentTerm));
};

// @desc    Get a specific student's schedule (staff only, read-only) (Req 31)
// Advisors and coordinators also see an advising student's draft;
// the route already limits this to advisor / coordinator / admin.
// @route   GET /api/schedules/student/:studentId
export const getStudentSchedule = async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.studentId)) {
    throw new AppError('Invalid student id', 400);
  }
  const student = await User.findById(req.params.studentId);
  if (!student || student.role !== ROLES.STUDENT) {
    throw new AppError('Student not found', 404);
  }

  const currentTerm = await getCurrentTermOrFail();
  const schedule = await Schedule.findOne({
    student: student._id,
    term: currentTerm._id,
  }).populate('template', 'groupNumber major semester');
  if (!schedule) throw new AppError('No schedule found for this student', 404);

  res.json(await buildScheduleResponse(schedule, currentTerm));
};

// @desc    Get templates available for swap (same course set)
// @route   GET /api/schedules/swap-groups
export const getSwapGroups = async (req, res) => {
  if (req.user.studentType !== STUDENT_TYPES.NORMAL) {
    throw new AppError('Only normal students can swap groups', 403);
  }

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
  const currentTerm = await getCurrentTermOrFail();
  const schedule = await findMyVisibleSchedule(req.user, currentTerm);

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
      slotsAssigned: true,
    });
  }

  // Advising schedules: a course can be in the schedule before its slots are assigned
  // (e.g. extra-hours courses added when the student pays or defers, Req 90-92).
  // List those too, so the student sees every course they are registered for.
  if (schedule.kind === 'advising' && schedule.courses?.length) {
    const listed = new Set(courses.map((c) => String(c.courseId)));
    const missingIds = schedule.courses.map((c) => String(c.course)).filter((id) => !listed.has(id));
    if (missingIds.length) {
      const missing = await Course.find({ _id: { $in: missingIds } }).select('code name creditHours');
      for (const course of missing) {
        totalCredits += course.creditHours;
        courses.push({
          courseId: course._id,
          code: course.code,
          name: course.name,
          creditHours: course.creditHours,
          slotsAssigned: false,
        });
      }
    }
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

  const currentTerm = await getCurrentTermOrFail();
  const schedule = await findMyVisibleSchedule(req.user, currentTerm);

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

// --- SPRINT 3 EXTRA FEATURE: LECTURE FINDER ---

// One session as students may see it: no capacity, assigned count or remaining seats
const publicSession = (slot) => ({
  _id: slot._id,
  type: slot.type,
  groupNumber: slot.groupNumber,
  day: slot.day,
  startTime: slot.startTime,
  endTime: slot.endTime,
  room: slot.room,
});

const byDayAndTime = (a, b) => DAYS.indexOf(a.day) - DAYS.indexOf(b.day) || a.startTime.localeCompare(b.startTime);

// @desc    Every OTHER lecture (and, if asked, tutorial) of the courses in my schedule,
//          so I can sit in on another group when I am free, a class is cancelled,
//          or I want to hear a lecture again. View only; labs are never included.
// @route   GET /api/schedules/me/other-sessions?tutorials=true
export const getOtherSessions = async (req, res) => {
  const currentTerm = await getCurrentTermOrFail();
  // same visibility rule as My schedule: only once the student can see their schedule
  const schedule = await findMyVisibleSchedule(req.user, currentTerm);
  const types = req.query.tutorials === 'true' ? ['lecture', 'tutorial'] : ['lecture'];

  // my slot ids, grouped by offering
  const mySlotIds = new Map();
  schedule.entries.forEach((e) => {
    const id = String(e.offering);
    if (!mySlotIds.has(id)) mySlotIds.set(id, new Set());
    mySlotIds.get(id).add(String(e.slotId));
  });

  const offerings = await Offering.find({ _id: { $in: [...mySlotIds.keys()] } }).populate('course', 'code name');

  const mine = []; // all my sessions (labs too), so the page can tell when I am free
  const courses = [];
  for (const offering of offerings) {
    if (!offering.course) continue;
    const ids = mySlotIds.get(String(offering._id));
    const mySlots = offering.slots.filter((s) => ids.has(String(s._id)));
    mySlots.forEach((s) =>
      mine.push({ courseCode: offering.course.code, courseName: offering.course.name, ...publicSession(s) })
    );

    // a group I already attend is not "another" group
    const myGroups = new Set(mySlots.map((s) => `${s.type}-${s.groupNumber}`));
    const sessions = offering.slots
      .filter((s) => types.includes(s.type) && !myGroups.has(`${s.type}-${s.groupNumber}`))
      .map(publicSession)
      .sort(byDayAndTime);

    courses.push({
      courseId: offering.course._id,
      code: offering.course.code,
      name: offering.course.name,
      instructors: offering.instructors,
      sessions,
    });
  }

  courses.sort((a, b) => a.code.localeCompare(b.code));
  res.json({ term: currentTerm, types, mine: mine.sort(byDayAndTime), courses });
};
