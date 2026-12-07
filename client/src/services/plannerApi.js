// plannerApi.js — the What-if planner (private to the student, nothing is saved)

import api from './api';

// terms: 6 (default) or 'all' = until graduation
// -> { student, currentTerm, terms: [{ season, academicYear, semester, limit }],
//      courses: [{ id, code, name, hours, prerequisites, offeringSeason, semester, passRate, repeat }],
//      doneCodes, placements: { courseId: termIndex } }   (placements = the original plan)
export const getPlannerData = (terms) => api.get('/planner/me', { params: { terms } }).then((r) => r.data);

// -> { placements, note }   type: 'h18' (a light first term) | 'early' (finish a term sooner)
export const getScenario = (type, terms) => api.get('/planner/me/scenario', { params: { type, terms } }).then((r) => r.data);

// -> { terms: [{ label, limit, hours, over, workload, courseIds }], issues, graduation, gpa, risk, messages }
export const evaluatePlan = (placements, terms) => api.post('/planner/me/evaluate', { placements, terms }).then((r) => r.data);
