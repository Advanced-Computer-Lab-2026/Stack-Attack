// authApi.js — login, logout, reset-password calls
// Owner: Member 2 — Login & Accounts
//
// The server keeps the login in an httpOnly cookie, so the browser sends it
// automatically. Nothing here (or anywhere in the front end) stores a token.

import api from './api';

// -> { message, user }
export const login = (email, password) =>
  api.post('/auth/login', { email, password }).then((r) => r.data);

export const logout = () => api.post('/auth/logout').then((r) => r.data);

// -> { user }   (401 if not logged in)
export const getMe = () => api.get('/auth/me').then((r) => r.data);

// Req 2, step 1: email a one-time code
export const forgotPassword = (email) =>
  api.post('/auth/forgot-password', { email }).then((r) => r.data);

// Req 2, step 2: set a new password with the code
export const resetPassword = (email, otp, newPassword) =>
  api.post('/auth/reset-password', { email, otp, newPassword }).then((r) => r.data);
