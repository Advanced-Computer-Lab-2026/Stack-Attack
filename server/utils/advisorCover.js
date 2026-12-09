// advisorCover.js — the advisor-cover engine (Sprint 3 extra feature, Member 3)
//
// When an absence starts, each of the absent Advisor's advising students is TEMPORARILY
// reassigned to the least busy available Advisor (student.advisor changes, and the advisor
// history marks the entry `coverFor`). Because the whole app reads student.advisor,
// notifications, "my students" lists, reminders and risk cases follow the cover by themselves.
// When the absence ends, every covered student goes back to the original Advisor.
//
// A covering Advisor can go away too. Then the student is handed on, but the cover record keeps
// the REAL original Advisor (`originalAdvisor`) and points to the earlier record (`chainedFrom`),
// so whoever comes back first, the student ends up with the right Advisor:
//   the original returns          -> the student goes back to them (from wherever they are)
//   the first coverer returns     -> the student goes back to that coverer, who covers again
//
// Workload score of an Advisor (lower = more free):
//   assigned advising students x1 + their open advising drafts x1
//   + pending slot-change requests of their students x1 + their open High-risk cases x2
// Students are handed out one at a time to whoever has the lowest score at that moment,
// so they spread across Advisors. An Advisor is available when they are in the advising
// system, active, not away or busy, and below the Coordinator's cover limit.

import User from '../models/User.js';
import Term from '../models/Term.js';
import Schedule from '../models/Schedule.js';
import Preferences from '../models/Preferences.js';
import SlotChangeRequest from '../models/SlotChangeRequest.js';
import ExtraHoursRequest from '../models/ExtraHoursRequest.js';
import MandatoryRemovalRequest from '../models/MandatoryRemovalRequest.js';
import ExitExamRequest from '../models/ExitExamRequest.js';
import GraduationPlan from '../models/GraduationPlan.js';
import RiskCase from '../models/RiskCase.js';
import AdvisorAbsence from '../models/AdvisorAbsence.js';
import CoverAssignment from '../models/CoverAssignment.js';
import CoverSettings from '../models/CoverSettings.js';
import notify, { notifyMany } from './notify.js';
import { cairoToday } from './riskRules.js';
import { ROLES, STUDENT_TYPES, NOTIFICATION_TYPES, COVER_DEFAULTS } from './constants.js';

const HOUR = 60 * 60 * 1000;
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
// the app's date format (9 Dec 2026); calendar days are stored at 00:00 UTC
const dayText = (date) => (date ? new Date(date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }) : null);
export const untilText = (absence) => (absence.endDate ? `until ${dayText(absence.endDate)}` : 'until further notice');

// Calendar days (YYYY-MM-DD) are stored at 00:00 UTC; "today" is the day in Cairo
export const dayDate = (day) => new Date(`${day}T00:00:00.000Z`);
export const todayDate = () => dayDate(cairoToday());

// ---------- settings ----------

export async function getCoverSettings() {
  return (
    (await CoverSettings.findOne({ key: 'default' })) ??
    CoverSettings.create({ key: 'default', ...COVER_DEFAULTS })
  );
}

// ---------- workload ----------

// Workload of each Advisor in `advisorIds`: { score, students, drafts, slotChanges, highRisk, covering }
export async function workloads(advisorIds) {
  const ids = advisorIds.map(String);
  const term = await Term.findOne({ isCurrent: true });
  const students = await User.find({
    role: ROLES.STUDENT,
    studentType: STUDENT_TYPES.ADVISING,
    isActive: { $ne: false },
    advisor: { $in: advisorIds },
  }).select('advisor');
  const advisorOf = new Map(students.map((s) => [String(s._id), String(s.advisor)]));
  const studentIds = students.map((s) => s._id);

  const [openDrafts, slotChanges, highRisk, covering] = await Promise.all([
    term
      ? Schedule.find({ student: { $in: studentIds }, term: term._id, kind: 'advising', status: { $ne: 'Processed' } }).select('student')
      : [],
    SlotChangeRequest.find({ student: { $in: studentIds }, status: 'Pending' }).select('student'),
    RiskCase.find({ student: { $in: studentIds }, level: 'High', status: { $ne: 'Closed' } }).select('student'),
    CoverAssignment.find({ coveringAdvisor: { $in: advisorIds }, status: 'Active' }).select('coveringAdvisor'),
  ]);

  const load = new Map(ids.map((id) => [id, { score: 0, students: 0, drafts: 0, slotChanges: 0, highRisk: 0, covering: 0 }]));
  const add = (studentId, field, points) => {
    const row = load.get(advisorOf.get(String(studentId)));
    if (!row) return;
    row[field] += 1;
    row.score += points;
  };
  for (const s of students) add(s._id, 'students', 1);
  for (const d of openDrafts) add(d.student, 'drafts', 1);
  for (const r of slotChanges) add(r.student, 'slotChanges', 1);
  for (const r of highRisk) add(r.student, 'highRisk', 2);
  for (const c of covering) load.get(String(c.coveringAdvisor)) && (load.get(String(c.coveringAdvisor)).covering += 1);
  return load;
}

// How much one student adds to an Advisor's workload (same weights as above)
async function studentWeights(studentIds, term) {
  const [drafts, slotChanges, highRisk] = await Promise.all([
    term
      ? Schedule.find({ student: { $in: studentIds }, term: term._id, kind: 'advising', status: { $ne: 'Processed' } }).select('student')
      : [],
    SlotChangeRequest.find({ student: { $in: studentIds }, status: 'Pending' }).select('student'),
    RiskCase.find({ student: { $in: studentIds }, level: 'High', status: { $ne: 'Closed' } }).select('student'),
  ]);
  const weight = new Map(studentIds.map((id) => [String(id), 1]));
  const bump = (id, n) => weight.set(String(id), (weight.get(String(id)) ?? 1) + n);
  drafts.forEach((d) => bump(d.student, 1));
  slotChanges.forEach((r) => bump(r.student, 1));
  highRisk.forEach((r) => bump(r.student, 2));
  return weight;
}

// Advisors who can take cover students right now (with their workload)
export async function availableAdvisors({ exclude = [] } = {}) {
  const settings = await getCoverSettings();
  const away = await AdvisorAbsence.find({ status: 'Active' }).select('advisor');
  const skip = new Set([...away.map((a) => String(a.advisor)), ...exclude.map(String)]);
  const advisors = (
    await User.find({ role: ROLES.ADVISOR, inAdvisingSystem: true, isActive: { $ne: false } }).select('fullName email')
  ).filter((a) => !skip.has(String(a._id)));
  const load = await workloads(advisors.map((a) => a._id));
  return advisors
    .map((a) => ({ advisor: a, ...load.get(String(a._id)) }))
    .filter((a) => a.covering < settings.maxCoverLoad);
}

// The least busy candidate (lowest score, then fewest covers, then name)
function pickLeastBusy(candidates, exclude = []) {
  const skip = new Set(exclude.map(String));
  return (
    candidates
      .filter((c) => !skip.has(String(c.advisor._id)))
      .sort((a, b) => a.score - b.score || a.covering - b.covering || a.advisor.fullName.localeCompare(b.advisor.fullName))[0] ??
    null
  );
}

// ---------- reassigning (same history rules as Req 14, plus `coverFor`) ----------

// Moves a student to `toAdvisorId`, closing the open advisor-history entry and adding a new
// one. coverFor = the absent Advisor while this is temporary cover, null when going back.
export async function reassign(student, toAdvisorId, { coverFor = null } = {}) {
  const now = new Date();
  const open = student.advisorHistory.find((h) => !h.unassignedAt && String(h.advisor) === String(student.advisor));
  if (open) open.unassignedAt = now;
  student.advisor = toAdvisorId;
  student.advisorHistory.push({ advisor: toAdvisorId, assignedAt: now, unassignedAt: null, coverFor });
  await student.save();
  // an open at-risk case belongs to the student's current advisor right away (not at the nightly re-check)
  await RiskCase.updateMany({ student: student._id, status: { $ne: 'Closed' } }, { $set: { advisor: toAdvisorId } });
}

// The absence that explains why a student has a covering advisor: the real original advisor's
// current absence (falls back to `fallback`, e.g. when it already ended)
async function absenceOfOriginal(originalId, fallback) {
  return (await AdvisorAbsence.findOne({ advisor: originalId, status: 'Active' })) ?? fallback;
}

// ---------- starting and ending absences ----------

// Covers every advising student of the absent Advisor. Returns { covered, needsCover }.
export async function startAbsence(absence) {
  absence.status = 'Active';
  absence.startedAt = new Date();
  await absence.save();
  if (absence.type === 'Busy period') return { covered: 0, needsCover: 0 }; // keeps their students

  const settings = await getCoverSettings();
  const term = await Term.findOne({ isCurrent: true });
  const absent = await User.findById(absence.advisor).select('fullName email');
  const students = await User.find({
    role: ROLES.STUDENT,
    studentType: STUDENT_TYPES.ADVISING,
    isActive: { $ne: false },
    advisor: absence.advisor,
  });
  if (!students.length) return { covered: 0, needsCover: 0 };

  const weights = await studentWeights(students.map((s) => s._id), term);
  // the heaviest students first, so they get the most free Advisors
  students.sort((a, b) => weights.get(String(b._id)) - weights.get(String(a._id)));
  const candidates = await availableAdvisors({ exclude: [absence.advisor] });

  // Students this Advisor is covering for someone else: they keep their REAL original advisor,
  // and the earlier cover record is handed on (not lost)
  const earlier = new Map(
    (await CoverAssignment.find({ student: { $in: students.map((s) => s._id) }, coveringAdvisor: absence.advisor, status: 'Active' })).map((c) => [String(c.student), c])
  );
  const names = new Map(); // original advisor id -> { name, until }
  const originalInfo = async (originalId) => {
    const key = String(originalId);
    if (!names.has(key)) {
      const who = await User.findById(originalId).select('fullName');
      const away = await absenceOfOriginal(originalId, absence);
      names.set(key, { name: who.fullName, until: untilText(away) });
    }
    return names.get(key);
  };

  const byCover = new Map(); // covering Advisor id -> { advisor, students: [{ student, name }] }
  let needsCover = 0;
  for (const student of students) {
    const prev = earlier.get(String(student._id));
    const originalId = prev ? prev.originalAdvisor : absence.advisor;
    const info = await originalInfo(originalId);
    if (prev) {
      prev.status = 'Reassigned';
      prev.history.push({ event: `${absent.fullName} went away: ${student.fullName} is handed on` });
      await prev.save();
    }
    const pick = pickLeastBusy(candidates.filter((c) => c.covering < settings.maxCoverLoad), [originalId]);
    if (!pick) {
      await CoverAssignment.create({
        absence: absence._id,
        student: student._id,
        originalAdvisor: originalId,
        chainedFrom: prev?._id ?? null,
        coveringAdvisor: null,
        status: 'Needs cover',
        history: [{ event: 'No advisor free: needs cover from the Coordinator' }],
      });
      needsCover += 1;
      continue;
    }
    await reassign(student, pick.advisor._id, { coverFor: originalId });
    await CoverAssignment.create({
      absence: absence._id,
      student: student._id,
      originalAdvisor: originalId,
      chainedFrom: prev?._id ?? null,
      coveringAdvisor: pick.advisor._id,
      status: 'Active',
      declineDeadline: new Date(Date.now() + settings.declineWindowHours * HOUR),
      history: [
        {
          event: `Covered by ${pick.advisor.fullName}`,
          note: `Least busy available advisor (workload ${pick.score})${prev ? `; handed on because ${absent.fullName} went away while covering for ${info.name}` : ''}`,
        },
      ],
    });
    pick.score += weights.get(String(student._id));
    pick.covering += 1;
    if (!byCover.has(String(pick.advisor._id))) byCover.set(String(pick.advisor._id), { advisor: pick.advisor, students: [] });
    byCover.get(String(pick.advisor._id)).students.push({ student, ...info });
  }

  // One notification per covering Advisor (not one per student), and one per student
  for (const { advisor, students: list } of byCover.values()) {
    const forOthers = [...new Set(list.map((l) => l.name))];
    await notify(advisor._id, {
      title: `You are covering ${plural(list.length, 'student')} for ${forOthers.join(' and ')}`,
      message: `${forOthers.join(' and ')} ${forOthers.length > 1 ? 'are' : 'is'} away. You now advise ${list
        .map((l) => l.student.fullName)
        .join(', ')}. Open each handover to see where they stand. You can decline within ${settings.declineWindowHours} hours.`,
      type: NOTIFICATION_TYPES.COVER,
      link: '/availability',
    });
    for (const l of list) {
      await notify(l.student._id, {
        title: 'Your advisor is away',
        message: `${l.name} is away ${l.until}. ${advisor.fullName} (${advisor.email}) is your advisor meanwhile.`,
        type: NOTIFICATION_TYPES.COVER,
        link: '/home',
      });
    }
  }
  await notify(absence.advisor, {
    title: 'Your students are covered',
    message: `${plural(students.length - needsCover, 'student')} covered while you are away ${untilText(absence)}${
      needsCover ? `; ${needsCover} still need cover from the Coordinator` : ''
    }. They come back to you when you return.`,
    type: NOTIFICATION_TYPES.COVER,
    link: '/availability',
  });
  if (needsCover) await alertCoordinators(`${plural(needsCover, 'student')} of ${absent.fullName} need cover: no advisor is free.`);
  return { covered: students.length - needsCover, needsCover };
}

async function alertCoordinators(message) {
  const coordinators = await User.find({ role: ROLES.COORDINATOR, isActive: { $ne: false } }).select('_id');
  await notifyMany(
    coordinators.map((c) => c._id),
    { title: 'Advisor cover needs you', message, type: NOTIFICATION_TYPES.COVER, link: '/coverage' }
  );
}

// Ends an absence. Students go back based on their LATEST cover record:
//  - records whose real original advisor is this advisor: the student returns to them, from
//    whichever covering advisor holds them now (even if that cover was handed on)
//  - records of this absence where this advisor was only covering for someone still away: the
//    student goes back to this advisor, who covers again
// `by` is null when it ends by itself on its end date.
export async function endAbsence(absence, by = null) {
  absence.status = 'Ended';
  absence.endedAt = new Date();
  absence.endedBy = by;
  await absence.save();

  const assignments = await CoverAssignment.find({
    status: { $in: ['Active', 'Needs cover'] },
    $or: [{ originalAdvisor: absence.advisor }, { absence: absence._id }],
  })
    .populate('coveringAdvisor', 'fullName')
    .populate('student', 'fullName studentId');
  const original = await User.findById(absence.advisor).select('fullName');
  let returned = 0;
  const summaries = [];
  for (const a of assignments) {
    const student = await User.findById(a.student._id);
    const holder = String(student?.advisor);
    const prev = a.chainedFrom ? await CoverAssignment.findById(a.chainedFrom) : null;

    if (String(a.originalAdvisor) !== String(absence.advisor)) {
      // this advisor was covering the student for someone who is still away: back to this advisor
      const stillAway = await AdvisorAbsence.exists({ advisor: a.originalAdvisor, status: 'Active' });
      const holds = a.status === 'Active' ? holder === String(a.coveringAdvisor?._id) : holder === String(absence.advisor);
      if (student && prev && stillAway && holds) {
        if (holder !== String(absence.advisor)) await reassign(student, absence.advisor, { coverFor: a.originalAdvisor });
        a.status = 'Returned';
        a.history.push({ event: `${original.fullName} is back: the student returns to them (still covering)`, by });
        prev.status = 'Active';
        prev.history.push({ event: `${original.fullName} is back: covering again`, by });
        await prev.save();
        const real = await User.findById(a.originalAdvisor).select('fullName');
        if (a.coveringAdvisor) {
          await notify(a.coveringAdvisor._id, {
            title: `Cover ended: ${a.student.fullName}`,
            message: `${a.student.fullName} (${a.student.studentId}) is back with ${original.fullName}, who is covering for ${real.fullName}. Thank you for covering.`,
            type: NOTIFICATION_TYPES.COVER,
            link: `/cover/${a._id}`,
          });
        }
        await notify(student._id, {
          title: 'Your covering advisor changed',
          message: `${original.fullName} is your advisor again while ${real.fullName} is away.`,
          type: NOTIFICATION_TYPES.COVER,
          link: '/home',
        });
      } else {
        a.status = 'Ended';
        a.history.push({ event: 'Absence ended (cover record closed)', by });
      }
      a.returnedAt = new Date();
      await a.save();
      continue;
    }

    if (student && holder === String(absence.advisor)) {
      a.status = 'Returned'; // never left the original Advisor
    } else if (student && ((a.status === 'Active' && holder === String(a.coveringAdvisor?._id)) || (a.status === 'Needs cover' && prev && holder === String(prev.coveringAdvisor)))) {
      await reassign(student, absence.advisor, { coverFor: null });
      a.status = 'Returned';
      returned += 1;
      // the notes of everyone who covered this student during the absence, not only the last one
      const covers = await CoverAssignment.find({
        student: student._id,
        originalAdvisor: absence.advisor,
        returnSummary: { $ne: '' },
        assignedAt: { $gte: absence.startedAt },
      })
        .sort({ assignedAt: 1 })
        .populate('coveringAdvisor', 'fullName');
      for (const c of covers) summaries.push(`${a.student.fullName} (${c.coveringAdvisor?.fullName}): ${c.returnSummary}`);
      if (a.coveringAdvisor) {
        await notify(a.coveringAdvisor._id, {
          title: `Cover ended: ${a.student.fullName}`,
          message: `${a.student.fullName} (${a.student.studentId}) is back with ${original.fullName}. Thank you for covering.`,
          type: NOTIFICATION_TYPES.COVER,
          link: `/cover/${a._id}`,
        });
      }
      await notify(student._id, {
        title: 'Your advisor is back',
        message: `${original.fullName} is your advisor again.`,
        type: NOTIFICATION_TYPES.COVER,
        link: '/home',
      });
    } else {
      a.status = 'Ended'; // the Coordinator reassigned the student for good meanwhile
    }
    a.returnedAt = new Date();
    a.history.push({ event: a.status === 'Ended' ? 'Absence ended (student kept the new advisor)' : 'Returned to the original advisor', by });
    await a.save();
  }
  if (absence.type !== 'Busy period') {
    await notify(absence.advisor, {
      title: 'Welcome back: your students are returned',
      message: `${plural(returned, 'student')} returned to you.${summaries.length ? ` Notes from the covering advisors: ${summaries.join(' | ')}` : ''}`,
      type: NOTIFICATION_TYPES.COVER,
      link: '/availability',
    });
  }
  return { returned };
}

// ---------- declining and moving ----------

// The covering Advisor declines (within the window): the student goes to the next least busy
// Advisor. Refused when nobody else is free, so a student is never left without an advisor.
export async function declineCover(assignment, reason, by) {
  const settings = await getCoverSettings();
  const absence = await AdvisorAbsence.findById(assignment.absence);
  const declinedBy = [...assignment.declinedBy, by._id];
  const pick = pickLeastBusy(await availableAdvisors({ exclude: [absence.advisor, assignment.originalAdvisor, ...declinedBy] }));
  if (!pick) return null;

  assignment.status = 'Declined';
  assignment.declineReason = reason;
  assignment.history.push({ event: 'Declined', note: reason, by: by._id });
  await assignment.save();

  const student = await User.findById(assignment.student);
  await reassign(student, pick.advisor._id, { coverFor: assignment.originalAdvisor });
  const next = await CoverAssignment.create({
    absence: absence._id,
    student: student._id,
    originalAdvisor: assignment.originalAdvisor,
    chainedFrom: assignment.chainedFrom,
    coveringAdvisor: pick.advisor._id,
    status: 'Active',
    declineDeadline: new Date(Date.now() + settings.declineWindowHours * HOUR),
    declinedBy,
    history: [{ event: `Covered by ${pick.advisor.fullName}`, note: `${by.fullName} declined: ${reason}` }],
  });
  await notifyNewCover(next, pick.advisor, student, absence, settings);
  return next;
}

// The Coordinator moves a covered (or not yet covered) student to a chosen Advisor
export async function moveCover(assignment, advisor, by) {
  const settings = await getCoverSettings();
  const absence = await AdvisorAbsence.findById(assignment.absence);
  assignment.status = 'Reassigned';
  assignment.history.push({ event: `Moved by the Coordinator to ${advisor.fullName}`, by: by._id });
  await assignment.save();
  if (assignment.coveringAdvisor) {
    const student = await User.findById(assignment.student).select('fullName');
    await notify(assignment.coveringAdvisor, {
      title: `No longer covering ${student.fullName}`,
      message: `The Coordinator moved ${student.fullName} to ${advisor.fullName}.`,
      type: NOTIFICATION_TYPES.COVER,
      link: '/availability',
    });
  }
  const student = await User.findById(assignment.student);
  await reassign(student, advisor._id, { coverFor: assignment.originalAdvisor });
  const next = await CoverAssignment.create({
    absence: absence._id,
    student: student._id,
    originalAdvisor: assignment.originalAdvisor,
    chainedFrom: assignment.chainedFrom,
    coveringAdvisor: advisor._id,
    status: 'Active',
    declineDeadline: null, // chosen by the Coordinator: no decline window
    declinedBy: assignment.declinedBy,
    history: [{ event: `Covered by ${advisor.fullName}`, note: 'Chosen by the Coordinator', by: by._id }],
  });
  await notifyNewCover(next, advisor, student, absence, settings, { chosen: true });
  return next;
}

async function notifyNewCover(assignment, advisor, student, absence, settings, { chosen = false } = {}) {
  // the student's real advisor (not the covering advisor who went away, in a chained cover)
  const absent = await User.findById(assignment.originalAdvisor).select('fullName');
  absence = await absenceOfOriginal(assignment.originalAdvisor, absence);
  await notify(advisor._id, {
    title: `You are covering ${student.fullName} for ${absent.fullName}`,
    message: `${absent.fullName} is away ${untilText(absence)}.${
      chosen ? ' The Coordinator chose you.' : ` You can decline within ${settings.declineWindowHours} hours.`
    }`,
    type: NOTIFICATION_TYPES.COVER,
    link: `/cover/${assignment._id}`,
  });
  await notify(student._id, {
    title: 'Your covering advisor changed',
    message: `${advisor.fullName} (${advisor.email}) is your advisor while ${absent.fullName} is away.`,
    type: NOTIFICATION_TYPES.COVER,
    link: '/home',
  });
}

// ---------- the handover pack ----------

// the assignment may already be populated: always compare and look up by id
const idOf = (v) => String(v?._id ?? v);

// This cover record and the ones it took over from, newest first. The LAST one belongs to the
// real advisor's absence; the ones before it to covering advisors who went away too.
export async function coverChain(assignment) {
  const chain = [assignment];
  while (chain.at(-1).chainedFrom) {
    const prev = await CoverAssignment.findById(idOf(chain.at(-1).chainedFrom));
    if (!prev) break;
    chain.push(prev);
  }
  return chain;
}

const noteFor = (absence, studentId) => absence?.studentNotes?.get(String(studentId)) || absence?.generalNote || '';

// Everything a covering Advisor needs to pick up one student, read live each time
export async function buildHandover(assignment) {
  const originalId = idOf(assignment.originalAdvisor);
  const term = await Term.findOne({ isCurrent: true });
  const student = await User.findById(idOf(assignment.student)).select(
    'studentId fullName email major currentSemester academicStanding gpa advisingReason workflowStatus blockingStep'
  );
  const sid = student._id;
  const chain = await coverChain(assignment);
  const absence = await AdvisorAbsence.findById(idOf(chain.at(-1).absence)); // the real advisor's absence
  // what the covering advisors in between left when they went away too, oldest first
  const earlierNotes = [];
  for (let i = chain.length - 2; i >= 0; i -= 1) {
    const handedOn = await AdvisorAbsence.findById(idOf(chain[i].absence)).populate('advisor', 'fullName');
    const text = [noteFor(handedOn, sid), chain[i + 1].returnSummary].filter(Boolean).join('\n');
    if (text) earlierNotes.push({ from: handedOn?.advisor?.fullName ?? 'An earlier covering advisor', text });
  }
  const [draft, prefs, slotChanges, extraHours, removals, exitExams, plans, risk] = await Promise.all([
    term ? Schedule.findOne({ student: sid, term: term._id, kind: 'advising' }).select('status courses updatedAt') : null,
    term ? Preferences.findOne({ student: sid, term: term._id }).select('items updatedAt') : null,
    SlotChangeRequest.find({ student: sid, status: 'Pending' }).populate('course', 'code').select('course componentType createdAt'),
    ExtraHoursRequest.find({ student: sid, $or: [{ decision: 'Pending' }, { decision: 'Approved', hoursApplied: false }] })
      .populate('advisor', 'fullName')
      .select('requestedHours totalCost decision settlementStatus advisor createdAt'),
    MandatoryRemovalRequest.find({ student: sid, status: 'Pending' }).populate('course', 'code').select('course reasonType createdAt'),
    ExitExamRequest.find({ student: sid, status: 'Pending' }).populate('course', 'code').select('course createdAt'),
    GraduationPlan.find({ student: sid }).select('status advisor updatedAt'),
    RiskCase.findOne({ student: sid, status: { $ne: 'Closed' } }).select('level score reasons status warning acknowledgedAt meetingRequest'),
  ]);

  return {
    student: {
      _id: student._id,
      studentId: student.studentId,
      fullName: student.fullName,
      email: student.email,
      major: student.major,
      currentSemester: student.currentSemester,
      academicStanding: student.academicStanding,
      gpa: student.gpa ?? null,
      advisingReason: student.advisingReason ?? null,
    },
    status: { workflowStatus: student.workflowStatus, blockingStep: student.blockingStep ?? null },
    note: noteFor(absence, sid),
    earlierNotes,
    deadline: term?.advisingDeadline ?? null,
    draft: draft ? { status: draft.status, courses: draft.courses?.length ?? 0, updatedAt: draft.updatedAt } : null,
    preferences: prefs ? { count: prefs.items.length, updatedAt: prefs.updatedAt } : null,
    open: {
      slotChanges: slotChanges.map((r) => ({ _id: r._id, text: `${r.course?.code ?? 'Course'} ${r.componentType} change`, at: r.createdAt })),
      extraHours: extraHours.map((r) => ({
        _id: r._id,
        text: `${r.requestedHours} extra hours (${Number(r.totalCost).toLocaleString()} EGP): ${
          r.decision === 'Pending' ? 'waiting for the Coordinator' : r.settlementStatus
        }`,
        requestedBy: r.advisor?.fullName ?? null,
        // a pending request by the original Advisor: only they may withdraw it (Req 96), so the
        // covering Advisor can only ask them to
        canSuggestWithdraw: r.decision === 'Pending' && String(r.advisor?._id) === originalId,
        at: r.createdAt,
      })),
      removals: removals.map((r) => ({ _id: r._id, text: `Remove ${r.course?.code ?? 'a course'} (${r.reasonType})`, at: r.createdAt })),
      exitExams: exitExams.map((r) => ({ _id: r._id, text: `Exit exam for ${r.course?.code ?? 'a course'}`, at: r.createdAt })),
    },
    graduationPlan: plans.length
      ? plans.map((p) =>
          p.status === 'Draft'
            ? { status: 'Draft', note: 'A draft exists; drafts are private to the advisor who made it (Req 106).' }
            : { status: p.status, updatedAt: p.updatedAt }
        )
      : [],
    risk: risk
      ? {
          _id: risk._id,
          level: risk.level,
          score: risk.score,
          status: risk.status,
          reasons: risk.reasons.map((r) => r.text),
          warningSentAt: risk.warning?.sentAt ?? null,
          acknowledgedAt: risk.acknowledgedAt,
          meetingRequestedAt: risk.meetingRequest?.at ?? null,
        }
      : null,
  };
}

// ---------- the job: start and end absences on their dates ----------

export async function runCoverJob() {
  const today = todayDate();
  const started = [];
  for (const a of await AdvisorAbsence.find({ status: 'Scheduled', startDate: { $lte: today } })) {
    await startAbsence(a);
    started.push(a._id);
  }
  // endDate is the last day away: it ends once that day is over
  for (const a of await AdvisorAbsence.find({ status: 'Active', endDate: { $ne: null, $lt: today } })) {
    await endAbsence(a, null);
    started.push(a._id);
  }
  return started;
}
