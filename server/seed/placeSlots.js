// placeSlots.js — picks clash-free lecture / tutorial / lab slots for a course (seed only)
// Owner: Member 1 — Scrum & Integration (shared by seed.js and sprint2Records.js)
//
// Same counting rule as the app (Req 79): 2 hours = 1 session, so a course with
// 4 tutorial hours needs 2 tutorial sessions, taken from ONE tutorial group.

import { slotsClash } from '../models/Slot.js';

const COMPONENTS = [
  ['lecture', 'lectureHours'],
  ['tutorial', 'tutorialHours'],
  ['lab', 'labHours'],
];

// The slots to take for `course` from `offering`, none clashing with `taken` (slots already
// in the timetable) and none full. Returns null when some component cannot be placed.
export function pickSlots(offering, course, taken) {
  const picked = [];
  for (const [type, hoursField] of COMPONENTS) {
    const needed = Math.ceil((course[hoursField] ?? 0) / 2);
    if (needed === 0) continue;
    const groups = [...new Set(offering.slots.filter((s) => s.type === type).map((s) => s.groupNumber))];
    const fits = groups
      .map((g) => offering.slots.filter((s) => s.type === type && s.groupNumber === g).slice(0, needed))
      .find((slots) =>
        slots.length === needed &&
        slots.every((s) => s.assignedCount < s.capacity && [...taken, ...picked].every((t) => !slotsClash(s, t))));
    if (!fits) return null;
    picked.push(...fits);
  }
  return picked;
}
