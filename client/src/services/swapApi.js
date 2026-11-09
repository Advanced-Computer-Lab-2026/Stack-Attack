// swapApi.js — whole-schedule swap requests (Req 35-39)
// Owner: Member 5 — Schedules & Swaps (back end); page by Member 1
//
// Every function returns the response body. Show errors with getErrorMessage(err).

import api from './api';

// Req 35: body { desiredGroupNumbers: [2, 5] } -> { message, request, currentSchedule }
export const createSwapRequest = (desiredGroupNumbers) =>
  api.post('/swaps', { desiredGroupNumbers }).then((r) => r.data);

// Req 36: open requests I can complete -> { items: [{ requestId, currentGroupNumber, desiredGroupNumbers, calendar, daysOff }], total }
export const getOpenSwapRequests = () => api.get('/swaps/open').then((r) => r.data);

// Req 37: complete one -> { message, newGroupNumber }
export const completeSwap = (requestId) => api.post(`/swaps/${requestId}/complete`).then((r) => r.data);

// Req 38: my requests -> { items: [{ _id, status, currentGroupNumber, desiredGroupNumbers, createdAt, newGroupNumber? }], total }
export const getMySwapRequests = () => api.get('/swaps/mine').then((r) => r.data);

// Req 39: withdraw my open request -> { message, request }
export const withdrawSwapRequest = (requestId) => api.patch(`/swaps/${requestId}/withdraw`).then((r) => r.data);
