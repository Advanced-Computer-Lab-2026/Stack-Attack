// StudentDirectoryPage.jsx — every student, searchable and filterable
// Owner: Member 3 — Student & Advisor Admin
//
// Req 6-9 (coordinator, admin): search by name, GUC email or student ID, and
// filter by type, advisor, major, semester, standing, workflow status, blocking
// step and account status. Click a row to open the student's details.
// The search bar sits in the centre; the filters open from a dropdown in the right corner.

import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Table from '../components/Table';
import FormInput from '../components/FormInput';
import Button from '../components/Button';
import Icon from '../components/Icons';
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

const formatDateTime = (value) => (value ? new Date(value).toLocaleString() : '—');

export default function StudentDirectoryPage() {
  const navigate = useNavigate();
  const [filters, setFilters] = useState(EMPTY);
  const [query, setQuery] = useState(EMPTY); // what was last sent to the server
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [everyone, setEveryone] = useState([]); // unfiltered list, used to fill the Advisor and Blocking step choices
  const [filtersOpen, setFiltersOpen] = useState(false);
  const filterMenuRef = useRef(null);

  // close the filters dropdown on a click outside it or on Escape
  useEffect(() => {
    if (!filtersOpen) return undefined;
    const onDown = (e) => {
      if (filterMenuRef.current && !filterMenuRef.current.contains(e.target)) setFiltersOpen(false);
    };
    const onKey = (e) => e.key === 'Escape' && setFiltersOpen(false);
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [filtersOpen]);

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

  const change = (e) => setFilters((f) => ({ ...f, [e.target.name]: e.target.value }));
  const hasFilters = Object.values(filters).some((v) => v !== '');
  const activeFilters = Object.entries(filters).filter(([k, v]) => k !== 'search' && v !== '').length;
  const clearFilters = () => setFilters((f) => ({ ...EMPTY, search: f.search }));

  return (
    <>
      <div className="page-header">
        <div>
          <h1>Students</h1>
          <p className="subtitle">Every student in the system. Click a student to see their details.</p>
        </div>
      </div>

      <div className="search-filter">
        <div className="search-box">
          <Icon name="search" />
          <input className="input" type="search" name="search" value={filters.search} onChange={change}
            placeholder="Search by name, GUC email or student ID" aria-label="Search students" />
        </div>

        <div className="filter-menu" ref={filterMenuRef}>
          <button type="button" className="btn btn-secondary filter-toggle" aria-expanded={filtersOpen} aria-controls="student-filters"
            onClick={() => setFiltersOpen((o) => !o)}>
            <Icon name="filter" />
            <span className="label">Filters</span>
            {activeFilters > 0 && <span className="filter-count">{activeFilters}</span>}
            <span className="chev"><Icon name="chevron" /></span>
          </button>

          {filtersOpen && (
            <div className="filter-panel" id="student-filters" role="group" aria-label="Filter students">
              <div className="filter-grid">
                <FormInput label="Type" as="select" name="studentType" value={filters.studentType} onChange={change} placeholder="All types"
                  options={[{ value: 'normal', label: 'Normal' }, { value: 'advising', label: 'Advising' }]} />
                <FormInput label="Advisor" as="select" name="advisor" value={filters.advisor} onChange={change} placeholder="All advisors" options={advisorOptions} />
                <FormInput label="Major" as="select" name="major" value={filters.major} onChange={change} placeholder="All majors" options={MAJORS.map((m) => ({ value: m }))} />
                <FormInput label="Semester" as="select" name="currentSemester" value={filters.currentSemester} onChange={change} placeholder="Any"
                  options={Array.from({ length: 10 }, (_, i) => ({ value: String(i + 1) }))} />
                <FormInput label="Standing" as="select" name="academicStanding" value={filters.academicStanding} onChange={change} placeholder="Any" options={STANDINGS.map((s) => ({ value: s }))} />
                <FormInput label="Workflow status" as="select" name="workflowStatus" value={filters.workflowStatus} onChange={change} placeholder="Any status" options={statusOptions} />
                <FormInput label="Blocking step" as="select" name="blockingStep" value={filters.blockingStep} onChange={change} placeholder="Any" options={blockingStepOptions} />
                <FormInput label="Account" as="select" name="isActive" value={filters.isActive} onChange={change} placeholder="Any"
                  options={[{ value: 'true', label: 'Active' }, { value: 'false', label: 'Deactivated' }]} />
              </div>
              <div className="filter-panel-footer">
                <Button variant="secondary" size="sm" onClick={clearFilters} disabled={activeFilters === 0}>Clear filters</Button>
                <Button size="sm" onClick={() => setFiltersOpen(false)}>Done</Button>
              </div>
            </div>
          )}
        </div>
      </div>
      <p className="muted small search-meta" aria-live="polite">
        {loading ? 'Searching…' : `${rows.length} student${rows.length === 1 ? '' : 's'}`}
        {hasFilters && !loading && (
          <>
            {' · '}
            <button type="button" className="link-button" onClick={() => setFilters(EMPTY)}>Clear search and filters</button>
          </>
        )}
      </p>

      {error && <div className="alert alert-error">{error}</div>}

      <div className="card">
        <Table
          columns={[
            { key: 'studentId', header: 'Student ID' },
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
          emptyMessage="No students match these filters"
          onRowClick={(row) => navigate(`/students/${row._id}`)}
        />
      </div>
    </>
  );
}
