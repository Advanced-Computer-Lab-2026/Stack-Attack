// insightsApi.js — Coordinator Insights: grade trends of advising vs regular students

import api from './api';

// -> { generatedAt, faculty, terms: [label], courses: [{ _id, code, name }],
//      series: { all | <courseId>: [{ term, advising: { average, count }, regular: { average, count } }] } }
export const getInsights = () => api.get('/insights').then((r) => r.data);

// Inside one term: one point per quiz, assignment, midterm and final.
// params: { academicYear, term } (leave out for the latest term with grades)
// -> { generatedAt, faculty, semesters: [{ academicYear, term }], semester, assessments: [{ name, type }],
//      courses: [{ _id, code, name }],
//      series: { all | <courseId>: [{ name, type, advising: { average, count, runningAverage }, regular: { ... } }] } }
export const getSemesterInsights = (params) => api.get('/insights/semester', { params }).then((r) => r.data);
