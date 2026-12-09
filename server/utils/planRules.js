// planRules.js — the rules behind the What-if planner (pure functions, no database)
//
// A student tries course combinations for their next terms. These functions check the
// plan and describe the impact, using the same rules the rest of the app uses:
//  - prerequisites: a course needs each prerequisite passed (or in progress) already,
//    or placed in an EARLIER term of the plan
//  - credit hours: each term has a limit (utils/creditHours.js allowedHours)
//  - offering season: a Winter-only course cannot be placed in a Summer term
//  - workload: courses few past students passed are "hard"; two in a term is heavy
//  - GPA and probation: German scale, 3.70 or above is probation (Req 59)
// Nothing here is saved. The controller loads the data and calls these.

export const PROBATION_GPA_LINE = 3.7;
export const HARD_PASS_RATE = 65; // below this, past students mostly failed it
const DEFAULT_PASS_RATE = 75; // used when too few past grades exist to tell
const CLOSE_TO_LIMIT = 0.85; // a term this full is "moderate" workload

const hoursOf = (courses) => courses.reduce((sum, c) => sum + c.hours, 0);
const termLabel = (t) => `${t.season} ${t.academicYear}`;
const isHard = (course) => (course.passRate ?? DEFAULT_PASS_RATE) < HARD_PASS_RATE;
const offeredIn = (course, term) => course.offeringSeason === 'Any' || !course.offeringSeason || course.offeringSeason === term.season;

// prerequisites of `course` that are not satisfied when it sits in term `t`
// (a prerequisite is satisfied if it is already done, or placed in an earlier term)
function unmetPrerequisites(course, t, placements, courseByCode, doneCodes) {
  return course.prerequisites.filter((code) => {
    if (doneCodes.has(code)) return false;
    const pre = courseByCode.get(code);
    if (!pre) return true; // not done and not in the plan: it cannot be satisfied
    const preTerm = placements[pre.id];
    return !(preTerm !== undefined && preTerm < t);
  });
}

// The "original plan": every course in the earliest term where its prerequisites are
// met, it is offered, and the term still has room. Earlier-semester courses go first.
// `fixed` = courses already placed ({ courseId: termIndex }) that must stay put.
// `extraHours` = extra room added to every term (used to look for a faster plan).
// Returns { [courseId]: termIndex }. A course that fits nowhere is left out.
// `critical` = start the longest prerequisite chains first (finds faster plans).
// How many courses in a row depend on this one (its longest chain of dependents)
function chainDepths(courses) {
  const byCode = new Map(courses.map((c) => [c.code, c]));
  const memo = new Map();
  const depth = (course, seen = new Set()) => {
    if (memo.has(course.id)) return memo.get(course.id);
    if (seen.has(course.id)) return 0; // a prerequisite loop in the data: stop here
    seen.add(course.id);
    const best = courses.filter((d) => d.prerequisites.includes(course.code) && byCode.has(d.code)).reduce((m, d) => Math.max(m, 1 + depth(d, seen)), 0);
    seen.delete(course.id);
    memo.set(course.id, best);
    return best;
  };
  return new Map(courses.map((c) => [c.id, depth(c)]));
}

export function autoPlace({ courses, terms, doneCodes, fixed = {}, extraHours = 0, critical = false }) {
  const courseByCode = new Map(courses.map((c) => [c.code, c]));
  const placements = { ...fixed };
  const hours = terms.map(() => 0);
  courses.forEach((c) => {
    if (placements[c.id] !== undefined) hours[placements[c.id]] += c.hours;
  });
  const depths = critical ? chainDepths(courses) : null;
  let left = courses
    .filter((c) => placements[c.id] === undefined)
    .sort((a, b) => (critical ? depths.get(b.id) - depths.get(a.id) : 0) || (a.semester ?? 99) - (b.semester ?? 99) || a.code.localeCompare(b.code));

  let progress = true;
  while (left.length && progress) {
    progress = false;
    left = left.filter((course) => {
      let min = 0;
      for (const code of course.prerequisites) {
        if (doneCodes.has(code)) continue;
        const pre = courseByCode.get(code);
        if (!pre || placements[pre.id] === undefined) return true; // wait for its prerequisite
        min = Math.max(min, placements[pre.id] + 1);
      }
      for (let t = min; t < terms.length; t += 1) {
        if (offeredIn(course, terms[t]) && hours[t] + course.hours <= terms[t].limit + extraHours) {
          placements[course.id] = t;
          hours[t] += course.hours;
          progress = true;
          return false;
        }
      }
      return true;
    });
  }
  return placements;
}

// Ready-made scenarios for the quick buttons. Returns { placements, note }.
//  'h18'   -> a light first term of at most 18 hours; the rest follows the original plan
//  'early' -> the smallest overload (up to 6 extra hours a term) that finishes a term sooner
export function scenarioPlace({ courses, terms, doneCodes, type }) {
  const original = autoPlace({ courses, terms, doneCodes });
  if (type === 'h18') {
    const cap = Math.min(18, terms[0].limit);
    const fixed = {};
    let hours = 0;
    const candidates = courses
      .filter((c) => offeredIn(c, terms[0]) && c.prerequisites.every((code) => doneCodes.has(code)))
      .sort((a, b) => (a.semester ?? 99) - (b.semester ?? 99) || a.code.localeCompare(b.code));
    for (const c of candidates) {
      if (hours + c.hours <= cap) {
        fixed[c.id] = 0;
        hours += c.hours;
      }
    }
    // the first term is capped too, so the rest of the plan cannot fill it back up
    const capped = terms.map((t, i) => (i === 0 ? { ...t, limit: cap } : t));
    return { placements: autoPlace({ courses, terms: capped, doneCodes, fixed }), note: null };
  }
  if (type === 'early') {
    const baseIndex = graduationIndex(courses, original, terms);
    // the smallest overload that finishes sooner; starting the longest prerequisite chains first can help even with no extra hours
    for (const extra of [0, 3, 6]) {
      const placements = autoPlace({ courses, terms, doneCodes, extraHours: extra, critical: true });
      const index = graduationIndex(courses, placements, terms);
      if (index !== null && (baseIndex === null || index < baseIndex)) {
        const extraText = extra ? ` by allowing up to ${extra} extra hours in a term (extra hours are charged)` : '';
        const note = baseIndex === null
          ? `Every course fits in the terms shown${extraText}, which your original plan does not manage. Choose "Until graduation" to see the exact graduation term.`
          : extra ? `Finishes a term earlier${extraText}.` : null;
        return { placements, note };
      }
    }
    return { placements: original, note: earlyBlocker(courses, terms, baseIndex) };
  }
  return { placements: original, note: null };
}

// Why no faster plan exists: the longest prerequisite chain, or the number of hours left
function earlyBlocker(courses, terms, baseIndex) {
  const length = baseIndex === null ? terms.length : baseIndex + 1; // terms the original plan uses
  const depths = chainDepths(courses);
  const top = courses.reduce((best, c) => (depths.get(c.id) > (depths.get(best.id) ?? -1) ? c : best), courses[0]);
  const chain = top ? depths.get(top.id) + 1 : 0;
  if (chain >= length && chain > 1) {
    return `Your original plan is already the fastest possible: ${top.code} starts a chain of ${chain} courses that each need the one before, so ${chain} terms are the minimum.`;
  }
  return 'Your original plan is already the fastest possible: even with up to 6 extra hours a term, prerequisites and the seasons some courses are offered in stop you finishing sooner.';
}

// Index of the last term that has a course, or null if anything is unplaced
function graduationIndex(courses, placements, terms) {
  if (courses.some((c) => placements[c.id] === undefined || placements[c.id] >= terms.length)) return null;
  return Math.max(...courses.map((c) => placements[c.id]));
}

// Checks a plan. `student` = { gpa, earnedHours, onProbation }. Returns everything the page shows.
export function evaluatePlan({ courses, terms, doneCodes, placements, student }) {
  const courseByCode = new Map(courses.map((c) => [c.code, c]));
  const baseline = autoPlace({ courses, terms, doneCodes });
  const baselineIndex = graduationIndex(courses, baseline, terms);

  const issues = [];
  for (const course of courses) {
    const t = placements[course.id];
    if (t === undefined || t >= terms.length) {
      issues.push({ courseId: course.id, code: course.code, text: `${course.code} is not placed in any of the terms shown.` });
      continue;
    }
    for (const code of unmetPrerequisites(course, t, placements, courseByCode, doneCodes)) {
      const failed = courseByCode.get(code)?.repeat ? ' (you failed it)' : '';
      issues.push({ courseId: course.id, code: course.code, text: `${course.code} needs ${code} first${failed}. Place it in a later term than ${code}.` });
    }
    if (!offeredIn(course, terms[t])) {
      issues.push({ courseId: course.id, code: course.code, text: `${course.code} is only offered in ${course.offeringSeason} terms, not ${terms[t].season}.` });
    }
  }

  const termSummaries = terms.map((term, index) => {
    const inTerm = courses.filter((c) => placements[c.id] === index);
    const hours = hoursOf(inTerm);
    const hard = inTerm.filter(isHard).length;
    const over = hours > term.limit;
    let workload = 'Light';
    if (over || hard >= 2) workload = 'Heavy';
    else if (hours >= term.limit * CLOSE_TO_LIMIT || hard === 1) workload = 'Moderate';
    return { index, label: termLabel(term), limit: term.limit, hours, over, hardCount: hard, workload, courseIds: inTerm.map((c) => c.id) };
  });

  // GPA after the first planned term (German scale: lower is better). Each course's
  // likely points blend how hard it was for past students with the student's own GPA.
  const first = courses.filter((c) => placements[c.id] === 0);
  const firstHours = hoursOf(first);
  const studentGpa = student.gpa ?? 2.5;
  let likelyTerm = 0;
  for (const c of first) {
    const byCourse = 1.7 + (100 - (c.passRate ?? DEFAULT_PASS_RATE)) / 30;
    likelyTerm += (0.5 * byCourse + 0.5 * studentGpa) * c.hours;
  }
  likelyTerm = firstHours ? likelyTerm / firstHours : studentGpa;
  const cumulative = (termGpa) => (studentGpa * student.earnedHours + termGpa * firstHours) / Math.max(1, student.earnedHours + firstHours);
  const round2 = (n) => Math.round(n * 100) / 100;
  const gpa = {
    best: round2(cumulative(Math.max(0.7, likelyTerm - 0.6))),
    likely: round2(cumulative(likelyTerm)),
    worst: round2(cumulative(Math.min(5, likelyTerm + 1.1))),
    line: PROBATION_GPA_LINE,
  };
  let risk = 'None';
  if (gpa.likely >= PROBATION_GPA_LINE) risk = 'High';
  else if (gpa.worst >= PROBATION_GPA_LINE) risk = 'Medium';
  else if (gpa.worst >= PROBATION_GPA_LINE - 0.2) risk = 'Low';

  const index = graduationIndex(courses, placements, terms);
  const deltaTerms = index !== null && baselineIndex !== null ? index - baselineIndex : null;
  const graduation = {
    index,
    label: index === null ? null : termLabel(terms[index]),
    baselineLabel: baselineIndex === null ? null : termLabel(terms[baselineIndex]),
    deltaTerms,
  };

  // plain-language summary: level is 'bad', 'warn', 'good' or 'info'
  const messages = issues.map((i) => ({ level: 'bad', text: i.text }));
  termSummaries.filter((t) => t.over).forEach((t) => messages.push({ level: 'bad', text: `${t.label}: ${t.hours} hours is ${t.hours - t.limit} over your ${t.limit}-hour allowance. You would need an extra-hours request, and extra hours are charged.` }));
  if (index === null) messages.push({ level: 'bad', text: 'Some courses do not fit in the terms shown, so graduation is later than this view. Show terms until graduation to see when.' });
  else if (deltaTerms < 0) messages.push({ level: 'good', text: `You would graduate ${Math.abs(deltaTerms)} ${Math.abs(deltaTerms) === 1 ? 'term' : 'terms'} earlier, in ${graduation.label}, but a term gets heavier.` });
  else if (deltaTerms > 0) messages.push({ level: 'bad', text: `This delays graduation to ${graduation.label}.` });
  else messages.push({ level: 'info', text: 'Graduation stays on the original date.' });
  const firstSummary = termSummaries[0];
  if (firstSummary.hardCount >= 2) messages.push({ level: 'warn', text: `${firstSummary.hardCount} hard courses in ${firstSummary.label} is a heavy workload.` });
  if (student.onProbation) {
    // already on probation: the allowance is already reduced, so say where this plan leaves the GPA
    if (gpa.likely >= PROBATION_GPA_LINE) messages.push({ level: 'warn', text: `You are on probation, so your allowance is already reduced to ${terms[0].limit} hours. This plan is likely to leave your GPA at ${gpa.likely.toFixed(2)}, still at or above the ${PROBATION_GPA_LINE.toFixed(2)} line.` });
    else messages.push({ level: 'good', text: `You are on probation. This plan is likely to bring your GPA to ${gpa.likely.toFixed(2)}, below the ${PROBATION_GPA_LINE.toFixed(2)} line.` });
  } else if (risk === 'Medium' || risk === 'High') messages.push({ level: 'warn', text: `In the worst case your GPA reaches the probation line. Probation cuts your allowance by 25%, from ${terms[0].limit} to ${Math.ceil(terms[0].limit * 0.75)} hours.` });
  else if (firstSummary.hours > 0 && firstSummary.hours <= 18) messages.push({ level: 'good', text: `A lighter ${firstSummary.label} of ${firstSummary.hours} hours keeps probation risk ${risk === 'None' ? 'at none' : 'low'}.` });

  return { terms: termSummaries, issues, graduation, gpa, risk, messages, baseline };
}
