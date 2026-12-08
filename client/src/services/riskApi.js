// riskApi.js — Sprint 3 extra feature: early-warning system (Member 3)
//
// Every function returns the response body. Show errors with getErrorMessage(err).

import api from './api';

// ----- Advisor / Coordinator (an Advisor only gets their own students) -----

// params: { search, level, status ('Active' | 'Open' | 'Contacted' | 'Acknowledged' | 'Closed'), advisor, rule }
export const listRiskCases = (params) => api.get('/risk/cases', { params }).then((r) => r.data);
export const getRiskFilters = () => api.get('/risk/filters').then((r) => r.data);
export const getRiskCase = (id) => api.get(`/risk/cases/${id}`).then((r) => r.data);

// body: { template, subject, message } — notifies and emails the student
export const sendRiskWarning = (id, body) => api.post(`/risk/cases/${id}/warning`, body).then((r) => r.data);
// body: { type, note, nextFollowUp }
export const addRiskAction = (id, body) => api.post(`/risk/cases/${id}/actions`, body).then((r) => r.data);
// body: { outcome, note }
export const closeRiskCase = (id, body) => api.post(`/risk/cases/${id}/close`, body).then((r) => r.data);

// ----- Coordinator -----

export const getRiskCaseload = () => api.get('/risk/caseload').then((r) => r.data);
export const getRiskSettings = () => api.get('/risk/settings').then((r) => r.data);
// body: { rules: [{ key, enabled, points }], thresholds: { medium, high } } — returns { settings, summary }
export const saveRiskSettings = (body) => api.put('/risk/settings', body).then((r) => r.data);
export const recalculateRisk = () => api.post('/risk/recalculate').then((r) => r.data);

// ----- Advising student -----

export const getMyWarning = () => api.get('/risk/me').then((r) => r.data);
export const acknowledgeMyWarning = () => api.post('/risk/me/acknowledge').then((r) => r.data);
export const requestRiskMeeting = (note) => api.post('/risk/me/meeting', { note }).then((r) => r.data);
