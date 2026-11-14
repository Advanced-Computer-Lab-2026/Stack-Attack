// CalendarSyncCard.jsx — connect Google Calendar and copy the processed schedule into it (Req 116)
// Owner: Member 4 (back end), card by Member 1
//
// Connecting sends the browser to Google's own sign-in page; the platform never sees the
// Google password. Google sends the browser back to /my-schedule?calendar=...&reason=...,
// which this card turns into a message.

import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import Button from './Button';
import { getErrorMessage } from '../services/api';
import {
  getCalendarStatus,
  getGoogleConnectUrl,
  syncGoogleCalendar,
  disconnectGoogleCalendar,
} from '../services/calendarApi';

const formatDateTime = (value) => (value ? new Date(value).toLocaleString() : '—');

// What happened on Google's page, from the ?calendar= &reason= the server added
const RETURN_MESSAGES = {
  synced: { type: 'success', text: 'Google Calendar connected. Your classes were added as weekly events.' },
  'connected:no-schedule': {
    type: 'info',
    text: 'Google Calendar connected. Your classes will be added once your schedule is processed — then press Sync now.',
  },
  'connected:sync-failed': {
    type: 'info',
    text: 'Google Calendar connected, but adding your classes failed. Press Sync now to try again.',
  },
  'error:denied': { type: 'error', text: 'You cancelled on Google’s page, so nothing was connected.' },
  'error:permission': {
    type: 'error',
    text: 'Google did not give calendar access. Connect again and keep the calendar permission ticked.',
  },
  'error:expired': { type: 'error', text: 'The connect link expired. Please press Connect again.' },
  'error:not-allowed': {
    type: 'error',
    text: 'This link was made for a different account. Log in as that student and try again.',
  },
  'error:not-set-up': { type: 'error', text: 'Calendar sync is not set up on this server yet.' },
  'error:failed': { type: 'error', text: 'Connecting Google Calendar failed. Please try again.' },
};

function returnMessage(result, reason) {
  if (!result) return null;
  return (
    RETURN_MESSAGES[`${result}:${reason}`] ??
    RETURN_MESSAGES[result] ??
    (result === 'error' ? RETURN_MESSAGES['error:failed'] : null)
  );
}

export default function CalendarSyncCard() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [status, setStatus] = useState(null);
  const [busy, setBusy] = useState(null); // 'connect' | 'sync' | 'disconnect' | null
  const [message, setMessage] = useState(() =>
    returnMessage(searchParams.get('calendar'), searchParams.get('reason'))
  );

  const load = () =>
    getCalendarStatus()
      .then(setStatus)
      .catch((err) => setMessage({ type: 'error', text: getErrorMessage(err) }));

  useEffect(() => {
    load();
    // the message is shown once; clean the address so a refresh does not show it again
    if (searchParams.has('calendar')) {
      const next = new URLSearchParams(searchParams);
      next.delete('calendar');
      next.delete('reason');
      setSearchParams(next, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const connect = async () => {
    setBusy('connect');
    setMessage(null);
    try {
      const { url } = await getGoogleConnectUrl();
      window.location.assign(url); // Google's sign-in page
    } catch (err) {
      setMessage({ type: 'error', text: getErrorMessage(err) });
      setBusy(null);
    }
  };

  const sync = async () => {
    setBusy('sync');
    setMessage(null);
    try {
      const result = await syncGoogleCalendar();
      setMessage({ type: 'success', text: result.message });
      await load();
    } catch (err) {
      setMessage({ type: 'error', text: getErrorMessage(err) });
      load(); // the server removes the connection if Google access was taken back
    } finally {
      setBusy(null);
    }
  };

  const disconnect = async () => {
    setBusy('disconnect');
    setMessage(null);
    try {
      const result = await disconnectGoogleCalendar();
      setMessage(
        result.warning
          ? { type: 'info', text: `${result.message}. ${result.warning}` }
          : { type: 'success', text: `${result.message}. ${result.removedEvents} events were removed from your calendar.` }
      );
      await load();
    } catch (err) {
      setMessage({ type: 'error', text: getErrorMessage(err) });
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="card no-print" aria-live="polite">
      <div className="card-header">
        <h2>Google Calendar</h2>
        {status?.connected && <span className="badge badge-success">Connected</span>}
      </div>

      {message && <div className={`alert alert-${message.type}`}>{message.text}</div>}

      {!status ? (
        <p className="muted">Loading…</p>
      ) : !status.available && !status.connected ? (
        <p className="muted">Calendar sync is not set up on this server yet.</p>
      ) : status.connected ? (
        <>
          <dl className="details">
            <div><dt>Connected</dt><dd>{formatDateTime(status.connectedAt)}</dd></div>
            <div><dt>Last synced</dt><dd>{status.lastSyncedAt ? formatDateTime(status.lastSyncedAt) : 'Not yet'}</dd></div>
            <div><dt>Weekly classes in calendar</dt><dd>{status.eventCount}</dd></div>
            <div><dt>Term</dt><dd>{status.term ?? '—'}</dd></div>
          </dl>
          <p className="muted small">
            Sync again after your schedule changes. Syncing replaces the classes added last time.
          </p>
          <div className="row">
            <Button onClick={sync} loading={busy === 'sync'} disabled={busy !== null || !status.available}>
              Sync now
            </Button>
            <Button variant="secondary" onClick={disconnect} loading={busy === 'disconnect'} disabled={busy !== null}>
              Disconnect
            </Button>
          </div>
        </>
      ) : (
        <>
          <p>
            Add your processed schedule to Google Calendar as weekly events for the teaching period, with the
            course, slot type, time, room and instructor.
          </p>
          <p className="muted small">
            You sign in on Google’s own page. We never see your Google password, and you can disconnect at any time.
          </p>
          <Button onClick={connect} loading={busy === 'connect'} disabled={busy !== null}>
            Connect Google Calendar
          </Button>
        </>
      )}
    </div>
  );
}
