// advisingApi.js — advising draft calls
// Owner: Member 6 — Advising Builder
//
// Every function returns the response body. Show errors with getErrorMessage(err).

import api from './api';

// Req 50-51: every advising student, optionally filtered by search text
// params: { search }
export const listAdvisingStudents = (params) => api.get('/advising/students', { params }).then((r) => r.data);