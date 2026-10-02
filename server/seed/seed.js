// seed.js — wipes the database and fills it with the evaluation data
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
import { DAYS, SLOT_TIMES } from '../utils/constants.js';
import { initialWorkflowStatus } from '../utils/workflow.js';
import { staff, advisingStudents, normalStudents, electives, humaSemesters } from './data/people.js';

export const SEED_PASSWORD = 'Password123!';

const curriculum = JSON.parse(readFileSync(new URL('./data/curriculum.json', import.meta.url), 'utf8'));

const ALL_MODELS = [
  User, Term, Course, Offering, ScheduleTemplate, Schedule,
  AcademicRecord, Preferences, WalletTransaction, Notification, ActivityLog,
];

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

const GRADE_POINTS = {
  'A+': 0.7, A: 1.0, 'A-': 1.3, 'B+': 1.7, B: 2.0, 'B-': 2.3,
  'C+': 2.7, C: 3.0, 'C-': 3.3, 'D+': 3.7, D: 4.0, F: 5.0, FA: 5.0,
};
const STRONG = ['A+', 'A', 'A-', 'B+', 'B+', 'B', 'B', 'B-', 'C+', 'C'];
const WEAK = ['B', 'B-', 'C+', 'C', 'C', 'C-', 'C-', 'D+', 'D+', 'D', 'D'];

const emailFor = (fullName) => {
  const [first, , last] = fullName.toLowerCase().split(' ');
  return `${first}.${last}@student.guc.edu.eg`;
};

function termOfPastSemester(k) {
  const startYear = 2026 - Math.ceil(k / 2);
  return { academicYear: `${startYear}/${startYear + 1}`, term: k % 2 === 1 ? 'Spring' : 'Winter' };
}

function semesterOf(course, major) {
  if (course.courseType === 'huma' && humaSemesters[course.code]) return humaSemesters[course.code];
  return course.semesterByMajor?.[major] ?? null;
}

async function seedCourses() {
  const docs = curriculum.map(({ semesterByMajor, ...c }) => ({
    code: c.code,
    name: c.name,
    creditHours: c.creditHours,
    type: c.courseType === 'huma' ? 'General' : (c.courseType === 'elective' ? 'Elective' : 'Core'),
    major: c.majors?.[0] || 'General',
    semester: c.recommendedSemester?.toString() || '1',
    prerequisites: [],
  }));
  for (const e of electives) {
    docs.push({
      code: e.code,
      name: e.name,
      creditHours: 4,
      type: 'Elective',
      major: e.majors?.[0] || 'General',
      semester: '9',
      prerequisites: [],
    });
  }
  const created = await Course.insertMany(docs);
  const byCode = new Map(created.map((c) => [c.code, c]));

  const updatePromises = [];
  const allRawCourses = [...curriculum, ...electives];
  for (const raw of allRawCourses) {
    const courseDoc = byCode.get(raw.code);
    if (courseDoc && raw.prerequisites && raw.prerequisites.length > 0) {
      const prereqIds = raw.prerequisites
        .map(code => byCode.get(code)?._id)
        .filter(id => id !== undefined);
      updatePromises.push(Course.findByIdAndUpdate(courseDoc._id, { prerequisites: prereqIds }));
    }
  }
  await Promise.all(updatePromises);
  return byCode;
}

async function seedTerms() {
  const [previousWinter, previousSpring, current] = await Term.insertMany([
    {
      name: 'Winter 2025',
      academicYear: '2025/2026', season: 'Winter',
      startDate: '2025-09-13', endDate: '2026-01-24', teachingStart: '2025-09-20', teachingEnd: '2026-01-01',
      advisingDeadline: '2025-10-31', swapDeadline: '2025-10-15',
    },
    {
      name: 'Spring 2026',
      academicYear: '2025/2026', season: 'Spring',
      startDate: '2026-02-07', endDate: '2026-06-27', teachingStart: '2026-02-14', teachingEnd: '2026-05-28',
      advisingDeadline: '2026-03-15', swapDeadline: '2026-03-01',
    },
    {
      name: 'Winter 2026',
      academicYear: '2026/2027', season: 'Winter', isCurrent: true,
      startDate: '2026-09-12', endDate: '2027-01-23', teachingStart: '2026-09-19', teachingEnd: '2026-12-31',
      registrationStart: '2026-08-30', registrationEnd: '2026-09-17',
      advisingStart: '2026-09-01', advisingDeadline: '2026-10-31', swapDeadline: '2026-10-15',
    },
  ]);
  return { previousWinter, previousSpring, current };
}

async function seedOfferings(term, coursesByCode) {
  const rooms = { lecture: ['H1', 'H2', 'H3', 'H12', 'H13', 'H14'], tutorial: ['C7.201', 'C7.203', 'C6.204', 'C5.110'], lab: ['C7.02', 'C6.03', 'C3.101', 'C3.102'] };
  const plans = [
    { type: 'lecture', hoursField: 'lectureHours', groups: 2, capacity: 150 },
    { type: 'tutorial', hoursField: 'tutorialHours', groups: 4, capacity: 30 },
    { type: 'lab', hoursField: 'labHours', groups: 4, capacity: 25 },
  ];

  const offerings = [];
  let cursor = 0;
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
            room: rooms[plan.type][(g + s) % rooms[plan.type].length], capacity: plan.capacity,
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

async function seedUsers(passwordHash) {
  const now = new Date();
  const staffDocs = await User.insertMany(
    staff.map(({ key, ...s }) => ({ ...s, passwordHash }))
  );
  const advisorByKey = {};
  staff.forEach((s, i) => { if (s.key) advisorByKey[s.key] = staffDocs[i]; });

  const common = (s, studentType) => ({
    fullName: s.fullName,
    email: emailFor(s.fullName),
    passwordHash,
    role: 'student',
    isActive: s.isActive ?? true,
    studentId: s.studentId,
    studentType,
    faculty: 'MET',
    major: s.major,
    currentSemester: s.currentSemester,
    academicStanding: 'Good Standing',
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

async function seedAcademicRecords(students, specs, coursesByCode, currentTerm) {
  const records = [];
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
      if (sem < student.currentSemester) {
        pastCourses.push({ course, sem });
      } else if (sem === student.currentSemester) {
        records.push({
          student: student._id,
          course: course._id,
          academicYear: currentTerm.academicYear,
          term: currentTerm.season,
          grade: null,
          status: 'current',
        });
      }
    }

    pastCourses.forEach(({ course, sem }, idx) => {
      const forceFail = spec.advisingReason === 'Failed courses' && !failedAny && idx === pastCourses.length - 3;
      let grade;
      let status;
      const r = rand();
      if (forceFail || r < failChance) {
        grade = 'F';
        status = 'failed';
        failedAny = true;
      } else if (r < failChance + 0.015) {
        grade = 'FA';
        status = 'unattended';
        failedAny = true;
      } else {
        grade = pick(rand, pool);
        status = 'passed';
      }

      const { academicYear, term } = termOfPastSemester(student.currentSemester - sem);
      records.push({
        student: student._id,
        course: course._id,
        academicYear: academicYear,
        term: term,
        grade: grade,
        status: status
      });

      points += GRADE_POINTS[grade] * course.creditHours;
      hoursForGpa += course.creditHours;
      if (status === 'passed') completedHours += course.creditHours;
    });

    if (hoursForGpa > 0) {
      student.gpa = Math.round((points / hoursForGpa) * 100) / 100;
      student.completedHours = completedHours;
      student.academicStanding = student.gpa > 3.3 ? 'Probation' : 'Good Standing';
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
    { student: omar._id, type: 'debit', amount: 800, description: 'Payment: 2 extra credit hours', balanceAfter: 700, createdAt: '2026-06-20' },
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

async function main() {
  console.log('>>> DEBUG: MAIN START');
  try {
    if (process.env.NODE_ENV === 'production') throw new Error('Refusing to seed a production database');
    if (!process.env.MONGO_URI) throw new Error('MONGO_URI is missing: copy .env.example to .env first');

    console.log('Attempting to connect to MongoDB...');
    await mongoose.connect(process.env.MONGO_URI);
    console.log(`Connected! Seeding database "${mongoose.connection.name}"...`);

    console.log('Step 1: Wiping old data...');
    for (const Model of ALL_MODELS) {
      await Model.deleteMany({});
      await Model.syncIndexes();
    }

    const passwordHash = await bcrypt.hash(SEED_PASSWORD, 10);

    console.log('Step 2: Seeding courses...');
    const coursesByCode = await seedCourses();

    console.log('Step 3: Seeding terms...');
    const terms = await seedTerms();

    console.log('Step 4: Seeding offerings...');
    const offerings = await seedOfferings(terms.current, coursesByCode);

    console.log('Step 5: Seeding users...');
    const { staffDocs, advisingDocs, normalDocs } = await seedUsers(passwordHash);
    const allStudents = [...advisingDocs, ...normalDocs];

    console.log('Step 6: Seeding academic records...');
    const recordCount = await seedAcademicRecords(
      allStudents, [...advisingStudents, ...normalStudents], coursesByCode, terms.current
    );

    console.log('Step 7: Seeding wallets...');
    await seedWallets(advisingDocs);

    console.log('Step 8: Seeding preferences...');
    await seedPreferences(advisingDocs, terms.current);

    console.log('Step 9: Seeding notifications...');
    const notificationCount = await seedNotifications([...staffDocs, ...allStudents]);

    console.log(`
Done.
  Courses:         ${coursesByCode.size} (incl. ${electives.length} electives)
  Terms:           3 (current: Winter 2026/2027)
  Offerings:       ${offerings.length} published in the current term
  Staff:           ${staffDocs.length}
  Students:        ${advisingDocs.length} advising + ${normalDocs.length} normal
  Academic records:${recordCount}
  Notifications:   ${notificationCount}

Log in with any of these (password for all: ${SEED_PASSWORD})`);
    console.table([
      ...staffDocs.map((u) => ({ role: u.role, email: u.email, note: u.role === 'advisor' && !u.inAdvisingSystem ? 'not in advising system' : '' })),
      ...allStudents.map((u) => ({
        role: `${u.studentType} student`, email: u.email,
        note: [u.studentId, `${u.major} sem ${u.currentSemester}`, u.academicStanding, u.isActive ? '' : 'INACTIVE'].filter(Boolean).join(', '),
      })),
    ]);
  } catch (err) {
    console.error('CRITICAL SEED ERROR:', err.message);
    console.error('Full Error Stack:', err.stack);
  } finally {
    await mongoose.disconnect();
    console.log('Disconnected from MongoDB.');
  }
}

main();
