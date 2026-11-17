// MyExitExamsPage.jsx — an advising student's exit-exam requests
// Owner: Member 5 — Graduation plans & exit exams (back end); page by Member 1
//
// Req 115: see the status of my exit-exam request and the Coordinator's response.

import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import Table from '../components/Table';
import { getErrorMessage } from '../services/api';
import { getMyExitExams } from '../services/graduationApi';

const STATUS_BADGE = { Pending: 'badge-warning', Approved: 'badge-success', Rejected: 'badge-danger' };
const formatDate = (value) => (value ? new Date(value).toLocaleString() : '—');

export default function MyExitExamsPage() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    getMyExitExams()
      .then((d) => setItems(d.items))
      .catch((err) => setError(getErrorMessage(err)))
      .finally(() => setLoading(false));
  }, []);

  return (
    <>
      <div className="page-header">
        <div>
          <h1>Exit exam</h1>
          <p className="subtitle">
            If your advisor asks for your last failed course to be replaced by an exit exam, its status and the coordinator's answer show here.
          </p>
        </div>
        <div className="actions">
          <Link to="/my-graduation-plan" className="btn btn-secondary">My graduation plan</Link>
          <Link to="/home" className="btn btn-secondary">Back to home</Link>
        </div>
      </div>
      {error && <div className="alert alert-error">{error}</div>}
      <div className="card">
        <Table
          columns={[
            { key: 'course', header: 'Course', render: (r) => (r.course ? `${r.course.code} — ${r.course.name}` : '—') },
            { key: 'reason', header: 'Why it was requested' },
            { key: 'requestedAt', header: 'Requested', render: (r) => formatDate(r.requestedAt) },
            { key: 'status', header: 'Status', render: (r) => <span className={`badge ${STATUS_BADGE[r.status]}`}>{r.status}</span> },
            { key: 'responseNote', header: 'Coordinator response', render: (r) => r.responseNote || <span className="muted">Waiting for a decision</span> },
            { key: 'decidedAt', header: 'Decided', render: (r) => formatDate(r.decidedAt) },
          ]}
          rows={items}
          loading={loading}
          emptyMessage="You have no exit-exam requests"
        />
      </div>
    </>
  );
}
