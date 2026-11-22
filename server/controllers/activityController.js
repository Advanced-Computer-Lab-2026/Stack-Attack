// activityController.js — logic for /api/activity
// Owner: Member 1 — Scrum & Integration
//
// Req 123  view the automatically recorded history of schedule processing and reopening
// Req 124  filter it by action type and date range
// Req 125  search it by student ID, or a staff member's name or GUC email
// Req 126  export the displayed history (same filters and search) as a CSV file
//
// Entries are written ONLY by utils/logActivity.js, never through this API,
// so the history can't be edited or deleted by anyone.

import ActivityLog from '../models/ActivityLog.js';
import { AppError } from '../middleware/errorHandler.js';
import { ACTIVITY_ACTIONS } from '../utils/constants.js';

const VALID_ACTIONS = Object.values(ACTIVITY_ACTIONS);

// Readable labels for the front end's filter dropdown and the CSV
const ACTION_LABELS = {
  [ACTIVITY_ACTIONS.SCHEDULE_PROCESSED]: 'Schedule processed',
  [ACTIVITY_ACTIONS.SCHEDULE_REOPENED]: 'Schedule reopened',
};

// Makes text safe inside a regular expression, so a search for "a.b" means exactly "a.b"
const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// A query-string value as trimmed text. Rejects tricks like ?search[$ne]=x
function queryText(value, name) {
  if (value === undefined || value === '') return undefined;
  if (typeof value !== 'string') throw new AppError(`${name} must be a single text value`, 400);
  return value.trim() || undefined;
}

// "2026-11-07" -> Date. `endOfDay` makes ?to=2026-11-07 include that whole day.
function parseDate(value, name, endOfDay = false) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new AppError(`${name} must be a date like 2026-11-07`, 400);
  const date = new Date(`${value}T${endOfDay ? '23:59:59.999' : '00:00:00.000'}`);
  if (Number.isNaN(date.getTime())) throw new AppError(`${name} is not a real date`, 400);
  return date;
}

// One filter object shared by the list and the export, so the export is
// exactly "the displayed history" (Req 126).
function buildFilter(query) {
  const action = queryText(query.action, 'action');
  const from = queryText(query.from, 'from');
  const to = queryText(query.to, 'to');
  const search = queryText(query.search, 'search');
  const studentId = queryText(query.studentId, 'studentId');

  const filter = {};

  // Req 123: one student's history (from that student's details page)
  if (studentId) filter.studentCode = studentId;

  // Req 124: action type
  if (action) {
    if (!VALID_ACTIONS.includes(action)) {
      throw new AppError(`action must be one of: ${VALID_ACTIONS.join(', ')}`, 400);
    }
    filter.action = action;
  }

  // Req 124: date range (either end may be left open)
  if (from || to) {
    filter.createdAt = {};
    if (from) filter.createdAt.$gte = parseDate(from, 'from');
    if (to) filter.createdAt.$lte = parseDate(to, 'to', true);
    if (from && to && filter.createdAt.$gte > filter.createdAt.$lte) {
      throw new AppError('from must be on or before to', 400);
    }
  }

  // Req 125: student ID, or the staff member's name or GUC email (part of it is enough)
  if (search) {
    const safe = escapeRegex(search);
    filter.$or = [
      { studentCode: { $regex: safe, $options: 'i' } },
      { actorName: { $regex: safe, $options: 'i' } },
      { actorEmail: { $regex: safe, $options: 'i' } },
    ];
  }

  return filter;
}

// GET /api/activity/actions  -> { items: [{ value, label }], total }
// The choices for the "action type" filter.
export async function listActivityActions(req, res) {
  const items = VALID_ACTIONS.map((value) => ({ value, label: ACTION_LABELS[value] || value }));
  res.json({ items, total: items.length });
}

// GET /api/activity?action=&from=&to=&search=&studentId=&page=1&limit=20
// -> { items, total, page, limit }   newest first
export async function listActivity(req, res) {
  const filter = buildFilter(req.query);
  const limit = Math.min(Math.max(Number(req.query.limit) || 20, 1), 100);
  const page = Math.max(Number(req.query.page) || 1, 1);

  const [items, total] = await Promise.all([
    ActivityLog.find(filter)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .populate('term', 'season academicYear')
      .lean(),
    ActivityLog.countDocuments(filter),
  ]);

  res.json({
    items: items.map((entry) => ({ ...entry, actionLabel: ACTION_LABELS[entry.action] || entry.action })),
    total,
    page,
    limit,
  });
}

// "2026-11-07 13:52" in Cairo time, so the file matches what staff saw on screen
const cairoFormat = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});
function cairoTime(date) {
  const p = Object.fromEntries(cairoFormat.formatToParts(date).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute}`;
}

// One CSV cell: quoted, inner quotes doubled, and a leading = + - @ neutralised
// so Excel never runs a value as a formula.
function csvCell(value) {
  let text = value === null || value === undefined ? '' : String(value);
  if (/^[=+\-@]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}

// GET /api/activity/export?action=&from=&to=&search=
// -> a CSV file download with every entry matching the same filters (no paging)
export async function exportActivity(req, res) {
  const filter = buildFilter(req.query);
  const entries = await ActivityLog.find(filter).sort({ createdAt: -1 }).populate('term', 'season academicYear').lean();

  const header = ['Date', 'Action', 'Student ID', 'Student name', 'Term', 'Done by', 'Email', 'Role', 'Schedule version', 'Reason', 'Details'];
  const rows = entries.map((e) => [
    cairoTime(e.createdAt),
    ACTION_LABELS[e.action] || e.action,
    e.studentCode,
    e.studentName,
    e.term ? `${e.term.season} ${e.term.academicYear}` : '',
    e.actorName,
    e.actorEmail,
    e.actorRole,
    e.scheduleVersion ? `v${e.scheduleVersion}` : '',
    e.reason,
    e.details,
  ]);

  // ﻿ tells Excel the file is UTF-8, so Arabic names show correctly
  const csv = '﻿' + [header, ...rows].map((row) => row.map(csvCell).join(',')).join('\r\n');
  const stamp = new Date().toISOString().slice(0, 10);

  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="activity-history-${stamp}.csv"`);
  res.send(csv);
}
