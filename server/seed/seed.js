// seed.js — wipes the database and fills it with the evaluation data
// Owner: Member 1 — Scrum & Integration
//
// Run from the server folder:   npm run seed
//
// WARNING: this DELETES everything in the database named in MONGO_URI
// first, so the data is identical every time (evaluations do not allow
// editing the database, so we must be able to rebuild it exactly).
//
// Every account's password is SEED_PASSWORD below.

import 'dotenv/config';
import { readFileSync } from 'node:fs';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';

import User from '../models/User.js';
import Term from '../models/Term.js';
import Course from '../models/Course.js';
import Offering from '../models/Offering.js';
import ScheduleTemplate from '../models/ScheduleTemplate.js';
import Schedule from '../models/Schedule.js';
import AcademicRecord from '../models/AcademicRecord.js';
import Preferences from '../models/Preferences.js';
import WalletTransaction from '../models/WalletTransaction.js';
import Notification from '../models/Notification.js';
import ActivityLog from '../models/ActivityLog.js';
import SwapRequest from '../models/SwapRequest.js';
import SlotChangeRequest from '../models/SlotChangeRequest.js';
import MandatoryRemovalRequest from '../models/MandatoryRemovalRequest.js';
import ExtraHoursRequest from '../models/ExtraHoursRequest.js';
import Payment from '../models/Payment.js';
import GraduationPlan from '../models/GraduationPlan.js';
import ExitExamRequest from '../models/ExitExamRequest.js';
import CalendarConnection from '../models/CalendarConnection.js';
import { slotsClash } from '../models/Slot.js';
import { DAYS, SLOT_TIMES, EXTRA_HOUR_PRICE, NOTIFICATION_TYPES, SETTLEMENT_OPTIONS, TERM_SEASONS } from '../utils/constants.js';
import { allowedHours } from '../utils/creditHours.js';
import { buildPlan } from '../controllers/graduationController.js';
import { initialWorkflowStatus, setWorkflowStatus } from '../utils/workflow.js';
import { staff, advisingStudents, normalStudents, electives, humaSemesters } from './data/people.js';

export const SEED_PASSWORD = 'Password123!';

const curriculum = JSON.parse(readFileSync(new URL('./data/curriculum.json', import.meta.url), 'utf8'));

// Everything the seed wipes first. Sprint 2 collections are included so a
// reseed never leaves old requests pointing at students that no longer exist.
const ALL_MODELS = [
  User, Term, Course, Offering, ScheduleTemplate, Schedule,
  AcademicRecord, Preferences, WalletTransaction, Notification, ActivityLog,
  SwapRequest, SlotChangeRequest, MandatoryRemovalRequest, ExtraHoursRequest,
  Payment, GraduationPlan, ExitExamRequest, CalendarConnection,
];

// "n days from now" as YYYY-MM-DD. The current term's deadlines are always in
// the future after a reseed, on every laptop, so swaps (Req 35-39), advising
// (Req 40, 57) and reminders (Req 121) can be tested and demonstrated.
const daysFromNow = (n) => new Date(Date.now() + n * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

// ---------- small helpers ----------

// Seeded random numbers, so every run produces the same grades
function rng(seed) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const pick = (rand, arr) => arr[Math.floor(rand() * arr.length)];

// German grading scale used at the GUC
const GRADE_POINTS = {
  'A+': 0.7, A: 1.0, 'A-': 1.3, 'B+': 1.7, B: 2.0, 'B-': 2.3,
  'C+': 2.7, C: 3.0, 'C-': 3.3, 'D+': 3.7, D: 4.0, F: 5.0, FA: 5.0,
};
const STRONG = ['A+', 'A', 'A-', 'B+', 'B+', 'B', 'B', 'B-', 'C+', 'C'];
// Weak students get low passing grades so their GPA ends up at 3.70 or above (probation)
const WEAK = ['C-', 'D+', 'D+', 'D', 'D', 'D'];

const emailFor = (fullName) => {
  const [first, , last] = fullName.toLowerCase().split(' ');
  return `${first}.${last}@student.guc.edu.eg`;
};

// The current term is Winter 2026/2027. A course taken k semesters ago
// was in Spring (k odd) or Winter (k even) of an earlier year.
function termOfPastSemester(k) {
  const startYear = 2026 - Math.ceil(k / 2);
  return { academicYear: `${startYear}/${startYear + 1}`, term: k % 2 === 1 ? 'Spring' : 'Winter' };
}

function semesterOf(course, major) {
  if (course.courseType === 'huma' && humaSemesters[course.code]) return humaSemesters[course.code];
  return course.semesterByMajor?.[major] ?? null;
}

// ---------- seed steps ----------

async function seedCourses() {
  const docs = curriculum.map(({ semesterByMajor, ...c }) => c);
  for (const e of electives) {
    docs.push({
      ...e,
      creditHours: 4, lectureHours: 2, tutorialHours: 2, labHours: 0,
      courseType: 'elective', recommendedSemester: 9, offeringSeason: 'Any',
    });
  }
  const created = await Course.insertMany(docs);
  const byCode = new Map(created.map((c) => [c.code, c]));
  return byCode;
}

async function seedTerms() {
  const [previousWinter, previousSpring, current] = await Term.insertMany([
    {
      academicYear: '2025/2026', season: 'Winter',
      startDate: '2025-09-13', endDate: '2026-01-24', teachingStart: '2025-09-20', teachingEnd: '2026-01-01',
      advisingDeadline: '2025-10-31', swapDeadline: '2025-10-15',
    },
    {
      academicYear: '2025/2026', season: 'Spring',
      startDate: '2026-02-07', endDate: '2026-06-27', teachingStart: '2026-02-14', teachingEnd: '2026-05-28',
      advisingDeadline: '2026-03-15', swapDeadline: '2026-03-01',
    },
    {
      academicYear: '2026/2027', season: 'Winter', isCurrent: true,
      startDate: '2026-09-12', endDate: '2027-01-23', teachingStart: '2026-09-19', teachingEnd: '2026-12-31',
      registrationStart: '2026-08-30', registrationEnd: '2026-09-17',
      advisingStart: '2026-09-01', advisingDeadline: daysFromNow(30), swapDeadline: daysFromNow(30),
    },
  ]);
  return { previousWinter, previousSpring, current };
}

// Published offerings for every Winter course in the current term, with
// 2 lecture groups, 4 tutorial groups and 4 lab groups (when the course has
// tutorials/labs). A group with 4 hours meets twice a week (2 hours = 1 slot).
async function seedOfferings(term, coursesByCode) {
  const rooms = {
    lecture: ['H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'H7', 'H8', 'H9', 'H10', 'H12', 'H13', 'H14', 'H15'],
    tutorial: ['C7.201', 'C7.203', 'C7.205', 'C6.204', 'C6.206', 'C5.110', 'C5.112', 'C3.201', 'C3.203', 'C2.101'],
    lab: ['C7.02', 'C7.04', 'C6.03', 'C6.05', 'C3.101', 'C3.102', 'C3.104', 'C4.01'],
  };
  // A room can only host one slot per day + time (Req 25 room-clash rule), so
  // each slot takes the first room of its type that is still free at that time.
  const booked = new Map(); // "Sunday 08:15" -> Set of rooms
  const freeRoom = (type, day, startTime) => {
    const key = `${day} ${startTime}`;
    if (!booked.has(key)) booked.set(key, new Set());
    const taken = booked.get(key);
    let room = rooms[type].find((r) => !taken.has(r));
    for (let n = 1; !room; n += 1) {
      const extra = `${type === 'lecture' ? 'H' : 'C1.'}${100 + n}`;
      if (!taken.has(extra)) room = extra;
    }
    taken.add(room);
    return room;
  };
  const plans = [
    { type: 'lecture', hoursField: 'lectureHours', groups: 2, capacity: 150 },
    { type: 'tutorial', hoursField: 'tutorialHours', groups: 4, capacity: 30 },
    { type: 'lab', hoursField: 'labHours', groups: 4, capacity: 25 },
  ];

  const offerings = [];
  let cursor = 0; // walks through day x time so offerings spread across the week
  for (const course of coursesByCode.values()) {
    if (!['Winter', 'Any'].includes(course.offeringSeason)) continue;
    const slots = [];
    for (const plan of plans) {
      const sessions = Math.max(0, Math.round(course[plan.hoursField] / 2));
      for (let g = 1; g <= plan.groups && sessions > 0; g += 1) {
        for (let s = 0; s < sessions; s += 1) {
          const day = DAYS[cursor % DAYS.length];
          const time = SLOT_TIMES[Math.floor(cursor / DAYS.length) % SLOT_TIMES.length];
          cursor += 1;
          slots.push({
            type: plan.type, groupNumber: g, day, startTime: time.startTime, endTime: time.endTime,
            room: freeRoom(plan.type, day, time.startTime), capacity: plan.capacity,
          });
        }
      }
    }
    offerings.push({
      course: course._id,
      term: term._id,
      instructors: [],
      eligibleGroups: course.majors.map((major) => ({ major, semester: course.recommendedSemester })).filter((g) => g.semester),
      isPublished: true,
      slots,
    });
  }
  return Offering.insertMany(offerings);
}

// Req 24: last year's Winter term had the same offerings, with instructors
// and students in every slot, so the Administrator has a previous term to
// duplicate. Instructors are spread so no one gives two lectures at once.
async function seedPreviousOfferings(term, currentOfferings) {
  const lecturers = [
    'Dr. Amr Desouky', 'Dr. Nada Sharaf', 'Dr. Mervat Abuelkheir', 'Dr. Wael Abouelsaadat',
    'Dr. Haythem Ismail', 'Dr. Rimon Elias', 'Dr. Seif Eldawlatly', 'Dr. Ayman Ezzat',
    'Dr. Mohamed Karam', 'Dr. Noha Gamal', 'Dr. Tarek Abdelhamid', 'Dr. Mennatallah Hassan',
    'Dr. Ahmed Abdelfattah', 'Dr. Yasmin Nour', 'Dr. Hesham Fouad', 'Dr. Dalia Mostafa',
  ];
  const lecturesOf = new Map(lecturers.map((name) => [name, []]));

  const docs = currentOfferings.map((off, i) => {
    const lectures = off.slots.filter((s) => s.type === 'lecture');
    const free = lecturers.find((name) =>
      lectures.every((l) => lecturesOf.get(name).every((other) => !slotsClash(l, other)))
    ) || lecturers[i % lecturers.length];
    lecturesOf.get(free).push(...lectures);

    return {
      course: off.course,
      term: term._id,
      instructors: [free],
      eligibleGroups: off.eligibleGroups,
      isPublished: true,
      slots: off.slots.map((s, j) => ({
        type: s.type, groupNumber: s.groupNumber, day: s.day, startTime: s.startTime, endTime: s.endTime,
        room: s.room, capacity: s.capacity,
        assignedCount: Math.max(0, s.capacity - 2 - (j % 5)), // last year's students
      })),
    };
  });
  return Offering.insertMany(docs);
}

// Two published standard groups for every major + semester that has normal
// students (Req 28-30), with the normal students split between them and their
// schedules already Processed, so swaps (Req 35-39) work straight after a seed.
// Both groups of a major + semester take exactly the same courses (Req 36);
// they differ only in which tutorial/lab (and lecture) group they attend.
async function seedGroups(term, offerings, normalDocs) {
  const GROUPS_PER_COHORT = 2;
  const cohorts = new Map(); // "CSEN 5" -> [students]
  normalDocs.forEach((s) => {
    const key = `${s.major} ${s.currentSemester}`;
    if (!cohorts.has(key)) cohorts.set(key, []);
    cohorts.get(key).push(s);
  });

  const templates = [];
  const schedules = [];
  for (const [key, students] of cohorts) {
    const [major, semesterText] = key.split(' ');
    const semester = Number(semesterText);
    const cohortOfferings = offerings.filter((o) => o.eligibleGroups.some((g) => g.major === major && g.semester === semester));
    if (cohortOfferings.length === 0) continue;

    for (let groupNumber = 1; groupNumber <= GROUPS_PER_COHORT; groupNumber += 1) {
      // For each course take one lecture, tutorial and lab group, starting from the
      // group number and moving on until nothing clashes with what was already picked.
      const picked = [];
      const entries = [];
      for (const offering of cohortOfferings) {
        for (const type of ['lecture', 'tutorial', 'lab']) {
          const groupNumbers = [...new Set(offering.slots.filter((s) => s.type === type).map((s) => s.groupNumber))].sort((a, b) => a - b);
          if (groupNumbers.length === 0) continue;
          const start = (groupNumber - 1) % groupNumbers.length;
          const order = [...groupNumbers.slice(start), ...groupNumbers.slice(0, start)];
          const choice = order.find((g) => {
            const sessions = offering.slots.filter((s) => s.type === type && s.groupNumber === g);
            return sessions.every((s) => !picked.some((p) => slotsClash(p, s)));
          });
          if (choice === undefined) throw new Error(`Seed: no clash-free ${type} for ${key} group ${groupNumber}`);
          offering.slots
            .filter((s) => s.type === type && s.groupNumber === choice)
            .forEach((s) => {
              picked.push(s);
              entries.push({ offering: offering._id, course: offering.course, slotId: s._id });
            });
        }
      }
      templates.push({ term: term._id, major, semester, groupNumber, entries, isPublished: true });
    }
  }
  const templateDocs = await ScheduleTemplate.insertMany(templates);

  // Split each cohort's students between its groups and count the seats they take
  const seats = new Map(); // "offeringId:slotId" -> students
  for (const [key, students] of cohorts) {
    const groups = templateDocs.filter((t) => `${t.major} ${t.semester}` === key);
    students.forEach((student, i) => {
      const template = groups[i % groups.length];
      if (!template) return;
      template.entries.forEach((e) => {
        const k = `${e.offering}:${e.slotId}`;
        seats.set(k, (seats.get(k) || 0) + 1);
      });
      schedules.push({
        student: student._id, term: term._id, kind: 'standard', template: template._id,
        entries: template.entries.map((e) => ({ offering: e.offering, course: e.course, slotId: e.slotId })),
        status: 'Processed', processedAt: new Date(),
      });
      student.workflowStatus = 'Schedule Assigned';
      student.workflowUpdatedAt = new Date();
    });
  }
  await Schedule.insertMany(schedules);
  await User.bulkWrite(normalDocs.filter((s) => s.workflowStatus === 'Schedule Assigned').map((s) => ({
    updateOne: { filter: { _id: s._id }, update: { workflowStatus: s.workflowStatus, workflowUpdatedAt: s.workflowUpdatedAt } },
  })));
  // assignedCount must match the students actually placed in each slot (Req 22)
  for (const offering of offerings) {
    let changed = false;
    offering.slots.forEach((s) => {
      const taken = seats.get(`${offering._id}:${s._id}`);
      if (taken) {
        s.assignedCount = taken;
        changed = true;
      }
    });
    if (changed) await offering.save();
  }
  return { templates: templateDocs.length, schedules: schedules.length };
}

async function seedUsers(passwordHash) {
  const now = new Date();
  const staffDocs = await User.insertMany(
    staff.map(({ key, ...s }) => ({ ...s, passwordHash }))
  );
  const advisorByKey = {};
  staff.forEach((s, i) => { if (s.key) advisorByKey[s.key] = staffDocs[i]; });

  const common = (s, studentType) => ({
    fullName: s.fullName,
    email: s.email ?? emailFor(s.fullName),
    passwordHash,
    role: 'student',
    isActive: s.isActive ?? true,
    studentId: s.studentId,
    studentType,
    faculty: 'MET',
    major: s.major,
    currentSemester: s.currentSemester,
    academicStanding: 'Good Standing', // recalculated from grades below
    workflowStatus: initialWorkflowStatus(studentType),
    workflowUpdatedAt: now,
  });

  const advisingDocs = await User.insertMany(
    advisingStudents.map((s) => {
      const advisor = s.advisor ? advisorByKey[s.advisor] : null;
      return {
        ...common(s, 'advising'),
        advisingReason: s.advisingReason,
        advisor: advisor?._id ?? null,
        advisorHistory: advisor ? [{ advisor: advisor._id, assignedAt: new Date('2026-09-01') }] : [],
      };
    })
  );
  const normalDocs = await User.insertMany(normalStudents.map((s) => common(s, 'normal')));

  return { staffDocs, advisingDocs, normalDocs };
}

// Transcript lines for every past semester, plus 'current' lines for this
// semester. Weak students fail more, so they show mandatory courses (Req 61)
// and end up on probation.
async function seedAcademicRecords(students, specs, coursesByCode, currentTerm) {
  const records = [];
  let makeupPattern = 0;
  for (let i = 0; i < students.length; i += 1) {
    const student = students[i];
    const spec = specs[i];
    const rand = rng(Number(student.studentId.replace('-', '')));
    const pool = spec.weak ? WEAK : STRONG;
    const failChance = spec.weak ? 0.08 : 0.03;

    let points = 0;
    let hoursForGpa = 0;
    let completedHours = 0;
    let failedAny = false;

    const pastCourses = [];
    for (const raw of curriculum) {
      const course = coursesByCode.get(raw.code);
      const sem = semesterOf(raw, student.major);
      if (!sem) continue;
      if (sem < student.currentSemester) pastCourses.push({ course, sem });
      else if (sem === student.currentSemester) {
        records.push({
          student: student._id, course: course._id, academicYear: currentTerm.academicYear,
          term: currentTerm.season, grade: null, status: 'current',
        });
      }
    }

    pastCourses.forEach(({ course, sem }, idx) => {
      // "Failed courses" students always have at least one failed course
      const forceFail = spec.advisingReason === 'Failed courses' && !failedAny && idx === pastCourses.length - 3;
      let grade;
      let status;
      const r = rand();
      if (forceFail || r < failChance) { grade = 'F'; status = 'failed'; failedAny = true; }
      else if (r < failChance + 0.015) { grade = 'FA'; status = 'unattended'; failedAny = true; }
      else { grade = pick(rand, pool); status = 'passed'; }

      const { academicYear, term } = termOfPastSemester(student.currentSemester - sem);
      records.push({ student: student._id, course: course._id, academicYear, term, grade, status });

      points += GRADE_POINTS[grade] * course.creditHours;
      hoursForGpa += course.creditHours;
      if (status === 'passed') completedHours += course.creditHours;
    });

    // Req 55: give some advising students Summer and makeup results, so the
    // transcript shows every term type. Only students with 2+ failed courses,
    // so each still keeps at least one mandatory course for Req 61.
    const studentFails = records.filter((r) => r.student === student._id && r.status === 'failed');
    if (student.studentType === 'advising' && studentFails.length >= 2) {
      const { course: courseId, academicYear } = studentFails[0];
      const course = [...coursesByCode.values()].find((c) => c._id.equals(courseId));
      const retakes = [
        [{ term: 'First Makeup', grade: 'C', status: 'passed' }],
        [{ term: 'First Makeup', grade: 'F', status: 'failed' }, { term: 'Second Makeup', grade: 'C-', status: 'passed' }],
        [{ term: 'Summer', grade: 'B-', status: 'passed' }],
        [{ term: 'First Makeup', grade: 'F', status: 'failed' }],
      ][makeupPattern % 4];
      makeupPattern += 1;
      for (const attempt of retakes) {
        records.push({ student: student._id, course: courseId, academicYear, ...attempt });
        points += GRADE_POINTS[attempt.grade] * course.creditHours;
        hoursForGpa += course.creditHours;
        if (attempt.status === 'passed') completedHours += course.creditHours;
      }
    }

    if (hoursForGpa > 0) {
      student.gpa = Math.round((points / hoursForGpa) * 100) / 100;
      student.completedHours = completedHours;
      // GUC scale (lower is better): probation is a GPA of 3.70 or above (requirements sheet, Req 59)
      student.academicStanding = student.gpa >= 3.7 ? 'Probation' : 'Good Standing';
      student.consecutiveProbationSemesters = student.academicStanding === 'Probation' ? (spec.weak ? 2 : 1) : 0;
      await student.save();
    }
  }
  await AcademicRecord.insertMany(records);
  return records.length;
}

async function seedWallets(advisingDocs) {
  const [omar, salma] = advisingDocs;
  const tx = [
    { student: omar._id, type: 'credit', amount: 1500, description: 'Refund: cancelled extra-hours request', balanceAfter: 1500, createdAt: new Date('2026-06-02') },
    { student: omar._id, type: 'debit', amount: 800, description: 'Payment: 2 extra credit hours', balanceAfter: 700, createdAt: new Date('2026-06-20') },
    { student: salma._id, type: 'credit', amount: 2000, description: 'Refund: cancelled extra-hours request', balanceAfter: 2000, createdAt: new Date('2026-02-25') },
  ];
  await WalletTransaction.insertMany(tx);
  omar.walletBalance = 700;
  salma.walletBalance = 2000;
  await Promise.all([omar.save(), salma.save()]);
}

async function seedPreferences(advisingDocs, term) {
  const youssef = advisingDocs[2];
  const nour = advisingDocs[3];
  await Preferences.insertMany([
    {
      student: youssef._id, term: term._id,
      items: [
        { kind: 'dayOff', day: 'Thursday', priority: 1 },
        { kind: 'avoidedTime', from: '15:45', to: '17:15', priority: 2 },
      ],
      note: 'I work part-time on Thursdays.',
    },
    {
      student: nour._id, term: term._id,
      items: [
        { kind: 'preferredDay', day: 'Sunday', priority: 1 },
        { kind: 'preferredTime', from: '10:00', to: '15:15', priority: 2 },
        { kind: 'avoidedDay', day: 'Saturday', priority: 3 },
      ],
    },
  ]);
}

async function seedNotifications(users) {
  const docs = [];
  for (const u of users) {
    docs.push({
      user: u._id, title: 'Welcome', type: 'general', isRead: true,
      message: 'Welcome to the University Schedule Management System.',
      createdAt: new Date('2026-09-01'),
    });
    if (u.studentType === 'advising') {
      docs.push({
        user: u._id, title: 'Advising season is open', type: 'schedule', link: '/profile',
        message: 'Submit your scheduling preferences before the advising deadline on 31 October 2026.',
        createdAt: new Date('2026-09-02'),
      });
    }
    if (u.role === 'coordinator') {
      docs.push({
        user: u._id, title: 'Advising students without an advisor', type: 'advising', link: '/advisors',
        message: '2 advising students have no advisor assigned yet.',
        createdAt: new Date('2026-09-03'),
      });
    }
    if (u.role === 'admin') {
      docs.push({
        user: u._id, title: 'Winter 2026/2027 offerings published', type: 'offering', link: '/offerings',
        message: '49 course offerings are published for Winter 2026/2027.',
        createdAt: new Date('2026-09-03'),
      });
    }
    if (u.role === 'advisor' && u.inAdvisingSystem) {
      docs.push({
        user: u._id, title: 'Advising season is open', type: 'schedule', link: '/advising',
        message: 'Advising schedules for Winter 2026/2027 are due by 31 October 2026.',
        createdAt: new Date('2026-09-02'),
      });
    }
  }
  await Notification.insertMany(docs);
  return docs.length;
}

// Req 43-46: three advising students already have an advising schedule that is
// 'Ready for Student Review' and have sent slot-change requests (as Req 40 does),
// so the Advisor / Coordinator request lists have data. Salma belongs to
// advisor A1 (Dina), Youssef and Nour to A2 (Sherif). The other advising
// students keep no schedule, so advising drafts (Req 62) can still be created.
async function seedSlotChangeRequests(term, offerings, advisingDocs) {
  const daysAgo = (n) => new Date(Date.now() - n * 24 * 60 * 60 * 1000);
  const plans = [
    {
      studentId: '53-11871', // Salma — advisor A1
      requests: [
        { course: 0, type: 'tutorial', status: 'Pending', days: 2, note: 'I work on Saturday mornings. Any Sunday tutorial group, please.' },
        { course: 1, type: 'lab', status: 'Rejected', days: 6, note: 'Group 3 lab if possible.', response: 'No other lab group fits your schedule without a clash.' },
      ],
    },
    {
      studentId: '55-20417', // Youssef — advisor A2
      requests: [
        { course: 0, type: 'lecture', status: 'Pending', days: 1, note: 'The other lecture group finishes earlier on my long day.' },
        { course: 1, type: 'tutorial', status: 'Approved', days: 8, note: 'Any later tutorial group.', response: 'Moved you to another tutorial group.' },
        { course: 2, type: 'lab', status: 'Withdrawn', days: 4, note: 'Lab clashes with my part-time job.' },
      ],
    },
    {
      studentId: '55-21903', // Nour — advisor A2
      requests: [
        { course: 0, type: 'tutorial', status: 'Pending', days: 3, note: 'Prefer a tutorial right after the lecture.' },
      ],
    },
  ];

  let count = 0;
  for (const plan of plans) {
    const student = advisingDocs.find((s) => s.studentId === plan.studentId);
    if (!student?.advisor) continue;

    // Courses offered to this student's major + semester, one group of each slot type, no clashes
    const theirs = offerings
      .filter((o) => o.isPublished && o.eligibleGroups.some((g) => g.major === student.major && g.semester === student.currentSemester))
      .slice(0, 3);
    const chosen = []; // slots in the schedule
    const courses = [];
    for (const off of theirs) {
      for (const type of ['lecture', 'tutorial', 'lab']) {
        const groups = [...new Set(off.slots.filter((s) => s.type === type).map((s) => s.groupNumber))];
        for (const g of groups) {
          const slots = off.slots.filter((s) => s.type === type && s.groupNumber === g);
          if (slots.every((s) => chosen.every((c) => !slotsClash(s, c.slot)))) {
            slots.forEach((slot) => chosen.push({ offering: off, slot }));
            break;
          }
        }
      }
      courses.push({ course: off.course, offering: off._id });
    }
    if (!chosen.length) continue;

    const schedule = await Schedule.create({
      student: student._id, term: term._id, kind: 'advising', status: 'Ready for Student Review',
      advisor: student.advisor, courses, readyForReviewAt: daysAgo(10),
      entries: chosen.map((c) => ({ offering: c.offering._id, course: c.offering.course, slotId: c.slot._id })),
    });

    const docs = [];
    for (const r of plan.requests) {
      const off = theirs[r.course] || theirs[0];
      const current = chosen.find((c) => c.offering === off && c.slot.type === r.type)
        || chosen.find((c) => c.offering === off) || chosen[0];
      const other = current.offering.slots.find((s) => s.type === current.slot.type && s.groupNumber !== current.slot.groupNumber);
      const doc = {
        student: student._id, advisor: student.advisor, schedule: schedule._id, term: term._id,
        course: current.offering.course, offering: current.offering._id,
        componentType: current.slot.type, currentSlotId: current.slot._id,
        preferenceNote: r.note, status: r.status, createdAt: daysAgo(r.days),
      };
      if (r.status === 'Approved' || r.status === 'Rejected') {
        Object.assign(doc, { responseNote: r.response, respondedBy: student.advisor, respondedAt: daysAgo(r.days - 1) });
      }
      if (r.status === 'Approved' && other) {
        doc.approvedSlotId = other._id;
        // the approved change is already in the schedule
        const entry = schedule.entries.find((e) => String(e.slotId) === String(current.slot._id));
        entry.slotId = other._id;
        current.slot = other;
      }
      if (r.status === 'Withdrawn') doc.withdrawnAt = daysAgo(r.days - 1);
      docs.push(doc);
    }
    await schedule.save();
    await SlotChangeRequest.insertMany(docs);
    count += docs.length;

    // seats taken by the schedule's slots
    for (const c of chosen) {
      await Offering.updateOne({ _id: c.offering._id, 'slots._id': c.slot._id }, { $inc: { 'slots.$.assignedCount': 1 } });
    }
    const pending = plan.requests.some((r) => r.status === 'Pending');
    await setWorkflowStatus(student, pending ? 'Change Request Pending' : 'Ready for Student Review');
  }
  return count;
}

// Req 98-102, 127 (Member 7): extra-hours financial records, so Financial records is not
// empty after a reseed. They all belong to PAST terms, so nothing about the current term
// changes: no extra hours are reserved this term, no workflow status moves, and Youssef and
// Nour stay free for the live extra-hours demo (Req 83-93).
//  - Karim  (Spring 2025/2026): a failed card attempt, then a paid one (can be refunded live, Req 102)
//  - Hassan (Spring 2025/2026): deferred to the next installment, still outstanding (can be cancelled live)
//  - Ahmed  (Winter 2025/2026): paid by card, then refunded to his wallet
async function seedExtraHoursRecords(terms, advisingDocs, coordinator) {
  const byId = (id) => advisingDocs.find((s) => s.studentId === id);
  const at = (day, time = '10:00') => new Date(`${day}T${time}:00+02:00`);

  // a course the student really took in that term, so the record matches the transcript
  async function courseTakenIn(student, term, hours) {
    const records = await AcademicRecord.find({
      student: student._id, academicYear: term.academicYear, term: term.season,
    }).populate('course', 'code creditHours');
    const fit = records.map((r) => r.course).filter((c) => c && c.creditHours >= hours);
    if (fit.length === 0) throw new Error(`Seed: ${student.studentId} has no ${term.season} ${term.academicYear} course for an extra-hours record`);
    return fit[0];
  }

  const specs = [
    { studentId: '54-18652', term: terms.previousSpring, hours: 3, requestedOn: '2026-02-16', decidedOn: '2026-02-18' }, // Karim
    { studentId: '54-19033', term: terms.previousSpring, hours: 2, requestedOn: '2026-02-17', decidedOn: '2026-02-19' }, // Hassan
    { studentId: '53-12560', term: terms.previousWinter, hours: 2, requestedOn: '2025-09-24', decidedOn: '2025-09-25' }, // Ahmed
  ];
  const requests = {};
  for (const spec of specs) {
    const student = byId(spec.studentId);
    const course = await courseTakenIn(student, spec.term, spec.hours);
    const price = EXTRA_HOUR_PRICE.NEW;
    const base = allowedHours(student).allowed;
    requests[spec.studentId] = await ExtraHoursRequest.create({
      student: student._id, advisor: student.advisor, term: spec.term._id, reason: 'Over allowance',
      courses: [{ course: course._id, creditHours: spec.hours, isRepeat: false, pricePerHour: price, subtotal: spec.hours * price }],
      requestedHours: spec.hours, totalCost: spec.hours * price,
      eligibility: { allowedHours: base, currentHours: base, isProbation: false, graduatingWithinYear: false, graduationBasis: 'remaining hours' },
      decision: 'Approved', responseNote: 'Approved: the student is in good standing.',
      decidedBy: coordinator._id, decidedAt: at(spec.decidedOn),
      history: [
        { status: 'Pending', note: 'Requested by the Advisor', by: student.advisor, at: at(spec.requestedOn) },
        { status: 'Approved', note: 'Approved: the student is in good standing.', by: coordinator._id, at: at(spec.decidedOn) },
      ],
      createdAt: at(spec.requestedOn),
    });
  }

  const karim = byId('54-18652');
  const hassan = byId('54-19033');
  const ahmed = byId('53-12560');
  const kReq = requests['54-18652'];
  const hReq = requests['54-19033'];
  const aReq = requests['53-12560'];
  const refundNote = 'The course fitted in the standard allowance after the timetable change, so the extra hours were not needed.';

  const payments = await Payment.insertMany([
    { // Karim: the first card attempt failed (Req 93: the retry is a new record)...
      student: karim._id, request: kReq._id, amount: kReq.totalCost, settlementOption: SETTLEMENT_OPTIONS.PAY_NOW,
      method: 'gateway', status: 'Failed', transactionReference: 'SBX-7C1D0E93A2',
      failedAt: at('2026-02-21', '11:05'), createdAt: at('2026-02-21', '11:04'),
    },
    { // ...and the retry was paid
      student: karim._id, request: kReq._id, amount: kReq.totalCost, settlementOption: SETTLEMENT_OPTIONS.PAY_NOW,
      method: 'gateway', status: 'Paid', transactionReference: 'SBX-4F2A91C07D',
      paidAt: at('2026-02-21', '11:20'), createdAt: at('2026-02-21', '11:19'),
    },
    { // Hassan: added to the next installment, not collected yet
      student: hassan._id, request: hReq._id, amount: hReq.totalCost, settlementOption: SETTLEMENT_OPTIONS.DEFER,
      method: null, status: 'Outstanding', deferredChargeReference: 'DEF-2A6C9E41B0',
      installment: 'Winter 2026/2027 — installment 1', createdAt: at('2026-02-24', '16:10'),
    },
    { // Ahmed: paid by card, later refunded to his wallet (Req 102)
      student: ahmed._id, request: aReq._id, amount: aReq.totalCost, settlementOption: SETTLEMENT_OPTIONS.PAY_NOW,
      method: 'gateway', status: 'Refunded', transactionReference: 'SBX-B83E5D2F16',
      paidAt: at('2025-09-26', '09:40'), refundedAt: at('2025-10-08', '13:30'),
      reversedBy: coordinator._id, reversalNote: refundNote, createdAt: at('2025-09-26', '09:39'),
    },
  ]);

  // the requests as they stand after those payments
  kReq.settlementOption = SETTLEMENT_OPTIONS.PAY_NOW;
  kReq.settlementStatus = 'Paid';
  kReq.hoursApplied = true;
  kReq.history.push(
    { status: 'Failed', note: 'Gateway SBX-7C1D0E93A2', by: karim._id, at: at('2026-02-21', '11:05') },
    { status: 'Paid', note: 'Gateway SBX-4F2A91C07D', by: karim._id, at: at('2026-02-21', '11:20') },
  );
  hReq.settlementOption = SETTLEMENT_OPTIONS.DEFER;
  hReq.settlementStatus = 'Deferred to Next Installment';
  hReq.hoursApplied = true;
  hReq.history.push({
    status: 'Deferred to Next Installment', note: 'Winter 2026/2027 — installment 1 (DEF-2A6C9E41B0)',
    by: hassan._id, at: at('2026-02-24', '16:10'),
  });
  aReq.settlementOption = SETTLEMENT_OPTIONS.PAY_NOW;
  aReq.settlementStatus = 'Refunded';
  aReq.hoursApplied = false;
  aReq.history.push(
    { status: 'Paid', note: 'Gateway SBX-B83E5D2F16', by: ahmed._id, at: at('2025-09-26', '09:40') },
    { status: 'Refunded', note: `Refunded to the wallet: ${refundNote}`, by: coordinator._id, at: at('2025-10-08', '13:30') },
  );
  await Promise.all([kReq.save(), hReq.save(), aReq.save()]);

  // Ahmed's refund went to his wallet
  ahmed.walletBalance = (ahmed.walletBalance ?? 0) + aReq.totalCost;
  await ahmed.save();
  await WalletTransaction.create({
    student: ahmed._id, type: 'credit', amount: aReq.totalCost,
    description: 'Refund of extra-hours payment SBX-B83E5D2F16',
    relatedModel: 'Payment', relatedId: payments[3]._id, balanceAfter: ahmed.walletBalance,
    createdAt: at('2025-10-08', '13:30'),
  });
  await Notification.create({
    user: ahmed._id, title: 'Extra-hours payment refunded', type: NOTIFICATION_TYPES.PAYMENT, link: '/my-extra-hours', isRead: true,
    message: `${aReq.totalCost.toLocaleString()} EGP was refunded to your wallet and the ${aReq.requestedHours} extra hours were removed. Note: ${refundNote}`,
    createdAt: at('2025-10-08', '13:30'),
  });
  return payments.length;
}

// Req 110-114 (Member 7): one graduation plan waiting for the Coordinator and one already
// accepted, so the review list and the student's plan page have data after a reseed.
//  - Ahmed (advisor Mohamed Ezzat): Accepted, so he sees it on My graduation plan (Req 114)
//  - Hassan (advisor Heba Samy):    Submitted, for the Coordinator to accept or reject live
// The plans are built from each student's real remaining courses and checked with the same
// rules as the app (buildPlan in graduationController.js), so they are always valid.
async function seedGraduationPlans(currentTerm, advisingDocs, coordinator) {
  const daysAgo = (n, hour = 10) => {
    const d = new Date(Date.now() - n * 24 * 60 * 60 * 1000);
    d.setHours(hour, 0, 0, 0);
    return d;
  };

  // the 3 terms after the current one (Winter 2026/2027 -> Spring, Summer, next Winter)
  const upcoming = [];
  let index = TERM_SEASONS.indexOf(currentTerm.season);
  let [start, end] = currentTerm.academicYear.split('/').map(Number);
  for (let i = 0; i < 3; i += 1) {
    index += 1;
    if (index === TERM_SEASONS.length) { index = 0; start += 1; end += 1; }
    upcoming.push({ season: TERM_SEASONS[index], academicYear: `${start}/${end}` });
  }

  // place each remaining course in the earliest term that offers it, after its prerequisites
  async function planFor(student) {
    const records = await AcademicRecord.find({ student: student._id }).populate('course', 'code');
    const done = new Set(records.filter((r) => ['passed', 'current'].includes(r.status)).map((r) => r.course.code));
    const curriculum = await Course.find({ majors: student.major, courseType: { $ne: 'elective' } })
      .sort({ recommendedSemester: 1, code: 1 });
    let left = curriculum.filter((c) => !done.has(c.code));
    const limit = allowedHours(student).allowed;
    const terms = upcoming.map((t) => {
      let hours = 0;
      const picked = left.filter((c) => {
        const ok = ['Any', t.season].includes(c.offeringSeason)
          && c.prerequisites.every((p) => done.has(p))
          && hours + c.creditHours <= limit;
        if (ok) hours += c.creditHours;
        return ok;
      });
      picked.forEach((c) => done.add(c.code));
      left = left.filter((c) => !picked.includes(c));
      return { ...t, courses: picked.map((c) => c._id) };
    });
    const { issues, terms: checked } = await buildPlan(student, terms, { complete: true });
    if (issues.length > 0) throw new Error(`Seed: the graduation plan for ${student.studentId} is not valid: ${issues.join('; ')}`);
    return checked;
  }

  const ahmed = advisingDocs.find((s) => s.studentId === '53-12560');
  const hassan = advisingDocs.find((s) => s.studentId === '54-19033');
  const acceptNote = 'Every remaining course fits within one year and the prerequisites are in order.';

  await GraduationPlan.insertMany([
    {
      student: ahmed._id, advisor: ahmed.advisor, status: 'Accepted', terms: await planFor(ahmed),
      submittedAt: daysAgo(6), responseNote: acceptNote, decidedBy: coordinator._id, decidedAt: daysAgo(4),
      decisionHistory: [{ decision: 'Accepted', note: acceptNote, by: coordinator._id, at: daysAgo(4) }],
      createdAt: daysAgo(7),
    },
    {
      student: hassan._id, advisor: hassan.advisor, status: 'Submitted', terms: await planFor(hassan),
      submittedAt: daysAgo(2), createdAt: daysAgo(3),
    },
  ]);

  // the notifications the app would have sent (Req 107, 113, 114)
  const coordinators = await User.find({ role: 'coordinator', isActive: true }).select('_id');
  await Notification.insertMany([
    ...coordinators.map((c) => ({
      user: c._id, title: 'Graduation plan submitted', type: NOTIFICATION_TYPES.GRADUATION, link: '/graduation',
      message: `A graduation plan for ${hassan.fullName} is waiting for your decision.`, createdAt: daysAgo(2),
    })),
    {
      user: ahmed.advisor, title: 'Graduation plan accepted', type: NOTIFICATION_TYPES.GRADUATION, link: '/graduation', isRead: true,
      message: `The graduation plan for ${ahmed.fullName} was accepted. Note: ${acceptNote}`, createdAt: daysAgo(4),
    },
    {
      user: ahmed._id, title: 'Your graduation plan is ready', type: NOTIFICATION_TYPES.GRADUATION, link: '/my-graduation-plan',
      message: 'The coordinator accepted the graduation plan your advisor made for your remaining courses.', createdAt: daysAgo(4),
    },
  ]);
  return 2;
}

// ---------- main ----------

async function main() {
  if (process.env.NODE_ENV === 'production') throw new Error('Refusing to seed a production database');
  if (!process.env.MONGO_URI) throw new Error('MONGO_URI is missing: copy .env.example to .env first');

  await mongoose.connect(process.env.MONGO_URI);
  console.log(`Seeding database "${mongoose.connection.name}"...`);

  for (const Model of ALL_MODELS) {
    await Model.deleteMany({});
    await Model.syncIndexes();
  }

  const passwordHash = await bcrypt.hash(SEED_PASSWORD, 10);
  const coursesByCode = await seedCourses();
  const terms = await seedTerms();
  const offerings = await seedOfferings(terms.current, coursesByCode);
  const previousOfferings = await seedPreviousOfferings(terms.previousWinter, offerings);
  const { staffDocs, advisingDocs, normalDocs } = await seedUsers(passwordHash);
  const allStudents = [...advisingDocs, ...normalDocs];
  const recordCount = await seedAcademicRecords(
    allStudents, [...advisingStudents, ...normalStudents], coursesByCode, terms.current
  );
  const groups = await seedGroups(terms.current, offerings, normalDocs);
  await seedWallets(advisingDocs);
  await seedPreferences(advisingDocs, terms.current);
  const slotChangeCount = await seedSlotChangeRequests(terms.current, offerings, advisingDocs);
  const notificationCount = await seedNotifications([...staffDocs, ...allStudents]);
  const coordinator = staffDocs.find((u) => u.role === 'coordinator');
  const paymentCount = await seedExtraHoursRecords(terms, advisingDocs, coordinator);
  const planCount = await seedGraduationPlans(terms.current, advisingDocs, coordinator);

  console.log(`
Done.
  Courses:         ${coursesByCode.size} (incl. ${electives.length} electives)
  Terms:           3 (current: Winter 2026/2027)
  Offerings:       ${offerings.length} published in the current term
                   ${previousOfferings.length} in Winter 2025/2026 (to duplicate, Req 24)
  Groups:          ${groups.templates} published, ${groups.schedules} normal students assigned
  Deadlines:       advising and swaps close on ${terms.current.swapDeadline.toISOString().slice(0, 10)}
  Staff:           ${staffDocs.length}
  Students:        ${advisingDocs.length} advising + ${normalDocs.length} normal
  Academic records:${recordCount}
  Slot changes:    ${slotChangeCount} requests from 3 advising students (Req 43-46)
  Notifications:   ${notificationCount}
  Payments:        ${paymentCount} extra-hours records from last year (paid, outstanding, refunded, failed)
  Graduation plans:${planCount} (Ahmed accepted, Hassan submitted)

Log in with any of these (password for all: ${SEED_PASSWORD})`);
  console.table([
    ...staffDocs.map((u) => ({ role: u.role, email: u.email, note: u.role === 'advisor' && !u.inAdvisingSystem ? 'not in advising system' : '' })),
    ...allStudents.map((u) => ({
      role: `${u.studentType} student`, email: u.email,
      note: [u.studentId, `${u.major} sem ${u.currentSemester}`, u.academicStanding, u.isActive ? '' : 'INACTIVE'].filter(Boolean).join(', '),
    })),
  ]);
}

main()
  .catch((err) => {
    console.error('Seed failed:', err.message);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());
