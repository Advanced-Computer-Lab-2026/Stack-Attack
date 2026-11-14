// removalApi.js — mandatory-course removal requests (Req 64-69)
// Owner: Member 2 (back end), pages by Member 1
//
// Every function returns the response body. Show errors with getErrorMessage(err).

import api from './api';

const base = '/requests/mandatory-removals';

// Req 64 (advisor): body { courseId, reasonType, reason }
export const createRemovalRequest = (studentId, body) => api.post(`${base}/students/${studentId}`, body).then((r) => r.data);
// The student's requests this term (advisor, coordinator) -> { term, items }
export const listStudentRemovalRequests = (studentId) => api.get(`${base}/students/${studentId}`).then((r) => r.data);
// Req 65-67 (coordinator): params { search, status, advisor, from, to } -> { items, total, filters: { statuses, advisors } }
export const listRemovalRequests = (params) => api.get(base, { params }).then((r) => r.data);
// Req 68 (coordinator): one request with the facts behind the decision
export const getRemovalRequest = (id) => api.get(`${base}/${id}`).then((r) => r.data);
// Req 69 (coordinator): decision 'Approved' | 'Rejected', responseNote required
export const decideRemovalRequest = (id, decision, responseNote) =>
  api.patch(`${base}/${id}/decision`, { decision, responseNote }).then((r) => r.data);
