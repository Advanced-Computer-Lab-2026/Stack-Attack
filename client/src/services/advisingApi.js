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

// Req 63: the student's mandatory-course candidates, which are in the draft, and the hours used
// returns { term, draft, editable, items: [{ courseId, code, name, creditHours, reason, selected, canSelect, ... }], hours }
export const getMandatorySelection = (studentId) =>
  api.get(`/advising/students/${studentId}/draft/mandatory`).then((r) => r.data);

// Req 63: set the draft's mandatory courses to exactly these course ids. Returns the same shape as above.
export const saveMandatorySelection = (studentId, courseIds) =>
  api.put(`/advising/students/${studentId}/draft/mandatory`, { courseIds }).then((r) => r.data);

// Req 70: eligible courses and the non-mandatory courses already in the draft
// returns { term, draft, editable, mandatoryDone, added: [...], eligible: [...], hours }
export const getOtherCourses = (studentId) =>
  api.get(`/advising/students/${studentId}/draft/courses`).then((r) => r.data);

// Req 71: add an eligible course. Returns the same shape as above.
export const addOtherCourse = (studentId, courseId) =>
  api.post(`/advising/students/${studentId}/draft/courses`, { courseId }).then((r) => r.data);

// Req 72: remove a non-mandatory course. Returns the same shape as above.
export const removeOtherCourse = (studentId, courseId) =>
  api.delete(`/advising/students/${studentId}/draft/courses/${courseId}`).then((r) => r.data);

// Req 74: save the incomplete schedule as a draft. returns { draft, hours }
export const saveAdvisingDraft = (studentId) =>
  api.post(`/advising/students/${studentId}/draft/save`).then((r) => r.data);

// Req 79: every validation issue. returns { issues: [{ type, message, blocking }], blocking, valid }
export const getValidation = (studentId) =>
  api.get(`/advising/students/${studentId}/draft/validation`).then((r) => r.data);

// Req 80-81: can the schedule be marked ready / processed now, and what blocks each step
// returns { status, readyForReviewAt, processedAt, ready: { allowed, blockers: ['...'] }, process: { allowed, blockers: ['...'] } }
export const getNextSteps = (studentId) =>
  api.get(`/advising/students/${studentId}/draft/next-steps`).then((r) => r.data);

// Req 80: mark the schedule Ready for Student Review. returns { draft, hours, student }
export const markReadyForReview = (studentId) =>
  api.post(`/advising/students/${studentId}/draft/ready`).then((r) => r.data);

// Req 81: process (finalize) the schedule. returns { draft, hours, student }
export const processSchedule = (studentId) =>
  api.post(`/advising/students/${studentId}/draft/process`).then((r) => r.data);

// Req 82: reopen a processed schedule so it can be changed again (reason required). returns { draft, hours, student }
export const reopenSchedule = (studentId, reason) =>
  api.post(`/advising/students/${studentId}/draft/reopen`, { reason }).then((r) => r.data);