// graduationApi.js — graduation plans and exit exams (Req 103-109, 115)
// Owner: Member 5 — Graduation plans & exit exams (back end); pages by Member 1
//
// Every function returns the response body. Show errors with getErrorMessage(err).
// A plan that breaks the rules comes back as 400 with { message, issues: [text] }:
// read them with getPlanIssues(err).

import api from './api';

export const getPlanIssues = (err) => err.response?.data?.issues || [];

// Advisor: remaining courses, the next 3 terms with their hour limits, exit exam, existing plan
export const getPlanningInfo = (studentId) =>
  api.get(`/graduation/students/${studentId}/planning-info`).then((r) => r.data);

// terms: [{ season, academicYear, courses: [courseId] }]
// asDraft true = save unfinished (Req 106); false = every rule is checked (Req 103)
export const createPlan = (studentId, terms, asDraft) =>
  api.post(`/graduation/students/${studentId}/plans`, { terms, asDraft }).then((r) => r.data);
export const updatePlan = (planId, terms, asDraft) =>
  api.patch(`/graduation/plans/${planId}`, { terms, asDraft }).then((r) => r.data); // Req 104
export const deletePlan = (planId) => api.delete(`/graduation/plans/${planId}`).then((r) => r.data); // Req 105
export const submitPlan = (planId) => api.post(`/graduation/plans/${planId}/submit`).then((r) => r.data); // Req 107
export const getPlan = (planId) => api.get(`/graduation/plans/${planId}`).then((r) => r.data);

// Req 108: body { courseId, reason }
export const requestExitExam = (studentId, courseId, reason) =>
  api.post(`/graduation/students/${studentId}/exit-exams`, { courseId, reason }).then((r) => r.data);
// Advisors get their own requests, coordinators get all. params: { status }
export const listExitExams = (params) => api.get('/graduation/exit-exams', { params }).then((r) => r.data);
// Req 109 (coordinator): decision 'Approved' | 'Rejected', note required
export const decideExitExam = (requestId, decision, note) =>
  api.patch(`/graduation/exit-exams/${requestId}/decision`, { decision, note }).then((r) => r.data);
// Req 115 (advising student)
export const getMyExitExams = () => api.get('/graduation/exit-exams/mine').then((r) => r.data);

// ----- reviewing submitted plans (Member 7, Req 110-114) -----
// params: { search, status, advisor, from, to } -> { items, total, filters: { statuses, advisors } }
// Advisors get the plans they submitted, coordinators get every submitted plan (Req 110-112).
export const listPlans = (params) => api.get('/graduation/plans', { params }).then((r) => r.data);
// Req 113 (coordinator): decision 'Accepted' | 'Rejected', note required.
// An acceptance that no longer passes the plan rules comes back as 409 with { message, issues }.
export const decidePlan = (planId, decision, note) =>
  api.patch(`/graduation/plans/${planId}/decision`, { decision, note }).then((r) => r.data);
// Req 114 (advising student): { plan } — null until the coordinator accepts it
export const getMyPlan = () => api.get('/graduation/my-plan').then((r) => r.data);
