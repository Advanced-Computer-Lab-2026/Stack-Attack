// AdvisingWorkbenchPage.jsx — where advisors build advising schedules
// Owner: Member 6 — Advising Builder
//
// Req 50: every advising student with advisor, workflow status, blocking step, last update
// Req 51: search by student ID, full name or GUC email
// Req 52: combinable filters; choosing yourself as Advisor shows "My assigned students"
// Req 53: click a row to open the student's advising details
// Coming: Sprint 2 (draft schedules)

import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Button from '../components/Button';
import FormInput from '../components/FormInput';
import Table from '../components/Table';
import { useAuth } from '../context/AuthContext';
import { getErrorMessage } from '../services/api';
import { getFilterOptions, listAdvisingStudents } from '../services/advisingApi';
import { statusBadgeClass } from '../constants';

const NO_FILTERS = {
  search: '',
  advisor: '',
  major: '',
  advisingReason: '',
  scheduleStatus: '',
  pendingRequestType: '',
};

const formatDateTime = (value) => (value ? new Date(value).toLocaleString() : '—');
const asOptions = (values) => values.map((v) => ({ value: v, label: v }));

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
  { key: 'advisingReason', header: 'Advising reason' },
  { key: 'advisor', header: 'Advisor', render: (s) => s.advisor?.fullName ?? <span className="muted">Not assigned</span> },
  { key: 'workflowStatus', header: 'Status', render: (s) => <span className={`badge ${statusBadgeClass(s.workflowStatus)}`}>{s.workflowStatus ?? '—'}</span> },
  { key: 'blockingStep', header: 'Blocking step' },
  { key: 'workflowUpdatedAt', header: 'Last update', render: (s) => formatDateTime(s.workflowUpdatedAt) },
];

export default function AdvisingWorkbenchPage() {
  const { user } = useAuth();
    const navigate = useNavigate();
  const [filters, setFilters] = useState(NO_FILTERS);
  const [options, setOptions] = useState(null);
  const [students, setStudents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // The drop-down choices, once
  useEffect(() => {
    getFilterOptions()
      .then(setOptions)
      .catch((err) => setError(getErrorMessage(err)));
  }, []);

  // The list: at the start, and again whenever the search or a filter changes
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    // wait a moment after the last change, so we do not call the server on every key press
    const timer = setTimeout(() => {
      const params = Object.fromEntries(Object.entries(filters).filter(([, value]) => value));
      listAdvisingStudents(params)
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
  }, [filters]);

  const handleChange = (e) => setFilters((f) => ({ ...f, [e.target.name]: e.target.value }));
  const hasFilters = Object.values(filters).some(Boolean);
  const myId = user?.id ?? user?._id;

  // An advisor can pick themselves to see "My assigned students"
  const advisorChoices = [
    ...(user?.role === 'advisor' ? [{ value: 'me', label: 'Me (my assigned students)' }] : []),
    ...(options?.advisors ?? []).filter((a) => a._id !== myId).map((a) => ({ value: a._id, label: a.fullName })),
  ];

  return (
    <>
      <div className="page-header">
        <div>
          <h1>Advising students</h1>
          <p className="subtitle">All advising students, including those assigned to other advisors</p>
        </div>
        <div className="actions">
          {user?.role === 'advisor' && (
            <Button
              variant={filters.advisor === 'me' ? 'primary' : 'secondary'}
              onClick={() => setFilters((f) => ({ ...f, advisor: f.advisor === 'me' ? '' : 'me' }))}
            >
              My assigned students
            </Button>
          )}
        </div>
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      <div className="card">
        <FormInput
          label="Search"
          name="search"
          value={filters.search}
          onChange={handleChange}
          placeholder="Student ID, full name or GUC email"
          hint="Part of the text is enough"
        />
        <div className="grid-3">
          <FormInput label="Advisor" as="select" name="advisor" value={filters.advisor} onChange={handleChange} placeholder="All advisors" options={advisorChoices} />
          <FormInput label="Major" as="select" name="major" value={filters.major} onChange={handleChange} placeholder="All majors" options={asOptions(options?.majors ?? [])} />
          <FormInput label="Advising reason" as="select" name="advisingReason" value={filters.advisingReason} onChange={handleChange} placeholder="All reasons" options={asOptions(options?.advisingReasons ?? [])} />
          <FormInput label="Schedule status" as="select" name="scheduleStatus" value={filters.scheduleStatus} onChange={handleChange} placeholder="All statuses" options={asOptions(options?.scheduleStatuses ?? [])} />
          <FormInput label="Pending request" as="select" name="pendingRequestType" value={filters.pendingRequestType} onChange={handleChange} placeholder="Any request" options={asOptions(options?.pendingRequestTypes ?? [])} />
        </div>
        <div className="row">
          <Button variant="secondary" size="sm" disabled={!hasFilters} onClick={() => setFilters(NO_FILTERS)}>
            Clear filters
          </Button>
          <span className="muted">{loading ? 'Loading…' : `${students.length} student${students.length === 1 ? '' : 's'}`}</span>
        </div>
      </div>

      <div className="card">
        <Table
          columns={columns}
          rows={students}
          loading={loading}
          emptyMessage={hasFilters ? 'No advising students match these filters' : 'There are no advising students yet'}
          onRowClick={(s) => navigate(`/advising/students/${s._id}`)}
        />
      </div>
    </>
  );
}