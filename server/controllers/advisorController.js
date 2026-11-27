import User, { ROLES } from '../models/User.js';
import { STUDENT_TYPES } from '../utils/constants.js';
import sendEmail from '../utils/sendEmail.js';
import notify from '../utils/notify.js';
import { NOTIFICATION_TYPES } from '../utils/constants.js';

// Req 11: Add an advisor to the advising system using GUC email
export const addAdvisor = async (req, res) => {
  const email =
    typeof req.body?.email === 'string'
      ? req.body.email.trim().toLowerCase()
      : '';

  if (!email) {
    return res.status(400).json({
      message: 'Advisor email is required',
    });
  }

  const advisor = await User.findOne({
    email,
    role: ROLES.ADVISOR,
  });

  if (!advisor) {
    return res.status(404).json({
      message: 'Advisor not found',
    });
  }

  if (advisor.inAdvisingSystem) {
    return res.status(400).json({
      message: 'Advisor is already in the advising system',
    });
  }

  advisor.inAdvisingSystem = true;
  await advisor.save();

  await sendEmail({
    to: advisor.email,
    subject: 'Added to Advising System',
    text: `Hello ${advisor.fullName}, you have been added to the advising system.`,
  });

  res.status(200).json({
    message: 'Advisor added to the advising system successfully',
    advisor: {
      _id: advisor._id,
      fullName: advisor.fullName,
      email: advisor.email,
      inAdvisingSystem: advisor.inAdvisingSystem,
    },
  });
};

// Req 11: "when a valid email is entered, the advisor's full name is displayed".
// GET /api/advisors/lookup?email=...   (Coordinator) -> { advisor: { fullName, email, inAdvisingSystem } }
// Only looks the advisor up, so the Coordinator sees who it is before clicking Add. Changes nothing.
export const lookupAdvisor = async (req, res) => {
  const email = typeof req.query?.email === 'string' ? req.query.email.trim().toLowerCase() : '';
  if (!email) {
    return res.status(400).json({ message: 'Advisor email is required' });
  }

  const advisor = await User.findOne({ email, role: ROLES.ADVISOR }).select('fullName email inAdvisingSystem');
  if (!advisor) {
    return res.status(404).json({ message: 'No advisor account has this email' });
  }

  res.status(200).json({
    advisor: { fullName: advisor.fullName, email: advisor.email, inAdvisingSystem: advisor.inAdvisingSystem },
  });
};

// Req 12: Remove an advisor from the advising system using GUC email
export const removeAdvisor = async (req, res) => {
  const email = decodeURIComponent(req.params.email)
    .trim()
    .toLowerCase();

  const advisor = await User.findOne({
    email,
    role: ROLES.ADVISOR,
  });

  if (!advisor) {
    return res.status(404).json({
      message: 'Advisor not found',
    });
  }

  if (!advisor.inAdvisingSystem) {
    return res.status(400).json({
      message: 'Advisor is not in the advising system',
    });
  }

  // Do not delete the advisor: keeping the user preserves their previous activity.
  advisor.inAdvisingSystem = false;
  await advisor.save();

  await sendEmail({
    to: advisor.email,
    subject: 'Removed from Advising System',
    text: `Hello ${advisor.fullName}, you have been removed from the advising system.`,
  });

  res.status(200).json({
    message: 'Advisor removed from the advising system successfully',
    advisor: {
      _id: advisor._id,
      fullName: advisor.fullName,
      email: advisor.email,
      inAdvisingSystem: advisor.inAdvisingSystem,
    },
  });
};

// Req 14: Assign or reassign an advisor to an advising student
export const assignAdvisor = async (req, res) => {
  const { studentId, advisorId } = req.body;

  if (!studentId || !advisorId) {
    return res.status(400).json({
      message: 'studentId and advisorId are required',
    });
  }

  const student = await User.findOne({
    studentId,
    role: ROLES.STUDENT,
    studentType: STUDENT_TYPES.ADVISING,
  });

  if (!student) {
    return res.status(404).json({
      message: 'Advising student not found',
    });
  }

  const advisor = await User.findOne({
    _id: advisorId,
    role: ROLES.ADVISOR,
  });

  if (!advisor) {
    return res.status(404).json({
      message: 'Advisor not found',
    });
  }

  if (!advisor.inAdvisingSystem) {
    return res.status(400).json({
      message: 'Advisor is not currently in the advising system',
    });
  }

  if (student.advisor?.toString() === advisor._id.toString()) {
    return res.status(400).json({
      message: 'This advisor is already assigned to the student',
    });
  }

  const now = new Date();

  // If this is a reassignment, close the previous history entry
  if (student.advisor) {
    const currentHistory = student.advisorHistory.find(
      (entry) =>
        entry.advisor.toString() === student.advisor.toString() &&
        entry.unassignedAt === null
    );

    if (currentHistory) {
      currentHistory.unassignedAt = now;
    }
  }

  student.advisor = advisor._id;

  student.advisorHistory.push({
    advisor: advisor._id,
    assignedAt: now,
    unassignedAt: null,
  });

  await student.save();

  // Req 119: the advisor gets an in-app notification about the new student
  await notify(advisor._id, {
    title: 'New advising student',
    message: `${student.fullName} (${student.studentId}) has been assigned to you.`,
    type: NOTIFICATION_TYPES.ADVISING,
    link: `/advising/students/${student._id}`,
  });

  await student.populate('advisor', 'fullName email');

  res.status(200).json({
    message: 'Advisor assigned successfully',
    student: {
      _id: student._id,
      studentId: student.studentId,
      fullName: student.fullName,
      advisor: student.advisor,
      advisorHistory: student.advisorHistory,
    },
  });
};

// Req 15: Advising student views their assigned advisor
export const getMyAdvisor = async (req, res) => {
  if (
    req.user.role !== ROLES.STUDENT ||
    req.user.studentType !== STUDENT_TYPES.ADVISING
  ) {
    return res.status(403).json({
      message: 'Only advising students can view their assigned advisor',
    });
  }

  const student = await User.findById(req.user._id).populate(
    'advisor',
    'fullName email'
  );

  if (!student.advisor) {
    return res.status(404).json({
      message: 'No advisor is currently assigned',
    });
  }

  res.status(200).json({
    advisor: student.advisor,
  });
};