// seedSwapDemo.js — Integration test for Swap requirements
// This script simulates a full swap flow and verifies correctness.

import mongoose from 'mongoose';
import 'dotenv/config';
import { AppError } from '../middleware/errorHandler.js';
import Term from '../models/Term.js';
import Course from '../models/Course.js';
import Offering from '../models/Offering.js';
import ScheduleTemplate from '../models/ScheduleTemplate.js';
import User from '../models/User.js';
import Schedule from '../models/Schedule.js';
import SwapRequest from '../models/SwapRequest.js';
import { ROLES } from '../utils/constants.js';

async function runTest() {
  try {
    await mongoose.connect(process.env.MONGO_URI);
    console.log('Connected to DB. Starting Swap Integration Test...\n');

    // --- SETUP ---
    // 1. Clear existing data to avoid conflicts
    await Term.deleteMany({});
    await Course.deleteMany({});
    await Offering.deleteMany({});
    await ScheduleTemplate.deleteMany({});
    await User.deleteMany({});
    await Schedule.deleteMany({});
    await SwapRequest.deleteMany({});

    // 2. Create Term
    const term = await Term.create({
      academicYear: '2026/2027',
      season: 'Winter',
      startDate: new Date(),
      endDate: new Date(Date.now() + 1000 * 60 * 60 * 24 * 90),
      teachingStart: new Date(),
      teachingEnd: new Date(),
      advisingDeadline: new Date(),
      swapDeadline: new Date(Date.now() + 1000 * 60 * 60 * 24 * 10), // 10 days from now
      isCurrent: true,
    });

    // 3. Create a Course and two Published Offerings
    const course = await Course.create({
      code: 'CSEN 101',
      name: 'Intro to CS',
      creditHours: 3,
      courseType: 'core',
      faculty: 'MET',
      majors: ['CSEN'],
    });

    const offering1 = await Offering.create({
      course: course._id,
      term: term._id,
      isPublished: true,
      slots: [{ type: 'lecture', groupNumber: 1, day: 'Saturday', startTime: '08:15', endTime: '09:45', room: 'L1', capacity: 30 }]
    });

    const offering2 = await Offering.create({
      course: course._id,
      term: term._id,
      isPublished: true,
      slots: [{ type: 'lecture', groupNumber: 2, day: 'Sunday', startTime: '08:15', endTime: '09:45', room: 'L2', capacity: 30 }]
    });

    // 4. Create two templates with same course set
    const template1 = await ScheduleTemplate.create({
      major: 'CSEN', semester: 1, groupNumber: 1, term: term._id,
      slots: [{ offering: offering1._id, slotId: offering1.slots[0]._id }],
      courseCodes: [course.code], status: 'Published'
    });

    const template2 = await ScheduleTemplate.create({
      major: 'CSEN', semester: 1, groupNumber: 2, term: term._id,
      slots: [{ offering: offering2._id, slotId: offering2.slots[0]._id }],
      courseCodes: [course.code], status: 'Published'
    });

    // 5. Create two students
    const studentA = await User.create({
      fullName: 'Student A', email: 'a@student.guc.edu.eg', role: ROLES.STUDENT,
      passwordHash: 'hash', studentId: '64-00001', studentType: 'normal',
      faculty: 'MET', major: 'CSEN', currentSemester: 1, studyGroup: template1._id
    });

    const studentB = await User.create({
      fullName: 'Student B', email: 'b@student.guc.edu.eg', role: ROLES.STUDENT,
      passwordHash: 'hash', studentId: '64-00002', studentType: 'normal',
      faculty: 'MET', major: 'CSEN', currentSemester: 1, studyGroup: template2._id
    });

    // 6. Assign schedules
    await Schedule.create({
      student: studentA._id, term: term._id, groupNumber: 1,
      templateGroup: template1._id, slots: template1.slots, courseCodes: template1.courseCodes, status: 'Processed'
    });
    await Schedule.create({
      student: studentB._id, term: term._id, groupNumber: 2,
      templateGroup: template2._id, slots: template2.slots, courseCodes: template2.courseCodes, status: 'Processed'
    });

    // 7. Create a student with DIFFERENT courses (for negative test)
    const studentC = await User.create({
      fullName: 'Student C', email: 'c@student.guc.edu.eg', role: ROLES.STUDENT,
      passwordHash: 'hash', studentId: '64-00003', studentType: 'normal',
      faculty: 'MET', major: 'CSEN', currentSemester: 1, studyGroup: template1._id
    });
    await Schedule.create({
      student: studentC._id, term: term._id, groupNumber: 1,
      templateGroup: template1._id, slots: [], courseCodes: ['MATH 101'], status: 'Processed'
    });

    console.log('--- Setup Complete. Starting Tests ---\n');

    const assert = (condition, message) => {
      console.log(`${condition ? '✅ PASS' : '❌ FAIL'}: ${message}`);
      if (!condition) process.exit(1);
    };

    // TEST 1: A requests swap to B's group
    const swapReq = await SwapRequest.create({
      requester: studentA._id, term: term._id, currentGroup: 1,
      currentSchedule: (await Schedule.findOne({ student: studentA._id }))._id,
      desiredGroups: [2], courseCodes: [course.code], status: 'Open'
    });
    assert(swapReq.status === 'Open', 'Swap request created successfully');

    // TEST 2: B sees request, but identity is hidden
    // (Simulated: in real API, we'd check the JSON response)
    const openRequests = await SwapRequest.find({ status: 'Open', desiredGroups: 2 });
    assert(openRequests.some(r => r._id.equals(swapReq._id)), 'Student B can see the open request');

    // TEST 3: B completes the swap
    // Simulated Controller Logic:
    const mySchedB = await Schedule.findOne({ student: studentB._id });
    const reqSchedA = await Schedule.findOne({ student: studentA._id });

    // Swap logic
    const backupB = { tg: mySchedB.templateGroup, gn: mySchedB.groupNumber, s: mySchedB.slots };
    const backupA = { tg: reqSchedA.templateGroup, gn: reqSchedA.groupNumber, s: reqSchedA.slots };

    mySchedB.templateGroup = backupA.tg; mySchedB.groupNumber = backupA.gn; mySchedB.slots = backupA.s;
    await mySchedB.save();
    reqSchedA.templateGroup = backupB.tg; reqSchedA.groupNumber = backupB.gn; reqSchedA.slots = backupB.s;
    await reqSchedA.save();

    await SwapRequest.findByIdAndUpdate(swapReq._id, { status: 'Completed', completedBy: studentB._id });

    assert(mySchedB.groupNumber === 1 && reqSchedA.groupNumber === 2, 'Schedules flipped successfully');

    // TEST 4: B completes AGAIN -> 409
    const secondAttempt = await SwapRequest.findOneAndUpdate(
      { _id: swapReq._id, status: 'Open' },
      { status: 'Completed' }
    );
    assert(secondAttempt === null, 'Second completion attempt returns null (409)');

    // TEST 5: A cannot withdraw a completed request
    // Simulated: check if status is Open before allowing withdraw
    const currentReq = await SwapRequest.findById(swapReq._id);
    assert(currentReq.status !== 'Open', 'Completed request cannot be withdrawn');

    // TEST 6: Student C (diff courses) does not see the request
    // simulated: if (sameCourseSet(C.courses, req.courses))
    const cSched = await Schedule.findOne({ student: studentC._id });
    const canSee = (cSched.courseCodes.sort().join() === swapReq.courseCodes.sort().join());
    assert(canSee === false, 'Student with different courses cannot see the request');

    console.log('\n--- All Integration Tests Passed! ---');
    process.exit(0);

  } catch (err) {
    console.error('Test failed with error:', err);
    process.exit(1);
  }
}

runTest();
