// api.js — base setup: server URL + attaches the login token to every call
// Owner: Whole team (shared)
//
// Every service file uses this instead of calling axios directly:
//   import api from './api';
//   export const getCourses = (params) => api.get('/courses', { params }).then((r) => r.data);
//
// Show errors to the user with getErrorMessage(err).

import axios from 'axios';

export const TOKEN_KEY = 'token';

const api = axios.create({ baseURL: '/api' });

api.interceptors.request.use((config) => {
  const token = localStorage.getItem(TOKEN_KEY);
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    // Token expired or account deactivated: log the user out everywhere
    const status = error.response?.status;
    const onLoginCall = error.config?.url?.startsWith('/auth/login');
    if (!onLoginCall && (status === 401 || (status === 403 && /deactivated/i.test(error.response?.data?.message)))) {
      localStorage.removeItem(TOKEN_KEY);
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
