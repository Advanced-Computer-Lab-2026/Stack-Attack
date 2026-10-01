// api.js — base setup: server URL, sends the login cookie with every call
// Owner: Whole team (shared)
//
// Every service file uses this instead of calling axios directly:
//   import api from './api';
//   export const getCourses = (params) => api.get('/courses', { params }).then((r) => r.data);
//
// Show errors to the user with getErrorMessage(err).
//
// Login works with an httpOnly cookie set by the server (Member 2), so there
// is no token to store or attach here: the browser sends the cookie itself.

import axios from 'axios';

const api = axios.create({ baseURL: '/api', withCredentials: true });

api.interceptors.response.use(
  (response) => response,
  (error) => {
    // Session expired, logged out elsewhere, or account deactivated:
    // tell AuthContext so the app shows the login page again.
    const url = error.config?.url || '';
    const isAuthCheck = url.startsWith('/auth/login') || url.startsWith('/auth/me');
    if (error.response?.status === 401 && !isAuthCheck) {
      window.dispatchEvent(new Event('auth:logout'));
    }
    return Promise.reject(error);
  }
);

// Turns any request error into one readable sentence
export function getErrorMessage(err) {
  if (err.response?.data?.message) return err.response.data.message;
  if (err.request && !err.response) return 'Cannot reach the server. Is it running?';
  return err.message || 'Something went wrong';
}

// Field errors from a failed validation, e.g. { email: 'Staff emails must end in @guc.edu.eg' }
export function getFieldErrors(err) {
  return err.response?.data?.errors || {};
}

export default api;
