// extraHoursApi.js — advising overview and extra-hours request calls
// Owner: Member 3 — Extra hours & payments
//
// Every function returns the response body. Show errors with getErrorMessage(err).
// studentId is the advising student's _id.

import api from './api';

// Req 59: advising reason, credit-hour allowance, schedule status and bachelor-project eligibility
// (advisor, coordinator or admin). returns { advisingReason, workflowStatus, creditHours, bachelorProject, ... }
export const getAdvisingOverview = (studentId) =>
  api.get(`/extra-hours/students/${studentId}/overview`).then((r) => r.data);

// Req 83: the limits and the courses that can be requested
// returns { term, eligibility: { allowed, standard, maxRequestable, canRequest, blockedReason, ... }, prices, courses }
export const getExtraHoursOptions = (studentId) =>
  api.get(`/extra-hours/students/${studentId}/options`).then((r) => r.data);

// Req 83: the student's extra-hours requests this term. returns { term, requests }
export const listStudentExtraHours = (studentId) =>
  api.get(`/extra-hours/students/${studentId}`).then((r) => r.data);

// Req 83: an Advisor requests extra hours. courses: [{ courseId, hours }]
export const createExtraHoursRequest = (studentId, courses) =>
  api.post(`/extra-hours/students/${studentId}`, { courses }).then((r) => r.data);

// Req 96: the requesting Advisor withdraws a pending request
export const withdrawExtraHoursRequest = (requestId) =>
  api.patch(`/extra-hours/${requestId}/withdraw`).then((r) => r.data);
