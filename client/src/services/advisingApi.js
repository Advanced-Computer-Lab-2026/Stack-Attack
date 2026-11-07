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

// Req 57: the logged-in advising student's own scheduling preferences ("me" = myself)
export const getMyPreferences = () => api.get('/advising/students/me/preferences').then((r) => r.data);

// The courses and groups the preferences form can offer
export const getPreferenceOptions = () => api.get('/advising/students/me/preferences/options').then((r) => r.data);

// body: { items: [{ kind, day | from + to | course + groupNumber, priority }], note }
export const saveMyPreferences = (body) => api.put('/advising/students/me/preferences', body).then((r) => r.data);

// Req 58: a student's saved preferences, as an advisor or coordinator sees them
export const getStudentPreferences = (studentId) =>
  api.get(`/advising/students/${studentId}/preferences`).then((r) => r.data);

// Req 62: the student's advising draft for the current term
// returns { term, draft } where draft is null if none has been created yet
export const getAdvisingDraft = (studentId) => api.get(`/advising/students/${studentId}/draft`).then((r) => r.data);

// Req 62: create the draft (advisor or coordinator). returns { term, draft, student }
export const createAdvisingDraft = (studentId) =>
  api.post(`/advising/students/${studentId}/draft`).then((r) => r.data);