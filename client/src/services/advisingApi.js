// advisingApi.js — advising draft calls
// Owner: Member 6 — Advising Builder
//
// Every function returns the response body. Show errors with getErrorMessage(err).

import api from './api';

// Req 50-52: advising students, optionally searched and filtered
// params: { search, advisor ('me' or an advisor id), major, advisingReason, scheduleStatus, pendingRequestType }
export const listAdvisingStudents = (params) => api.get('/advising/students', { params }).then((r) => r.data);

// Req 52: the choices for the filter drop-downs
export const getFilterOptions = () => api.get('/advising/filters').then((r) => r.data);

// Req 53: one advising student's details (studentId is the student's _id)
export const getAdvisingStudent = (studentId) => api.get(`/advising/students/${studentId}`).then((r) => r.data);