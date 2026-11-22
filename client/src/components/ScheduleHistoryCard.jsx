// ScheduleHistoryCard.jsx — one advising student's schedule processing / reopening history
// Owner: Member 1 — Scrum & Integration (Req 123: shown from the student's details)
//
// The same entries as the Activity history page, for this student only: action, schedule
// version, who did it (name, GUC email, role), when, and the reopening reason.
// Coordinators and Administrators only (the activity API refuses everyone else).

import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import Table from './Table';
import { getErrorMessage } from '../services/api';
import { getActivity } from '../services/activityApi';

const formatDateTime = (value) => (value ? new Date(value).toLocaleString() : '—');

export default function ScheduleHistoryCard({ studentCode }) {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    getActivity({ studentId: studentCode, limit: 100 })
      .then((data) => !cancelled && setRows(data.items))
      .catch((err) => !cancelled && setError(getErrorMessage(err)))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [studentCode]);

  return (
    <div className="card">
      <div className="card-header">
        <h2>Schedule history</h2>
        <Link to="/activity" className="small">All activity</Link>
      </div>
      {error && <div className="alert alert-error">{error}</div>}
      <Table
        columns={[
          { key: 'createdAt', header: 'Date', render: (r) => formatDateTime(r.createdAt) },
          {
            key: 'action',
            header: 'Action',
            render: (r) => <span className={`badge ${r.action === 'schedule.reopened' ? 'badge-orange' : 'badge-success'}`}>{r.actionLabel}</span>,
          },
          { key: 'scheduleVersion', header: 'Version', render: (r) => (r.scheduleVersion ? `v${r.scheduleVersion}` : '—') },
          {
            key: 'actor',
            header: 'Done by',
            render: (r) => (
              <>
                {r.actorName} <span className="muted small">({r.actorRole})</span>
                <div className="muted small">{r.actorEmail}</div>
              </>
            ),
          },
          { key: 'reason', header: 'Reason', render: (r) => r.reason || <span className="muted">—</span> },
        ]}
        rows={rows}
        loading={loading}
        emptyMessage="This student's schedule has not been processed or reopened yet"
      />
    </div>
  );
}
