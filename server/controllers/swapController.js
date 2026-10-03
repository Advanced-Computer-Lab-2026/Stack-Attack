// swapController.js — logic for whole-schedule swaps
// Owner: Member 5 — Schedules & Swaps

import mongoose from 'mongoose';
import Schedule from '../models/Schedule.js';
import ScheduleTemplate from '../models/ScheduleTemplate.js';
import SwapRequest from '../models/SwapRequest.js';
import Term from '../models/Term.js';
import Offering from '../models/Offering.js';
import { AppError } from '../middleware/errorHandler.js';
import asyncHandler from 'express-async-handler';

// Helper: compare sorted course code arrays for exact equality
const sameCourseSet = (a, b) => {
  if (!a || !b || a.length !== b.length) return false;
  const sortedA = [...a].sort();
  const sortedB = [...b].sort();
  return sortedA.every((code, index) => code === sortedB[index]);
};

// Helper: Resolve a template's slots into a readable schedule format
const resolveTemplateSchedule = async (template) => {
  const fullSlots = [];
  for (const slotRef of template.slots) {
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
  return fullSlots;
};

// @desc    Get templates with the same course set for the current term
// @route   GET /api/swaps/eligible-groups
export const getEligibleGroups = asyncHandler(async (req, res) => {
  const currentTerm = await Term.findOne({ isCurrent: true });
  if (!currentTerm) throw new AppError('No active academic term found', 404);

  const mySchedule = await Schedule.findOne({
    student: req.user._id,
    term: currentTerm._id
  });

  if (!mySchedule) throw new AppError('You must have an assigned schedule to see eligible swaps', 404);

  // Find all templates for this term with the exact same course set, excluding the user's current group
  const eligibleTemplates = await ScheduleTemplate.find({
    term: currentTerm._id,
    _id: { $ne: mySchedule.templateGroup }
  });

  const results = [];
  for (const template of eligibleTemplates) {
    if (sameCourseSet(mySchedule.courseCodes, template.courseCodes)) {
      results.push({
        groupNumber: template.groupNumber,
        schedule: await resolveTemplateSchedule(template)
      });
    }
  }

  res.json({ items: results });
});

// @desc    Get Open swap requests that the logged-in student can complete
// @route   GET /api/swaps/open
export const getOpenRequests = asyncHandler(async (req, res) => {
  const currentTerm = await Term.findOne({ isCurrent: true });
  if (!currentTerm) throw new AppError('No active academic term found', 404);

  const mySchedule = await Schedule.findOne({
    student: req.user._id,
    term: currentTerm._id
  });

  if (!mySchedule) throw new AppError('You must have an assigned schedule to complete swaps', 404);

  // Deadline check (Req 17)
  if (new Date() > currentTerm.swapDeadline) {
    throw new AppError('The swap deadline for this term has passed', 400);
  }

  // Find Open requests:
  // 1. Term matches
  // 2. Status is Open
  // 3. Requester is not the current user
  // 4. Requester's desiredGroups includes my current group number
  const requests = await SwapRequest.find({
    term: currentTerm._id,
    status: 'Open',
    requester: { $ne: req.user._id },
    desiredGroups: mySchedule.groupNumber
  }).populate('currentSchedule');

  const eligibleRequests = [];

  for (const reqst of requests) {
    // 5. Course sets must match exactly
    if (sameCourseSet(mySchedule.courseCodes, reqst.courseCodes)) {

      // Resolve the requester's current schedule for the response
      const template = await ScheduleTemplate.findById(reqst.currentSchedule.templateGroup);

      eligibleRequests.push({
        requestId: reqst._id,
        requesterGroup: reqst.currentGroup,
        desiredGroups: reqst.desiredGroups,
        schedule: await resolveTemplateSchedule(template)
      });
    }
  }

  res.json({ items: eligibleRequests });
});
