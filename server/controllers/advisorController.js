// advisorController.js — logic for /api/advisors
// Owner: Member 3 — Student & Advisor Admin
import User, { ROLES } from '../models/User.js';
import sendEmail from '../utils/sendEmail.js';

// Req 11: Add an advisor to the advising system using GUC email
export const addAdvisor = async (req, res) => {
  const email = req.body?.email?.trim().toLowerCase();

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


// Req 12: Remove an advisor from the advising system using GUC email
export const removeAdvisor = async (req, res) => {
  const email = decodeURIComponent(req.params.email).trim().toLowerCase();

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

  // Do not delete the advisor.
  // Keeping the user preserves references to their previous activity.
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