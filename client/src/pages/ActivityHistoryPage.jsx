// ActivityHistoryPage.jsx — who processed or reopened which schedule, and when
// Owner: Member 1 — Scrum & Integration
//
// Req 123 (coordinator, admin): the automatically recorded history, newest first
// Req 124: filter by action type and date range
// Req 125: search by student ID, or a staff member's name or GUC email
// Req 126: export exactly what is displayed (same filters and search) as a CSV

import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import Table from '../components/Table';
import FormInput from '../components/FormInput';
import Button from '../components/Button';
import { getErrorMessage } from '../services/api';
import { getActivity, getActivityActions, downloadActivityCsv } from '../services/activityApi';

const EMPTY = { search: '', action: '', from: '', to: '' };
const PAGE_SIZE = 20;

const formatDateTime = (value) => (value ? new Date(value).toLocaleString() : '—');
const termName = (term) => (term ? `${term.season} ${term.academicYear}` : '—');
const onlyFilled = (obj) => Object.fromEntries(Object.entries(obj).filter(([, v]) => v !== ''));

export default function ActivityHistoryPage() {
  const [filters, setFilters] = useState(EMPTY);
  const [query, setQuery] = useState(EMPTY); // what was last sent to the server
  const [page, setPage] = useState(1);
  const [rows, setRows] = useState([]);
  const [total, setTotal] = useState(0);
  const [actions, setActions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    getActivityActions().then((data) => setActions(data.items)).catch(() => {});
  }, []);

  // wait a moment after typing before searching, and go back to page 1
  useEffect(() => {
    const t = setTimeout(() => {
      setQuery(filters);
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [filters]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    getActivity({ ...onlyFilled(query), page, limit: PAGE_SIZE })
      .then((data) => {
        if (cancelled) return;
        setRows(data.items);
        setTotal(data.total);
        setError('');
      })
      .catch((err) => !cancelled && setError(getErrorMessage(err)))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [query, page]);

  const change = (e) => setFilters((f) => ({ ...f, [e.target.name]: e.target.value }));
  const hasFilters = Object.values(filters).some((v) => v !== '');
  const pages = Math.max(Math.ceil(total / PAGE_SIZE), 1);

  const exportCsv = async () => {
    setExporting(true);
    try {
      await downloadActivityCsv(onlyFilled(query));
      setError('');
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setExporting(false);
    }
  };

  return (
    <>
      <div className="page-header">
        <div>
          <h1>Activity history</h1>
          <p className="subtitle">Every schedule that was processed or reopened, recorded automatically.</p>
        </div>
        <div className="row">
          <Link to="/home" className="btn btn-secondary">Back to home</Link>
          <Button onClick={exportCsv} loading={exporting} disabled={total === 0}>Export CSV</Button>
        </div>
      </div>

      <div className="card">
        <div className="toolbar">
          <FormInput className="grow" label="Search" name="search" value={filters.search} onChange={change}
            placeholder="Student ID, or staff name or GUC email" />
          <FormInput label="Action" as="select" name="action" value={filters.action} onChange={change}
            placeholder="All actions" options={actions} />
          <FormInput label="From" type="date" name="from" value={filters.from} onChange={change} max={filters.to || undefined} />
          <FormInput label="To" type="date" name="to" value={filters.to} onChange={change} min={filters.from || undefined} />
        </div>
        <div className="row">
          <Button variant="secondary" size="sm" onClick={() => setFilters(EMPTY)} disabled={!hasFilters}>Clear filters</Button>
          <span className="muted">{loading ? 'Searching…' : `${total} entr${total === 1 ? 'y' : 'ies'}`}</span>
        </div>
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      <div className="card">
        <Table
          columns={[
            { key: 'createdAt', header: 'Date', render: (r) => formatDateTime(r.createdAt) },
            {
              key: 'action',
              header: 'Action',
              render: (r) => (
                <span className={`badge ${r.action === 'schedule.reopened' ? 'badge-warning' : 'badge-success'}`}>{r.actionLabel}</span>
              ),
            },
            {
              key: 'student',
              header: 'Student',
              render: (r) =>
                r.studentCode ? (
                  <>
                    {r.studentName}
                    <div className="muted small">{r.studentCode}</div>
                  </>
                ) : (
                  <span className="muted">—</span>
                ),
            },
            { key: 'term', header: 'Term', render: (r) => termName(r.term) },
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
            { key: 'reason', header: 'Reason / details', render: (r) => r.reason || r.details || <span className="muted">—</span> },
          ]}
          rows={rows}
          loading={loading && rows.length === 0}
          emptyMessage={hasFilters ? 'No activity matches these filters' : 'No schedules have been processed or reopened yet'}
        />
        {pages > 1 && (
          <div className="row" style={{ justifyContent: 'flex-end', marginTop: 'var(--space-3)' }}>
            <Button variant="secondary" size="sm" onClick={() => setPage((p) => p - 1)} disabled={page === 1 || loading}>Previous</Button>
            <span className="muted">Page {page} of {pages}</span>
            <Button variant="secondary" size="sm" onClick={() => setPage((p) => p + 1)} disabled={page === pages || loading}>Next</Button>
          </div>
        )}
      </div>
    </>
  );
}
