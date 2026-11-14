// RequestsPage.jsx — slot-change requests from advising students, for Advisors and Coordinators
// Owner: Member 4 (back end), page by Member 1
//
// Req 43: an Advisor sees the requests of their own advising students; a Coordinator sees all
// Req 44: search by student ID, student name or course code
// Req 45: filter by status, Advisor (Coordinator only), course and submission date
// Req 46: click a request to open its details

import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import Button from '../components/Button';
import FormInput from '../components/FormInput';
import Table from '../components/Table';
import { getErrorMessage } from '../services/api';
import { listSlotChangeRequests, getSlotChangeRequest } from '../services/requestApi';
import { capitalize } from '../constants';

const NO_FILTERS = { search: '', status: '', advisor: '', course: '', from: '', to: '' };

const formatDate = (value) => (value ? new Date(value).toLocaleDateString() : '—');
const formatDateTime = (value) => (value ? new Date(value).toLocaleString() : '—');

const STATUS_BADGE = { Pending: 'badge-warning', Approved: 'badge-success', Rejected: 'badge-danger', Withdrawn: '' };
const statusBadge = (status) => <span className={`badge ${STATUS_BADGE[status] ?? ''}`}>{status}</span>;

// "Tutorial · Group 3 · Sunday 10:00–11:30 · Room C7.02"
const slotText = (slot) =>
  slot
    ? `${capitalize(slot.type)} · Group ${slot.groupNumber} · ${slot.day} ${slot.startTime}–${slot.endTime}${slot.room ? ` · Room ${slot.room}` : ''}`
    : '—';

const sectionHeading = { margin: '1.25rem 0 0.5rem' };

// Req 46: one request in full
function RequestDetails({ id, onClose }) {
  const [request, setRequest] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    setRequest(null);
    setError('');
    getSlotChangeRequest(id)
      .then((data) => !cancelled && setRequest(data))
      .catch((err) => !cancelled && setError(getErrorMessage(err)));
    return () => {
      cancelled = true;
    };
  }, [id]);

  if (error) {
    return (
      <div className="card">
        <div className="alert alert-error">{error}</div>
        <Button variant="secondary" size="sm" onClick={onClose}>Close</Button>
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
          <Button variant="secondary" size="sm" onClick={onClose}>Close</Button>
        </div>
      </div>

      <dl className="details">
        <div><dt>Status</dt><dd>{statusBadge(request.status)}</dd></div>
        <div><dt>Submitted</dt><dd>{formatDateTime(request.submittedAt)}</dd></div>
        <div><dt>Term</dt><dd>{request.term?.name ?? '—'}</dd></div>
        <div><dt>Advisor</dt><dd>{request.advisor?.fullName ?? '—'}</dd></div>
      </dl>

      <h3 style={sectionHeading}>Student</h3>
      <dl className="details">
        <div><dt>Major</dt><dd>{student?.major ?? '—'}</dd></div>
        <div><dt>Semester</dt><dd>{student?.currentSemester ?? '—'}</dd></div>
        <div><dt>Email</dt><dd>{student?.email ?? '—'}</dd></div>
        <div><dt>Academic standing</dt><dd>{student?.academicStanding ?? '—'}</dd></div>
        <div><dt>Advising status</dt><dd>{student?.workflowStatus ?? '—'}</dd></div>
        <div><dt>Schedule status</dt><dd>{request.scheduleStatus ?? '—'}</dd></div>
      </dl>

      <h3 style={sectionHeading}>Requested change</h3>
      <dl className="details">
        <div>
          <dt>Course</dt>
          <dd>{request.course ? <><strong>{request.course.code}</strong> {request.course.name}</> : '—'}</dd>
        </div>
        <div><dt>Component</dt><dd>{capitalize(request.componentType ?? '') || '—'}</dd></div>
        <div><dt>Current slot</dt><dd>{slotText(request.currentSlot)}</dd></div>
        {request.approvedSlot && <div><dt>Approved slot</dt><dd>{slotText(request.approvedSlot)}</dd></div>}
      </dl>
      <p>
        <span className="muted">Student&apos;s note:</span> {request.preferenceNote || '—'}
      </p>

      {(request.respondedAt || request.responseNote) && (
        <>
          <h3 style={sectionHeading}>Response</h3>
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
  }, [filters]);

  const handleChange = (e) => setFilters((f) => ({ ...f, [e.target.name]: e.target.value }));
  const hasFilters = Object.values(filters).some(Boolean);

  const columns = [
    { key: 'submittedAt', header: 'Submitted', render: (r) => formatDate(r.submittedAt) },
    { key: 'studentId', header: 'Student ID', render: (r) => r.student?.studentId ?? '—' },
    { key: 'student', header: 'Student', render: (r) => r.student?.fullName ?? '—' },
    ...(isCoordinator ? [{ key: 'advisor', header: 'Advisor', render: (r) => r.advisor?.fullName ?? '—' }] : []),
    { key: 'course', header: 'Course', render: (r) => (r.course ? `${r.course.code} ${r.course.name}` : '—') },
    { key: 'componentType', header: 'Component', render: (r) => capitalize(r.componentType ?? '') },
    { key: 'currentSlot', header: 'Current slot', render: (r) => slotText(r.currentSlot) },
    { key: 'status', header: 'Status', render: (r) => statusBadge(r.status) },
  ];

  return (
    <>
      <div className="page-header">
        <div>
          <h1>Slot-change requests</h1>
          <p className="subtitle">
            {isCoordinator
              ? 'Requests from every advising student. Click a request to see it in full.'
              : 'Requests from your advising students. Click a request to see it in full.'}
          </p>
        </div>
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      <div className="card">
        {/* Req 44 */}
        <FormInput
          label="Search"
          name="search"
          value={filters.search}
          onChange={handleChange}
          maxLength={100}
          placeholder="Student ID, student name or course code"
          hint="Part of it is enough, e.g. 55-20 or CSEN 7"
        />
        {/* Req 45 */}
        <div className="grid-3">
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
            <FormInput
              label="Advisor"
              as="select"
              name="advisor"
              value={filters.advisor}
              onChange={handleChange}
              placeholder="All advisors"
              options={(options?.advisors ?? []).map((a) => ({ value: a._id, label: a.fullName }))}
            />
          )}
          <FormInput
            label="Course"
            as="select"
            name="course"
            value={filters.course}
            onChange={handleChange}
            placeholder="All courses"
            options={(options?.courses ?? []).map((c) => ({ value: c._id, label: `${c.code} ${c.name}` }))}
          />
          <FormInput
            label="Submitted from"
            type="date"
            name="from"
            value={filters.from}
            onChange={handleChange}
            max={filters.to || undefined}
          />
          <FormInput
            label="Submitted to"
            type="date"
            name="to"
            value={filters.to}
            onChange={handleChange}
            min={filters.from || undefined}
          />
        </div>
        <div className="row">
          <Button variant="secondary" size="sm" disabled={!hasFilters} onClick={() => setFilters(NO_FILTERS)}>
            Clear filters
          </Button>
          <span className="muted">
            {loading ? 'Loading…' : `${requests.length} request${requests.length === 1 ? '' : 's'}`}
          </span>
        </div>
      </div>

      {/* Req 46 */}
      {selectedId && <RequestDetails id={selectedId} onClose={() => setSelectedId(null)} />}

      <div className="card">
        <Table
          columns={columns}
          rows={requests}
          loading={loading}
          emptyMessage={hasFilters ? 'No requests match this search or these filters' : 'No slot-change requests yet'}
          onRowClick={(r) => setSelectedId(r._id)}
        />
      </div>
    </>
  );
}
