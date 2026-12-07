// scheduleApi.js — schedule and swap calls
// Owner: Member 5 — Schedules & Swaps
//
// Every function returns the response body. Show errors with getErrorMessage(err).

import api from './api';

// Req 31: my timetable -> { term, groupNumber, calendar: { Saturday: [slots] ... }, daysOff }
export const getMySchedule = () => api.get('/schedules/me').then((r) => r.data);
// Req 31 (advisor, coordinator, admin): a student's timetable, same shape as getMySchedule
export const getStudentSchedule = (studentId) => api.get(`/schedules/student/${studentId}`).then((r) => r.data);
// Req 32: my courses -> { items: [{ courseId, code, name, creditHours }], totalCreditHours }
export const getMyCourses = () => api.get('/schedules/me/courses').then((r) => r.data);
// Req 33: one of my courses -> { course, slots }
export const getMyCourse = (courseId) => api.get(`/schedules/me/courses/${courseId}`).then((r) => r.data);
// Req 49: printable schedule
export const getPrintSchedule = () => api.get('/schedules/me/print').then((r) => r.data);
// Sprint 3 (Lecture Finder): other groups' lectures (+ tutorials) of my courses -> { term, mine, courses }
export const getOtherSessions = (tutorials = false) =>
  api.get('/schedules/me/other-sessions', { params: { tutorials } }).then((r) => r.data);
// Req 34: groups I could swap to -> { items: [{ groupNumber, calendar, daysOff }] }
export const getSwapGroups = () => api.get('/schedules/swap-groups').then((r) => r.data);

// Req 28-30 (coordinator): standard group schedules
export const listTemplates = (params) => api.get('/schedules/templates', { params }).then((r) => r.data);
export const getTemplate = (id) => api.get(`/schedules/templates/${id}`).then((r) => r.data);
export const createTemplate = (body) => api.post('/schedules/templates', body).then((r) => r.data);
export const updateTemplate = (id, body) => api.patch(`/schedules/templates/${id}`, body).then((r) => r.data);
export const assignTemplate = (studentId, templateId) =>
  api.post('/schedules/assign', { studentId, templateId }).then((r) => r.data);
