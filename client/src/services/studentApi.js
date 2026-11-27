// studentApi.js — student and advisor admin calls
// Owner: Member 3 — Student & Advisor Admin
//
// Every function returns the response body. Show errors with getErrorMessage(err).

import api from './api';

// Req 6-9: students, searched and filtered
// params: { search, studentType, major, currentSemester, academicStanding, isActive }  -> { items, total }
export const listStudents = (params) => api.get('/students', { params }).then((r) => r.data);

// Req 6-9: one student (by _id) -> { student }
export const getStudent = (id) => api.get(`/students/${id}`).then((r) => r.data);

// Req 10 (admin): activate or deactivate any account
export const setAccountActive = (userId, isActive) =>
  api.patch(`/auth/users/${userId}/active`, { isActive }).then((r) => r.data);

// Req 11: add an advisor to the advising system by GUC email
export const addAdvisor = (email) => api.post('/advisors', { email }).then((r) => r.data);
// Req 11: the advisor's name for a typed email, before adding -> { advisor: { fullName, email, inAdvisingSystem } }
export const lookupAdvisor = (email) => api.get('/advisors/lookup', { params: { email } }).then((r) => r.data);

// Req 12-13: remove an advisor (they are emailed)
export const removeAdvisor = (email) => api.delete(`/advisors/${encodeURIComponent(email)}`).then((r) => r.data);

// Req 14: assign / reassign. studentId = GUC id like "56-31427", advisorId = advisor _id
export const assignAdvisor = (studentId, advisorId) =>
  api.patch('/advisors/assign', { studentId, advisorId }).then((r) => r.data);

// Req 15: an advising student's own advisor -> { advisor: { fullName, email } }
export const getMyAdvisor = () => api.get('/advisors/mine').then((r) => r.data);
