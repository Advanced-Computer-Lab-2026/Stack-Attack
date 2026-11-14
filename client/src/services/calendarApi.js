// calendarApi.js — Google Calendar sync (Req 116)
// Owner: Member 4 (back end), card by Member 1
//
// Every function returns the response body. Show errors with getErrorMessage(err).

import api from './api';

// -> { provider, available, connected, connectedAt, lastSyncedAt, eventCount, term }
export const getCalendarStatus = () => api.get('/calendar').then((r) => r.data);
// -> { url } of Google's sign-in page; the browser goes there and Google sends it back to /my-schedule
export const getGoogleConnectUrl = () => api.get('/calendar/google/connect').then((r) => r.data);
// copy the processed schedule again -> { message, events, term, lastSyncedAt }
export const syncGoogleCalendar = () => api.post('/calendar/google/sync').then((r) => r.data);
// remove our events and give the access back -> { message, removedEvents, warning }
export const disconnectGoogleCalendar = () => api.delete('/calendar/google').then((r) => r.data);
