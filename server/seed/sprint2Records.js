// sprint2Records.js — Sprint 2 records the seed adds, so every list has data
// before anyone clicks anything (called from seed.js after the slot-change requests)
// Owner: Member 1 — Scrum & Integration (shared)
//
// What it adds, and for which requirements:
//  - Extra-hours requests in every state (Req 84-87, 95): pending, rejected, paid, deferred
//  - Their financial records (Req 97-102, 127): a failed and a paid gateway payment,
//    and an outstanding deferred charge, so a refund and a cancel can both be shown
//  - Graduation plans: an accepted one for Hassan (Req 110-114) and an unfinished draft
//    for Omar (Req 104-106). Each is checked with the app's own rules (buildPlan).
//  - A pending exit-exam request (Req 109, 115)
//  - Mandatory-course removal requests: one pending, one approved, one rejected (Req 65-69)
//  - Schedule activity history from last term (Req 123-126): processed and reopened
//
// Left free on purpose for the live test: Karim (54-18652), Mariam (56-30118) and
// Ahmed Wael (53-12560) have no extra-hours request, graduation plan or exit exam,
// so Req 83, 103-108 can be done from scratch. Karim has one course of his semester taken
// off his 'current' list, so the Advisor has a course to ask extra hours for (Req 83; see
// freeOneRequestableCourse). Ahmed Wael already has some. Each of them has exactly one remaining
// failed course, so an exit exam can be requested for them (Req 108). Of all the
// advising students, only Ahmed Wael and Hassan can have a COMPLETE graduation plan:
// the others have more courses left than fit in the next three terms.

import crypto from 'node:crypto';
import AcademicRecord from '../models/AcademicRecord.js';
import Course from '../models/Course.js';
import ExtraHoursRequest from '../models/ExtraHoursRequest.js';
import Payment from '../models/Payment.js';
import GraduationPlan from '../models/GraduationPlan.js';
import ExitExamRequest from '../models/ExitExamRequest.js';
import ActivityLog from '../models/ActivityLog.js';
import Schedule from '../models/Schedule.js';
import Offering from '../models/Offering.js';
import { pickSlots } from './placeSlots.js';
import { buildPlan } from '../controllers/graduationController.js';
import { requestableCourses } from '../controllers/extraHoursController.js';
import { mandatoryCandidates } from '../controllers/advisingController.js';
import MandatoryRemovalRequest from '../models/MandatoryRemovalRequest.js';
import Notification from '../models/Notification.js';
import {
  ACTIVITY_ACTIONS,
  EXTRA_HOUR_PRICE,
  NOTIFICATION_TYPES,
  PROBATION_HOUR_REDUCTION,
  SETTLEMENT_OPTIONS,
  TERM_SEASONS,
  standardAllowance,
} from '../utils/constants.js';

// Same shape as the app's references: WAL-/SBX-/DEF- and 10 hex characters
const reference = (prefix) => `${prefix}-${crypto.randomBytes(5).toString('hex').toUpperCase()}`;
const daysAgo = (n, hour = 10) => {
  const d = new Date(Date.now() - n * 24 * 60 * 60 * 1000);
  d.setHours(hour, 0, 0, 0);
  return d;
};
const byStudentId = (docs, id) => docs.find((s) => s.studentId === id);
const byEmail = (docs, email) => docs.find((u) => u.email === email);

// One requested course, priced the way the app prices it (Req 83, 88)
function priced(course, isRepeat = false) {
  const pricePerHour = isRepeat ? EXTRA_HOUR_PRICE.REPEATED : EXTRA_HOUR_PRICE.NEW;
  return { course: course._id, creditHours: course.creditHours, isRepeat, pricePerHour, subtotal: course.creditHours * pricePerHour };
}

// ---------- extra-hours requests and their financial records ----------

// Req 83: the Advisor can only ask for a course the student is allowed to take as extra
// hours, and a course the student is currently taking never counts. The seed lists every
// course of the student's semester as 'current', which would leave nothing to ask for.
// So this takes ONE of those courses off the 'current' list: the first one the app's own
// rules (requestableCourses) then accept. Courses in `keep` (the advising draft) stay.
// A student who already has a course to ask for is left as he is.
async function freeOneRequestableCourse(student, term, keep = []) {
  const keepIds = new Set(keep.map(String));
  const draftLike = () => ({ courses: [...keepIds].map((id) => ({ course: id })) });
  if ((await requestableCourses(student, term, draftLike())).some((c) => !c.isRepeat)) return null; // already has one
  const records = await AcademicRecord.find({ student: student._id, status: 'current' });
  for (const r of records) {
    if (keepIds.has(String(r.course))) continue;
    await AcademicRecord.deleteOne({ _id: r._id });
    const options = await requestableCourses(student, term, draftLike());
    if (options.some((c) => String(c.courseId) === String(r.course))) return r.course;
    await AcademicRecord.create(r.toObject()); // the rules would not accept it anyway: put it back
  }
  return null;
}

// Req 92: a deferral activates the approved courses at once, so the course goes into the
// student's advising schedule as an extra course, with its sessions (no clashes, seats taken).
async function addExtraCourseToSchedule(student, request, term) {
  const schedule = await Schedule.findOne({ student: student._id, term: term._id, kind: 'advising' });
  if (!schedule) return;
  const taken = [];
  for (const e of schedule.entries) {
    const off = await Offering.findById(e.offering);
    const slot = off?.slots.id(e.slotId);
    if (slot) taken.push(slot);
  }
  for (const item of request.courses) {
    const offering = await Offering.findOne({ term: term._id, course: item.course, isPublished: true });
    const course = await Course.findById(item.course);
    const slots = offering && pickSlots(offering, course, taken);
    if (!slots) {
      console.warn(`  (${course?.code ?? 'an extra course'} could not be placed in ${student.fullName}'s schedule)`);
      continue;
    }
    schedule.courses.push({ course: course._id, offering: offering._id, isMandatory: false, isExtra: true });
    for (const slot of slots) {
      schedule.entries.push({ offering: offering._id, course: course._id, slotId: slot._id });
      taken.push(slot);
      await Offering.updateOne({ _id: offering._id, 'slots._id': slot._id }, { $inc: { 'slots.$.assignedCount': 1 } });
    }
  }
  await schedule.save();
}

async function seedExtraHours({ term, advisingDocs, staffDocs, coursesByCode }) {
  const coordinator = staffDocs.find((u) => u.role === 'coordinator');
  const [elective1, elective2] = [...coursesByCode.values()].filter((c) => c.courseType === 'elective');

  const request = (student, advisor, courses, extra) => {
    const requestedHours = courses.reduce((sum, c) => sum + c.creditHours, 0);
    return {
      student: student._id,
      advisor: advisor._id,
      term: term._id,
      reason: 'Over allowance',
      courses,
      requestedHours,
      totalCost: courses.reduce((sum, c) => sum + c.subtotal, 0),
      eligibility: {
        allowedHours: standardAllowance(student.currentSemester),
        currentHours: standardAllowance(student.currentSemester),
        isProbation: student.academicStanding === 'Probation',
        graduatingWithinYear: student.currentSemester >= 9,
        graduationBasis: 'Remaining credit hours',
      },
      ...extra,
    };
  };
  const requested = (advisor, at) => ({ status: 'Pending', note: 'Requested by the Advisor', by: advisor._id, at });

  const hassan = byStudentId(advisingDocs, '54-19033'); // advisor Heba
  const youssef = byStudentId(advisingDocs, '55-20417'); // advisor Sherif
  const nour = byStudentId(advisingDocs, '55-21903'); // advisor Sherif
  const omar = byStudentId(advisingDocs, '52-10234'); // advisor Dina, on probation
  const heba = byEmail(staffDocs, 'heba.samy@guc.edu.eg');
  const sherif = byEmail(staffDocs, 'sherif.nagy@guc.edu.eg');
  const dina = byEmail(staffDocs, 'dina.fathy@guc.edu.eg');

  // 1. Hassan: approved, the first gateway payment failed, the retry was paid (refundable, Req 102)
  const failedRef = reference('SBX');
  const paidRef = reference('SBX');
  const hassanCourses = [priced(elective1)];
  const hassanReq = request(hassan, heba, hassanCourses, {
    decision: 'Approved',
    responseNote: 'Approved: graduating this year and within the maximum load.',
    decidedBy: coordinator._id,
    decidedAt: daysAgo(9),
    settlementOption: SETTLEMENT_OPTIONS.PAY_NOW,
    settlementStatus: 'Paid',
    hoursApplied: true,
    history: [
      requested(heba, daysAgo(11)),
      { status: 'Approved', note: 'Approved: graduating this year and within the maximum load.', by: coordinator._id, at: daysAgo(9) },
      { status: 'Awaiting Payment Choice', note: '', by: null, at: daysAgo(9) },
      { status: 'Failed', note: `Gateway ${failedRef} failed`, by: hassan._id, at: daysAgo(8, 12) },
      { status: 'Paid', note: `Gateway ${paidRef}`, by: hassan._id, at: daysAgo(8, 13) },
    ],
  });

  // 2. Youssef: approved and added to the next installment (cancellable, Req 102)
  const youssefCourses = [priced(elective2)];
  const youssefReq = request(youssef, sherif, youssefCourses, {
    decision: 'Approved',
    responseNote: 'Approved for this term only.',
    decidedBy: coordinator._id,
    decidedAt: daysAgo(6),
    settlementOption: SETTLEMENT_OPTIONS.DEFER,
    settlementStatus: 'Deferred to Next Installment',
    hoursApplied: true,
  });
  const installment = (() => {
    const [start, end] = term.academicYear.split('/').map(Number);
    return term.season === 'Winter' ? `Spring ${start}/${end} — installment 1` : `Winter ${start + 1}/${end + 1} — installment 1`;
  })();
  const deferredRef = reference('DEF');
  youssefReq.history = [
    requested(sherif, daysAgo(7)),
    { status: 'Approved', note: 'Approved for this term only.', by: coordinator._id, at: daysAgo(6) },
    { status: 'Awaiting Payment Choice', note: '', by: null, at: daysAgo(6) },
    { status: 'Deferred to Next Installment', note: `${installment} (${deferredRef})`, by: youssef._id, at: daysAgo(5) },
  ];

  // 3. Nour: waiting for the Coordinator (Req 87). She is not graduating within a year, so she
  //    may get at most 3 hours above her standard allowance (Req 83): 3 of the course's hours.
  //    The course must be one the app lets her request (her major, prerequisites passed, not above
  //    her semester), otherwise the Coordinator cannot approve it. So ask the app's own rules.
  //    One of her current courses that is not in her advising draft is freed first (see above).
  const nourSchedule = await Schedule.findOne({ student: nour._id, term: term._id, kind: 'advising' });
  if (nourSchedule) await freeOneRequestableCourse(nour, term, nourSchedule.courses.map((c) => c.course));
  const nourOptions = nourSchedule ? (await requestableCourses(nour, term, nourSchedule)).filter((c) => !c.isRepeat) : [];
  const nourPick = nourOptions.find((c) => c.creditHours >= 3) || nourOptions[0];
  const nourCourseDoc = (nourPick && coursesByCode.get(nourPick.code)) || elective1;
  const nourCourse = { ...priced(nourCourseDoc), creditHours: Math.min(3, nourCourseDoc.creditHours) };
  nourCourse.subtotal = nourCourse.creditHours * nourCourse.pricePerHour;
  const nourReq = request(nour, sherif, [nourCourse], { history: [requested(sherif, daysAgo(2))] });

  // 4. Omar: rejected, on probation (Req 86 filter by decision)
  const omarReq = request(omar, dina, [priced(elective2, true)], {
    decision: 'Rejected',
    responseNote: 'Rejected: students on academic probation cannot take extra credit hours.',
    decidedBy: coordinator._id,
    decidedAt: daysAgo(3),
    history: [
      requested(dina, daysAgo(4)),
      { status: 'Rejected', note: 'Rejected: students on academic probation cannot take extra credit hours.', by: coordinator._id, at: daysAgo(3) },
    ],
  });

  const [hassanDoc, youssefDoc] = await ExtraHoursRequest.insertMany([hassanReq, youssefReq, nourReq, omarReq]);

  // 5. Karim and Ahmed Wael are left free for the live demo of Req 83 (the Advisor creates the
  //    advising draft, then asks for extra hours). Make sure each has a course he can be asked for.
  for (const id of ['54-18652', '53-12560']) {
    const student = byStudentId(advisingDocs, id);
    if (student) await freeOneRequestableCourse(student, term);
  }
  await addExtraCourseToSchedule(youssef, youssefDoc, term);
  // createdAt = submission date (Req 84): set it to when the Advisor asked
  await Promise.all([
    [hassanDoc, 11], [youssefDoc, 7],
  ].map(([doc, days]) => ExtraHoursRequest.collection.updateOne({ _id: doc._id }, { $set: { createdAt: daysAgo(days) } })));
  const others = await ExtraHoursRequest.find({ student: { $in: [nour._id, omar._id] } });
  await Promise.all(others.map((doc) =>
    ExtraHoursRequest.collection.updateOne({ _id: doc._id }, { $set: { createdAt: doc.history[0].at } })));

  const payments = await Payment.insertMany([
    {
      student: hassan._id, request: hassanDoc._id, amount: hassanDoc.totalCost,
      settlementOption: SETTLEMENT_OPTIONS.PAY_NOW, method: 'gateway', status: 'Failed',
      transactionReference: failedRef, failedAt: daysAgo(8, 12),
    },
    {
      student: hassan._id, request: hassanDoc._id, amount: hassanDoc.totalCost,
      settlementOption: SETTLEMENT_OPTIONS.PAY_NOW, method: 'gateway', status: 'Paid',
      transactionReference: paidRef, paidAt: daysAgo(8, 13),
    },
    {
      student: youssef._id, request: youssefDoc._id, amount: youssefDoc.totalCost,
      settlementOption: SETTLEMENT_OPTIONS.DEFER, method: null, status: 'Outstanding',
      deferredChargeReference: deferredRef, installment,
    },
  ]);
  const paymentDates = [daysAgo(8, 12), daysAgo(8, 13), daysAgo(5)];
  await Promise.all(payments.map((p, i) => Payment.collection.updateOne({ _id: p._id }, { $set: { createdAt: paymentDates[i] } })));

  return { requests: 4, payments: payments.length };
}

// ---------- graduation plans ----------

// The next three terms after the current one (same order as the app: Winter -> Spring -> Summer)
function nextTerms(term, count = 3) {
  const list = [];
  let i = TERM_SEASONS.indexOf(term.season);
  let [start, end] = term.academicYear.split('/').map(Number);
  for (let n = 0; n < count; n += 1) {
    i += 1;
    if (i === TERM_SEASONS.length) {
      i = 0;
      start += 1;
      end += 1;
    }
    list.push({ season: TERM_SEASONS[i], academicYear: `${start}/${end}` });
  }
  return list;
}

// Places every remaining course in the earliest term that offers it, once its
// prerequisites are done, within the term's hour limit. buildPlan checks the result.
async function draftPlan(student, term, { complete = true } = {}) {
  const records = await AcademicRecord.find({ student: student._id }).select('course status');
  const doneIds = new Set(records.filter((r) => ['passed', 'current'].includes(r.status)).map((r) => String(r.course)));
  const curriculum = await Course.find({ majors: student.major, courseType: { $ne: 'elective' } }).sort({ recommendedSemester: 1, code: 1 });
  const done = new Set(curriculum.filter((c) => doneIds.has(String(c._id))).map((c) => c.code));
  const extraDone = await Course.find({ _id: { $in: [...doneIds] } }).select('code');
  extraDone.forEach((c) => done.add(c.code));
  let left = curriculum.filter((c) => !doneIds.has(String(c._id)));

  let semester = student.currentSemester;
  const terms = [];
  for (const t of nextTerms(term)) {
    if (t.season !== 'Summer') semester += 1;
    const standard = standardAllowance(Math.min(semester, 10));
    // same limit as the app: 25% fewer hours on probation
    const limit = student.academicStanding === 'Probation' ? Math.min(standard, Math.ceil(standard * (1 - PROBATION_HOUR_REDUCTION))) : standard;
    const placed = [];
    let hours = 0;
    for (const c of left) {
      const offered = ['Any', t.season].includes(c.offeringSeason);
      const ready = c.prerequisites.every((p) => done.has(p));
      if (offered && ready && hours + c.creditHours <= limit) {
        placed.push(c);
        hours += c.creditHours;
      }
    }
    placed.forEach((c) => done.add(c.code)); // counts as done only for later terms
    left = left.filter((c) => !placed.includes(c));
    terms.push({ ...t, courses: placed.map((c) => c._id) });
  }
  const { issues, terms: checked } = await buildPlan(student, terms, { complete });
  return issues.length ? { issues } : { terms: checked };
}

async function seedGraduationPlans({ term, advisingDocs, staffDocs }) {
  const coordinator = staffDocs.find((u) => u.role === 'coordinator');
  // Only Hassan (54-19033) and Ahmed Wael (53-12560) have few enough courses left to place
  // them all in the next three terms, so only they can have a complete plan. Ahmed is left
  // free for the live test (Req 103-107, 113): his advisor Mohamed Ezzat makes the plan.
  const wanted = [
    // [student ID, advisor email, status]
    ['54-19033', 'heba.samy@guc.edu.eg', 'Accepted'], // the student can view it (Req 114)
    ['52-10234', 'dina.fathy@guc.edu.eg', 'Draft'], // Dina can update or delete it (Req 104-105)
  ];
  let created = 0;
  for (const [studentId, advisorEmail, status] of wanted) {
    const student = byStudentId(advisingDocs, studentId);
    const advisor = byEmail(staffDocs, advisorEmail);
    // a draft is unfinished, so only its structure is checked (the same as Req 106)
    const plan = await draftPlan(student, term, { complete: status !== 'Draft' });
    if (plan.issues) {
      console.warn(`  (no graduation plan for ${student.fullName}: ${plan.issues[0]})`);
      continue;
    }
    const decided = status === 'Accepted'
      ? {
          submittedAt: daysAgo(12),
          responseNote: 'Accepted: every remaining course is placed and each term is within the limit.',
          decidedBy: coordinator._id,
          decidedAt: daysAgo(10),
          decisionHistory: [{ decision: 'Accepted', note: 'Accepted: every remaining course is placed and each term is within the limit.', by: coordinator._id, at: daysAgo(10) }],
        }
      : {};
    await GraduationPlan.create({ student: student._id, advisor: advisor._id, status, terms: plan.terms, ...decided });
    created += 1;
  }
  return created;
}

// ---------- exit exam ----------

// Nour has exactly one remaining failed course (DE 404): a pending request for the Coordinator
async function seedExitExam({ advisingDocs, staffDocs, coursesByCode }) {
  const nour = byStudentId(advisingDocs, '55-21903');
  const sherif = byEmail(staffDocs, 'sherif.nagy@guc.edu.eg');
  const course = coursesByCode.get('DE 404');
  if (!nour || !sherif || !course) return 0;
  await ExitExamRequest.create({
    student: nour._id,
    advisor: sherif._id,
    course: course._id,
    reason: 'DE 404 is her only remaining failed course and it clashes with the courses she must take before graduating.',
  });
  return 1;
}

// ---------- schedule activity history (last term) ----------

async function seedActivity({ terms, advisingDocs, staffDocs }) {
  const spring = terms.previousSpring;
  const springName = `${spring.season} ${spring.academicYear}`;
  const entry = (actorEmail, action, studentId, at, reason = '', scheduleVersion = 1) => {
    const actor = byEmail(staffDocs, actorEmail);
    const student = byStudentId(advisingDocs, studentId);
    return {
      actor: actor._id, actorName: actor.fullName, actorEmail: actor.email, actorRole: actor.role,
      action, student: student._id, studentCode: student.studentId, studentName: student.fullName,
      term: spring._id, reason, scheduleVersion,
      details: `${springName} schedule ${action === ACTIVITY_ACTIONS.SCHEDULE_REOPENED ? 'reopened' : 'processed'}`,
      createdAt: at, updatedAt: at,
    };
  };
  const P = ACTIVITY_ACTIONS.SCHEDULE_PROCESSED;
  const R = ACTIVITY_ACTIONS.SCHEDULE_REOPENED;
  const docs = [
    entry('dina.fathy@guc.edu.eg', P, '52-10234', new Date('2026-02-24T10:15:00')),
    entry('heba.samy@guc.edu.eg', P, '54-19033', new Date('2026-02-25T11:40:00')),
    entry('mohamed.ezzat@guc.edu.eg', P, '53-12560', new Date('2026-02-26T09:05:00')),
    entry('rania.mahmoud@guc.edu.eg', R, '53-12560', new Date('2026-03-02T13:20:00'), 'A late grade change was recorded after processing, so the schedule had to be updated.'),
    entry('mohamed.ezzat@guc.edu.eg', P, '53-12560', new Date('2026-03-03T10:00:00'), '', 2), // processed again: v2
    entry('yasmine.adel@guc.edu.eg', P, '54-18652', new Date('2026-03-04T12:30:00')),
  ];
  await ActivityLog.collection.insertMany(docs); // keep the dates above (create() would set them to now)
  return docs.length;
}

// ---------- mandatory-course removal requests (Req 64-69) ----------

// One request in each state, so the Coordinator's list, search, filters and decision have
// data: Omar's is waiting (Pending), Salma's was approved and Youssef's rejected. Each course
// is one the app itself lists as mandatory for the student (mandatoryCandidates, Req 61).
async function seedRemovalRequests({ term, advisingDocs, staffDocs }) {
  const coordinator = staffDocs.find((u) => u.role === 'coordinator');
  const dina = byEmail(staffDocs, 'dina.fathy@guc.edu.eg');
  const sherif = byEmail(staffDocs, 'sherif.nagy@guc.edu.eg');
  const specs = [
    {
      studentId: '52-10234', advisor: dina, status: 'Pending', days: 1, // Omar
      reasonType: 'First makeup eligible',
      reason: 'He missed the final exam with a medical excuse and can still sit the first makeup, so this course should not be mandatory this term.',
    },
    {
      studentId: '53-11871', advisor: dina, status: 'Approved', days: 6, notInDraft: true, // Salma
      reasonType: 'First makeup eligible',
      reason: 'She is registered for the first makeup exam of this course next month.',
      responseNote: 'Approved: the first makeup was confirmed with the exams office.',
    },
    {
      studentId: '55-20417', advisor: sherif, status: 'Rejected', days: 4, // Youssef
      reasonType: 'Restricted CS/Math/Physics pair',
      reason: 'Taking this course with the other CS course in his schedule makes a restricted pair.',
      responseNote: 'Rejected: the two courses are not a restricted pair, so the course stays mandatory.',
    },
  ];

  let count = 0;
  for (const s of specs) {
    const student = byStudentId(advisingDocs, s.studentId);
    if (!student || !s.advisor) continue;
    let candidates = await mandatoryCandidates(student, term);
    if (s.notInDraft) {
      const draft = await Schedule.findOne({ student: student._id, term: term._id, kind: 'advising' });
      const inDraft = new Set((draft?.courses ?? []).map((c) => String(c.course)));
      candidates = candidates.filter((c) => !inDraft.has(String(c.courseId)));
    }
    const course = candidates[0];
    if (!course) continue;
    const submitted = daysAgo(s.days);
    const decided = s.status !== 'Pending';
    const doc = await MandatoryRemovalRequest.create({
      student: student._id, term: term._id, course: course.courseId, advisor: s.advisor._id,
      reasonType: s.reasonType, reason: s.reason, status: s.status,
      responseNote: s.responseNote ?? '',
      decidedBy: decided ? coordinator._id : null,
      decidedAt: decided ? daysAgo(s.days - 1) : null,
    });
    // createdAt = submission date (Req 67)
    await MandatoryRemovalRequest.collection.updateOne({ _id: doc._id }, { $set: { createdAt: submitted } });
    // Req 120: the waiting request is in the Coordinators' notifications, like a live one
    if (!decided) {
      await Notification.create({
        user: coordinator._id, type: NOTIFICATION_TYPES.REMOVAL, link: `/mandatory-removals/${doc._id}`,
        title: 'Mandatory-course removal request',
        message: `${s.advisor.fullName} asked to remove ${course.code} from the mandatory courses of ${student.fullName} (${student.studentId}): ${s.reasonType}.`,
        createdAt: submitted,
      });
    }
    count += 1;
  }
  return count;
}

export default async function seedSprint2Records({ terms, advisingDocs, staffDocs, coursesByCode }) {
  const extra = await seedExtraHours({ term: terms.current, advisingDocs, staffDocs, coursesByCode });
  const plans = await seedGraduationPlans({ term: terms.current, advisingDocs, staffDocs });
  const exitExams = await seedExitExam({ advisingDocs, staffDocs, coursesByCode });
  const activity = await seedActivity({ terms, advisingDocs, staffDocs });
  const removals = await seedRemovalRequests({ term: terms.current, advisingDocs, staffDocs });
  return { ...extra, plans, exitExams, activity, removals };
}
