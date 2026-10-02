// advisorController.js — logic for /api/advisors
// Owner: Member 3 — Student & Advisor Admin
import User, { ROLES } from '../models/User.js';
import { STUDENT_TYPES } from '../utils/constants.js';

// Req 14: Assign or reassign an advisor to an advising student
export const assignAdvisor = async (req, res) => {
  const { studentId, advisorId } = req.body;

  if (!studentId || !advisorId) {
    return res.status(400).json({
      message: 'studentId and advisorId are required',
    });
  }

  // Find the advising student using their GUC student ID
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

  // Make sure the selected user really is an advisor
  const advisor = await User.findOne({
    _id: advisorId,
    role: ROLES.ADVISOR,
  });

  if (!advisor) {
    return res.status(404).json({
      message: 'Advisor not found',
    });
  }

  // Advisor must currently belong to the advising system
  if (!advisor.inAdvisingSystem) {
    return res.status(400).json({
      message: 'Advisor is not currently in the advising system',
    });
  }

  // Prevent assigning the same advisor again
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

  // Assign the new advisor
  student.advisor = advisor._id;

  // Preserve assignment history
  student.advisorHistory.push({
    advisor: advisor._id,
    assignedAt: now,
    unassignedAt: null,
  });

  await student.save();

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

  const student = await User.findById(req.user._id)
    .populate('advisor', 'fullName email');

  if (!student.advisor) {
    return res.status(404).json({
      message: 'No advisor is currently assigned',
    });
  }

  res.status(200).json({
    advisor: student.advisor,
  });
};