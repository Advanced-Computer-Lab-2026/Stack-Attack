// dashboardApi.js — the Coordinator's pending-work dashboard (Req 122)
// Owner: Member 1 — Scrum & Integration

import api from './api';

// -> { generatedAt, byStudentType, byRequestType, byAdvisor, students: { items, total } }
export const getDashboard = () => api.get('/dashboard').then((r) => r.data);
