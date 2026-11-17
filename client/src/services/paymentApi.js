// paymentApi.js — request, payment and graduation calls
// Owner: Member 7 — Requests, Payments & Graduation
//
// Every function returns the response body. Show errors with getErrorMessage(err).

import api from './api';

// Req 89: my wallet -> { balance, items, total }
export const getMyWallet = () => api.get('/payments/wallet/me').then((r) => r.data);

// ----- Req 98-102, 127: extra-hours financial records (coordinator, admin) -----
// params: { search, status, settlementOption, from, to }
// -> { items, total, totalAmount, filters: { statuses, settlementOptions } }
export const listFinancialRecords = (params) => api.get('/payments/records', { params }).then((r) => r.data);
// Req 101: one record with its request, payment attempts and whether it can be reversed
export const getFinancialRecord = (id) => api.get(`/payments/records/${id}`).then((r) => r.data);
// Req 102: refund a paid charge or cancel an outstanding deferred charge. note is required.
export const reverseFinancialRecord = (id, note) =>
  api.patch(`/payments/records/${id}/reversal`, { note }).then((r) => r.data);

// Req 127: downloads the CSV for the same search and filters that are on screen
export async function downloadFinancialRecordsCsv(params = {}) {
  const response = await api.get('/payments/records/export', { params, responseType: 'blob' });
  const match = /filename="([^"]+)"/.exec(response.headers['content-disposition'] || '');
  const url = URL.createObjectURL(response.data);
  const link = document.createElement('a');
  link.href = url;
  link.download = match ? match[1] : 'extra-hours-financial-records.csv';
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
