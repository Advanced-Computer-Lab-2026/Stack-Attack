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

// ---- saved plans (kept by the student, private) ----

// -> { max, canShare, advisorName, scenarios: [{ id, name, terms, placements, savedAt, sharedAt,
//      responses: [{ by, status, text, at }], result }] }   result = a fresh evaluatePlan()
//    canShare = an advising student who has an advisor; sharedAt = null while private
export const listSavedPlans = () => api.get('/planner/me/scenarios').then((r) => r.data);

// -> { id, name }
export const savePlan = (name, placements, terms) => api.post('/planner/me/scenarios', { name, placements, terms }).then((r) => r.data);

export const renamePlan = (id, name) => api.patch(`/planner/me/scenarios/${id}`, { name }).then((r) => r.data);

export const deletePlan = (id) => api.delete(`/planner/me/scenarios/${id}`).then((r) => r.data);

// ---- sharing (advising students only; they choose to share, and can stop at any time) ----

export const shareScenario = (id) => api.post(`/planner/me/scenarios/${id}/share`).then((r) => r.data);

export const unshareScenario = (id) => api.delete(`/planner/me/scenarios/${id}/share`).then((r) => r.data);

// ---- for advisors and coordinators: plans shared with them ----

// -> { canRespond, plans: [{ id, name, terms, sharedAt, student: { id, name, studentId, major, currentSemester },
//      latest: { status, by, at } | null, responseCount }] }
export const listSharedPlans = () => api.get('/planner/shared').then((r) => r.data);

// -> { id, name, terms, sharedAt, canRespond, student, courses: { id: { code, name, hours } }, responses, result }
export const getSharedPlan = (id) => api.get(`/planner/shared/${id}`).then((r) => r.data);

// status: 'comment' | 'approved' | 'changes' (advisors only)
export const respondToPlan = (id, status, text) => api.post(`/planner/shared/${id}/respond`, { status, text }).then((r) => r.data);
