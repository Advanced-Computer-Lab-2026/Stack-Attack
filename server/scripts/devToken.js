// devToken.js — prints a login token for any account, for testing in Postman
// Owner: Member 1 — Scrum & Integration
//
//   npm run token -- rania.mahmoud@guc.edu.eg
//
// Then in Postman: Authorization tab -> Bearer Token -> paste it.
// This lets everyone test their protected routes before the real login
// (Member 2) is finished. Development only.

import 'dotenv/config';
import mongoose from 'mongoose';
import User from '../models/User.js';
import { signToken } from '../middleware/auth.js';

const email = process.argv[2];
if (!email) {
  console.error('Usage: npm run token -- <email>');
  process.exit(1);
}

await mongoose.connect(process.env.MONGO_URI);
const user = await User.findOne({ email: email.toLowerCase() });
if (!user) console.error(`No user with email ${email}. Did you run npm run seed?`);
else console.log(`\n${user.fullName} (${user.role})\n\n${signToken(user)}\n`);
await mongoose.disconnect();
