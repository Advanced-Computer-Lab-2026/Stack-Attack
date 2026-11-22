// paymentController.js — logic for /api/payments
// Owner: Member 7 — Requests, Payments & Graduation
//
// Req 89   getMyWallet: an advising student's wallet balance and transaction history
// Req 98   listFinancialRecords: every extra-hours financial record (Payment) for the
//          Coordinator / Administrator: student, request, amount, settlement option,
//          transaction or deferred-charge reference, relevant date and status
// Req 99   ?search=  part of the student ID, the request ID, the transaction reference
//          or the deferred-charge reference
// Req 100  ?from= &to= (the record's date, both days included) &settlementOption= &status=
// Req 101  getFinancialRecord: open one record from those results
// Req 102  reverseFinancialRecord: refund a paid charge to the student's wallet (only once),
//          or cancel an unpaid deferred charge (no wallet credit). Either way the related
//          extra hours are revoked, the extra courses leave the not-yet-processed schedule,
//          and the reversal is kept in the record and the request's history.
// Req 127  exportFinancialRecords: the same filtered records as a CSV file
//
// The records themselves are created by Member 3's pay / defer flow (extraHoursController).

import mongoose from 'mongoose';
import Payment from '../models/Payment.js';
import ExtraHoursRequest from '../models/ExtraHoursRequest.js';
import Schedule from '../models/Schedule.js';
import User from '../models/User.js';
import WalletTransaction from '../models/WalletTransaction.js';
import { AppError } from '../middleware/errorHandler.js';
import notify from '../utils/notify.js';
import { setWorkflowStatus, scheduleWorkflowStatus } from '../utils/workflow.js';
import { releaseEntrySeats } from '../utils/seats.js';
import {
  ROLES,
  STUDENT_TYPES,
  PAYMENT_STATUSES,
  SETTLEMENT_OPTIONS,
  NOTIFICATION_TYPES,
} from '../utils/constants.js';

// Req 89: View the logged-in student's wallet balance and transaction history
export const getMyWallet = async (req, res) => {
  // Req 89 is for advising students only (the Wallet page hides it from normal students too)
  if (req.user.studentType !== STUDENT_TYPES.ADVISING) {
    throw new AppError('Only advising students have a wallet', 403);
  }

  const items = await WalletTransaction.find({ student: req.user._id })
    .select('type amount description relatedModel relatedId balanceAfter createdAt')
    .sort({ createdAt: -1 });

  res.status(200).json({
    balance: req.user.walletBalance ?? 0,
    items,
    total: items.length,
  });
};

// ======================================================================
// Req 98-102, 127 — extra-hours financial records (Coordinator, Administrator)
// ======================================================================

const SETTLEMENT_CHOICES = Object.values(SETTLEMENT_OPTIONS);

// text the user typed, safe to put inside a RegExp
const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// one query value as text ("" when absent); ?status=a&status=b is refused
function queryText(value, name) {
  if (value === undefined) return '';
  if (typeof value !== 'string') throw new AppError(`Give ${name} only once`, 400);
  return value.trim();
}

// "2026-11-07" -> the start (or end) of that day (same rules as the other date filters)
function parseDay(value, name, endOfDay = false) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new AppError(`${name} must be a date like 2026-11-07`, 400);
  const date = new Date(`${value}T${endOfDay ? '23:59:59.999' : '00:00:00.000'}`);
  const [y, m, d] = value.split('-').map(Number);
  if (Number.isNaN(date.getTime()) || date.getFullYear() !== y || date.getMonth() + 1 !== m || date.getDate() !== d) {
    throw new AppError(`${name} is not a real date`, 400);
  }
  return date;
}

// The "relevant date" of a record (Req 98) is the date of its current status:
// paid -> paidAt, refunded -> refundedAt, cancelled -> cancelledAt, failed -> failedAt,
// outstanding (deferred) or pending (open checkout) -> when it was created.
export function recordDate(p) {
  const byStatus = { Paid: p.paidAt, Refunded: p.refundedAt, Cancelled: p.cancelledAt, Failed: p.failedAt };
  return byStatus[p.status] || p.createdAt;
}
// the same rule inside MongoDB, so the date filter (Req 100) matches what the table shows
const RECORD_DATE_EXPR = {
  $switch: {
    branches: [
      { case: { $eq: ['$status', 'Paid'] }, then: { $ifNull: ['$paidAt', '$createdAt'] } },
      { case: { $eq: ['$status', 'Refunded'] }, then: { $ifNull: ['$refundedAt', '$createdAt'] } },
      { case: { $eq: ['$status', 'Cancelled'] }, then: { $ifNull: ['$cancelledAt', '$createdAt'] } },
      { case: { $eq: ['$status', 'Failed'] }, then: { $ifNull: ['$failedAt', '$createdAt'] } },
    ],
    default: '$createdAt',
  },
};

// Req 99 + 100: one MongoDB filter shared by the list and the export (Req 127),
// so the CSV holds exactly the records on screen. Validates everything first.
async function buildRecordFilter(query) {
  const search = queryText(query.search, 'search');
  const status = queryText(query.status, 'status');
  const settlementOption = queryText(query.settlementOption, 'settlementOption');
  const from = queryText(query.from, 'from');
  const to = queryText(query.to, 'to');

  if (search.length > 100) throw new AppError('The search text is too long', 400);
  if (status && !PAYMENT_STATUSES.includes(status)) {
    throw new AppError(`status must be one of: ${PAYMENT_STATUSES.join(', ')}`, 400);
  }
  if (settlementOption && !SETTLEMENT_CHOICES.includes(settlementOption)) {
    throw new AppError(`settlementOption must be one of: ${SETTLEMENT_CHOICES.join(', ')}`, 400);
  }
  const date = {};
  if (from) date.$gte = parseDay(from, 'from');
  if (to) date.$lte = parseDay(to, 'to', true);
  if (from && to && date.$gte > date.$lte) throw new AppError('from must be on or before to', 400);

  const conditions = [];
  if (status) conditions.push({ status });
  if (settlementOption) conditions.push({ settlementOption });
  if (from || to) {
    const parts = [];
    if (date.$gte) parts.push({ $gte: [RECORD_DATE_EXPR, date.$gte] });
    if (date.$lte) parts.push({ $lte: [RECORD_DATE_EXPR, date.$lte] });
    conditions.push({ $expr: { $and: parts } });
  }

  // Req 99: part of the student ID, the request ID, or either reference
  if (search) {
    const text = new RegExp(escapeRegex(search), 'i');
    const students = await User.find({ role: ROLES.STUDENT, studentId: text }).distinct('_id');
    conditions.push({
      $or: [
        { student: { $in: students } },
        { transactionReference: text },
        { deferredChargeReference: text },
        // request IDs are ObjectIds: compare their text so part of an ID is enough
        { $expr: { $regexMatch: { input: { $toString: '$request' }, regex: escapeRegex(search), options: 'i' } } },
      ],
    });
  }
  return conditions.length ? { $and: conditions } : {};
}

// What the list and the export show for one record (Req 98)
function recordRow(p) {
  return {
    _id: p._id,
    student: p.student
      ? { _id: p.student._id, fullName: p.student.fullName, studentId: p.student.studentId }
      : null,
    request: p.request
      ? { _id: p.request._id, requestedHours: p.request.requestedHours, reason: p.request.reason }
      : null,
    amount: p.amount,
    settlementOption: p.settlementOption,
    method: p.method,
    transactionReference: p.transactionReference,
    deferredChargeReference: p.deferredChargeReference,
    installment: p.installment,
    status: p.status,
    date: recordDate(p),
    createdAt: p.createdAt,
  };
}

async function findRecords(query) {
  const filter = await buildRecordFilter(query);
  const payments = await Payment.find(filter)
    .populate('student', 'fullName studentId')
    .populate('request', 'requestedHours reason')
    .sort({ createdAt: -1 });
  // newest first by the date the table shows
  return payments.map(recordRow).sort((a, b) => new Date(b.date) - new Date(a.date));
}

// GET /api/payments/records?search= &status= &settlementOption= &from= &to=
// Req 98-100. Also returns the choices for the filter dropdowns and the total amount.
export const listFinancialRecords = async (req, res) => {
  const items = await findRecords(req.query);
  res.json({
    items,
    total: items.length,
    totalAmount: items.reduce((sum, r) => sum + r.amount, 0),
    filters: { statuses: PAYMENT_STATUSES, settlementOptions: SETTLEMENT_CHOICES },
  });
};

// ---------- Req 102: who may be refunded or cancelled ----------

// The student's advising schedule for the request's term
const scheduleOf = (request) =>
  Schedule.findOne({ student: request.student, term: request.term, kind: 'advising' });

// Why this record cannot be reversed right now, or null when it can.
async function reversalBlocker(payment, request, schedule) {
  if (payment.status !== 'Paid' && payment.status !== 'Outstanding') {
    return payment.status === 'Refunded'
      ? 'This charge was already refunded'
      : `Only a paid charge can be refunded, or an outstanding deferred charge cancelled (this one is ${payment.status.toLowerCase()})`;
  }
  if (payment.status === 'Paid' && payment.settlementOption !== SETTLEMENT_OPTIONS.PAY_NOW) {
    return 'Only a charge that was paid now can be refunded';
  }
  if (!request) return 'The extra-hours request of this record no longer exists';
  if (request.decision !== 'Approved' || !request.hoursApplied) {
    return 'The extra hours of this request are not active, so there is nothing to reverse';
  }
  // The extra courses can only leave a schedule that is not final yet ("unapplied" additions)
  if (schedule && schedule.status === 'Processed') {
    return "The student's schedule is already processed. Reopen it first (Req 82) so the extra courses can be removed";
  }
  return null;
}

const reversalKind = (payment) => (payment.status === 'Paid' ? 'refund' : 'cancel');

// GET /api/payments/records/:id
// Req 101: one record in full: the student, the request with its itemized courses and
// history, every payment attempt for that request, and whether it can be reversed (Req 102).
export const getFinancialRecord = async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) throw new AppError('Invalid record id', 400);
  const payment = await Payment.findById(req.params.id)
    .populate('student', 'fullName studentId email major currentSemester walletBalance')
    .populate('reversedBy', 'fullName role');
  if (!payment) throw new AppError('Financial record not found', 404);

  const request = await ExtraHoursRequest.findById(payment.request)
    .populate('advisor', 'fullName email')
    .populate('decidedBy', 'fullName')
    .populate('term', 'season academicYear')
    .populate('courses.course', 'code name')
    .populate('history.by', 'fullName role');
  const schedule = request ? await scheduleOf(request) : null;
  const attempts = await Payment.find({ request: payment.request }).sort({ createdAt: -1 });
  const blocker = await reversalBlocker(payment, request, schedule);

  res.json({
    ...recordRow(payment),
    student: payment.student,
    paidAt: payment.paidAt,
    failedAt: payment.failedAt,
    cancelledAt: payment.cancelledAt,
    refundedAt: payment.refundedAt,
    reversedBy: payment.reversedBy,
    reversalNote: payment.reversalNote,
    request: request
      ? {
          _id: request._id,
          term: request.term,
          advisor: request.advisor,
          reason: request.reason,
          requestedHours: request.requestedHours,
          totalCost: request.totalCost,
          courses: request.courses,
          decision: request.decision,
          decidedBy: request.decidedBy,
          decidedAt: request.decidedAt,
          responseNote: request.responseNote,
          settlementOption: request.settlementOption,
          settlementStatus: request.settlementStatus,
          hoursApplied: request.hoursApplied,
          history: request.history,
          createdAt: request.createdAt,
        }
      : null,
    scheduleStatus: schedule?.status ?? null,
    attempts: attempts.map(recordRow),
    reversal: { allowed: !blocker, kind: blocker ? null : reversalKind(payment), reason: blocker },
  });
};

// After the reversal the student is no longer waiting on this deferral: their workflow
// status follows their schedule again (Req 6: the status is only ever calculated).
async function resyncWorkflow(student, request) {
  if (student.workflowStatus !== 'Deferred to Next Installment') return;
  const stillDeferred = await Payment.exists({ student: student._id, status: 'Outstanding' });
  if (stillDeferred) return;
  await setWorkflowStatus(student, await scheduleWorkflowStatus(student, request.term));
}

// PATCH /api/payments/records/:id/reversal   body { note }   (the note is optional)
// Req 102: a paid charge is refunded to the wallet (never twice); an outstanding deferred
// charge is cancelled from the next installment without any wallet credit. Both revoke the
// extra hours and take the extra courses (and their seats) out of the unprocessed schedule.
export const reverseFinancialRecord = async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) throw new AppError('Invalid record id', 400);
  // Req 102 does not ask for a reason, so the note is optional; when given it is kept in the history
  const note = typeof req.body?.note === 'string' ? req.body.note.trim() : '';
  if (note.length > 1000) throw new AppError('The note is too long (maximum 1000 characters)', 400);

  const payment = await Payment.findById(req.params.id);
  if (!payment) throw new AppError('Financial record not found', 404);
  const request = await ExtraHoursRequest.findById(payment.request);
  const schedule = request ? await scheduleOf(request) : null;
  const blocker = await reversalBlocker(payment, request, schedule);
  if (blocker) throw new AppError(blocker, 409);

  const kind = reversalKind(payment);
  const now = new Date();

  // 1. Claim the record in ONE conditional update: two clicks (or a Coordinator and an
  //    Administrator at the same moment) can never refund the same charge twice.
  const reversed = await Payment.findOneAndUpdate(
    { _id: payment._id, status: payment.status, reversedBy: null },
    kind === 'refund'
      ? { status: 'Refunded', refundedAt: now, reversedBy: req.user._id, reversalNote: note }
      : { status: 'Cancelled', cancelledAt: now, reversedBy: req.user._id, reversalNote: note },
    { new: true }
  );
  if (!reversed) throw new AppError('This record has already been reversed', 409);

  // 2. Money: a refund goes back to the wallet; a cancelled deferral was never charged
  const student = kind === 'refund'
    ? await User.findByIdAndUpdate(payment.student, { $inc: { walletBalance: payment.amount } }, { new: true })
    : await User.findById(payment.student);
  if (kind === 'refund' && student) {
    await WalletTransaction.create({
      student: student._id,
      type: 'credit',
      amount: payment.amount,
      description: `Refund of extra-hours payment ${payment.transactionReference ?? ''}`.trim(),
      relatedModel: 'Payment',
      relatedId: payment._id,
      balanceAfter: student.walletBalance,
    });
  }

  // 3. Revoke the extra hours and keep the reversal in the request's history
  request.hoursApplied = false;
  request.settlementStatus = kind === 'refund' ? 'Refunded' : 'Cancelled';
  request.history.push({
    status: kind === 'refund' ? 'Refunded' : 'Cancelled',
    note: `${kind === 'refund' ? 'Refunded to the wallet' : 'Deferred charge cancelled'}${note ? `: ${note}` : ''}`,
    by: req.user._id,
  });
  await request.save();

  // 4. Take the extra courses of this request (and their slots and seats) out of the
  //    schedule. Only courses added as extra hours are touched; mandatory ones stay.
  let removedCourses = 0;
  if (schedule) {
    const extraIds = new Set(request.courses.map((c) => String(c.course)));
    const isThisExtra = (c) => c.isExtra && extraIds.has(String(c.course));
    const removed = new Set((schedule.courses ?? []).filter(isThisExtra).map((c) => String(c.course)));
    if (removed.size > 0) {
      const dropped = schedule.entries.filter((e) => removed.has(String(e.course)));
      schedule.courses = schedule.courses.filter((c) => !isThisExtra(c));
      schedule.entries = schedule.entries.filter((e) => !removed.has(String(e.course)));
      await schedule.save();
      await releaseEntrySeats(dropped); // their seats go back to the slots
      removedCourses = removed.size;
    }
  }
  if (student) await resyncWorkflow(student, request);

  // 5. Tell the student (Req 117: refunds and deferred charges) and the requesting Advisor
  const amount = `${payment.amount.toLocaleString()} EGP`;
  await notify(payment.student, {
    title: kind === 'refund' ? 'Extra-hours payment refunded' : 'Deferred extra-hours charge cancelled',
    message:
      kind === 'refund'
        ? `${amount} was refunded to your wallet and the ${request.requestedHours} extra hours were removed.${note ? ` Note: ${note}` : ''}`
        : `The ${amount} charge was removed from your next installment and the ${request.requestedHours} extra hours were removed.${note ? ` Note: ${note}` : ''}`,
    type: NOTIFICATION_TYPES.PAYMENT,
    link: '/my-extra-hours',
  });
  await notify(request.advisor, {
    title: kind === 'refund' ? 'Extra hours refunded' : 'Extra-hours deferral cancelled',
    message: `The ${request.requestedHours} extra hours of ${student?.fullName ?? 'a student'} were revoked${
      removedCourses ? ` and ${removedCourses} extra course${removedCourses === 1 ? '' : 's'} left the schedule` : ''
    }.${note ? ` Note: ${note}` : ''}`,
    type: NOTIFICATION_TYPES.EXTRA_HOURS,
    link: student ? `/advising/students/${student._id}` : '/advising',
  });

  res.json({
    message:
      kind === 'refund'
        ? `Refunded ${amount} to the student's wallet. The extra hours were revoked.`
        : `Deferred charge of ${amount} cancelled. The extra hours were revoked.`,
    record: recordRow(await reversed.populate([{ path: 'student', select: 'fullName studentId' }, { path: 'request', select: 'requestedHours reason' }])),
    removedCourses,
  });
};

// ---------- Req 127: export ----------

// One CSV cell: quoted, inner quotes doubled, and a leading = + - @ neutralised
// so Excel never runs a value as a formula (same as the activity export, Req 126).
function csvCell(value) {
  let text = value === null || value === undefined ? '' : String(value);
  if (/^[=+\-@]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}

const cairoFormat = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Africa/Cairo',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});
function cairoTime(date) {
  if (!date) return '';
  const p = Object.fromEntries(cairoFormat.formatToParts(new Date(date)).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute}`;
}

// GET /api/payments/records/export?search= &status= &settlementOption= &from= &to=
// -> a CSV download of exactly the records the list shows for the same search and filters
export const exportFinancialRecords = async (req, res) => {
  const rows = await findRecords(req.query);
  const header = [
    'Date', 'Status', 'Student ID', 'Student name', 'Request ID', 'Extra hours', 'Amount (EGP)',
    'Settlement option', 'Method', 'Transaction reference', 'Deferred-charge reference', 'Installment',
  ];
  const lines = rows.map((r) => [
    cairoTime(r.date),
    r.status,
    r.student?.studentId,
    r.student?.fullName,
    r.request?._id,
    r.request?.requestedHours,
    r.amount,
    r.settlementOption,
    r.method,
    r.transactionReference,
    r.deferredChargeReference,
    r.installment,
  ]);

  // ﻿ tells Excel the file is UTF-8, so Arabic names show correctly
  const csv = '﻿' + [header, ...lines].map((row) => row.map(csvCell).join(',')).join('\r\n');
  const stamp = new Date().toISOString().slice(0, 10);
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="extra-hours-financial-records-${stamp}.csv"`);
  res.send(csv);
};
