// notificationApi.js — notification and dashboard calls
// Owner: Member 1 — Scrum & Integration

import api from './api';

// -> { items, total, unreadCount }
export const getMyNotifications = (params = {}) =>
  api.get('/notifications/me', { params }).then((r) => r.data);

export const markNotificationRead = (id) =>
  api.patch(`/notifications/${id}/read`).then((r) => r.data);

export const markAllNotificationsRead = () =>
  api.patch('/notifications/read-all').then((r) => r.data);
