// GraduationPlanReview.jsx — submitted graduation plans, for the Graduation plans page
// Owner: Member 7 — Requests, payments & graduation review
//
// Req 110: an Advisor sees the plans they submitted (and the ones sent back to them),
//          a Coordinator sees every submitted plan. Private drafts never show here.
// Req 111: Coordinator filters by status, Advisor and submission date
// Req 112: Coordinator searches by student ID, or the Advisor's name or GUC email
// Req 113: Coordinator opens a submitted plan and accepts or rejects it with a note

import { useEffect, useState } from 'react';
import Button from './Button';
import FormInput from './FormInput';
import Table from './Table';
import { getErrorMessage } from '../services/api';
import { listPlans, getPlan, decidePlan, getPlanIssues } from '../services/graduationApi';

const NO_FILTERS = { search: '', status: '', advisor: '', from: '', to: '' };
const STATUS_BADGE = { Submitted: 'badge-warning', Accepted: 'badge-success', Rejected: 'badge-danger' };
const statusBadge = (status) => <span className={`badge ${STATUS_BADGE[status] ?? ''}`}>{status}</span>;
const formatDate = (value) => (value ? new Date(value).toLocaleDateString() : '—');
const formatDateTime = (value) => (value ? new Date(value).toLocaleString() : '—');
const sectionHeading = { margin: '1.25rem 0 0.5rem' };

// a returned plan is the advisor's private draft again; show it as "Rejected" like the list does
const shownStatus = (plan) => (plan.status === 'Draft' ? 'Rejected' : plan.status);

// Req 113: accept or reject, always with a note
function DecisionForm({ plan, onDecided }) {
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(null); // 'Accepted' | 'Rejected'
  const [error, setError] = useState('');
  const [issues, setIssues] = useState([]);

  const decide = async (decision) => {
    if (!note.trim()) {
      setError('Write a response note. The advisor sees it with your decision.');
      return;
    }
    setBusy(decision);
    setError('');
    setIssues([]);
    try {
      onDecided(await decidePlan(plan._id, decision, note.trim()));
    } catch (err) {
      setError(getErrorMessage(err));
      setIssues(getPlanIssues(err));
    } finally {
      setBusy(null);
    }
  };

  return (
    <>
      <h3 style={sectionHeading}>Decision</h3>
      <p className="muted small" style={{ marginTop: 0 }}>
        Accepting confirms the student can finish their remaining courses within one year. Rejecting sends the plan
        back to the advisor as a private draft to fix and resubmit.
      </p>
      {error && (
        <div className="alert alert-error">
          {error}
          {issues.length > 0 && (
            <ul>
              {issues.map((text) => (
                <li key={text}>{text}</li>
              ))}
            </ul>
          )}
        </div>
      )}
      <FormInput
        label="Response note (required)"
        as="textarea"
        value={note}
        rows={3}
        maxLength={1000}
        onChange={(e) => setNote(e.target.value)}
        hint="The advisor sees this note. The student also gets a notification when the plan is accepted."
      />
      <div className="row">
        <Button loading={busy === 'Accepted'} disabled={busy !== null} onClick={() => decide('Accepted')}>
          Accept plan
        </Button>
        <Button variant="danger" loading={busy === 'Rejected'} disabled={busy !== null} onClick={() => decide('Rejected')}>
          Reject plan
        </Button>
      </div>
    </>
  );
}

// one plan in full: every term with its courses
function PlanDetails({ id, canDecide, onClose, onDecided }) {
  const [plan, setPlan] = useState(null);
  const [error, setError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setPlan(null);
    setError('');
    getPlan(id)
      .then((data) => !cancelled && setPlan(data))
      .catch((err) => !cancelled && setError(getErrorMessage(err)));
    return () => {
      cancelled = true;
    };
  }, [id, reloadKey]);

  if (error) {
    return (
      <div className="card">
        <div className="alert alert-error">{error}</div>
        <Button variant="secondary" size="sm" onClick={onClose}>Close</Button>
      </div>
    );
  }
  if (!plan) {
    return (
      <div className="card loading-block">
        <span className="spinner" aria-label="Loading" />
      </div>
    );
  }

  const { student } = plan;
  const totalHours = plan.terms.reduce((sum, t) => sum + (t.totalHours || 0), 0);
  const history = [...(plan.decisionHistory ?? [])].reverse(); // newest first

  return (
    <div className="card" aria-live="polite">
      <div className="card-header">
        <h2>
          {student?.fullName ?? 'Student'} <span className="muted">({student?.studentId ?? '—'})</span>
        </h2>
        <Button variant="secondary" size="sm" onClick={onClose}>Close</Button>
      </div>

      <dl className="details">
        <div><dt>Status</dt><dd>{statusBadge(shownStatus(plan))}</dd></div>
        <div><dt>Submitted</dt><dd>{formatDateTime(plan.submittedAt)}</dd></div>
        <div><dt>Advisor</dt><dd>{plan.advisor?.fullName ?? '—'}</dd></div>
        <div><dt>Major and semester</dt><dd>{student ? `${student.major} · semester ${student.currentSemester}` : '—'}</dd></div>
        <div><dt>Total credit hours</dt><dd>{totalHours}</dd></div>
        <div><dt>Exit exam</dt><dd>{plan.exitExamRequest ? `Approved: replaces the one failed course` : 'None'}</dd></div>
      </dl>

      {plan.terms.map((term) => (
        <div key={`${term.season} ${term.academicYear}`}>
          <h3 style={sectionHeading}>
            {term.season} {term.academicYear} <span className="muted small">· {term.totalHours} credit hours</span>
          </h3>
          <Table
            columns={[
              { key: 'code', header: 'Code' },
              { key: 'name', header: 'Course' },
              { key: 'creditHours', header: 'Credit hours' },
            ]}
            rows={term.courses}
            emptyMessage="No courses in this term"
          />
        </div>
      ))}

      {history.length > 0 && (
        <>
          <h3 style={sectionHeading}>Decisions</h3>
          <ul className="list">
            {history.map((d) => (
              <li key={`${d.at}-${d.decision}`} className="list-item">
                <span>
                  {statusBadge(d.decision)} <span className="muted small">{formatDateTime(d.at)}</span>
                  <span style={{ display: 'block' }}>{d.note}</span>
                </span>
              </li>
            ))}
          </ul>
        </>
      )}

      {canDecide && plan.status === 'Submitted' && (
        <DecisionForm
          key={plan._id}
          plan={plan}
          onDecided={(result) => {
            onDecided(result);
            setReloadKey((k) => k + 1);
          }}
        />
      )}
    </div>
  );
}

export default function GraduationPlanReview({ isCoordinator = false }) {
  const [filters, setFilters] = useState(NO_FILTERS);
  const [options, setOptions] = useState(null);
  const [plans, setPlans] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [reloadKey, setReloadKey] = useState(0);

  // Req 110-112: the list, at the start and whenever the search or a filter changes
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    // wait a moment after the last key press before asking the server
    const timer = setTimeout(() => {
      const params = Object.fromEntries(Object.entries(filters).filter(([, v]) => v.trim()));
      listPlans(params)
        .then((data) => {
          if (cancelled) return;
          setPlans(data.items);
          setOptions(data.filters);
          setError('');
        })
        .catch((err) => !cancelled && setError(getErrorMessage(err)))
        .finally(() => !cancelled && setLoading(false));
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [filters, reloadKey]);

  const handleChange = (e) => setFilters((f) => ({ ...f, [e.target.name]: e.target.value }));
  const hasFilters = Object.values(filters).some(Boolean);

  const columns = [
    { key: 'submittedAt', header: 'Submitted', render: (p) => formatDate(p.submittedAt) },
    { key: 'studentId', header: 'Student ID', render: (p) => p.student?.studentId ?? '—' },
    { key: 'student', header: 'Student', render: (p) => p.student?.fullName ?? '—' },
    ...(isCoordinator ? [{ key: 'advisor', header: 'Advisor', render: (p) => p.advisor?.fullName ?? '—' }] : []),
    { key: 'terms', header: 'Terms', render: (p) => p.terms.map((t) => t.season).join(', ') || '—' },
    { key: 'totalHours', header: 'Credit hours', render: (p) => `${p.totalHours} h` },
    { key: 'status', header: 'Status', render: (p) => statusBadge(p.status) },
    { key: 'decidedAt', header: 'Decided', render: (p) => formatDate(p.decidedAt) },
  ];

  return (
    <>
      {error && <div className="alert alert-error">{error}</div>}
      {success && <div className="alert alert-success">{success}</div>}

      <div className="card">
        <div className="card-header">
          <h2>{isCoordinator ? 'Submitted graduation plans' : 'My submitted plans'}</h2>
          <span className="badge badge-primary">{plans.length}</span>
        </div>

        <div className="toolbar">
          {/* Req 112 */}
          {isCoordinator && (
            <FormInput
              label="Search"
              name="search"
              className="grow"
              value={filters.search}
              onChange={handleChange}
              maxLength={100}
              placeholder="Student ID, advisor name or GUC email"
            />
          )}
          {/* Req 111 */}
          <FormInput
            label="Status"
            as="select"
            name="status"
            value={filters.status}
            onChange={handleChange}
            placeholder="All statuses"
            options={(options?.statuses ?? []).map((s) => ({ value: s, label: s }))}
          />
          {isCoordinator && (
            <>
              <FormInput
                label="Advisor"
                as="select"
                name="advisor"
                value={filters.advisor}
                onChange={handleChange}
                placeholder="All advisors"
                options={(options?.advisors ?? []).map((a) => ({ value: a._id, label: a.fullName }))}
              />
              <FormInput label="Submitted from" type="date" name="from" value={filters.from} onChange={handleChange} max={filters.to || undefined} />
              <FormInput label="Submitted to" type="date" name="to" value={filters.to} onChange={handleChange} min={filters.from || undefined} />
            </>
          )}
        </div>
        {hasFilters && (
          <Button variant="secondary" size="sm" onClick={() => setFilters(NO_FILTERS)}>
            Clear search and filters
          </Button>
        )}

        <Table
          columns={columns}
          rows={plans}
          loading={loading}
          emptyMessage={
            hasFilters
              ? 'No graduation plans match this search'
              : isCoordinator
                ? 'No graduation plans have been submitted yet'
                : 'You have not submitted any graduation plans yet'
          }
          onRowClick={(p) => {
            setSuccess('');
            setSelectedId(p._id);
          }}
        />
      </div>

      {selectedId && (
        <PlanDetails
          id={selectedId}
          canDecide={isCoordinator}
          onClose={() => setSelectedId(null)}
          onDecided={(result) => {
            setSuccess(result.message);
            setReloadKey((k) => k + 1);
            // a rejected plan is the advisor's private draft now, so the coordinator can no longer open it
            if (result.plan?.status === 'Draft') setSelectedId(null);
          }}
        />
      )}
    </>
  );
}
