// CoordinatorDashboardPage.jsx — pending-work dashboard for coordinators
// Owner: Member 1 — Scrum & Integration
//
// Req 122: every student's workflow status, blocking step and requests awaiting
// action, grouped by student type, request type and Advisor. Clicking a group
// filters the student table below; clicking a student opens their details.
// Everything is calculated by the server; nothing here can be edited.
// Req 121: "Send deadline reminders" notifies advisors and coordinators about
// advising schedules that are still open (they also go out daily near the deadline).

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import Table from '../components/Table';
import FormInput from '../components/FormInput';
import Button from '../components/Button';
import { getErrorMessage } from '../services/api';
import { getDashboard, sendAdvisingReminders } from '../services/dashboardApi';
import { capitalize, statusBadgeClass } from '../constants';

const EMPTY = { search: '', studentType: '', advisor: '', status: '', request: '' };
const GROUPINGS = [
  { key: 'type', label: 'By student type' },
  { key: 'request', label: 'By request type' },
  { key: 'advisor', label: 'By advisor' },
];

const formatDateTime = (value) => (value ? new Date(value).toLocaleString() : '—');
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

export default function CoordinatorDashboardPage() {
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [grouping, setGrouping] = useState('type');
  const [filters, setFilters] = useState(EMPTY);
  const [reminding, setReminding] = useState(false);
  const [notice, setNotice] = useState('');

  const load = useCallback(() => {
    setLoading(true);
    getDashboard()
      .then((d) => {
        setData(d);
        setError('');
      })
      .catch((err) => setError(getErrorMessage(err)))
      .finally(() => setLoading(false));
  }, []);

  useEffect(load, [load]);

  const requestTypes = data?.byRequestType ?? [];
  const requestLabel = useMemo(() => Object.fromEntries(requestTypes.map((t) => [t.key, t.label])), [requestTypes]);

  const advisorOptions = useMemo(
    () => (data?.byAdvisor ?? []).map((g) => ({ value: g.advisor ? g.advisor._id : 'none', label: g.advisor ? g.advisor.fullName : 'No advisor yet' })),
    [data]
  );

  const statusOptions = useMemo(() => {
    const groups = (data?.byStudentType ?? []).filter((g) => !filters.studentType || g.studentType === filters.studentType);
    return [...new Set(groups.flatMap((g) => g.statuses.map((s) => s.status)))].map((value) => ({ value }));
  }, [data, filters.studentType]);

  const rows = useMemo(() => {
    const text = filters.search.trim().toLowerCase();
    return (data?.students.items ?? []).filter((s) => {
      if (filters.studentType && s.studentType !== filters.studentType) return false;
      if (filters.advisor && (s.advisor ? s.advisor._id : 'none') !== filters.advisor) return false;
      if (filters.advisor && s.studentType !== 'advising') return false;
      if (filters.status && s.workflowStatus !== filters.status) return false;
      if (filters.request === 'any' && s.totalPending === 0) return false;
      if (filters.request && filters.request !== 'any' && !s.pending[filters.request]) return false;
      if (text && ![s.fullName, s.email, s.studentId].some((v) => v?.toLowerCase().includes(text))) return false;
      return true;
    });
  }, [data, filters]);

  const remind = async () => {
    setReminding(true);
    setNotice('');
    try {
      const result = await sendAdvisingReminders();
      const advisors = result.items.filter((i) => i.role === 'advisor').length;
      setNotice(result.total
        ? `Reminders sent to ${advisors} advisor${advisors === 1 ? '' : 's'} and ${result.total - advisors} coordinator${result.total - advisors === 1 ? '' : 's'}.`
        : 'No reminders sent: every advising schedule is processed, or the advising deadline has passed.');
      setError('');
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setReminding(false);
    }
  };

  const change = (e) => setFilters((f) => ({ ...f, [e.target.name]: e.target.value }));
  const show = (patch) => setFilters({ ...EMPTY, ...patch });
  const hasFilters = Object.values(filters).some((v) => v !== '');

  const normal = data?.byStudentType.find((g) => g.studentType === 'normal');
  const advising = data?.byStudentType.find((g) => g.studentType === 'advising');
  const countOf = (group, status) => group?.statuses.find((s) => s.status === status)?.count ?? 0;
  const waitingOnCoordinator = requestTypes.filter((t) => t.awaiting.includes('Coordinator')).reduce((a, t) => a + t.count, 0);
  const withPending = (data?.students.items ?? []).filter((s) => s.totalPending > 0).length;

  return (
    <>
      <div className="page-header">
        <div>
          <h1>Pending work</h1>
          <p className="subtitle">
            Where every student stands and what is waiting for action. Statuses are set by the system, not typed in.
          </p>
        </div>
        <div className="row">
          <Link to="/home" className="btn btn-secondary">Back to home</Link>
          <Button variant="secondary" onClick={load} loading={loading && Boolean(data)}>Refresh</Button>
          <Button onClick={remind} loading={reminding}>Send deadline reminders</Button>
        </div>
      </div>

      {error && <div className="alert alert-error">{error}</div>}
      {notice && <div className="alert alert-success">{notice}</div>}

      {!data && loading && <div className="card muted">Loading the dashboard…</div>}

      {data && (
        <>
          <div className="stat-grid">
            <div className="stat lime">
              <div className="stat-label">Normal students</div>
              <div className="stat-value">{normal.total}</div>
              <div className="stat-hint">
                {countOf(normal, 'Swap Request Open')} open swaps · {countOf(normal, 'Swap Completed')} completed
              </div>
            </div>
            <div className="stat violet">
              <div className="stat-label">Advising students</div>
              <div className="stat-value">{advising.total}</div>
              <div className="stat-hint">
                {countOf(advising, 'Processed')} processed · {countOf(advising, 'Not Started')} not started
              </div>
            </div>
            <div className="stat red">
              <div className="stat-label">Waiting for a coordinator</div>
              <div className="stat-value">{waitingOnCoordinator}</div>
              <div className="stat-hint">requests that need your decision</div>
            </div>
            <div className="stat">
              <div className="stat-label">Students with pending requests</div>
              <div className="stat-value">{withPending}</div>
              <div className="stat-hint">
                <Button variant="ghost" size="sm" onClick={() => show({ request: 'any' })} disabled={withPending === 0}>Show them</Button>
              </div>
            </div>
          </div>

          <div className="card">
            <div className="row" style={{ justifyContent: 'space-between' }}>
              <div className="tabs" role="tablist">
                {GROUPINGS.map((g) => (
                  <button key={g.key} type="button" role="tab" aria-selected={grouping === g.key}
                    className={`tab${grouping === g.key ? ' active' : ''}`} onClick={() => setGrouping(g.key)}>
                    {g.label}
                  </button>
                ))}
              </div>
              <span className="muted small">Updated {formatDateTime(data.generatedAt)}. Click a group to list its students.</span>
            </div>

            {grouping === 'type' && (
              <div className="grid-2" style={{ marginTop: 'var(--space-4)' }}>
                {data.byStudentType.map((g) => (
                  <div key={g.studentType}>
                    <h3>{capitalize(g.studentType)} students <span className="muted small">({g.total}, {plural(g.waitingRequests, 'waiting request')})</span></h3>
                    <Table
                      rowKey="status"
                      columns={[
                        { key: 'status', header: 'Workflow status', render: (s) => <span className={`badge ${statusBadgeClass(s.status)}`}>{s.status}</span> },
                        { key: 'count', header: 'Students' },
                      ]}
                      rows={g.statuses}
                      onRowClick={(s) => show({ studentType: g.studentType, status: s.status })}
                    />
                  </div>
                ))}
              </div>
            )}

            {grouping === 'request' && (
              <div style={{ marginTop: 'var(--space-4)' }}>
                <Table
                  rowKey="key"
                  columns={[
                    { key: 'label', header: 'Request type' },
                    { key: 'awaiting', header: 'Waiting for' },
                    { key: 'studentType', header: 'Student type', render: (t) => capitalize(t.studentType) },
                    {
                      key: 'count',
                      header: 'Waiting',
                      render: (t) => (t.count ? <span className="badge badge-warning">{t.count}</span> : <span className="muted">0</span>),
                    },
                  ]}
                  rows={requestTypes}
                  onRowClick={(t) => show({ request: t.key })}
                />
              </div>
            )}

            {grouping === 'advisor' && (
              <div style={{ marginTop: 'var(--space-4)' }}>
                <Table
                  rowKey="id"
                  columns={[
                    {
                      key: 'advisor',
                      header: 'Advisor',
                      render: (g) =>
                        g.advisor ? (
                          <>
                            {g.advisor.fullName}
                            <div className="muted small">{g.advisor.email}</div>
                          </>
                        ) : (
                          <span className="muted">No advisor yet</span>
                        ),
                    },
                    { key: 'students', header: 'Advising students' },
                    {
                      key: 'statuses',
                      header: 'Their statuses',
                      render: (g) =>
                        g.statuses.length ? (
                          <div className="row">{g.statuses.map((s) => <span key={s.status} className={`badge ${statusBadgeClass(s.status)}`}>{s.status}: {s.count}</span>)}</div>
                        ) : (
                          '—'
                        ),
                    },
                    { key: 'waitingRequests', header: 'Waiting requests' },
                  ]}
                  rows={data.byAdvisor.map((g) => ({ ...g, id: g.advisor ? g.advisor._id : 'none' }))}
                  emptyMessage="No advising students yet"
                  onRowClick={(g) => show({ studentType: 'advising', advisor: g.id })}
                />
              </div>
            )}
          </div>

          <div className="card">
            <h2>Students</h2>
            <div className="toolbar">
              <FormInput className="grow" label="Search" name="search" value={filters.search} onChange={change} placeholder="Name, GUC email or student ID" />
              <FormInput label="Type" as="select" name="studentType" value={filters.studentType} onChange={change} placeholder="All types"
                options={[{ value: 'normal', label: 'Normal' }, { value: 'advising', label: 'Advising' }]} />
              <FormInput label="Advisor" as="select" name="advisor" value={filters.advisor} onChange={change} placeholder="All advisors" options={advisorOptions} />
              <FormInput label="Workflow status" as="select" name="status" value={filters.status} onChange={change} placeholder="Any status" options={statusOptions} />
              <FormInput label="Waiting request" as="select" name="request" value={filters.request} onChange={change} placeholder="Any or none"
                options={[{ value: 'any', label: 'Has any waiting request' }, ...requestTypes.map((t) => ({ value: t.key, label: t.label }))]} />
            </div>
            <div className="row">
              <Button variant="secondary" size="sm" onClick={() => setFilters(EMPTY)} disabled={!hasFilters}>Clear filters</Button>
              <span className="muted">{plural(rows.length, 'student')}</span>
            </div>
          </div>

          <div className="card">
            <Table
              columns={[
                {
                  key: 'fullName',
                  header: 'Student',
                  render: (s) => (
                    <>
                      {s.fullName}
                      <div className="muted small">{s.studentId}</div>
                    </>
                  ),
                },
                { key: 'studentType', header: 'Type', render: (s) => capitalize(s.studentType) },
                { key: 'advisor', header: 'Advisor', render: (s) => s.advisor?.fullName ?? <span className="muted">—</span> },
                { key: 'workflowStatus', header: 'Workflow status', render: (s) => (s.workflowStatus ? <span className={`badge ${statusBadgeClass(s.workflowStatus)}`}>{s.workflowStatus}</span> : '—') },
                { key: 'blockingStep', header: 'Blocking step', render: (s) => s.blockingStep || <span className="muted">—</span> },
                {
                  key: 'pending',
                  header: 'Waiting requests',
                  render: (s) =>
                    s.totalPending ? (
                      <div className="row">
                        {Object.entries(s.pending).filter(([, n]) => n).map(([key, n]) => (
                          <span key={key} className="badge badge-warning">{requestLabel[key]}: {n}</span>
                        ))}
                      </div>
                    ) : (
                      <span className="muted">None</span>
                    ),
                },
                { key: 'workflowUpdatedAt', header: 'Last update', render: (s) => formatDateTime(s.workflowUpdatedAt) },
              ]}
              rows={rows}
              emptyMessage="No students match these filters"
              onRowClick={(s) => navigate(`/students/${s._id}`)}
            />
          </div>
        </>
      )}
    </>
  );
}
