// studentController.js — logic for /api/students
// Owner: Member 3 — Student & Advisor Admin
import User, { ROLES } from '../models/User.js';

// Req 6-9: List, search and filter students
export const getAllStudents = async (req, res) => {
  const {
    search,
    studentType,
    faculty,
    major,
    currentSemester,
    academicStanding,
    advisor,
    workflowStatus,
    blockingStep,
    isActive,
  } = req.query;

  const filter = {
    role: ROLES.STUDENT,
  };

  // Search by name, email, or student ID
  if (search) {
  const safe = search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

  filter.$or = [
    { fullName: { $regex: safe, $options: 'i' } },
    { email: { $regex: safe, $options: 'i' } },
    { studentId: { $regex: safe, $options: 'i' } },
  ];
}

  // Filter by student type
  if (studentType) {
    filter.studentType = studentType;
  }

  // Filter by faculty
  if (faculty) {
    filter.faculty = faculty;
  }

  // Filter by major
  if (major) {
    filter.major = major;
  }

  // Filter by current semester
  if (currentSemester) {
    const semester = Number(currentSemester);

    if (!Number.isInteger(semester) || semester < 1 || semester > 10) {
      return res.status(400).json({
        message: 'currentSemester must be an integer between 1 and 10',
      });
    }

    filter.currentSemester = semester;
  }

  // Filter by academic standing
  if (academicStanding) {
    filter.academicStanding = academicStanding;
  }

  // Filter by assigned advisor
  if (advisor) {
    filter.advisor = advisor;
  }

  // Filter by workflow status
  if (workflowStatus) {
    filter.workflowStatus = workflowStatus;
  }

  // Filter by blocking step
  if (blockingStep) {
    filter.blockingStep = blockingStep;
  }

  // Filter by account status
  if (isActive !== undefined) {
    if (isActive !== 'true' && isActive !== 'false') {
      return res.status(400).json({
        message: 'isActive must be true or false',
      });
    }

    filter.isActive = isActive === 'true';
  }

  const students = await User.find(filter)
  .populate('advisor', 'fullName email')
  .sort({ fullName: 1 });

  res.status(200).json({
    count: students.length,
    students,
  });
};


// Req 6-9: Get one student's details
export const getStudentById = async (req, res) => {
  const student = await User.findOne({
    _id: req.params.id,
    role: ROLES.STUDENT,
  }).populate('advisor', 'fullName email');

  if (!student) {
    return res.status(404).json({
      message: 'Student not found',
    });
  }

  res.status(200).json({
  items: students,
  total: students.length,
});
};