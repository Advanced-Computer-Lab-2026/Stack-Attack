// StudentDirectoryPage.jsx — every student, searchable and filterable
// Owner: Member 3 — Student & Advisor Admin
//
// Req 6-9 (coordinator, admin): search by name, GUC email or student ID, and
// filter by type, advisor, major, semester, standing, workflow status, blocking
// step and account status. Click a row to open the student's details.
// Search, then one filter picker (FilterBar): choose what to filter by, then the value.

import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Table from '../components/Table';
import FilterBar from '../components/FilterBar';
import { getErrorMessage } from '../services/api';
import { listStudents } from '../services/studentApi';
import { MAJORS, STANDINGS, capitalize, statusBadgeClass } from '../constants';

const EMPTY = {
  search: '', studentType: '', advisor: '', major: '', currentSemester: '', academicStanding: '',
  workflowStatus: '', blockingStep: '', isActive: '',
};

// Req 6: the workflow statuses from the requirements sheet (same lists as server/utils/constants.js)
const NORMAL_STATUSES = ['Not Assigned', 'Schedule Assigned', 'Swap Request Open', 'Swap Completed', 'Swap Withdrawn', 'Swap Expired'];
const ADVISING_STATUSES = [
  'Not Started', 'Draft', 'Ready for Student Review', 'Change Request Pending', 'Pending Approval',
  'Awaiting Payment Choice', 'Deferred to Next Installment', 'Ready to Process', 'Processed', 'Reopened',
];

const formatDateTime = (value) =>
  value ? new Date(value).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' }) : '—';

export default function StudentDirectoryPage() {
  const navigate = useNavigate();
  const [filters, setFilters] = useState(EMPTY);
  const [query, setQuery] = useState(EMPTY); // what was last sent to the server
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [everyone, setEveryone] = useState([]); // unfiltered list, used to fill the Advisor and Blocking step choices

  useEffect(() => {
    listStudents({}).then((data) => setEveryone(data.items)).catch(() => {});
  }, []);

  const advisorOptions = useMemo(() => {
    const byId = new Map();
    everyone.forEach((s) => s.advisor && byId.set(s.advisor._id, s.advisor.fullName));
    return [...byId].map(([value, label]) => ({ value, label })).sort((a, b) => a.label.localeCompare(b.label));
  }, [everyone]);

  const blockingStepOptions = useMemo(
    () => [...new Set(everyone.map((s) => s.blockingStep).filter(Boolean))].sort().map((value) => ({ value })),
    [everyone]
  );

  const statusOptions = (filters.studentType === 'normal' ? NORMAL_STATUSES
    : filters.studentType === 'advising' ? ADVISING_STATUSES
    : [...NORMAL_STATUSES, ...ADVISING_STATUSES]).map((value) => ({ value }));

  // wait a moment after typing before searching
  useEffect(() => {
    const t = setTimeout(() => setQuery(filters), 300);
    return () => clearTimeout(t);
  }, [filters]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    const params = Object.fromEntries(Object.entries(query).filter(([, v]) => v !== ''));
    listStudents(params)
      .then((data) => {
        if (cancelled) return;
        setRows(data.items);
        setError('');
      })
      .catch((err) => !cancelled && setError(getErrorMessage(err)))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [query]);

  const setFilter = (key, value) => setFilters((f) => ({ ...f, [key]: value }));
  const hasFilters = Object.values(filters).some((v) => v !== '');
  const clearFilters = () => setFilters((f) => ({ ...EMPTY, search: f.search }));

  return (
    <>
      <div className="page-header">
        <div>
          <h1>Students</h1>
          <p className="subtitle">Every student in the system. Click a student to see their details.</p>
        </div>
      </div>

      <div className="card">
        <FilterBar
          search={{ value: filters.search, onChange: (v) => setFilter('search', v), placeholder: 'Name, GUC email or student ID' }}
          filters={[
            { key: 'studentType', label: 'Type', options: [{ value: 'normal', label: 'Normal' }, { value: 'advising', label: 'Advising' }] },
            { key: 'advisor', label: 'Advisor', options: advisorOptions },
            { key: 'major', label: 'Major', options: MAJORS.map((m) => ({ value: m })) },
            { key: 'currentSemester', label: 'Semester', options: Array.from({ length: 10 }, (_, i) => ({ value: String(i + 1) })) },
            { key: 'academicStanding', label: 'Standing', options: STANDINGS.map((v) => ({ value: v })) },
            { key: 'workflowStatus', label: 'Workflow status', options: statusOptions },
            { key: 'blockingStep', label: 'Blocking step', options: blockingStepOptions },
            { key: 'isActive', label: 'Account', options: [{ value: 'true', label: 'Active' }, { value: 'false', label: 'Deactivated' }] },
          ]}
          values={filters}
          onChange={setFilter}
          onClear={clearFilters}
          count={rows.length}
          noun="student"
          loading={loading}
        />
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      <div className="card">
        <Table
          columns={[
            { key: 'studentId', header: 'Student ID', nowrap: true },
            {
              key: 'fullName',
              header: 'Name / GUC email',
              render: (r) => (
                <>
                  {r.fullName}
                  <div className="muted small">{r.email}</div>
                </>
              ),
            },
            { key: 'studentType', header: 'Type', render: (r) => capitalize(r.studentType) },
            { key: 'major', header: 'Major' },
            { key: 'currentSemester', header: 'Semester' },
            { key: 'advisor', header: 'Advisor', render: (r) => r.advisor?.fullName ?? <span className="muted">—</span> },
            {
              key: 'academicStanding',
              header: 'Standing',
              render: (r) => <span className={`badge ${statusBadgeClass(r.academicStanding)}`}>{r.academicStanding}</span>,
            },
            { key: 'workflowStatus', header: 'Workflow status', render: (r) => (r.workflowStatus ? <span className={`badge ${statusBadgeClass(r.workflowStatus)}`}>{r.workflowStatus}</span> : '—') },
            { key: 'blockingStep', header: 'Blocking step', render: (r) => r.blockingStep || <span className="muted">—</span> },
            { key: 'workflowUpdatedAt', header: 'Last update', render: (r) => formatDateTime(r.workflowUpdatedAt) },
            { key: 'isActive', header: 'Account', render: (r) => (r.isActive ? <span className="badge badge-success">Active</span> : <span className="badge badge-danger">Deactivated</span>) },
          ]}
          rows={rows}
          loading={loading && rows.length === 0}
          emptyMessage={hasFilters ? 'No students match these filters' : 'There are no students yet'}
          onRowClick={(row) => navigate(`/students/${row._id}`)}
        />
      </div>
    </>
  );
}
