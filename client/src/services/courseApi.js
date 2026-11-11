// courseApi.js — term, course and offering calls
// Owner: Member 4 — Terms, Courses & Offerings
//
// Every function returns the response body. Show errors with getErrorMessage(err).

import api from './api';

// Req 16-17: terms -> { items, total }
export const listTerms = () => api.get('/terms').then((r) => r.data);
export const createTerm = (body) => api.post('/terms', body).then((r) => r.data);
export const updateTerm = (id, body) => api.patch(`/terms/${id}`, body).then((r) => r.data);

// Req 18-21: course catalogue -> { items, total }
export const listCourses = () => api.get('/courses').then((r) => r.data);
export const createCourse = (body) => api.post('/courses', body).then((r) => r.data);
export const updateCourse = (id, body) => api.patch(`/courses/${id}`, body).then((r) => r.data);
export const deleteCourse = (id) => api.delete(`/courses/${id}`).then((r) => r.data);

// Req 128: import courses from CSV text (header row + one course per row)
export const importCourses = (csvString) => api.post('/courses/import', { csvString }).then((r) => r.data);

// Req 22-27: offerings and their slots -> { items, total }
export const listOfferings = (termId) => api.get('/offerings', { params: termId ? { term: termId } : {} }).then((r) => r.data);
export const createOffering = (body) => api.post('/offerings', body).then((r) => r.data);
export const updateOffering = (id, body) => api.patch(`/offerings/${id}`, body).then((r) => r.data);
export const deleteOffering = (id) => api.delete(`/offerings/${id}`).then((r) => r.data);
export const publishTerm = (termId, isPublished) => api.patch('/offerings/publish', { termId, isPublished }).then((r) => r.data);
export const addSlot = (offeringId, slot) => api.post(`/offerings/${offeringId}/slots`, slot).then((r) => r.data);
export const updateSlot = (offeringId, slotId, body) => api.patch(`/offerings/${offeringId}/slots/${slotId}`, body).then((r) => r.data);
export const deleteSlot = (offeringId, slotId) => api.delete(`/offerings/${offeringId}/slots/${slotId}`).then((r) => r.data);

// Req 24: copy a previous term's offerings into a target term as drafts
// -> { source, target, created: [{ code, name, slots, warnings }], skipped: [{ code, name, reason }], conflicts: [{ type, text }] }
export const duplicateOfferings = (academicYear, season, targetTermId) =>
  api.post('/offerings/duplicate', { academicYear, season, targetTermId }).then((r) => r.data);
