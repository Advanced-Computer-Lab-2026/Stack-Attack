// requestApi.js — slot-change request calls
// Owner: Member 4 (back end), pages by Member 1
//
// Every function returns the response body. Show errors with getErrorMessage(err).

import api from './api';

// Req 43-45 (advisor, coordinator): slot-change requests
//   params: { search, status, advisor, course, from, to } (all optional; dates as YYYY-MM-DD)
//   -> { items, total, filters: { statuses, advisors, courses } }
export const listSlotChangeRequests = (params) =>
  api.get('/requests/slot-changes', { params }).then((r) => r.data);

// Req 46: one request in full (adds the student's email, standing, term and schedule status)
export const getSlotChangeRequest = (id) => api.get(`/requests/slot-changes/${id}`).then((r) => r.data);

// Req 40 (advising student): my slots, whether I can ask now -> { canRequest, reason, advisingDeadline, scheduleStatus, slots }
export const getMySlotChangeOptions = () => api.get('/requests/slot-changes/my-slots').then((r) => r.data);
// Req 40: body { course, componentType, currentSlotId, preferenceNote }
export const submitSlotChangeRequest = (body) => api.post('/requests/slot-changes', body).then((r) => r.data);
// Req 41: my requests -> { items, total, counts }
export const listMySlotChangeRequests = () => api.get('/requests/slot-changes/mine').then((r) => r.data);
// Req 42: withdraw my own pending request
export const withdrawSlotChangeRequest = (id) => api.patch(`/requests/slot-changes/${id}/withdraw`).then((r) => r.data);

// Req 47 (advisor, coordinator): the student's current group next to every other group of the same
// course and type -> { request, scheduleStatus, currentGroup, alternatives: [{ _id, groupNumber, sessions, remainingSeats, full, clashes, available }], summary }
export const getSlotChangeAlternatives = (id) => api.get(`/requests/slot-changes/${id}/alternatives`).then((r) => r.data);
// Req 48: body { decision: 'Approved' | 'Rejected', approvedSlotId (any session of the new group), responseNote }
export const decideSlotChangeRequest = (id, body) => api.patch(`/requests/slot-changes/${id}/decision`, body).then((r) => r.data);
