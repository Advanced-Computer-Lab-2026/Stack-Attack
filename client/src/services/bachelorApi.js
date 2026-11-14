// bachelorApi.js — the bachelor project in an advising draft (Req 60)
// Owner: Member 2 (back end), card by Member 1
//
// Every function returns the response body. Show errors with getErrorMessage(err).

import api from './api';

const base = (studentId) => `/extra-hours/students/${studentId}/bachelor`;

// -> { eligibility, draft, bachelorProject: { included, season }, seasons, limits, inSchedule, remaining,
//      canAddProject, blockedReason, canRequestCourses, coursesBlockedReason, courses: { core, humanities }, requests }
export const getBachelorProject = (studentId) => api.get(base(studentId)).then((r) => r.data);
// body { season, courseIds? }: adds the project (or changes its season); chosen courses become one extra-hours request
export const saveBachelorProject = (studentId, body) => api.put(base(studentId), body).then((r) => r.data);
// takes the project off the draft
export const removeBachelorProject = (studentId) => api.delete(base(studentId)).then((r) => r.data);
