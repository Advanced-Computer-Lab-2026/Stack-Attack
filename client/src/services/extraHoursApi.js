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

// Req 84-86 (Coordinator): every request, searched and filtered
// params: { search (part of a student ID), advisor, decision, settlementOption, settlementStatus }
export const listExtraHoursRequests = (params) => api.get('/extra-hours', { params }).then((r) => r.data);

// Req 86: the choices for the filter drop-downs
// returns { advisors: [{ _id, fullName }], decisions, settlementOptions, settlementStatuses }
export const getExtraHoursFilters = () => api.get('/extra-hours/filters').then((r) => r.data);

// Req 87 (Coordinator): decision is 'Approved' or 'Rejected'; both need a response note
export const decideExtraHoursRequest = (requestId, decision, note) =>
  api.patch(`/extra-hours/${requestId}/decision`, { decision, note }).then((r) => r.data);

// ----- the logged-in advising student -----

// Req 88: my requests with their payments, and my wallet balance
// returns { walletBalance, items: [{ ...request, payments, canSettle, openCheckout }] }
export const getMyExtraHours = () => api.get('/extra-hours/me').then((r) => r.data);

// Req 91: pay now from the wallet. returns { request, payment }
export const payExtraHoursWithWallet = (requestId) =>
  api.post(`/extra-hours/me/${requestId}/wallet`).then((r) => r.data);

// Req 91, 93: start (or retry) a sandbox gateway checkout. returns { payment }
export const startExtraHoursCheckout = (requestId) =>
  api.post(`/extra-hours/me/${requestId}/gateway`).then((r) => r.data);

// Req 92: add the amount to my next installment. returns { request, payment }
export const deferExtraHours = (requestId) => api.post(`/extra-hours/me/${requestId}/defer`).then((r) => r.data);

// The sandbox checkout page: its payment, and the outcome the tester picks
export const getMyPayment = (paymentId) => api.get(`/extra-hours/me/payments/${paymentId}`).then((r) => r.data);
export const finishCheckout = (paymentId, outcome) =>
  api.post(`/extra-hours/me/payments/${paymentId}/result`, { outcome }).then((r) => r.data);

// Req 97: my payment and deferred-charge history.
// returns { items: [{ ...payment, request: { requestedHours, term, courses }, document: 'receipt' | 'deferral' | null }] }
export const listMyPayments = () => api.get('/extra-hours/me/payments').then((r) => r.data);

// Req 94: the data for a receipt (paid) or deferred-payment confirmation (outstanding)
export const getPaymentDocument = (paymentId) =>
  api.get(`/extra-hours/me/payments/${paymentId}/document`).then((r) => r.data);

// Req 96: the requesting Advisor withdraws a pending request
export const withdrawExtraHoursRequest = (requestId) =>
  api.patch(`/extra-hours/${requestId}/withdraw`).then((r) => r.data);
