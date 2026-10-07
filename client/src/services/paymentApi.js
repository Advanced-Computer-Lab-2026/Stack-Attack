// paymentApi.js — request, payment and graduation calls
// Owner: Member 7 — Requests, Payments & Graduation
//
// Every function returns the response body. Show errors with getErrorMessage(err).

import api from './api';

// Req 89: my wallet -> { balance, items, total }
export const getMyWallet = () => api.get('/payments/wallet/me').then((r) => r.data);
