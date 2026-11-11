// creditHours.js — a student's credit-hour allowance and bachelor-project eligibility
// Owner: Member 3 — Extra hours & payments
//
// Req 59: advisors, coordinators and admins see these on an advising student's page.
// Req 73 and 83 use allowedHours() for the hours a schedule may hold and for
// the extra-hours rules, so every page gives the same numbers.
//
// Rules from the requirements sheet:
//  - Standard allowance: 34 hours for semesters 3-4, 30 for 5-6, 28 for 7, 24 from 8 on.
//  - Probation: 25% fewer hours, rounded up, and never an increase.
//  - Bachelor project: every course from semesters 1-6 and every English course
//    (including RPW) completed. A student with only one or two failed courses
//    from semesters 1-6 is still eligible if all English courses are complete.

import Course from '../models/Course.js';
import AcademicRecord from '../models/AcademicRecord.js';
import GraduationPlan from '../models/GraduationPlan.js';
import {
  TERM_SEASONS,
  standardAllowance,
  PROBATION_HOUR_REDUCTION,
  ENGLISH_COURSE_CODES,
  BACHELOR_REQUIRED_UP_TO_SEMESTER,
  BACHELOR_MAX_FAILED_COURSES,
  SEMESTER_BY_MAJOR_OVERRIDES,
} from './constants.js';

// The course's semester in this student's major (most courses have the same one in both)
const semesterFor = (course, major) => SEMESTER_BY_MAJOR_OVERRIDES[course.code]?.[major] ?? course.recommendedSemester;

export const isProbation = (student) => Boolean(student.academicStanding?.toLowerCase().includes('probation'));

// { standard, allowed, probation }. `allowed` already has the probation cut applied.
// `semester` defaults to the student's current one (a later one is used for next term's capacity).
export function allowedHours(student, semester = student.currentSemester) {
  const standard = standardAllowance(semester);
  const probation = isProbation(student);
  const allowed = probation ? Math.min(standard, Math.ceil(standard * (1 - PROBATION_HOUR_REDUCTION))) : standard;
  return { standard, allowed, probation };
}

// The current term and the two after it: what "within one year" covers.
// Winter 2026/2027 -> Winter 2026/2027, Spring 2026/2027, Summer 2026/2027.
function termsWithinYear(term) {
  const list = [{ season: term.season, academicYear: term.academicYear }];
  let index = TERM_SEASONS.indexOf(term.season);
  let [start, end] = term.academicYear.split('/').map(Number);
  for (let i = 0; i < 2; i += 1) {
    index += 1;
    if (index === TERM_SEASONS.length) {
      index = 0; // after Summer a new academic year starts with Winter
      start += 1;
      end += 1;
    }
    list.push({ season: TERM_SEASONS[index], academicYear: `${start}/${end}` });
  }
  return list;
}

// Req 83: whether the student graduates within one year, decided from their real record:
//  1. A submitted or accepted graduation plan (Req 103-107) places every remaining course in a
//     term, so it decides: within a year if its last planned term is in the window above.
//  2. Without one, an estimate: the remaining curriculum hours (non-elective courses not passed
//     and not being taken, counted like the graduation planner does) fit in this term's
//     allowance plus the next term's.
// Returns { value, basis, detail } so the Advisor and Coordinator can see why.
export async function graduatingWithinYear(student, term) {
  const window = termsWithinYear(term);
  const inWindow = (t) => window.some((w) => w.season === t.season && w.academicYear === t.academicYear);

  const plan = await GraduationPlan.findOne({ student: student._id, status: { $in: ['Submitted', 'Accepted'] } })
    .sort({ updatedAt: -1 })
    .select('status terms');
  const planned = plan?.terms.filter((t) => t.courses?.length > 0) ?? [];
  if (planned.length > 0) {
    const order = (t) => Number(t.academicYear.slice(0, 4)) * 3 + TERM_SEASONS.indexOf(t.season);
    const last = planned.reduce((a, b) => (order(b) > order(a) ? b : a));
    const value = inWindow(last);
    return {
      value,
      basis: 'graduation plan',
      detail: `${plan.status} graduation plan ends in ${last.season} ${last.academicYear}`,
    };
  }

  const records = await AcademicRecord.find({ student: student._id }).select('course status');
  const done = new Set(records.filter((r) => r.status === 'passed' || r.status === 'current').map((r) => String(r.course)));
  const curriculum = await Course.find({ majors: student.major, courseType: { $ne: 'elective' } }).select('creditHours');
  const remainingHours = curriculum.filter((c) => !done.has(String(c._id))).reduce((t, c) => t + c.creditHours, 0);
  const capacity = allowedHours(student).allowed + allowedHours(student, student.currentSemester + 1).allowed;
  return {
    value: remainingHours <= capacity,
    basis: 'remaining hours',
    detail: `${remainingHours} curriculum hours left; this term and the next allow ${capacity}`,
  };
}

const courseInfo = (c) => ({ code: c.code, name: c.name, recommendedSemester: c.recommendedSemester ?? null });

// Req 59: whether the student may take the bachelor project, and why.
// Returns { eligible, reason, englishComplete, missingEnglish, failedCourses, notTakenCourses }
// where the course lists are the semester 1-6 courses (or English courses) still not passed.
export async function bachelorEligibility(student) {
  const [records, earlyCourses, englishCourses] = await Promise.all([
    AcademicRecord.find({ student: student._id }).populate('course', 'code'),
    Course.find({
      majors: student.major,
      courseType: 'core',
      recommendedSemester: { $gte: 1, $lte: BACHELOR_REQUIRED_UP_TO_SEMESTER },
    })
      .select('code name recommendedSemester')
      .sort({ recommendedSemester: 1, code: 1 }),
    Course.find({ code: { $in: ENGLISH_COURSE_CODES } }).select('code name recommendedSemester'),
  ]);

  // A course counts once it has a passed attempt; an earlier failed attempt no longer matters
  const passed = new Set();
  const attemptedAndFailed = new Set();
  for (const r of records) {
    if (!r.course) continue;
    if (r.status === 'passed') passed.add(r.course.code);
    else if (r.status === 'failed' || r.status === 'unattended') attemptedAndFailed.add(r.course.code);
  }

  const missingEnglish = englishCourses.filter((c) => !passed.has(c.code)).map(courseInfo);
  const notPassed = earlyCourses.filter(
    (c) => !passed.has(c.code) && semesterFor(c, student.major) <= BACHELOR_REQUIRED_UP_TO_SEMESTER
  );
  const failedCourses = notPassed.filter((c) => attemptedAndFailed.has(c.code)).map(courseInfo);
  const notTakenCourses = notPassed.filter((c) => !attemptedAndFailed.has(c.code)).map(courseInfo);
  const englishComplete = missingEnglish.length === 0;

  let eligible = false;
  let reason;
  if (!englishComplete) {
    reason = `English courses not completed: ${missingEnglish.map((c) => c.code).join(', ')}`;
  } else if (notTakenCourses.length > 0) {
    reason = `Semester 1-${BACHELOR_REQUIRED_UP_TO_SEMESTER} courses not completed yet: ${notTakenCourses
      .map((c) => c.code)
      .join(', ')}`;
  } else if (failedCourses.length > BACHELOR_MAX_FAILED_COURSES) {
    reason = `${failedCourses.length} failed courses from semesters 1-${BACHELOR_REQUIRED_UP_TO_SEMESTER} (at most ${BACHELOR_MAX_FAILED_COURSES} allowed)`;
  } else if (failedCourses.length > 0) {
    eligible = true;
    reason = `Eligible with ${failedCourses.length} failed course${failedCourses.length > 1 ? 's' : ''} from semesters 1-${BACHELOR_REQUIRED_UP_TO_SEMESTER}, since all English courses are complete`;
  } else {
    eligible = true;
    reason = `All semester 1-${BACHELOR_REQUIRED_UP_TO_SEMESTER} and English courses are complete`;
  }

  return { eligible, reason, englishComplete, missingEnglish, failedCourses, notTakenCourses };
}
