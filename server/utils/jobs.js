// jobs.js — background tasks that run on a timer
// Owner: Member 1 — Scrum & Integration
//
// Started once from server.js after the database connects. Each job runs
// immediately and then every 24 hours.

import { sendProbationWarnings } from './probationWarning.js';
import { sendAdvisingReminders } from './advisingReminders.js';
import { runEarlyWarning } from './riskRules.js'; // Sprint 3: early-warning system (Member 3)
import { runCoverJob } from './advisorCover.js'; // Sprint 3: advisor cover (Member 3)

const DAY = 24 * 60 * 60 * 1000;

function every(ms, name, task) {
  const run = async () => {
    try {
      const result = await task();
      if (Array.isArray(result) && result.length) console.log(`[job] ${name}: ${result.length} sent`);
    } catch (err) {
      console.error(`[job] ${name} failed:`, err.message);
    }
  };
  run();
  setInterval(run, ms).unref();
}

export default function startJobs() {
  if (process.env.DISABLE_JOBS === 'true') return;
  every(DAY, 'probation warnings (Req 118)', sendProbationWarnings);
  every(DAY, 'advising deadline reminders (Req 121)', () => sendAdvisingReminders());
  every(DAY, 'early-warning follow-up reminders (Sprint 3)', runEarlyWarning); // also re-scores at-risk students
  every(60 * 60 * 1000, 'advisor cover (Sprint 3)', runCoverJob); // hourly: starts and ends absences on their dates
}
