// RequestsPage.jsx — slot-change requests from advising students, for Advisors and Coordinators
// Owner: Member 4 (back end), page by Member 1
//
// Req 43: an Advisor sees the requests of their own advising students; a Coordinator sees all
// Req 44: search by student ID, student name or course code
// Req 45: filter by status, Advisor (Coordinator only), course and submission date
// Req 46: click a request to open its details
// Req 47: compare the student's current group with every other group (seats, clashes)
// Req 48: approve with the exact replacement group (all its sessions move together) or reject

import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import Button from '../components/Button';
import IconButton from '../components/IconButton';
import FormInput from '../components/FormInput';
import Table from '../components/Table';
import FilterBar from '../components/FilterBar';
import { getErrorMessage } from '../services/api';
import {
  listSlotChangeRequests,
  getSlotChangeRequest,
  getSlotChangeAlternatives,
  decideSlotChangeRequest,
} from '../services/requestApi';
import { capitalize, statusBadgeClass } from '../constants';

const NO_FILTERS = { search: '', status: '', advisor: '', course: '', from: '', to: '' };

const formatDate = (value) => (value ? new Date(value).toLocaleDateString() : '—');
const formatDateTime = (value) => (value ? new Date(value).toLocaleString() : '—');

const statusBadge = (status) => <span className={`badge ${statusBadgeClass(status)}`}>{status}</span>;

// "Tutorial · Group 3 · Sunday 10:00–11:30 · Room C7.02"
const slotText = (slot) =>
  slot
    ? `${capitalize(slot.type)} · Group ${slot.groupNumber} · ${slot.day} ${slot.startTime}–${slot.endTime}${slot.room ? ` · Room ${slot.room}` : ''}`
    : '—';


// "Group 2 · Saturday 15:45–17:15 (H1), Sunday 15:45–17:15 (H1)" — every session of a group
const groupText = (sessions, fallback) =>
  sessions?.length
    ? `${capitalize(sessions[0].type)} · Group ${sessions[0].groupNumber} · ${sessions
        .map((s) => `${s.day} ${s.startTime}–${s.endTime}${s.room ? ` (${s.room})` : ''}`)
        .join(', ')}`
    : slotText(fallback);

// Req 47 + 48: the groups to choose from, and the decision, while the request is pending
function DecisionPanel({ request, onDecided }) {
  const [data, setData] = useState(null);
  const [chosen, setChosen] = useState(null); // the group's _id (any session id of it)
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(null); // 'Approved' | 'Rejected'
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    getSlotChangeAlternatives(request._id)
      .then((d) => {
        if (cancelled) return;
        setData(d);
        setChosen(d.alternatives.find((a) => a.available)?._id ?? null);
      })
      .catch((err) => !cancelled && setError(getErrorMessage(err)));
    return () => {
      cancelled = true;
    };
  }, [request._id]);

  const decide = async (decision) => {
    setBusy(decision);
    setError('');
    try {
      const body = { decision, responseNote: note.trim() };
      if (decision === 'Approved') body.approvedSlotId = chosen;
      onDecided(await decideSlotChangeRequest(request._id, body));
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  if (!data) {
    return error ? <div className="alert alert-error">{error}</div> : <span className="spinner" aria-label="Loading" />;
  }

  const picked = data.alternatives.find((a) => a._id === chosen);
  const ready = data.scheduleStatus === 'Ready for Student Review';

  return (
    <>
      {/* Req 47 */}
      <h3 className="section-title">Compare groups</h3>
      <p className="muted small" style={{ marginTop: 0 }}>
        Current: {groupText(data.currentGroup?.sessions)} · {data.summary.available} of {data.summary.total} other group
        {data.summary.total === 1 ? '' : 's'} available
      </p>
      {data.alternatives.length === 0 ? (
        <p className="muted">This course has no other {request.componentType} group.</p>
      ) : (
        <ul className="list">
          {data.alternatives.map((a) => (
            <li key={a._id} className="list-item">
              <label className="checkbox grow" style={{ alignItems: 'flex-start' }}>
                <input
                  type="radio"
                  name="group"
                  checked={chosen === a._id}
                  disabled={!a.available || !ready}
                  onChange={() => setChosen(a._id)}
                />
                <span>
                  <strong>Group {a.groupNumber}</strong>
                  {a.sessions.map((s) => (
                    <span key={s._id} className="small" style={{ display: 'block' }}>
                      {s.day} {s.startTime}–{s.endTime}
                      {s.room ? ` · ${s.room}` : ''} · {s.remainingSeats} seat{s.remainingSeats === 1 ? '' : 's'} left
                    </span>
                  ))}
                  {a.clashes.map((c, i) => (
                    <span key={i} className="small" style={{ display: 'block', color: 'var(--danger, #d64545)' }}>
                      Clashes with {c.course} {c.type} {c.day} {c.startTime}–{c.endTime}
                    </span>
                  ))}
                </span>
              </label>
              {a.available ? (
                <span className="badge badge-success">Available</span>
              ) : a.full ? (
                <span className="badge badge-danger">Full</span>
              ) : (
                <span className="badge badge-warning">Clash</span>
              )}
            </li>
          ))}
        </ul>
      )}

      {/* Req 48 */}
      <h3 className="section-title">Decision</h3>
      {!ready && <div className="alert alert-info">The schedule is “{data.scheduleStatus}”, so this request can no longer be decided.</div>}
      {error && <div className="alert alert-error">{error}</div>}
      <FormInput
        label="Response note (optional)"
        as="textarea"
        name="note"
        value={note}
        maxLength={1000}
        onChange={(e) => setNote(e.target.value)}
        hint="The student sees it with the decision."
      />
      <div className="row">
        <Button variant="secondary" loading={busy === 'Approved'} disabled={busy !== null || !ready || !picked} onClick={() => decide('Approved')}>
          {picked ? `Approve: move to group ${picked.groupNumber}` : 'Approve'}
        </Button>
        <Button variant="danger" loading={busy === 'Rejected'} disabled={busy !== null || !ready} onClick={() => decide('Rejected')}>
          Reject
        </Button>
      </div>
      {!picked && data.alternatives.length > 0 && ready && (
        <p className="muted small">No group is free of clashes with a seat left, so this request can only be rejected.</p>
      )}
    </>
  );
}

// Req 46: one request in full
function RequestDetails({ id, onClose, onDecided }) {
  const [request, setRequest] = useState(null);
  const [error, setError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setError('');
    getSlotChangeRequest(id)
      .then((data) => !cancelled && setRequest(data))
      .catch((err) => !cancelled && setError(getErrorMessage(err)));
    return () => {
      cancelled = true;
    };
  }, [id, reloadKey]);

  // a different request was clicked: show the spinner, not the old one
  useEffect(() => setRequest(null), [id]);

  const handleDecided = (result) => {
    onDecided(result);
    setReloadKey((k) => k + 1);
  };

  if (error) {
    return (
      <div className="card">
        <IconButton icon="close" label="Close" className="card-close" onClick={onClose} />
        <div className="alert alert-error">{error}</div>
      </div>
    );
  }
  if (!request) {
    return (
      <div className="card loading-block">
        <span className="spinner" aria-label="Loading" />
      </div>
    );
  }

  const { student } = request;

  return (
    <div className="card" aria-live="polite">
      <div className="card-header">
        <h2>
          {student?.fullName ?? 'Student'} <span className="muted">({student?.studentId ?? '—'})</span>
        </h2>
        <div className="row">
          {student && (
            <Link to={`/advising/students/${student._id}`} className="btn btn-secondary btn-sm">
              Open student
            </Link>
          )}
          <IconButton icon="close" label="Close" onClick={onClose} />
        </div>
      </div>

      <dl className="details">
        <div><dt>Status</dt><dd>{statusBadge(request.status)}</dd></div>
        <div><dt>Submitted</dt><dd>{formatDateTime(request.submittedAt)}</dd></div>
        <div><dt>Term</dt><dd>{request.term?.name ?? '—'}</dd></div>
        <div><dt>Advisor</dt><dd>{request.advisor?.fullName ?? '—'}</dd></div>
      </dl>

      <h3 className="section-title">Student</h3>
      <dl className="details">
        <div><dt>Major</dt><dd>{student?.major ?? '—'}</dd></div>
        <div><dt>Semester</dt><dd>{student?.currentSemester ?? '—'}</dd></div>
        <div><dt>Email</dt><dd>{student?.email ?? '—'}</dd></div>
        <div><dt>Academic standing</dt><dd>{student?.academicStanding ?? '—'}</dd></div>
        <div><dt>Advising status</dt><dd>{student?.workflowStatus ?? '—'}</dd></div>
        <div><dt>Schedule status</dt><dd>{request.scheduleStatus ?? '—'}</dd></div>
      </dl>

      <h3 className="section-title">Requested change</h3>
      <dl className="details">
        <div>
          <dt>Course</dt>
          <dd>{request.course ? <><strong>{request.course.code}</strong> {request.course.name}</> : '—'}</dd>
        </div>
        <div><dt>Component</dt><dd>{capitalize(request.componentType ?? '') || '—'}</dd></div>
        <div><dt>{request.status === 'Approved' ? 'Moved from' : 'Current group'}</dt><dd>{groupText(request.currentGroupSessions, request.currentSlot)}</dd></div>
        {request.approvedSlot && <div><dt>Moved to</dt><dd>{groupText(request.approvedGroupSessions, request.approvedSlot)}</dd></div>}
      </dl>
      <p>
        <span className="muted">Student&apos;s note:</span> {request.preferenceNote || '—'}
      </p>

      {(request.respondedAt || request.responseNote) && (
        <>
          <h3 className="section-title">Response</h3>
          <dl className="details">
            <div><dt>Responded by</dt><dd>{request.respondedBy?.fullName ?? '—'}</dd></div>
            <div><dt>Responded</dt><dd>{formatDateTime(request.respondedAt)}</dd></div>
          </dl>
          {request.responseNote && (
            <p>
              <span className="muted">Response note:</span> {request.responseNote}
            </p>
          )}
        </>
      )}
      {request.withdrawnAt && <p className="muted">Withdrawn by the student on {formatDateTime(request.withdrawnAt)}.</p>}

      {request.status === 'Pending' && <DecisionPanel key={request._id} request={request} onDecided={handleDecided} />}
    </div>
  );
}

export default function RequestsPage() {
  const { user } = useAuth();
  const isCoordinator = user.role === 'coordinator';
  const [filters, setFilters] = useState(NO_FILTERS);
  const [options, setOptions] = useState(null);
  const [requests, setRequests] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [reloadKey, setReloadKey] = useState(0);

  // Req 43-45: the list, at the start and whenever the search or a filter changes
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    // wait a moment after the last key press before asking the server
    const timer = setTimeout(() => {
      const params = Object.fromEntries(Object.entries(filters).filter(([, v]) => v.trim()));
      listSlotChangeRequests(params)
        .then((data) => {
          if (cancelled) return;
          setRequests(data.items);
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

  const setFilter = (key, value) => setFilters((f) => ({ ...f, [key]: value }));
  const hasFilters = Object.values(filters).some(Boolean);

  const columns = [
    { key: 'submittedAt', header: 'Submitted', nowrap: true, render: (r) => formatDate(r.submittedAt) },
    { key: 'studentId', header: 'Student ID', nowrap: true, render: (r) => r.student?.studentId ?? '—' },
    { key: 'student', header: 'Student', render: (r) => r.student?.fullName ?? '—' },
    ...(isCoordinator ? [{ key: 'advisor', header: 'Advisor', render: (r) => r.advisor?.fullName ?? '—' }] : []),
    { key: 'course', header: 'Course', render: (r) => (r.course ? `${r.course.code} ${r.course.name}` : '—') },
    { key: 'componentType', header: 'Component', render: (r) => capitalize(r.componentType ?? '') },
    { key: 'currentSlot', header: 'Current group', render: (r) => groupText(r.currentGroupSessions, r.currentSlot) },
    { key: 'status', header: 'Status', render: (r) => statusBadge(r.status) },
  ];

  return (
    <>
      <div className="page-header">
        <div>
          <h1>Slot-change requests</h1>
          <p className="subtitle">
            {isCoordinator
              ? 'Requests from every advising student. Click a request to see it in full and decide.'
              : 'Requests from your advising students. Click a request to see it in full and decide.'}
          </p>
        </div>
      </div>

      {error && <div className="alert alert-error">{error}</div>}
      {success && <div className="alert alert-success">{success}</div>}

      {/* Req 44 (search), Req 45 (filters) */}
      <div className="card">
        <FilterBar
          search={{ value: filters.search, onChange: (v) => setFilter('search', v), placeholder: 'Student ID, student name or course code' }}
          filters={[
            { key: 'status', label: 'Status', options: (options?.statuses ?? []).map((s) => ({ value: s, label: s })) },
            ...(isCoordinator
              ? [{ key: 'advisor', label: 'Advisor', options: (options?.advisors ?? []).map((a) => ({ value: a._id, label: a.fullName })) }]
              : []),
            { key: 'course', label: 'Course', options: (options?.courses ?? []).map((c) => ({ value: c._id, label: `${c.code} ${c.name}` })) },
            { key: 'from', label: 'Submitted from', type: 'date', max: filters.to || undefined },
            { key: 'to', label: 'Submitted to', type: 'date', min: filters.from || undefined },
          ]}
          values={filters}
          onChange={setFilter}
          onClear={() => setFilters((f) => ({ ...NO_FILTERS, search: f.search }))}
          count={requests.length}
          noun="request"
          loading={loading}
        />
      </div>

      {/* Req 46 */}
      {selectedId && (
        <RequestDetails
          id={selectedId}
          onClose={() => setSelectedId(null)}
          onDecided={(r) => {
            setSuccess(
              r.status === 'Approved'
                ? `Approved: ${r.student?.fullName}'s ${r.course?.code} ${r.componentType} moved to group ${r.approvedSlot?.groupNumber}.`
                : `Rejected ${r.student?.fullName}'s ${r.course?.code} ${r.componentType} request.`
            );
            setReloadKey((k) => k + 1);
          }}
        />
      )}

      <div className="card">
        <Table
          columns={columns}
          rows={requests}
          loading={loading}
          emptyMessage={hasFilters ? 'No requests match this search or these filters' : 'No slot-change requests yet'}
          onRowClick={(r) => {
            setSuccess('');
            setSelectedId(r._id);
          }}
        />
      </div>
    </>
  );
}
