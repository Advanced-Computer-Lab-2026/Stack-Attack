// activityApi.js — schedule activity history (Req 123-126)
// Owner: Member 1 — Scrum & Integration

import api from './api';

// params: { action, from, to, search, page, limit } -> { items, total, page, limit }
export const getActivity = (params = {}) => api.get('/activity', { params }).then((r) => r.data);

// -> { items: [{ value, label }], total }   choices for the action-type filter
export const getActivityActions = () => api.get('/activity/actions').then((r) => r.data);

// Req 126: downloads the CSV for the same filters and search that are on screen
export async function downloadActivityCsv(params = {}) {
  const response = await api.get('/activity/export', { params, responseType: 'blob' });
  const match = /filename="([^"]+)"/.exec(response.headers['content-disposition'] || '');
  const url = URL.createObjectURL(response.data);
  const link = document.createElement('a');
  link.href = url;
  link.download = match ? match[1] : 'activity-history.csv';
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
