// swapController.js — whole-schedule swap requests (Req 35-39)
// Owner: Member 5 — Schedules & Swaps
//
// How it works in short:
//  - A normal student asks to swap their WHOLE schedule for one of several desired groups.
//  - Another normal student who is in one of those groups, with exactly the same
//    subjects, can complete the request. Both students then trade groups and slots.
//  - Statuses: Open -> Completed | Withdrawn | Expired

import mongoose from 'mongoose';
import Schedule from '../models/Schedule.js';
import ScheduleTemplate from '../models/ScheduleTemplate.js';
import SwapRequest from '../models/SwapRequest.js';
import Course from '../models/Course.js';
import Term from '../models/Term.js';
import User from '../models/User.js';
import notify, { notifyMany } from '../utils/notify.js';
import { setWorkflowStatus } from '../utils/workflow.js';
import { AppError } from '../middleware/errorHandler.js';
import { STUDENT_TYPES, NOTIFICATION_TYPES } from '../utils/constants.js';
import { buildCalendarView } from './scheduleController.js';

// ---------- small helpers ----------

async function getCurrentTerm() {
  const term = await Term.findOne({ isCurrent: true });
  if (!term) throw new AppError('No active academic term found', 404);
  return term;
}

// Only normal students may use swaps (Req 35-39)
function requireNormalStudent(user) {
  if (user.studentType !== STUDENT_TYPES.NORMAL) {
    throw new AppError('Only normal students can use whole-schedule swaps', 403);
  }
}

function deadlinePassed(term) {
  return new Date() > term.swapDeadline;
}

function checkId(id) {
  if (!mongoose.isValidObjectId(id)) throw new AppError('Invalid id', 400);
}

// After the swap deadline every Open request becomes Expired.
// We do it whenever someone calls a swap endpoint, so no scheduled job is needed.
async function expireOverdueRequests(term) {
  if (!deadlinePassed(term)) return;
  const overdue = await SwapRequest.find({ term: term._id, status: 'Open' });
  for (const request of overdue) {
    // conditional update: only changes the request if it is STILL Open
    const expired = await SwapRequest.findOneAndUpdate(
      { _id: request._id, status: 'Open' },
      { status: 'Expired', expiredAt: new Date() }
    );
    if (expired) {
      const student = await User.findById(request.requester);
      if (student) await setWorkflowStatus(student, 'Swap Expired');
      await notify(request.requester, {
        title: 'Your swap request expired',
        message: 'The swap deadline passed before anyone completed your swap request.',
        type: NOTIFICATION_TYPES.SWAP,
        link: '/swaps',
      });
    }
  }
}

// The student's processed standard schedule for the term (or null)
function findProcessedSchedule(studentId, term, session = null) {
  return Schedule.findOne({
    student: studentId,
    term: term._id,
    kind: 'standard',
    status: 'Processed',
  }).session(session);
}

// Sorted list of course codes, used for the "exact same subjects" check
async function getCourseCodes(entries, session = null) {
  const ids = [...new Set(entries.map((e) => String(e.course)))];
  const courses = await Course.find({ _id: { $in: ids } }).select('code').session(session);
  return courses.map((c) => c.code).sort();
}

function sameCodes(a, b) {
  return a.length === b.length && a.every((code, i) => code === b[i]);
}

// What the student is allowed to see about a request
function formatRequest(request) {
  return {
    _id: request._id,
    status: request.status,
    currentGroupNumber: request.currentGroupNumber,
    desiredGroupNumbers: request.desiredGroupNumbers,
    createdAt: request.createdAt,
    completedAt: request.completedAt,
    withdrawnAt: request.withdrawnAt,
    expiredAt: request.expiredAt,
  };
}

// ---------- Req 35: submit a swap request ----------

// @desc    Submit a whole-schedule swap request
// @route   POST /api/swaps        body: { desiredGroupNumbers: [2, 5] }
export const createSwapRequest = async (req, res) => {
  requireNormalStudent(req.user);
  const term = await getCurrentTerm();
  await expireOverdueRequests(term);
  if (deadlinePassed(term)) throw new AppError('The swap deadline has passed', 400);

  // 1. validate the chosen group numbers
  const { desiredGroupNumbers } = req.body;
  if (!Array.isArray(desiredGroupNumbers) || desiredGroupNumbers.length === 0) {
    throw new AppError('Choose at least one desired group number', 400);
  }
  const numbers = desiredGroupNumbers.map(Number);
  if (numbers.some((n) => !Number.isInteger(n) || n < 1) || new Set(numbers).size !== numbers.length) {
    throw new AppError('Desired group numbers must be unique positive whole numbers', 400);
  }

  // 2. current group and schedule come from the processed record (the student cannot edit them)
  const mySchedule = await findProcessedSchedule(req.user._id, term);
  if (!mySchedule || !mySchedule.template) {
    throw new AppError('You need a processed schedule before you can request a swap', 400);
  }
  const myTemplate = await ScheduleTemplate.findById(mySchedule.template);
  if (!myTemplate) throw new AppError('Your current group could not be found', 404);

  // 3. only one active (Open) request per student
  const alreadyOpen = await SwapRequest.findOne({ requester: req.user._id, status: 'Open' });
  if (alreadyOpen) {
    throw new AppError('You already have an open swap request. Withdraw it first', 409);
  }

  // 4. every desired group must be a published group of the same major/semester/term,
  //    and must have EXACTLY the same subjects as the student's schedule
  const myCodes = await getCourseCodes(mySchedule.entries);
  const desiredTemplates = await ScheduleTemplate.find({
    term: term._id,
    major: myTemplate.major,
    semester: myTemplate.semester,
    isPublished: true,
    groupNumber: { $in: numbers },
  });
  if (desiredTemplates.length !== numbers.length) {
    throw new AppError('One or more desired groups do not exist or are not published', 400);
  }
  for (const template of desiredTemplates) {
    if (template._id.equals(myTemplate._id)) {
      throw new AppError('You cannot choose your own group as a desired group', 400);
    }
    const codes = await getCourseCodes(template.entries);
    if (!sameCodes(codes, myCodes)) {
      throw new AppError(`Group ${template.groupNumber} does not have exactly your subjects`, 400);
    }
  }

  // 5. save the request and update the workflow status
  const request = await SwapRequest.create({
    requester: req.user._id,
    term: term._id,
    major: myTemplate.major,
    semester: myTemplate.semester,
    currentGroup: myTemplate._id,
    currentGroupNumber: myTemplate.groupNumber,
    courseCodes: myCodes,
    desiredGroups: desiredTemplates.map((t) => t._id),
    desiredGroupNumbers: desiredTemplates.map((t) => t.groupNumber).sort((a, b) => a - b),
  });
  await setWorkflowStatus(req.user, 'Swap Request Open');
  await notify(req.user._id, {
    title: 'Swap request opened',
    message: `Your swap request from group ${myTemplate.groupNumber} is open. You will be notified when it is completed.`,
    type: NOTIFICATION_TYPES.SWAP,
    link: '/swaps',
  });
  // Req 117: the students in the requested groups can complete it, so they are told too
  // (the requester stays anonymous, as on the open-requests list, Req 36)
  const others = await Schedule.find({ term: term._id, status: 'Processed', template: { $in: desiredTemplates.map((t) => t._id) } }).select('student');
  await notifyMany(others.map((sc) => sc.student), {
    title: 'A swap request for your group is open',
    message: `A student in group ${myTemplate.groupNumber} wants to swap into your group. You can accept it on Group swaps.`,
    type: NOTIFICATION_TYPES.SWAP,
    link: '/swaps',
  });

  const { calendar, daysOff } = await buildCalendarView(mySchedule, term);
  res.status(201).json({
    message: 'Swap request submitted',
    request: formatRequest(request),
    currentSchedule: { groupNumber: myTemplate.groupNumber, calendar, daysOff },
  });
};

// ---------- Req 36: open requests I can complete ----------

// @desc    List open requests I am eligible to complete (requester identity is hidden)
// @route   GET /api/swaps/open
export const getOpenSwapRequests = async (req, res) => {
  requireNormalStudent(req.user);
  const term = await getCurrentTerm();
  await expireOverdueRequests(term);

  const mySchedule = await findProcessedSchedule(req.user._id, term);
  if (!mySchedule || !mySchedule.template) {
    throw new AppError('You need a processed schedule to see swap requests', 400);
  }
  const myCodes = await getCourseCodes(mySchedule.entries);

  // Open, same term, my group is one of their desired groups, exact same subjects, not mine
  const requests = await SwapRequest.find({
    status: 'Open',
    term: term._id,
    desiredGroups: mySchedule.template,
    requester: { $ne: req.user._id },
    courseCodes: myCodes,
  }).sort({ createdAt: 1 });

  const items = [];
  for (const request of requests) {
    // the requester's schedule must still be processed and still be in the group they asked from
    const theirSchedule = await findProcessedSchedule(request.requester, term);
    if (!theirSchedule || !theirSchedule.template || !theirSchedule.template.equals(request.currentGroup)) {
      continue;
    }
    const { calendar, daysOff } = await buildCalendarView(theirSchedule, term);
    // NOTE: no requester id or name is returned (identity stays hidden)
    items.push({
      requestId: request._id,
      currentGroupNumber: request.currentGroupNumber,
      desiredGroupNumbers: request.desiredGroupNumbers,
      calendar,
      daysOff,
    });
  }

  res.json({ items, total: items.length });
};

// ---------- Req 37: complete a swap ----------

// @desc    Complete an eligible open swap request (exchange groups and every slot)
// @route   POST /api/swaps/:id/complete
export const completeSwap = async (req, res) => {
  requireNormalStudent(req.user);
  checkId(req.params.id);
  const term = await getCurrentTerm();
  await expireOverdueRequests(term);

  let requesterId = null;
  let newGroupNumber = null;

  // Everything below happens in ONE transaction: either all changes are saved or none.
  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      // ----- re-check everything right before completing -----
      if (deadlinePassed(term)) throw new AppError('The swap deadline has passed', 400);

      const request = await SwapRequest.findById(req.params.id).session(session);
      if (!request) throw new AppError('Swap request not found', 404);
      if (request.status !== 'Open') throw new AppError('This request is no longer open', 409);
      if (!request.term.equals(term._id)) throw new AppError('This request belongs to another term', 400);
      if (request.requester.equals(req.user._id)) {
        throw new AppError('You cannot complete your own request', 400);
      }

      // my own Open request would become wrong after the swap, so it must be withdrawn first
      const myOpen = await SwapRequest.findOne({ requester: req.user._id, status: 'Open' }).session(session);
      if (myOpen) throw new AppError('Withdraw your own open request before completing another one', 409);

      const mySchedule = await findProcessedSchedule(req.user._id, term, session);
      if (!mySchedule || !mySchedule.template) {
        throw new AppError('You need a processed schedule to complete a swap', 400);
      }
      const theirSchedule = await findProcessedSchedule(request.requester, term, session);
      if (!theirSchedule || !theirSchedule.template) {
        throw new AppError('The requester no longer has a processed schedule', 409);
      }

      // my group must be one of the desired groups, and theirs must be unchanged
      if (!request.desiredGroups.some((g) => g.equals(mySchedule.template))) {
        throw new AppError('Your group is not one of the desired groups', 403);
      }
      if (!theirSchedule.template.equals(request.currentGroup)) {
        throw new AppError('The requester has changed group, so this request is no longer valid', 409);
      }

      // exact same subjects (course codes) for both students
      const myCodes = await getCourseCodes(mySchedule.entries, session);
      const theirCodes = await getCourseCodes(theirSchedule.entries, session);
      if (!sameCodes(myCodes, theirCodes) || !sameCodes(myCodes, request.courseCodes)) {
        throw new AppError('The subjects of the two schedules do not match exactly', 409);
      }

      // ----- first valid completion wins -----
      // This update only works if the status is STILL 'Open'. If two students try at the
      // same time, only one gets the request back; the other one gets 409.
      const claimed = await SwapRequest.findOneAndUpdate(
        { _id: request._id, status: 'Open' },
        { status: 'Completed', completedBy: req.user._id, completedAt: new Date() },
        { session, new: true }
      );
      if (!claimed) throw new AppError('This request was just completed by someone else', 409);

      // ----- exchange the groups and every lecture/tutorial/lab slot -----
      // assignedCount of the slots does not change: each group loses one student
      // and gains one student, so the totals stay the same.
      const myTemplateId = mySchedule.template;
      const myEntries = mySchedule.entries.map((e) => e.toObject());
      const theirTemplateId = theirSchedule.template;
      const theirEntries = theirSchedule.entries.map((e) => e.toObject());

      mySchedule.template = theirTemplateId;
      mySchedule.entries = theirEntries;
      theirSchedule.template = myTemplateId;
      theirSchedule.entries = myEntries;
      await mySchedule.save({ session });
      await theirSchedule.save({ session });

      // workflow status of both students
      const me = await User.findById(req.user._id).session(session);
      const requester = await User.findById(request.requester).session(session);
      await setWorkflowStatus(me, 'Swap Completed');
      await setWorkflowStatus(requester, 'Swap Completed');

      const newTemplate = await ScheduleTemplate.findById(theirTemplateId).session(session);
      newGroupNumber = newTemplate ? newTemplate.groupNumber : null;
      requesterId = request.requester;
    });
  } finally {
    await session.endSession();
  }

  // notify the requester AFTER the transaction is saved
  await notify(requesterId, {
    title: 'Your swap request was completed',
    message: 'Your whole-schedule swap was completed. Open your schedule to see your new group.',
    type: NOTIFICATION_TYPES.SWAP,
    link: '/my-schedule',
  });

  // and the student who completed it
  await notify(req.user._id, {
    title: 'Swap completed',
    message: `You completed a swap request. You are now in group ${newGroupNumber}.`,
    type: NOTIFICATION_TYPES.SWAP,
    link: '/my-schedule',
  });

  res.json({ message: 'Swap completed', newGroupNumber });
};

// ---------- Req 38: my swap requests ----------

// @desc    My submitted/completed swap requests with group details and status
// @route   GET /api/swaps/mine
export const getMySwapRequests = async (req, res) => {
  requireNormalStudent(req.user);
  const term = await getCurrentTerm();
  await expireOverdueRequests(term);

  const requests = await SwapRequest.find({ requester: req.user._id }).sort({ createdAt: -1 });

  const items = [];
  for (const request of requests) {
    const item = formatRequest(request);
    // for a completed request also show the group I am in now
    if (request.status === 'Completed') {
      const schedule = await Schedule.findOne({ student: req.user._id, term: request.term }).populate(
        'template',
        'groupNumber'
      );
      item.newGroupNumber = schedule && schedule.template ? schedule.template.groupNumber : null;
    }
    items.push(item);
  }

  res.json({ items, total: items.length });
};

// ---------- Req 39: withdraw ----------

// @desc    Withdraw my own open swap request
// @route   PATCH /api/swaps/:id/withdraw
export const withdrawSwapRequest = async (req, res) => {
  requireNormalStudent(req.user);
  checkId(req.params.id);
  const term = await getCurrentTerm();
  await expireOverdueRequests(term);

  // only my own request
  const request = await SwapRequest.findOne({ _id: req.params.id, requester: req.user._id });
  if (!request) throw new AppError('Swap request not found', 404);
  if (request.status !== 'Open') {
    throw new AppError(`A ${request.status.toLowerCase()} request cannot be withdrawn`, 409);
  }

  // conditional update so it cannot clash with someone completing it at the same moment
  const withdrawn = await SwapRequest.findOneAndUpdate(
    { _id: request._id, status: 'Open' },
    { status: 'Withdrawn', withdrawnAt: new Date() },
    { new: true }
  );
  if (!withdrawn) throw new AppError('This request is no longer open', 409);

  await setWorkflowStatus(req.user, 'Swap Withdrawn');
  await notify(req.user._id, {
    title: 'Swap request withdrawn',
    message: 'Your swap request was withdrawn.',
    type: NOTIFICATION_TYPES.SWAP,
    link: '/swaps',
  });
  res.json({ message: 'Swap request withdrawn', request: formatRequest(withdrawn) });
};
