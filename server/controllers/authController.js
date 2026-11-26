// authController.js — logic for /api/auth
// Owner: Member 2 — Login & Accounts
//
// Req 1 login · Req 2 forgot/reset password with a one-time code · Req 3 logout · Req 4 own profile
// There is no sign-up: accounts already exist in the database.

import User, { ROLES } from '../models/User.js';
import { signToken, setAuthCookie, clearAuthCookie } from '../middleware/auth.js';
import sendEmail from '../utils/sendEmail.js';

// Reject non-strings (e.g. { "$ne": "" }) so nobody can inject a query operator
const str = (v) => (typeof v === 'string' ? v.trim() : '');

const PASSWORD_MIN = 8;
const PASSWORD_MAX = 72; // bcrypt ignores anything past 72 bytes

// Req 4: only what the spec says each role sees. Never spread the whole user.
const publicProfile = (user) => {
  // memberSince: when the account was created (shown on the profile page)
  const profile = { id: user._id, fullName: user.fullName, email: user.email, role: user.role, memberSince: user.createdAt };
  if (user.role === ROLES.STUDENT) {
    Object.assign(profile, {
      studentId: user.studentId,
      studentType: user.studentType,
      major: user.major,
      currentSemester: user.currentSemester,
      academicStanding: user.academicStanding,
      scheduleStatus: user.workflowStatus,
    });
    if (user.populated('advisor')) {
      profile.advisor = { fullName: user.advisor.fullName, email: user.advisor.email };
    }
  }
  return profile;
};

// POST /api/auth/login   body: { email, password }
export const login = async (req, res, next) => {
  try {
    const email = str(req.body?.email).toLowerCase();
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (!email || !password) {
      return res.status(400).json({ message: 'Email and password are required' });
    }

    const user = await User.findOne({ email }).select('+passwordHash +tokenVersion');
    // Same message for "no such email" and "wrong password"
    if (!user || !(await user.checkPassword(password))) {
      return res.status(401).json({ message: 'Invalid email or password' });
    }
    // Checked only after the password is right, so this can't be used to probe for accounts
    if (!user.isActive) {
      return res.status(403).json({ message: 'This account is deactivated. Please contact the administrator.' });
    }

    setAuthCookie(res, signToken(user));
    res.json({ message: 'Logged in', user: publicProfile(user) });
  } catch (err) {
    next(err);
  }
};

// POST /api/auth/forgot-password   body: { email }
// Always answers the same way, so it can't be used to find out which emails exist.
export const forgotPassword = async (req, res, next) => {
  try {
    const email = str(req.body?.email).toLowerCase();
    if (!email) return res.status(400).json({ message: 'Email is required' });

    const user = await User.findOne({ email });
    if (user && user.isActive) {
      const otp = await user.createResetOtp();
      await user.save({ validateBeforeSave: false });
      try {
        await sendEmail({
          to: user.email,
          subject: 'Your GUC password reset code',
          text: `Your one-time code is ${otp}. It expires in 10 minutes.\nIf you did not ask for this, ignore this email.`,
        });
      } catch (mailErr) {
        console.error('Reset email failed:', mailErr.message); // still answer generically
      }
    }

    res.json({ message: 'If that email belongs to an active account, a one-time code has been sent to it.' });
  } catch (err) {
    next(err);
  }
};

// POST /api/auth/reset-password   body: { email, otp, newPassword }
export const resetPassword = async (req, res, next) => {
  try {
    const email = str(req.body?.email).toLowerCase();
    const otp = str(req.body?.otp);
    const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';

    if (!email || !otp || !newPassword) {
      return res.status(400).json({ message: 'Email, code and new password are required' });
    }
    if (newPassword.length < PASSWORD_MIN || newPassword.length > PASSWORD_MAX) {
      return res.status(400).json({ message: `Password must be ${PASSWORD_MIN}-${PASSWORD_MAX} characters` });
    }

    const user = await User.findOne({ email }).select(
      '+resetOtpHash +resetOtpExpires +resetOtpAttempts +tokenVersion'
    );

    let valid = false;
    if (user && user.isActive) {
      valid = await user.checkResetOtp(otp);
    }

    if (!valid) {
      if (user) await user.save({ validateBeforeSave: false }); // stores the failed-attempt count
      return res.status(400).json({ message: 'Invalid or expired code' });
    }

    await user.setPassword(newPassword);
    user.clearResetOtp(); // code can't be reused
    user.invalidateTokens(); // every session from before the reset stops working
    await user.save({ validateBeforeSave: false });

    clearAuthCookie(res);
    res.json({ message: 'Password updated. Please log in with your new password.' });
  } catch (err) {
    next(err);
  }
};

// POST /api/auth/logout   (route uses protect)
export const logout = async (req, res, next) => {
  try {
    req.user.invalidateTokens();
    await req.user.save({ validateBeforeSave: false });
    clearAuthCookie(res);
    res.json({ message: 'Logged out' });
  } catch (err) {
    next(err);
  }
};

// GET /api/auth/me   (route uses protect) — always the caller's own profile
export const getMe = async (req, res, next) => {
  try {
    const user = await User.findById(req.user._id).populate('advisor', 'fullName email');
    res.json({ user: publicProfile(user) });
  } catch (err) {
    next(err);
  }
};

// Req 10: Activate or deactivate a user account
export const updateAccountStatus = async (req, res) => {
  const { isActive } = req.body;

  if (typeof isActive !== 'boolean') {
    return res.status(400).json({
      message: 'isActive must be true or false',
    });
  }

  const user = await User.findById(req.params.id);

  if (!user) {
    return res.status(404).json({
      message: 'User not found',
    });
  }

  if (!isActive && String(user._id) === String(req.user._id)) {
  return res.status(400).json({
    message: 'You cannot deactivate your own account',
  });
}

  // If the account is being deactivated, invalidate existing sessions
  if (user.isActive && !isActive) {
    user.invalidateTokens();
  }

  user.isActive = isActive;

  await user.save();

  res.status(200).json({
    message: isActive
      ? 'Account activated successfully'
      : 'Account deactivated successfully',
    user: {
      _id: user._id,
      fullName: user.fullName,
      email: user.email,
      role: user.role,
      isActive: user.isActive,
    },
  });
};