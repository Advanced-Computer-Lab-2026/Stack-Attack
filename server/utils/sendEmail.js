// sendEmail.js — sends reset codes and advisor emails
// Owner: Whole team (shared)
//
// Usage:
//   import sendEmail from '../utils/sendEmail.js';
//   await sendEmail({ to: user.email, subject: 'Your reset code', text: `Code: ${otp}` });
//
// If SMTP_HOST is not set in .env, emails are printed to the server
// console instead of being sent, so everyone can develop without an
// email account. Set the SMTP_* values for the real demo.

import nodemailer from 'nodemailer';

let transporter = null;

function getTransporter() {
  if (!process.env.SMTP_HOST) return null;
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT) || 587,
      secure: Number(process.env.SMTP_PORT) === 465,
      auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
    });
  }
  return transporter;
}

export default async function sendEmail({ to, subject, text, html }) {
  const t = getTransporter();
  if (!t) {
    console.log('\n----- EMAIL (not sent: SMTP_HOST is not set) -----');
    console.log(`To: ${to}\nSubject: ${subject}\n\n${text || html}`);
    console.log('--------------------------------------------------\n');
    return;
  }
  await t.sendMail({ from: process.env.EMAIL_FROM || process.env.SMTP_USER, to, subject, text, html });
}
