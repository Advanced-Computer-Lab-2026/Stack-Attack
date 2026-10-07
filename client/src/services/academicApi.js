// academicApi.js — academic history and transcript calls
// Owner: Member 7 — Requests, Payments & Graduation
//
// studentId is a student _id, or "me" for an advising student's own data.

import api from './api';

// Req 54 -> { student, completed, current, remaining, totals }
export const getHistory = (studentId = 'me') => api.get(`/academic/history/${studentId}`).then((r) => r.data);

// Req 55: without a year -> { student, years }; with a year -> { student, academicYear, terms, totals }
export const getTranscript = (studentId = 'me', year) =>
  api.get(`/academic/transcript/${studentId}`, { params: year ? { year } : {} }).then((r) => r.data);

// Req 61 (advisor, coordinator): failed / unattended courses not passed since -> { items, total }
export const getMandatoryCourses = (studentId) => api.get(`/academic/mandatory-courses/${studentId}`).then((r) => r.data);
