// preferenceValidation.js — checks and cleans the preference items a student submits
// Owner: Member 6 — Advising Builder
//
// Req 57. Pure functions (no database), so the rules are easy to read and test.
// The controller adds the checks that need the database (does that group exist?).

import { DAYS } from './constants.js';

export const MAX_PREFERENCES = 20;

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const OBJECT_ID = /^[a-f\d]{24}$/i;
const DAY_KINDS = ['preferredDay', 'avoidedDay', 'dayOff'];
const TIME_KINDS = ['preferredTime', 'avoidedTime'];
const KINDS = [...DAY_KINDS, ...TIME_KINDS, 'preferredGroup'];

// raw: the `items` array from the request body.
// Returns { items, errors }. Use `items` only when `errors` is empty.
// Priority: send a priority on every item (1 = most important) or on none;
// with none, the order of the list is the priority.
export function cleanPreferenceItems(raw) {
  const errors = [];

  if (!Array.isArray(raw) || raw.length === 0) {
    return { items: [], errors: ['Add at least one preference before saving'] };
  }
  if (raw.length > MAX_PREFERENCES) {
    return { items: [], errors: [`You can save at most ${MAX_PREFERENCES} preferences`] };
  }

  const entries = []; // { item, rawPriority, label }
  raw.forEach((r, i) => {
    const label = `Preference ${i + 1}`;
    if (!r || typeof r !== 'object' || Array.isArray(r)) {
      errors.push(`${label} is not valid`);
      return;
    }
    if (!KINDS.includes(r.kind)) {
      errors.push(`${label}: choose a valid type`);
      return;
    }

    const item = { kind: r.kind };
    if (DAY_KINDS.includes(r.kind)) {
      if (!DAYS.includes(r.day)) {
        errors.push(`${label}: choose a day`);
        return;
      }
      item.day = r.day;
    } else if (TIME_KINDS.includes(r.kind)) {
      if (!TIME.test(r.from ?? '') || !TIME.test(r.to ?? '')) {
        errors.push(`${label}: use times like 08:15`);
        return;
      }
      if (r.from >= r.to) {
        errors.push(`${label}: the end time must be after the start time`);
        return;
      }
      item.from = r.from;
      item.to = r.to;
    } else {
      // preferredGroup
      if (!OBJECT_ID.test(String(r.course ?? ''))) {
        errors.push(`${label}: choose a course`);
        return;
      }
      const group = Number(r.groupNumber);
      if (!Number.isInteger(group) || group < 1) {
        errors.push(`${label}: choose a group number`);
        return;
      }
      item.course = String(r.course);
      item.groupNumber = group;
    }
    entries.push({ item, rawPriority: r.priority, label });
  });

  // ----- priorities -----
  const given = entries.filter((e) => e.rawPriority !== undefined && e.rawPriority !== null && e.rawPriority !== '');
  if (given.length === 0) {
    entries.forEach((e, i) => { e.item.priority = i + 1; });
  } else if (given.length !== entries.length) {
    errors.push('Give every preference a priority, or none of them');
  } else {
    const seen = new Set();
    entries.forEach((e) => {
      const p = Number(e.rawPriority);
      if (!Number.isInteger(p) || p < 1) errors.push(`${e.label}: priority must be a whole number from 1`);
      else if (seen.has(p)) errors.push(`${e.label}: priority ${p} is already used`);
      else { seen.add(p); e.item.priority = p; }
    });
  }

  // ----- duplicates and contradictions -----
  const keys = new Set();
  entries.forEach((e) => {
    const { priority, ...rest } = e.item;
    const key = JSON.stringify(rest);
    if (keys.has(key)) errors.push(`${e.label} repeats another preference`);
    keys.add(key);
  });
  const wanted = new Set(entries.filter((e) => ['preferredDay', 'dayOff'].includes(e.item.kind)).map((e) => e.item.day));
  entries
    .filter((e) => e.item.kind === 'avoidedDay' && wanted.has(e.item.day))
    .forEach((e) => errors.push(`${e.label}: ${e.item.day} cannot be both wanted and avoided`));

  const items = entries.map((e) => e.item).sort((a, b) => (a.priority ?? 0) - (b.priority ?? 0));
  return { items, errors };
}