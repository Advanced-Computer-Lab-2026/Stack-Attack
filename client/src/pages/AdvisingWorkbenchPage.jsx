// AdvisingWorkbenchPage.jsx — where advisors build advising schedules
// Owner: Member 6 — Advising Builder
//
// Req 50: every advising student with advisor, workflow status, blocking step, last update
// Req 51: search by student ID, full name or GUC email
// Coming: Req 52 (filters), Req 53 (open details), Sprint 2 (draft schedules)

import { useEffect, useState } from 'react';
import FormInput from '../components/FormInput';
import Table from '../components/Table';
import { getErrorMessage } from '../services/api';
import { listAdvisingStudents } from '../services/advisingApi';

const formatDateTime = (value) => (value ? new Date(value).toLocaleString() : '—');

const columns = [
  { key: 'studentId', header: 'Student ID' },
  {
    key: 'fullName',
    header: 'Name',
    render: (s) => (
      <>
        {s.fullName} {s.isActive === false && <span className="badge badge-danger">Inactive</span>}
      </>
    ),
  },
  { key: 'major', header: 'Major' },
  { key: 'advisor', header: 'Advisor', render: (s) => s.advisor?.fullName ?? <span className="muted">Not assigned</span> },
  { key: 'workflowStatus', header: 'Status', render: (s) => <span className="badge badge-primary">{s.workflowStatus ?? '—'}</span> },
  { key: 'blockingStep', header: 'Blocking step' },
  { key: 'workflowUpdatedAt', header: 'Last update', render: (s) => formatDateTime(s.workflowUpdatedAt) },
];

export default function AdvisingWorkbenchPage() {
  const [search, setSearch] = useState('');
  const [students, setStudents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Load the list at the start, and again whenever the search text changes
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    // wait a moment after the last key press, so we do not call the server on every letter
    const timer = setTimeout(() => {
      listAdvisingStudents(search ? { search } : {})
        .then((data) => {
          if (cancelled) return;
          setStudents(data.items);
          setError('');
        })
        .catch((err) => {
          if (!cancelled) setError(getErrorMessage(err));
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [search]);

  return (
    <>
      <div className="page-header">
        <div>
          <h1>Advising students</h1>
          <p className="subtitle">All advising students, including those assigned to other advisors</p>
        </div>
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      <div className="card">
        <FormInput
          label="Search"
          name="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Student ID, full name or GUC email"
          hint="Part of the text is enough"
        />
        <p className="muted">{loading ? 'Loading…' : `${students.length} student${students.length === 1 ? '' : 's'}`}</p>
      </div>

      <div className="card">
        <Table
          columns={columns}
          rows={students}
          loading={loading}
          emptyMessage={search ? 'No advising students match your search' : 'There are no advising students yet'}
        />
      </div>
    </>
  );
}