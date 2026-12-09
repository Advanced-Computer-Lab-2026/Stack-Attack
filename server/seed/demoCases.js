// demoCases.js — a ready-made example of every situation the five Sprint 3 features can be in,
// so any case a client asks for can be opened straight away. Run by seed/seed.js at the end of a
// full reseed. It uses the real feature code (startAbsence, declineCover, endAbsence), so the data
// is exactly what the screens would produce.
//
// It is NOT meant for a database that already has real data: it changes cases, adds plans and
// marks advisors away. Run `npm run seed` (a full reset) to get it.
//
// What you get (see docs in the seed summary printed by seed.js):
//   Early warning   Salma High/Open; Omar High/Acknowledged + meeting request + follow-up tomorrow;
//                   Mariam Medium/Contacted; Hassan Closed (Improved); Farida Medium with no advisor
//   What-if planner Omar: shared plan with "changes suggested" + a private lighter plan
//                   Salma: shared plan awaiting a reply + shared plan already approved
//                   Mostafa (regular student): private plan, cannot share
//   Advisor cover   Mohamed away now (cover declined once and handed on, with handover notes)
//                   Sherif on a busy period; Yasmine away from next month (scheduled)
//                   Heba's sick leave ended (student back, with the covering advisor's summary)
//                   Dina is NOT away: mark her away live to show the whole flow
//   Find another class / Insights need nothing extra: they read the schedules and grades above.

import 'dotenv/config';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import mongoose from 'mongoose';
import User from '../models/User.js';
import RiskCase from '../models/RiskCase.js';
import PlannerScenario from '../models/PlannerScenario.js';
import AdvisorAbsence from '../models/AdvisorAbsence.js';
import CoverAssignment from '../models/CoverAssignment.js';
import AssessmentGrade from '../models/AssessmentGrade.js';
import notify, { notifyMany } from '../utils/notify.js';
import { NOTIFICATION_TYPES, ROLES } from '../utils/constants.js';
import { autoPlace, scenarioPlace } from '../utils/planRules.js';
import { loadContext } from '../controllers/plannerController.js';
import { evaluateRisk } from '../utils/riskRules.js';
import { startAbsence, endAbsence, declineCover, todayDate } from '../utils/advisorCover.js';

const DAY = 24 * 60 * 60 * 1000;
const ago = (days) => new Date(Date.now() - days * DAY);
const inDays = (days) => new Date(Date.now() + days * DAY);
const dayFromNow = (days) => new Date(todayDate().getTime() + days * DAY);

const byEmail = async (email) => {
  const u = await User.findOne({ email });
  if (!u) throw new Error(`demoCases: ${email} is missing; run a full seed first`);
  return u;
};
const caseOf = (student) => RiskCase.findOne({ student: student._id, status: { $ne: 'Closed' } });

// ---------------------------------------------------------------- early warning
async function seedRiskStates() {
  // Farida (no advisor) is struggling this term: lower her in-term grades and score everyone again,
  // so a case with no advisor is always there to show. (Nobody is notified by this check.)
  const struggling = await User.findOne({ email: /^farida\./ });
  if (struggling) {
    await AssessmentGrade.updateMany({ student: struggling._id }, { $set: { score: 48 } });
    await evaluateRisk({ notifyAdvisors: false });
  }
  const [dina, yasmine, heba] = await Promise.all(['dina.fathy', 'yasmine.adel', 'heba.samy'].map((n) => byEmail(`${n}@guc.edu.eg`)));
  const [omar, mariam, hassan, farida] = await Promise.all(
    ['omar.hassan', 'mariam.lotfy', 'hassan.ragab', 'farida.zaki'].map((n) => User.findOne({ email: new RegExp(`^${n.split('.')[0]}\\.`) }))
  );

  // Omar: warned 4 days ago, read it, asked for a meeting, met the advisor; follow-up is tomorrow
  const c1 = omar && (await caseOf(omar));
  if (c1) {
    c1.status = 'Acknowledged';
    c1.warning = {
      template: 'Academic probation',
      subject: 'Your academic standing this term',
      message: 'Your GPA is below the probation line and several courses are not passed yet. Please read the reasons and book a meeting with me this week.',
      sentAt: ago(4),
      sentBy: dina._id,
    };
    c1.acknowledgedAt = ago(3);
    c1.meetingRequest = { note: 'Can we meet on Sunday after the lecture?', at: ago(3) };
    c1.actions.push({ type: 'Meeting held', note: 'Agreed a lighter load next term and a weekly check-in on his in-term grades.', nextFollowUp: dayFromNow(1), by: dina._id, at: ago(1) });
    c1.history.push(
      { event: 'Warning sent', note: 'Your academic standing this term', by: dina._id, at: ago(4) },
      { event: 'Acknowledged by the student', by: omar._id, at: ago(3) },
      { event: 'Meeting requested by the student', note: 'Can we meet on Sunday after the lecture?', by: omar._id, at: ago(3) },
      { event: 'Action: Meeting held', note: 'Agreed a lighter load next term and a weekly check-in on his in-term grades.', by: dina._id, at: ago(1) }
    );
    await c1.save();
    await notify(omar._id, { title: 'Your academic standing this term', message: `${dina.fullName} sent you an academic warning. Open it to see the reasons and what to do next.`, type: NOTIFICATION_TYPES.RISK, link: '/home' });
  }

  // Mariam: warned 2 days ago, has not opened it yet
  const c2 = mariam && (await caseOf(mariam));
  if (c2) {
    c2.status = 'Contacted';
    c2.warning = {
      template: 'Academic probation',
      subject: 'Your academic probation',
      message: 'You are on academic probation for a second semester. Please open the warning to see the reasons, and reply to book a meeting.',
      sentAt: ago(2),
      sentBy: yasmine._id,
    };
    c2.history.push({ event: 'Warning sent', note: 'Your academic probation', by: yasmine._id, at: ago(2) });
    await c2.save();
    await notify(mariam._id, { title: 'Your academic probation', message: `${yasmine.fullName} sent you an academic warning. Open it to see the reasons and what to do next.`, type: NOTIFICATION_TYPES.RISK, link: '/home' });
  }

  // Hassan: a finished case (closed as Improved), for the "Closed" filter and the history view
  const c3 = hassan && (await caseOf(hassan));
  if (c3) {
    c3.status = 'Closed';
    c3.outcome = 'Improved';
    c3.closingNote = 'Passed the re-sit and his in-term average is back above 60%.';
    c3.closedAt = ago(6);
    c3.closedBy = heba._id;
    c3.warning = { template: null, subject: 'Checking in on your results', message: 'Please come and see me about your results.', sentAt: ago(20), sentBy: heba._id };
    c3.actions.push({ type: 'Phone call', note: 'Spoke to him about the re-sit.', by: heba._id, at: ago(14) });
    c3.history.push(
      { event: 'Warning sent', note: 'Checking in on your results', by: heba._id, at: ago(20) },
      { event: 'Action: Phone call', note: 'Spoke to him about the re-sit.', by: heba._id, at: ago(14) },
      { event: 'Closed: Improved', note: c3.closingNote, by: heba._id, at: ago(6) }
    );
    await c3.save();
  }

  // Farida has no advisor: her case is only visible to Coordinators, who are told about it
  const c4 = farida && (await caseOf(farida));
  if (c4) {
    const coordinators = (await User.find({ role: ROLES.COORDINATOR, isActive: { $ne: false } }).select('_id')).map((u) => u._id);
    await notifyMany(coordinators, {
      title: `Medium-risk student with no advisor: ${farida.fullName}`,
      message: `${farida.fullName} (${farida.studentId}) is Medium risk but has no advisor, so no advisor can see this case. Assign an advisor.`,
      type: NOTIFICATION_TYPES.RISK,
      link: `/at-risk/${c4._id}`,
    });
  }
}

// ---------------------------------------------------------------- what-if planner
async function plan(student, kind) {
  const ctx = await loadContext(student, '6');
  if (kind === 'original') return autoPlace(ctx);
  return scenarioPlace({ ...ctx, type: kind }).placements;
}

async function seedPlans() {
  const [omar, salma, mostafa] = await Promise.all(['omar.hassan', 'salma.nabil', 'mostafa.ibrahim'].map((n) => byEmail(`${n}@student.guc.edu.eg`)));
  const dina = await byEmail('dina.fathy@guc.edu.eg');
  const reply = (status, text, daysAgo) => ({ by: dina._id, byName: dina.fullName, status, text, at: ago(daysAgo) });

  const docs = [
    { student: omar._id, name: 'Original plan', terms: '6', placements: await plan(omar, 'original'), sharedAt: ago(3),
      responses: [reply('changes', 'Please move one of the heavy courses to next term; with your GPA I would keep this term lighter.', 2)] },
    { student: omar._id, name: 'Lighter next term', terms: '6', placements: await plan(omar, 'h18') },
    { student: salma._id, name: 'Graduate a term earlier', terms: '6', placements: await plan(salma, 'early'), sharedAt: ago(1) }, // waiting for a reply
    { student: salma._id, name: 'Light load', terms: '6', placements: await plan(salma, 'h18'), sharedAt: ago(5),
      responses: [reply('approved', 'Good plan. Register these courses.', 4)] },
    { student: mostafa._id, name: 'Original plan', terms: '6', placements: await plan(mostafa, 'original') }, // a regular student cannot share
  ];
  await PlannerScenario.insertMany(docs);
  const dinaNote = { title: 'A student shared a what-if plan', type: NOTIFICATION_TYPES.PLANNER ?? NOTIFICATION_TYPES.ADVISING, link: '/shared-plans' };
  await notify(dina._id, { ...dinaNote, message: `${omar.fullName} shared the plan "Original plan" with you.` });
  return docs.length;
}

// ---------------------------------------------------------------- advisor cover
async function seedCover() {
  const [dina, sherif, yasmine, mohamed, heba] = await Promise.all(['dina.fathy', 'sherif.nagy', 'yasmine.adel', 'mohamed.ezzat', 'heba.samy'].map((n) => byEmail(`${n}@guc.edu.eg`)));
  const coordinator = await byEmail('rania.mahmoud@guc.edu.eg');

  // 1. Heba's sick leave: already over, so her student is back and the cover has a return summary
  const past = await AdvisorAbsence.create({
    advisor: heba._id, type: 'Sick leave', startDate: dayFromNow(-12), endDate: dayFromNow(-9), reason: 'Flu',
    generalNote: 'Check each student\'s in-term grades before approving any change.', createdBy: heba._id, status: 'Scheduled',
  });
  await startAbsence(past);
  await endAbsence(await AdvisorAbsence.findById(past._id), heba._id);
  await CoverAssignment.updateMany(
    { absence: past._id, status: 'Returned' },
    { $set: { returnSummary: 'Met the student once. Their in-term grades are improving and they only need to confirm the schedule. No pending requests.' } }
  );
  await AdvisorAbsence.updateOne({ _id: past._id }, { $set: { startedAt: ago(12), endedAt: ago(9) } });
  await CoverAssignment.updateMany({ absence: past._id }, { $set: { returnedAt: ago(9) } });

  // 2. Sherif is busy: keeps his students, takes no new ones
  const busy = await AdvisorAbsence.create({
    advisor: sherif._id, type: 'Busy period', startDate: dayFromNow(0), endDate: dayFromNow(10), reason: 'Exam supervision',
    createdBy: sherif._id, status: 'Scheduled',
  });
  await startAbsence(busy);

  // 3. Mohamed is away now; his student is covered, and the first covering advisor declined
  const ahmed = await User.findOne({ advisor: mohamed._id, role: ROLES.STUDENT, studentType: 'advising' });
  const away = await AdvisorAbsence.create({
    advisor: mohamed._id, type: 'Planned leave', startDate: dayFromNow(0), endDate: dayFromNow(14), reason: 'Conference abroad',
    generalNote: 'Please do not approve extra hours without asking the Coordinator.',
    studentNotes: ahmed ? { [String(ahmed._id)]: 'Final-year student; his graduation plan is waiting for the Coordinator.' } : {},
    createdBy: coordinator._id, status: 'Scheduled',
  });
  await startAbsence(away);
  const first = await CoverAssignment.findOne({ absence: away._id, status: 'Active' });
  if (first) {
    const coverer = await User.findById(first.coveringAdvisor);
    await declineCover(first, 'I have too many students this week', coverer);
  }

  // 4. Yasmine's leave is booked for next month: shows under Absences as Scheduled
  await AdvisorAbsence.create({
    advisor: yasmine._id, type: 'Planned leave', startDate: dayFromNow(30), endDate: dayFromNow(37), reason: 'Holiday',
    createdBy: yasmine._id, status: 'Scheduled',
  });
  return { absences: await AdvisorAbsence.countDocuments(), covers: await CoverAssignment.countDocuments(), dina: dina.fullName };
}

export async function seedDemoCases() {
  await seedRiskStates();
  const plans = await seedPlans();
  const cover = await seedCover();
  return { plans, ...cover };
}

// node seed/demoCases.js  (on a database that was just seeded)
if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url))) {
  await mongoose.connect(process.env.MONGO_URI);
  console.log(await seedDemoCases());
  await mongoose.disconnect();
}
