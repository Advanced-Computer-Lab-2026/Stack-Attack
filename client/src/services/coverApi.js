// coverApi.js — Sprint 3 extra feature: advisor cover (Member 3)
//
// Every function returns the response body. Show errors with getErrorMessage(err).

import api from './api';

// ----- Advisor -----
export const getMyCover = () => api.get('/cover/me').then((r) => r.data);
// body: { type, startDate, endDate, reason, generalNote, studentNotes: [{ student, note }], advisorId? (Coordinator) }
export const createAbsence = (body) => api.post('/cover/absences', body).then((r) => r.data);
export const updateAbsenceNotes = (id, body) => api.put(`/cover/absences/${id}/notes`, body).then((r) => r.data);
export const endAbsence = (id) => api.post(`/cover/absences/${id}/end`).then((r) => r.data);
export const cancelAbsence = (id) => api.post(`/cover/absences/${id}/cancel`).then((r) => r.data);

// ----- one cover (handover) -----
export const getCoverAssignment = (id) => api.get(`/cover/assignments/${id}`).then((r) => r.data);
export const declineCover = (id, reason) => api.post(`/cover/assignments/${id}/decline`, { reason }).then((r) => r.data);
export const saveReturnSummary = (id, summary) => api.put(`/cover/assignments/${id}/return-summary`, { summary }).then((r) => r.data);
export const suggestWithdraw = (id, requestId, note) =>
  api.post(`/cover/assignments/${id}/suggest-withdraw`, { requestId, note }).then((r) => r.data);

// ----- Coordinator -----
export const getCoverOverview = () => api.get('/cover/overview').then((r) => r.data);
export const moveCover = (id, advisorId) => api.post(`/cover/assignments/${id}/move`, { advisorId }).then((r) => r.data);
export const saveCoverSettings = (body) => api.put('/cover/settings', body).then((r) => r.data);

// ----- Advising student -----
export const getStudentCover = () => api.get('/cover/student').then((r) => r.data);
