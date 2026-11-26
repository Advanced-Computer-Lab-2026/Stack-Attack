// home/shared.jsx — small pieces every role's home screen uses
// Owner: Whole team (shared)

import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import Icon from '../Icons';
import { getMyNotifications } from '../../services/notificationApi';

export function greeting() {
  const h = new Date().getHours();
  if (h < 12) return 'Good morning';
  if (h < 18) return 'Good afternoon';
  return 'Good evening';
}

export const firstName = (fullName = '') => fullName.split(' ')[0];

export const todayLabel = () =>
  new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });

// "Saturday" → 6 (JavaScript's day numbers, 0 = Sunday)
export const DAY_INDEX = { Sunday: 0, Monday: 1, Tuesday: 2, Wednesday: 3, Thursday: 4, Friday: 5, Saturday: 6 };

// Loads one value on its own; a failing call shows "—" instead of breaking the page
export function useValue(load, enabled = true) {
  const [state, setState] = useState({ loading: enabled, value: null, failed: false });
  useEffect(() => {
    if (!enabled) return undefined;
    let cancelled = false;
    load()
      .then((value) => !cancelled && setState({ loading: false, value, failed: false }))
      .catch(() => !cancelled && setState({ loading: false, value: null, failed: true }));
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled]);
  return state;
}

// what to show for a loading / failed / ready value
export function show(state, render) {
  if (state.loading) return '…';
  if (state.failed || state.value === null) return '—';
  return render(state.value);
}

export function Stat({ label, value, hint, tone }) {
  return (
    <div className={`stat ${tone || ''}`}>
      <div className="stat-label">{label}</div>
      <div className="stat-value">{value}</div>
      {hint && <div className="stat-hint">{hint}</div>}
    </div>
  );
}

// The important dates of a term, as calendar marks and as a timeline
export function termDates(term) {
  if (!term) return [];
  const list = [
    { key: 'teachingStart', label: 'Teaching starts', tone: 'ink' },
    { key: 'registrationStart', label: 'Registration opens', tone: 'gold' },
    { key: 'registrationEnd', label: 'Registration closes', tone: 'gold' },
    { key: 'swapDeadline', label: 'Group swap deadline', tone: 'red' },
    { key: 'advisingDeadline', label: 'Advising deadline', tone: 'red' },
    { key: 'teachingEnd', label: 'Teaching ends', tone: 'ink' },
  ];
  return list
    .filter((d) => term[d.key])
    .map((d) => ({ date: term[d.key], label: d.label, tone: d.tone }))
    .sort((a, b) => new Date(a.date) - new Date(b.date));
}

export function TermTimeline({ term }) {
  const dates = termDates(term);
  // no current term: the same list of key dates, each without a date yet
  if (!term) {
    return (
      <ol className="timeline">
        {['Teaching starts', 'Registration opens', 'Registration closes', 'Group swap deadline', 'Advising deadline', 'Teaching ends'].map((label) => (
          <li key={label}>
            <b>{label}</b>
            <span>—</span>
          </li>
        ))}
      </ol>
    );
  }
  const now = new Date();
  const nextIndex = dates.findIndex((d) => new Date(d.date) >= now);
  return (
    <ol className="timeline">
      {dates.map((d, i) => (
        <li key={d.label} className={i < nextIndex || nextIndex === -1 ? 'past' : i === nextIndex ? 'next' : ''}>
          <b>{d.label}</b>
          <span>{new Date(d.date).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}</span>
        </li>
      ))}
    </ol>
  );
}

// the month to show on a staff calendar: the month of the next term date, or this month
export function focusMonth(marks) {
  const now = new Date();
  const next = marks.map((m) => new Date(m.date)).find((d) => d >= new Date(now.getFullYear(), now.getMonth(), 1));
  return next && next.getMonth() === now.getMonth() ? now : next || now;
}

export function LatestNotifications({ limit = 4 }) {
  const notes = useValue(() => getMyNotifications({ limit }));
  return (
    <div className="card">
      <div className="card-header">
        <h2>Notifications</h2>
        <Link to="/notifications">See all</Link>
      </div>
      {notes.loading ? (
        <p className="muted">Loading…</p>
      ) : !notes.value || notes.value.items.length === 0 ? (
        <p className="muted">Nothing new. You're all caught up.</p>
      ) : (
        <ul className="list">
          {notes.value.items.map((n) => (
            <li key={n._id} className={`list-item${n.isRead ? '' : ' unread'}`}>
              {!n.isRead && <span className="dot" aria-hidden="true" />}
              <div className="grow">
                <strong>{n.title}</strong>
                <div className="muted small">{n.message}</div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// numbered list of the things this role does most
export function QuickActions({ title = 'Quick actions', items }) {
  return (
    <div className="card">
      <h2>{title}</h2>
      <ul className="actions-list">
        {items.map((a) => (
          <li key={a.to + a.label}>
            <Link to={a.to}>
              <span>
                {a.label}
                {a.hint && <small>{a.hint}</small>}
              </span>
              <Icon name="arrow" />
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

// label + bar + number rows, longest first.
// With nothing to count, the chart still shows: `labels` (the usual rows) with empty bars at 0.
export function Bars({ rows, labels = [] }) {
  if (rows.length === 0) rows = labels.map((label) => ({ label, value: 0 }));
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <div className="bars">
      {rows.map((r) => (
        <div key={r.label} className="bar-row">
          <span className="name" title={r.label}>{r.label}</span>
          <span className="track">
            <span className="fill" style={{ display: 'block', width: `${(r.value / max) * 100}%` }} />
          </span>
          <span className="n">{r.value}</span>
        </div>
      ))}
    </div>
  );
}

// count items by a field: [{ label, value }] sorted largest first
export function countBy(items, pick) {
  const counts = new Map();
  items.forEach((item) => {
    const key = pick(item) || 'Not set';
    counts.set(key, (counts.get(key) || 0) + 1);
  });
  return [...counts.entries()].map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value);
}

// a red / gold / ink split bar with its legend
export function Meter({ parts }) {
  const total = parts.reduce((s, p) => s + p.value, 0) || 1;
  return (
    <>
      <div className="meter" role="img" aria-label={parts.map((p) => `${p.label}: ${p.value}`).join(', ')}>
        {parts.map((p) => (
          <i key={p.label} style={{ width: `${(p.value / total) * 100}%` }} />
        ))}
      </div>
      <div className="meter-legend">
        {parts.map((p) => (
          <span key={p.label}>
            {p.label} <b>{p.value}</b>
          </span>
        ))}
      </div>
    </>
  );
}
