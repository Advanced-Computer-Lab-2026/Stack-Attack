// probationWarning.js — Req 118: warning email after two semesters on probation
// Owner: Member 1 — Scrum & Integration
//
// An Advising Student who has been on probation for two consecutive semesters
// (User.consecutiveProbationSemesters >= 2) gets ONE warning email. The time it
// was sent is saved in User.probationWarningSentAt, so running this again never
// sends a second email. If the student later leaves probation, the field is
// cleared so a future two-semester streak warns them again.
//
// It runs automatically when the server starts and then once a day
// (see utils/jobs.js), and an Administrator or Coordinator can run it on demand:
//   POST /api/notifications/probation-warnings

import User from '../models/User.js';
import sendEmail from './sendEmail.js';
import notify from './notify.js';
import { ROLES, STUDENT_TYPES, NOTIFICATION_TYPES } from './constants.js';

export const PROBATION_SEMESTERS_FOR_WARNING = 2;

function emailText(student) {
  return [
    `Dear ${student.fullName},`,
    '',
    `Our records show that you have now been on academic probation for ${student.consecutiveProbationSemesters} ` +
      `consecutive semesters (current GPA: ${student.gpa ?? 'not available'}).`,
    '',
    'Please meet your academic advisor as soon as possible to agree on a study plan for the coming term. ' +
      'Remaining on probation can affect the number of credit hours you are allowed to register.',
    '',
    'GUC Schedule Management System',
  ].join('\n');
}

export async function sendProbationWarnings() {
  // Students who left probation: clear the old flag so a new streak warns again
  await User.updateMany(
    { role: ROLES.STUDENT, probationWarningSentAt: { $ne: null }, academicStanding: { $ne: 'Probation' } },
    { $set: { probationWarningSentAt: null } }
  );

  const students = await User.find({
    role: ROLES.STUDENT,
    studentType: STUDENT_TYPES.ADVISING,
    isActive: { $ne: false },
    academicStanding: 'Probation',
    consecutiveProbationSemesters: { $gte: PROBATION_SEMESTERS_FOR_WARNING },
    probationWarningSentAt: null,
  });

  const warned = [];
  for (const student of students) {
    try {
      await sendEmail({
        to: student.email,
        subject: 'Academic probation warning',
        text: emailText(student),
      });
      student.probationWarningSentAt = new Date();
      await student.save();
      await notify(student._id, {
        title: 'Academic probation warning',
        message: `You have been on probation for ${student.consecutiveProbationSemesters} consecutive semesters. A warning email was sent to ${student.email}.`,
        type: NOTIFICATION_TYPES.GENERAL,
        link: '/academic-history',
      });
      warned.push({ _id: student._id, studentId: student.studentId, fullName: student.fullName, email: student.email });
    } catch (err) {
      // One failed email must not stop the others; it will be retried next run
      console.error(`Probation warning to ${student.email} failed:`, err.message);
    }
  }
  return warned;
}
