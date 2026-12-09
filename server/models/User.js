// User.js — every account, students and staff, with a role field
// Owner: Member 2 — Login & Accounts (schema written with the foundation)
//
// One collection for everyone. Student-only fields are only filled when
// role === 'student'. Advisor-only fields only when role === 'advisor'.
//
// The password is stored as a bcrypt hash and is NEVER sent to the client:
// toJSON() below strips it (and the reset code) from every response.

import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import {
  ROLES, STUDENT_TYPES, MAJORS, FACULTIES, ACADEMIC_STANDINGS,
  STAFF_EMAIL_DOMAIN, STUDENT_EMAIL_DOMAIN, STUDENT_ID_REGEX,
  NORMAL_WORKFLOW, ADVISING_WORKFLOW,
} from '../utils/constants.js';

export { ROLES };

const { Schema } = mongoose;

const advisorHistorySchema = new Schema(
  {
    advisor: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    assignedAt: { type: Date, default: Date.now },
    unassignedAt: { type: Date, default: null },
    // Sprint 3 advisor cover: set when this entry is TEMPORARY cover for an absent Advisor
    coverFor: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { _id: false }
);

// Defaults that only apply to one role, so staff documents don't carry
// student fields (and vice versa)
const forStudents = (value) => function studentDefault() {
  return this.role === ROLES.STUDENT ? value : undefined;
};
const forAdvising = (value) => function advisingDefault() {
  return this.role === ROLES.STUDENT && this.studentType === STUDENT_TYPES.ADVISING ? value : undefined;
};

const userSchema = new Schema(
  {
    // ---------- everyone ----------
    fullName: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true },
    role: { type: String, enum: Object.values(ROLES), required: true },
    isActive: { type: Boolean, default: true }, // Req 1, 10: inactive accounts cannot log in
    tokenVersion: { type: Number, default: 0 }, // Req 3: used to invalidate all tokens on logout/password reset

    // Req 2: one-time password for resetting the password (stored hashed)
    resetOtpHash: { type: String },
    resetOtpExpires: { type: Date },

    // ---------- students only ----------
    // unique + sparse: must be unique among students, staff simply have none
    studentId: { type: String, unique: true, sparse: true, match: [STUDENT_ID_REGEX, 'Student ID must look like 64-12345'] },
    studentType: { type: String, enum: Object.values(STUDENT_TYPES) },
    faculty: { type: String, enum: FACULTIES },
    major: { type: String, enum: MAJORS },
    currentSemester: { type: Number, min: 1, max: 10 },
    academicStanding: { type: String, enum: ACADEMIC_STANDINGS },
    gpa: { type: Number, min: 0.7, max: 5 }, // German scale: 0.7 best, 5.0 fail
    completedHours: { type: Number, default: forStudents(0) },
    consecutiveProbationSemesters: { type: Number, default: forStudents(0) }, // Req 118 (Sprint 2)
    probationWarningSentAt: { type: Date, default: null }, // Req 118: when the warning email went out (Member 1)

    // Normal students: which standard schedule group they belong to (Req 30)
    studyGroup: { type: Schema.Types.ObjectId, ref: 'ScheduleTemplate' },

    // Advising students
    advisingReason: { type: String, trim: true },
    advisor: { type: Schema.Types.ObjectId, ref: 'User' }, // Req 14, 15
    advisorHistory: { type: [advisorHistorySchema], default: forAdvising([]) }, // Req 14: reassigning keeps history

    // Req 6: calculated by the system from completed actions. Only change it
    // through utils/workflow.js, never directly from a form.
    workflowStatus: { type: String, enum: [...NORMAL_WORKFLOW, ...ADVISING_WORKFLOW] },
    blockingStep: { type: String },
    workflowUpdatedAt: { type: Date },

    // Req 89: wallet (history lives in WalletTransaction)
    walletBalance: { type: Number, default: forStudents(0), min: 0 },

    // ---------- advisors only ----------
    inAdvisingSystem: { type: Boolean, default: function advisorDefault() { return this.role === ROLES.ADVISOR ? false : undefined; } }, // Req 11, 12
  },
  { timestamps: true }
);

userSchema.index({ role: 1, studentType: 1 });

// Req 1: staff emails end in @guc.edu.eg, student emails in @student.guc.edu.eg
userSchema.pre('validate', function checkEmailDomain(next) {
  if (this.email) {
    const isStudent = this.role === ROLES.STUDENT;
    const domain = isStudent ? STUDENT_EMAIL_DOMAIN : STAFF_EMAIL_DOMAIN;
    if (!this.email.endsWith(domain)) {
      this.invalidate('email', `${isStudent ? 'Student' : 'Staff'} emails must end in ${domain}`);
    }
  }
  if (this.role === ROLES.STUDENT) {
    for (const f of ['studentId', 'studentType', 'major', 'currentSemester']) {
      if (this[f] == null) this.invalidate(f, `${f} is required for students`);
    }
  }
  next();
});

// ---------- helpers ----------

// Hash and set a new password:  await user.setPassword('newPass'); await user.save();
userSchema.methods.setPassword = async function setPassword(plain) {
  this.passwordHash = await bcrypt.hash(plain, 10);
};

// Check a password at login:  if (!(await user.checkPassword(req.body.password))) ...
userSchema.methods.checkPassword = function checkPassword(plain) {
  return bcrypt.compare(plain, this.passwordHash);
};

// Req 3: bump token version to invalidate all existing JWTs (logout/password change)
userSchema.methods.invalidateTokens = function invalidateTokens() {
  this.tokenVersion++;
};

// Req 2: Generate a 6-digit OTP for password reset
userSchema.methods.createResetOtp = async function createResetOtp() {
  const otp = Math.floor(100000 + Math.random() * 900000).toString();
  this.resetOtpHash = await bcrypt.hash(otp, 10);
  this.resetOtpExpires = Date.now() + 10 * 60 * 1000; // 10 mins
  return otp;
};

// Req 2: Verify the provided OTP
userSchema.methods.checkResetOtp = async function checkResetOtp(otp) {
  if (!this.resetOtpHash || !this.resetOtpExpires || Date.now() > this.resetOtpExpires) {
    return false;
  }
  return await bcrypt.compare(otp, this.resetOtpHash);
};

// Req 2: Clear OTP after successful reset
userSchema.methods.clearResetOtp = function clearResetOtp() {
  this.resetOtpHash = undefined;
  this.resetOtpExpires = undefined;
};


userSchema.set('toJSON', {
  transform(doc, ret) {
    delete ret.passwordHash;
    delete ret.resetOtpHash;
    delete ret.resetOtpExpires;
    delete ret.__v;
    return ret;
  },
});

export default mongoose.model('User', userSchema);
