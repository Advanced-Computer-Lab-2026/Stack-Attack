// insightsController.js — logic for /api/insights
//
// Coordinator Insights: are advising students doing better or worse over time
// than regular students? For every term we average the grades of the two groups,
// for the whole faculty and for each course in it.
//
// Nothing is stored: every call is calculated live from AcademicRecord, so a
// grade that is added or changed shows up the next time the page loads or polls.
//
// Only records that carry a grade are counted. 'current' records (no grade yet)
// are left out. Faculty: every coordinator sees MET, the only faculty there is.

import AcademicRecord from '../models/AcademicRecord.js';
import AssessmentGrade from '../models/AssessmentGrade.js';
import { ASSESSMENT_TYPES, RECORD_TERMS, STUDENT_TYPES } from '../utils/constants.js';
import { pointsFor, pointsForPercentage } from '../utils/gradePoints.js';

const FACULTY = 'MET';
const round2 = (n) => Math.round(n * 100) / 100;

// "2025/2026" + "Winter" -> a sortable key: oldest year first, then term order
const termSortKey = (r) => `${r.academicYear}-${RECORD_TERMS.indexOf(r.term)}`;
const termLabel = (r) => `${r.academicYear} ${r.term}`;

const emptyGroup = () => ({ sum: 0, count: 0 });
const addTo = (group, points) => {
  group.sum += points;
  group.count += 1;
};
const summarise = (group) => ({ average: group.count ? round2(group.sum / group.count) : null, count: group.count });

export async function getInsights(req, res) {
  const records = await AcademicRecord.find({ grade: { $ne: null } })
    .populate('student', 'studentType faculty')
    .populate('course', 'code name faculty')
    .lean();

  // tally[courseKey][termKey] = { advising, regular }; courseKey 'all' = whole faculty
  const tally = {};
  const terms = new Map(); // termKey -> label
  const courses = new Map(); // course id -> { _id, code, name }

  for (const r of records) {
    const points = pointsFor(r.grade);
    if (points === null || !r.student || !r.course) continue;
    if (r.student.faculty !== FACULTY || r.course.faculty !== FACULTY) continue;

    const termKey = termSortKey(r);
    terms.set(termKey, termLabel(r));
    const courseId = String(r.course._id);
    courses.set(courseId, { _id: courseId, code: r.course.code, name: r.course.name });

    const group = r.student.studentType === STUDENT_TYPES.ADVISING ? 'advising' : 'regular';
    for (const courseKey of ['all', courseId]) {
      tally[courseKey] ??= {};
      tally[courseKey][termKey] ??= { advising: emptyGroup(), regular: emptyGroup() };
      addTo(tally[courseKey][termKey][group], points);
    }
  }

  const termKeys = [...terms.keys()].sort();
  const series = {};
  for (const [courseKey, byTerm] of Object.entries(tally)) {
    series[courseKey] = termKeys.map((termKey) => {
      const cell = byTerm[termKey];
      return {
        term: terms.get(termKey),
        advising: cell ? summarise(cell.advising) : { average: null, count: 0 },
        regular: cell ? summarise(cell.regular) : { average: null, count: 0 },
      };
    });
  }

  res.json({
    generatedAt: new Date().toISOString(),
    faculty: FACULTY,
    scale: { best: 1.0, worst: 5.0, note: 'German scale: lower is better' },
    terms: termKeys.map((k) => terms.get(k)),
    courses: [...courses.values()].sort((a, b) => a.code.localeCompare(b.code)),
    series,
  });
}

// ---------------------------------------------------------------------------
// GET /api/insights/semester?academicYear=2026/2027&term=Winter
//
// The same comparison, but INSIDE one term: one point for every quiz, assignment,
// midterm and final, in that order. For each point we send
//   - the average of that one assessment, for advising and for regular students
//   - the running average of everything up to and including it (what the chart plots)
// Without a term in the query, the most recent term that has assessment grades is used.
// ---------------------------------------------------------------------------

const average = (values) => (values.length ? values.reduce((a, b) => a + b, 0) / values.length : null);

export async function getSemesterInsights(req, res) {
  const semesters = (await AssessmentGrade.aggregate([{ $group: { _id: { academicYear: '$academicYear', term: '$term' } } }]))
    .map((s) => s._id)
    .sort((a, b) => b.academicYear.localeCompare(a.academicYear) || RECORD_TERMS.indexOf(b.term) - RECORD_TERMS.indexOf(a.term));

  const wanted = req.query.academicYear && req.query.term ? { academicYear: req.query.academicYear, term: req.query.term } : semesters[0];
  if (!wanted) return res.json({ generatedAt: new Date().toISOString(), faculty: FACULTY, semesters: [], semester: null, assessments: [], courses: [], series: {} });

  const grades = await AssessmentGrade.find(wanted)
    .populate('student', 'studentType faculty')
    .populate('course', 'code name faculty')
    .lean();

  // order on the chart: type order, then Quiz 1, Quiz 2...
  const orderKey = (g) => ASSESSMENT_TYPES.indexOf(g.type) * 100 + g.sequence;
  const assessments = new Map(); // orderKey -> { key, name, type }
  const courses = new Map();
  const cells = {}; // cells[courseKey][orderKey] = { advising: [points], regular: [points] }

  for (const g of grades) {
    if (!g.student || !g.course || g.student.faculty !== FACULTY || g.course.faculty !== FACULTY) continue;
    const key = orderKey(g);
    assessments.set(key, { key, name: g.name, type: g.type });
    const courseId = String(g.course._id);
    courses.set(courseId, { _id: courseId, code: g.course.code, name: g.course.name });

    const group = g.student.studentType === STUDENT_TYPES.ADVISING ? 'advising' : 'regular';
    for (const courseKey of ['all', courseId]) {
      cells[courseKey] ??= {};
      cells[courseKey][key] ??= { advising: [], regular: [] };
      cells[courseKey][key][group].push(pointsForPercentage(g.score));
    }
  }

  const ordered = [...assessments.values()].sort((a, b) => a.key - b.key);
  const series = {};
  for (const [courseKey, byKey] of Object.entries(cells)) {
    const running = { advising: [], regular: [] };
    series[courseKey] = ordered.map((a) => {
      const cell = byKey[a.key] ?? { advising: [], regular: [] };
      const point = { name: a.name, type: a.type };
      for (const group of ['advising', 'regular']) {
        const own = average(cell[group]);
        if (own !== null) running[group].push(own);
        const soFar = average(running[group]);
        point[group] = {
          average: own === null ? null : round2(own),
          count: cell[group].length,
          runningAverage: soFar === null ? null : round2(soFar),
        };
      }
      return point;
    });
  }

  res.json({
    generatedAt: new Date().toISOString(),
    faculty: FACULTY,
    semesters,
    semester: wanted,
    assessments: ordered.map(({ name, type }) => ({ name, type })),
    courses: [...courses.values()].sort((a, b) => a.code.localeCompare(b.code)),
    series,
  });
}
