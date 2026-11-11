// secretBox.js — encrypt / decrypt small secrets before they go in the database
// Owner: Member 4 (Req 116: calendar refresh tokens)
//
//   const stored = sealSecret('1//0g...');   // "v1:<iv>:<tag>:<data>" (base64)
//   const plain  = openSecret(stored);
//
// AES-256-GCM. The key is CALENDAR_TOKEN_KEY (64 hex characters) from .env,
// or, if that is not set, one derived from JWT_SECRET. Changing the key makes
// existing connections unreadable, so students simply connect again.

import crypto from 'node:crypto';

function key() {
  const hex = process.env.CALENDAR_TOKEN_KEY;
  if (hex) {
    if (!/^[0-9a-fA-F]{64}$/.test(hex)) throw new Error('CALENDAR_TOKEN_KEY must be 64 hex characters');
    return Buffer.from(hex, 'hex');
  }
  if (!process.env.JWT_SECRET) throw new Error('JWT_SECRET is not set in .env');
  return crypto.createHash('sha256').update(`${process.env.JWT_SECRET}:calendar-tokens`).digest();
}

export function sealSecret(plain) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key(), iv);
  const data = Buffer.concat([cipher.update(String(plain), 'utf8'), cipher.final()]);
  return ['v1', iv.toString('base64'), cipher.getAuthTag().toString('base64'), data.toString('base64')].join(':');
}

export function openSecret(stored) {
  const [version, iv, tag, data] = String(stored).split(':');
  if (version !== 'v1' || !iv || !tag || !data) throw new Error('Unreadable secret');
  const decipher = crypto.createDecipheriv('aes-256-gcm', key(), Buffer.from(iv, 'base64'));
  decipher.setAuthTag(Buffer.from(tag, 'base64'));
  return Buffer.concat([decipher.update(Buffer.from(data, 'base64')), decipher.final()]).toString('utf8');
}
