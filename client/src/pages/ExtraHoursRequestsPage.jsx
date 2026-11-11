// ExtraHoursRequestsPage.jsx — every extra-hours request, for the Coordinator
// Owner: Member 3 — Extra hours & payments
//
// Req 84: all requests with the student, requesting Advisor, courses and hours,
//         eligibility checks, itemized cost, decision, settlement status and submission date
// Req 85: search by student ID
// Req 86: filter by requesting Advisor, decision, settlement option and settlement status
// Req 95: the status and decision history of the selected request
// Req 87: approve or reject a pending request with a response note. Approval only makes the
//         request ready for the student to settle; it does not add the hours yet.

import { useCallback, useEffect, useState } from 'react';
import Button from '../components/Button';
import FormInput from '../components/FormInput';
import ExtraHoursHistory from '../components/ExtraHoursHistory';
import Table from '../components/Table';
import { getErrorMessage } from '../services/api';
import {
  listExtraHoursRequests,
  getExtraHoursFilters,
  decideExtraHoursRequest,
} from '../services/extraHoursApi';

const NO_FILTERS = { search: '', advisor: '', decision: '', settlementOption: '', settlementStatus: '' };

const egp = (amount) => `${Number(amount ?? 0).toLocaleString()} EGP`;
const formatDate = (value) => (value ? new Date(value).toLocaleDateString() : '—');
const formatDateTime = (value) => (value ? new Date(value).toLocaleString() : '—');
const asOptions = (values) => values.map((v) => ({ value: v, label: v }));
const yesNo = (value) => (value ? 'Yes' : 'No');

const DECISION_BADGE = { Pending: 'badge-warning', Approved: 'badge-success', Rejected: 'badge-danger', Withdrawn: '' };

const columns = [
  { key: 'createdAt', header: 'Submitted', render: (r) => formatDate(r.createdAt) },
  { key: 'studentId', header: 'Student ID', render: (r) => r.student?.studentId ?? '—' },
  { key: 'student', header: 'Student', render: (r) => r.student?.fullName ?? '—' },
  { key: 'advisor', header: 'Advisor', render: (r) => r.advisor?.fullName ?? '—' },
  { key: 'courses', header: 'Courses', render: (r) => r.courses.map((c) => `${c.code} (${c.hours} h)`).join(', ') },
  { key: 'requestedHours', header: 'Hours' },
  { key: 'totalCost', header: 'Cost', render: (r) => egp(r.totalCost) },
  {
    key: 'decision',
    header: 'Decision',
    render: (r) => <span className={`badge ${DECISION_BADGE[r.decision] ?? ''}`}>{r.decision}</span>,
  },
  { key: 'settlementOption', header: 'Settlement option', render: (r) => r.settlementOption ?? '—' },
  { key: 'settlementStatus', header: 'Settlement status', render: (r) => r.settlementStatus ?? '—' },
];

const sectionHeading = { margin: '1.25rem 0 0.5rem' };

// One request in full, with the decision form while it is pending (Req 84, 87)
function RequestDetails({ request, onDecided, onClose }) {
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(null); // 'Approved' | 'Rejected' | null
  const [error, setError] = useState('');

  useEffect(() => {
    setNote('');
    setError('');
  }, [request._id]);

  const decide = async (decision) => {
    setBusy(decision);
    setError('');
    try {
      onDecided(await decideExtraHoursRequest(request._id, decision, note));
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  const e = request.eligibility ?? {};

  return (
    <div className="card">
      <div className="card-header">
        <h2>
          {request.student?.fullName} <span className="muted">({request.student?.studentId})</span>
        </h2>
        <Button variant="secondary" size="sm" onClick={onClose}>
          Close
        </Button>
      </div>

      <dl className="details">
        <div><dt>Term</dt><dd>{request.term ?? '—'}</dd></div>
        <div><dt>Requesting advisor</dt><dd>{request.advisor?.fullName ?? '—'}</dd></div>
        <div><dt>Submitted</dt><dd>{formatDateTime(request.createdAt)}</dd></div>
        <div>
          <dt>Decision</dt>
          <dd><span className={`badge ${DECISION_BADGE[request.decision] ?? ''}`}>{request.decision}</span></dd>
        </div>
        <div><dt>Settlement option</dt><dd>{request.settlementOption ?? '—'}</dd></div>
        <div><dt>Settlement status</dt><dd>{request.settlementStatus ?? '—'}</dd></div>
      </dl>

      <h3 style={sectionHeading}>Eligibility checks (at submission)</h3>
      <dl className="details">
        <div><dt>Allowed hours</dt><dd>{e.allowedHours ?? '—'}</dd></div>
        <div><dt>Hours before this request</dt><dd>{e.currentHours ?? '—'}</dd></div>
        <div><dt>On probation</dt><dd>{yesNo(e.isProbation)}</dd></div>
        <div>
          <dt>Graduating within one year</dt>
          <dd>
            {yesNo(e.graduatingWithinYear)}
            {e.graduationBasis && <div className="muted">{e.graduationBasis}</div>}
          </dd>
        </div>
      </dl>

      <h3 style={sectionHeading}>Itemized cost</h3>
      <div style={{ overflowX: 'auto' }}>
        <table className="table">
          <thead>
            <tr>
              <th>Course</th>
              <th>Type</th>
              <th>Extra hours</th>
              <th>Price / hour</th>
              <th>Subtotal</th>
            </tr>
          </thead>
          <tbody>
            {request.courses.map((c) => (
              <tr key={String(c.courseId)}>
                <td><strong>{c.code}</strong> {c.name}</td>
                <td>{c.isRepeat ? 'Repeated' : 'New'}</td>
                <td>{c.hours}</td>
                <td>{egp(c.pricePerHour)}</td>
                <td>{egp(c.subtotal)}</td>
              </tr>
            ))}
            <tr>
              <td colSpan={2}><strong>Total</strong></td>
              <td><strong>{request.requestedHours}</strong></td>
              <td />
              <td><strong>{egp(request.totalCost)}</strong></td>
            </tr>
          </tbody>
        </table>
      </div>

      {/* Req 95 */}
      <h3 style={sectionHeading}>Status and decision history</h3>
      <ExtraHoursHistory history={request.history} />

      {request.decision !== 'Pending' && request.responseNote && (
        <p>
          <span className="muted">Response note{request.decidedBy ? ` from ${request.decidedBy}` : ''}:</span>{' '}
          {request.responseNote}
        </p>
      )}

      {/* Req 87: approve or reject, only while pending */}
      {request.decision === 'Pending' && (
        <>
          <h3 style={sectionHeading}>Decision</h3>
          {error && <div className="alert alert-error">{error}</div>}
          <FormInput
            label="Response note"
            as="textarea"
            name="note"
            value={note}
            maxLength={1000}
            onChange={(ev) => setNote(ev.target.value)}
            hint="Required to approve or reject. The Advisor and the student will see it."
          />
          <p className="muted" style={{ marginTop: 0 }}>
            Approving checks the rules and cost again, then lets the student pay now or defer to the next
            installment. The hours are only added once the student settles.
          </p>
          <div className="row">
            <Button loading={busy === 'Approved'} disabled={busy !== null || !note.trim()} onClick={() => decide('Approved')}>
              Approve
            </Button>
            <Button
              variant="danger"
              loading={busy === 'Rejected'}
              disabled={busy !== null || !note.trim()}
              onClick={() => decide('Rejected')}
            >
              Reject
            </Button>
          </div>
        </>
      )}
    </div>
  );
}

export default function ExtraHoursRequestsPage() {
  const [filters, setFilters] = useState(NO_FILTERS);
  const [options, setOptions] = useState(null);
  const [requests, setRequests] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // The drop-down choices
  const loadFilters = useCallback(() => {
    getExtraHoursFilters()
      .then(setOptions)
      .catch((err) => setError(getErrorMessage(err)));
  }, []);
  useEffect(loadFilters, [loadFilters]);

  // The list: at the start and whenever the search or a filter changes
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    // wait a moment after the last key press before asking the server
    const timer = setTimeout(() => {
      const params = Object.fromEntries(Object.entries(filters).filter(([, v]) => v));
      listExtraHoursRequests(params)
        .then((data) => {
          if (cancelled) return;
          setRequests(data.items);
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
  const selected = requests.find((r) => r._id === selectedId) ?? null;

  const handleDecided = (updated) => {
    setRequests((list) => list.map((r) => (r._id === updated._id ? updated : r)));
    setSuccess(`Request for ${updated.student?.fullName} ${updated.decision.toLowerCase()}.`);
  };

  return (
    <>
      <div className="page-header">
        <div>
          <h1>Extra-hours requests</h1>
          <p className="subtitle">Requests from Advisors for extra credit hours. Click a request to see it in full.</p>
        </div>
      </div>

      {error && <div className="alert alert-error">{error}</div>}
      {success && <div className="alert alert-success">{success}</div>}

      <div className="card">
        <FormInput
          label="Search"
          name="search"
          value={filters.search}
          onChange={handleChange}
          placeholder="Student ID, e.g. 55-20417"
          hint="Part of the ID is enough"
        />
        <div className="grid-3">
          <FormInput
            label="Requesting advisor"
            as="select"
            name="advisor"
            value={filters.advisor}
            onChange={handleChange}
            placeholder="All advisors"
            options={(options?.advisors ?? []).map((a) => ({ value: a._id, label: a.fullName }))}
          />
          <FormInput
            label="Coordinator decision"
            as="select"
            name="decision"
            value={filters.decision}
            onChange={handleChange}
            placeholder="All decisions"
            options={asOptions(options?.decisions ?? [])}
          />
          <FormInput
            label="Settlement option"
            as="select"
            name="settlementOption"
            value={filters.settlementOption}
            onChange={handleChange}
            placeholder="All options"
            options={asOptions(options?.settlementOptions ?? [])}
          />
          <FormInput
            label="Settlement status"
            as="select"
            name="settlementStatus"
            value={filters.settlementStatus}
            onChange={handleChange}
            placeholder="All statuses"
            options={asOptions(options?.settlementStatuses ?? [])}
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

      {selected && (
        <RequestDetails request={selected} onDecided={handleDecided} onClose={() => setSelectedId(null)} />
      )}

      <div className="card">
        <Table
          columns={columns}
          rows={requests}
          loading={loading}
          emptyMessage={hasFilters ? 'No requests match these filters' : 'No extra-hours requests yet'}
          onRowClick={(r) => {
            setSuccess('');
            setSelectedId(r._id);
          }}
        />
      </div>
    </>
  );
}
