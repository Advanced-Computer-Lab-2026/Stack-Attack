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
