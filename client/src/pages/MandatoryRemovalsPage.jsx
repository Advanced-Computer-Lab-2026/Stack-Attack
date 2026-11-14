// MandatoryRemovalsPage.jsx — mandatory-course removal requests, for the Coordinator
// Owner: Member 2 (back end), page by Member 1
//
// Req 65: every request, newest first
// Req 66: search by student ID, course code, Advisor name or GUC email
// Req 67: filter by Advisor, status and submission date
// Req 68: click a request to see everything needed to decide (/mandatory-removals/:id, also the
//         link in the Coordinator's notification)
// Req 69: approve or reject with a response note. Approval removes the course from the student's
//         mandatory courses and from their unprocessed advising schedule; rejection keeps it mandatory.

import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import Button from '../components/Button';
import FormInput from '../components/FormInput';
import Table from '../components/Table';
import { getErrorMessage } from '../services/api';
import { listRemovalRequests, getRemovalRequest, decideRemovalRequest } from '../services/removalApi';

const NO_FILTERS = { search: '', status: '', advisor: '', from: '', to: '' };
const STATUS_BADGE = { Pending: 'badge-warning', Approved: 'badge-success', Rejected: 'badge-danger' };
const statusBadge = (status) => <span className={`badge ${STATUS_BADGE[status] ?? ''}`}>{status}</span>;
const formatDate = (value) => (value ? new Date(value).toLocaleDateString() : '—');
const formatDateTime = (value) => (value ? new Date(value).toLocaleString() : '—');
const sectionHeading = { margin: '1.25rem 0 0.5rem' };

const columns = [
  { key: 'submittedAt', header: 'Submitted', render: (r) => formatDate(r.submittedAt) },
  { key: 'studentId', header: 'Student ID', render: (r) => r.student?.studentId ?? '—' },
  { key: 'student', header: 'Student', render: (r) => r.student?.fullName ?? '—' },
  { key: 'course', header: 'Course', render: (r) => (r.course ? `${r.course.code} ${r.course.name}` : '—') },
  { key: 'reasonType', header: 'Reason' },
  { key: 'advisor', header: 'Advisor', render: (r) => r.advisor?.fullName ?? '—' },
  { key: 'status', header: 'Status', render: (r) => statusBadge(r.status) },
];

// Req 68 + 69: one request in full, with the decision form while it is pending
function RequestDetails({ id, onDecided, onClose }) {
  const [request, setRequest] = useState(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(null); // 'Approved' | 'Rejected'
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    setRequest(null);
    setNote('');
    setError('');
    getRemovalRequest(id)
      .then((data) => !cancelled && setRequest(data))
      .catch((err) => !cancelled && setError(getErrorMessage(err)));
    return () => {
      cancelled = true;
    };
  }, [id]);

  const decide = async (decision) => {
    setBusy(decision);
    setError('');
    try {
      const result = await decideRemovalRequest(id, decision, note.trim());
      setRequest(await getRemovalRequest(id));
      onDecided(result);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  if (!request) {
    return (
      <div className="card">
        {error ? (
          <>
            <div className="alert alert-error">{error}</div>
            <Button variant="secondary" size="sm" onClick={onClose}>Close</Button>
          </>
        ) : (
          <div className="loading-block"><span className="spinner" aria-label="Loading" /></div>
        )}
      </div>
    );
  }

  const { student, facts, schedule } = request;

  return (
    <div className="card" aria-live="polite">
      <div className="card-header">
        <h2>
          {student?.fullName ?? 'Student'} <span className="muted">({student?.studentId ?? '—'})</span>
        </h2>
        <div className="row">
          {student && (
            <Link to={`/advising/students/${student._id}`} className="btn btn-secondary btn-sm">Open student</Link>
          )}
          <Button variant="secondary" size="sm" onClick={onClose}>Close</Button>
        </div>
      </div>

      <dl className="details">
        <div><dt>Status</dt><dd>{statusBadge(request.status)}</dd></div>
        <div><dt>Submitted</dt><dd>{formatDateTime(request.submittedAt)}</dd></div>
        <div><dt>Term</dt><dd>{request.term?.name ?? '—'}</dd></div>
        <div><dt>Requested by</dt><dd>{request.advisor?.fullName ?? '—'}</dd></div>
      </dl>

      <h3 style={sectionHeading}>Course and reason</h3>
      <dl className="details">
        <div>
          <dt>Course</dt>
          <dd>{request.course ? <><strong>{request.course.code}</strong> {request.course.name} ({request.course.creditHours} h)</> : '—'}</dd>
        </div>
        <div><dt>Reason</dt><dd>{request.reasonType}</dd></div>
        <div>
          <dt>Rule check now</dt>
          <dd>
            <span className={`badge ${facts?.reasonCheck === 'Meets the rule' ? 'badge-success' : 'badge-warning'}`}>
              {facts?.reasonCheck ?? '—'}
            </span>
          </dd>
        </div>
      </dl>
      <p>
        <span className="muted">Advisor’s explanation:</span> {request.reason}
      </p>

      <h3 style={sectionHeading}>Student</h3>
      <dl className="details">
        <div><dt>Major</dt><dd>{student?.major ?? '—'}</dd></div>
        <div><dt>Semester</dt><dd>{student?.currentSemester ?? '—'}</dd></div>
        <div><dt>Completed hours</dt><dd>{student?.completedHours ?? '—'}</dd></div>
        <div><dt>Academic standing</dt><dd>{student?.academicStanding ?? '—'}</dd></div>
        <div><dt>Advising status</dt><dd>{student?.workflowStatus ?? '—'}</dd></div>
        <div>
          <dt>Failed courses</dt>
          <dd>{facts ? `${facts.failedCourseCount}${facts.failedCourses.length ? ` (${facts.failedCourses.map((c) => c.code).join(', ')})` : ''}` : '—'}</dd>
        </div>
      </dl>

      {facts?.courseAttempts?.length > 0 && (
        <>
          <h3 style={sectionHeading}>Attempts at this course</h3>
          <div style={{ overflowX: 'auto' }}>
            <table className="table">
              <thead>
                <tr><th>Academic year</th><th>Term</th><th>Grade</th><th>Result</th></tr>
              </thead>
              <tbody>
                {facts.courseAttempts.map((a, i) => (
                  <tr key={i}>
                    <td>{a.academicYear}</td><td>{a.term}</td><td>{a.grade ?? '—'}</td><td>{a.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="muted small">
            Makeups in {facts.makeups.academicYear ?? '—'}: first {facts.makeups.firstUsed ? 'used' : 'not used'}, second{' '}
            {facts.makeups.secondUsed ? 'used' : 'not used'}.
          </p>
        </>
      )}

      <h3 style={sectionHeading}>Advising schedule</h3>
      <p>
        {schedule
          ? `${schedule.status} · ${schedule.courseInSchedule ? `the course is in it with ${schedule.slotsAssigned} slot${schedule.slotsAssigned === 1 ? '' : 's'}` : 'the course is not in it'}`
          : 'No advising schedule this term.'}
      </p>

      {request.status !== 'Pending' && (
        <p>
          <span className="muted">
            {request.status} by {request.decidedBy?.fullName ?? '—'} on {formatDateTime(request.decidedAt)}:
          </span>{' '}
          {request.responseNote}
        </p>
      )}

      {/* Req 69 */}
      {request.status === 'Pending' && (
        <>
          <h3 style={sectionHeading}>Decision</h3>
          {error && <div className="alert alert-error">{error}</div>}
          <FormInput
            label="Response note"
            as="textarea"
            name="note"
            value={note}
            maxLength={1000}
            onChange={(e) => setNote(e.target.value)}
            hint="Required. The Advisor will see it."
          />
          <p className="muted small" style={{ marginTop: 0 }}>
            Approving removes the course from the student’s mandatory courses this term and from their unprocessed
            schedule, with its slots. Rejecting keeps it mandatory.
          </p>
          <div className="row">
            <Button loading={busy === 'Approved'} disabled={busy !== null || !note.trim()} onClick={() => decide('Approved')}>
              Approve
            </Button>
            <Button variant="danger" loading={busy === 'Rejected'} disabled={busy !== null || !note.trim()} onClick={() => decide('Rejected')}>
              Reject
            </Button>
          </div>
        </>
      )}
    </div>
  );
}

export default function MandatoryRemovalsPage() {
  const { id } = useParams(); // set when opened from a notification or a row click
  const navigate = useNavigate();
  const [filters, setFilters] = useState(NO_FILTERS);
  const [options, setOptions] = useState(null);
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [reloadKey, setReloadKey] = useState(0);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // Req 65-67: the list, at the start and whenever the search or a filter changes
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    const timer = setTimeout(() => {
      const params = Object.fromEntries(Object.entries(filters).filter(([, v]) => v.trim()));
      listRemovalRequests(params)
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

  const handleChange = (e) => setFilters((f) => ({ ...f, [e.target.name]: e.target.value }));
  const hasFilters = Object.values(filters).some(Boolean);

  const handleDecided = (result) => {
    const removed = result.schedule?.courseRemoved
      ? ` It was removed from the schedule with ${result.schedule.slotsRemoved} slot${result.schedule.slotsRemoved === 1 ? '' : 's'}.`
      : '';
    setSuccess(`Removal of ${result.course?.code} for ${result.student?.fullName} ${result.status.toLowerCase()}.${removed}`);
    setReloadKey((k) => k + 1);
  };

  return (
    <>
      <div className="page-header">
        <div>
          <h1>Mandatory-course removals</h1>
          <p className="subtitle">Requests from Advisors to remove a mandatory course. Click a request to decide.</p>
        </div>
      </div>

      {error && <div className="alert alert-error">{error}</div>}
      {success && <div className="alert alert-success">{success}</div>}

      <div className="card">
        {/* Req 66 */}
        <FormInput
          label="Search"
          name="search"
          value={filters.search}
          onChange={handleChange}
          maxLength={100}
          placeholder="Student ID, course code, Advisor name or GUC email"
          hint="Part of it is enough, e.g. 54-18 or CSEN 1"
        />
        {/* Req 67 */}
        <div className="grid-3">
          <FormInput
            label="Advisor"
            as="select"
            name="advisor"
            value={filters.advisor}
            onChange={handleChange}
            placeholder="All advisors"
            options={(options?.advisors ?? []).map((a) => ({ value: a._id, label: a.fullName }))}
          />
          <FormInput
            label="Status"
            as="select"
            name="status"
            value={filters.status}
            onChange={handleChange}
            placeholder="All statuses"
            options={(options?.statuses ?? []).map((s) => ({ value: s, label: s }))}
          />
          <div />
          <FormInput label="Submitted from" type="date" name="from" value={filters.from} onChange={handleChange} max={filters.to || undefined} />
          <FormInput label="Submitted to" type="date" name="to" value={filters.to} onChange={handleChange} min={filters.from || undefined} />
        </div>
        <div className="row">
          <Button variant="secondary" size="sm" disabled={!hasFilters} onClick={() => setFilters(NO_FILTERS)}>
            Clear filters
          </Button>
          <span className="muted">{loading ? 'Loading…' : `${requests.length} request${requests.length === 1 ? '' : 's'}`}</span>
        </div>
      </div>

      {/* Req 68, 69 */}
      {id && (
        <RequestDetails
          id={id}
          onDecided={handleDecided}
          onClose={() => {
            setSuccess('');
            navigate('/mandatory-removals');
          }}
        />
      )}

      <div className="card">
        <Table
          columns={columns}
          rows={requests}
          loading={loading}
          emptyMessage={hasFilters ? 'No requests match this search or these filters' : 'No removal requests yet'}
          onRowClick={(r) => {
            setSuccess('');
            navigate(`/mandatory-removals/${r._id}`);
          }}
        />
      </div>
    </>
  );
}
