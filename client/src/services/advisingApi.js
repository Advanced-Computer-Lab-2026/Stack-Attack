// advisingApi.js — advising draft calls
// Owner: Member 6 — Advising Builder
//
// Every function returns the response body. Show errors with getErrorMessage(err).

import api from './api';

// Req 50: every advising student
export const listAdvisingStudents = () => api.get('/advising/students').then((r) => r.data);