// earlyWarning.js — demo data for the early-warning system. Run: npm run seed:early-warning
// Owner: Member 3 — Sprint 3 extra feature
//
// ADD-ONLY and safe on a shared database: it never deletes anything. It makes sure the
// risk settings exist, scores every advising student with the rules in utils/riskRules.js
// and opens a case for each one at Medium or High risk (no notifications are sent).
// Running it again only refreshes the open cases.
//
// For the in-term rule ("struggling this term") the students need in-term grades, so
// run `npm run seed:assessments` first on a database that does not have them yet.
// seed/seed.js calls seedEarlyWarning() at the end of a full reseed.

import 'dotenv/config';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import mongoose from 'mongoose';
import RiskCase from '../models/RiskCase.js';
import { evaluateRisk, getRiskSettings } from '../utils/riskRules.js';

export async function seedEarlyWarning() {
  await getRiskSettings(); // the default rules and thresholds
  const summary = await evaluateRisk({ notifyAdvisors: false });
  const byLevel = await RiskCase.aggregate([{ $match: { status: { $ne: 'Closed' } } }, { $group: { _id: '$level', n: { $sum: 1 } } }]);
  return { ...summary, byLevel: Object.fromEntries(byLevel.map((l) => [l._id, l.n])) };
}

async function main() {
  await mongoose.connect(process.env.MONGO_URI);
  console.log(`Scoring advising students in "${mongoose.connection.name}"...`);
  const s = await seedEarlyWarning();
  console.log(
    `Done: ${s.evaluated} students scored, ${s.opened} new case(s), ${s.updated} updated. Open cases: ${
      Object.entries(s.byLevel).map(([level, n]) => `${n} ${level}`).join(', ') || 'none'
    }.`
  );
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  main()
    .catch((err) => {
      console.error(err);
      process.exitCode = 1;
    })
    .finally(() => mongoose.disconnect());
}
