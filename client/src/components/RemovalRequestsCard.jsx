// RemovalRequestsCard.jsx — ask to remove one of an advising student's mandatory courses
// Owner: Member 2 (back end), card by Member 1
//
//   <RemovalRequestsCard studentId={id} />
//
// Req 64: an Advisor picks a mandatory course of this term, a valid reason type and explains why.
//         The Coordinator decides (Req 69, MandatoryRemovalsPage). An approved course is no longer
//         mandatory and leaves the draft.
// Below the form: this student's requests this term with their status and the Coordinator's note.
// Coordinators see the list only, with a link to decide.

import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import Button from './Button';
import FormInput from './FormInput';
import { getErrorMessage } from '../services/api';
import { getMandatorySelection } from '../services/advisingApi';
import { createRemovalRequest, listStudentRemovalRequests } from '../services/removalApi';
import { REMOVAL_REASONS } from '../constants';

const EMPTY = { courseId: '', reasonType: '', reason: '' };
const STATUS_BADGE = { Pending: 'badge-warning', Approved: 'badge-success', Rejected: 'badge-danger' };
const formatDate = (value) => (value ? new Date(value).toLocaleDateString() : '—');

export default function RemovalRequestsCard({ studentId }) {
  const { user } = useAuth();
  const isAdvisor = user.role === 'advisor';
  const [mandatory, setMandatory] = useState(null); // null until loaded
  const [mandatoryError, setMandatoryError] = useState('');
  const [requests, setRequests] = useState(null);
  const [form, setForm] = useState(EMPTY);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const loadRequests = () =>
    listStudentRemovalRequests(studentId)
      .then((data) => setRequests(data.items))
      .catch((err) => setError(getErrorMessage(err)));

  useEffect(() => {
    loadRequests();
    // the course list comes from the same mandatory list as the draft (Req 61, 63)
    if (isAdvisor) {
      getMandatorySelection(studentId)
        .then((data) => setMandatory(data.items))
        .catch((err) => setMandatoryError(getErrorMessage(err))); // e.g. no draft yet: the list below still shows
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [studentId]);

  const pendingCourses = new Set((requests ?? []).filter((r) => r.status === 'Pending').map((r) => String(r.course?._id)));
  const handleChange = (e) => setForm((f) => ({ ...f, [e.target.name]: e.target.value }));

  const send = async (e) => {
    e.preventDefault();
    setSending(true);
    setError('');
    setSuccess('');
    try {
      const created = await createRemovalRequest(studentId, { ...form, reason: form.reason.trim() });
      setSuccess(`Request to remove ${created.course?.code} sent to the Coordinator.`);
      setForm(EMPTY);
      await loadRequests();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSending(false);
    }
  };

  const reasonHint = REMOVAL_REASONS.find((r) => r.value === form.reasonType)?.hint;
  const canSend = form.courseId && form.reasonType && form.reason.trim() && !sending;

  return (
    <div className="card">
      <div className="card-header">
        <h2>Mandatory-course removal</h2>
      </div>

      {error && <div className="alert alert-error">{error}</div>}
      {success && <div className="alert alert-success">{success}</div>}

      {/* Req 64 */}
      {isAdvisor && mandatoryError && <p className="muted">{mandatoryError}</p>}
      {isAdvisor && mandatory && (
        mandatory.length === 0 ? (
          <p className="muted">This student has no mandatory courses this term.</p>
        ) : (
          <form onSubmit={send}>
            <p className="muted small" style={{ marginTop: 0 }}>
              Ask the Coordinator to remove a failed or unattended course from this term’s mandatory courses.
            </p>
            <div className="grid-2">
              <FormInput
                label="Mandatory course"
                as="select"
                name="courseId"
                value={form.courseId}
                onChange={handleChange}
                placeholder="Choose a course"
                options={mandatory.map((m) => ({
                  value: String(m.courseId),
                  label: `${m.code} ${m.name}${pendingCourses.has(String(m.courseId)) ? ' (request pending)' : ''}`,
                }))}
              />
              <FormInput
                label="Reason"
                as="select"
                name="reasonType"
                value={form.reasonType}
                onChange={handleChange}
                placeholder="Choose a reason"
                options={REMOVAL_REASONS.map((r) => ({ value: r.value, label: r.value }))}
                hint={reasonHint}
              />
            </div>
            <FormInput
              label="Explanation"
              as="textarea"
              name="reason"
              value={form.reason}
              maxLength={1000}
              onChange={handleChange}
              hint="Required. The Coordinator reads this when deciding."
            />
            <Button type="submit" loading={sending} disabled={!canSend}>
              Send removal request
            </Button>
          </form>
        )
      )}

      <h3 style={{ margin: isAdvisor ? '1.5rem 0 0.5rem' : '0 0 0.5rem' }}>Requests this term</h3>
      {!requests ? (
        <span className="spinner" aria-label="Loading" />
      ) : requests.length === 0 ? (
        <p className="muted">No removal requests for this student this term.</p>
      ) : (
        <ul className="list">
          {requests.map((r) => (
            <li key={r._id} className="list-item">
              <span className={`badge ${STATUS_BADGE[r.status] ?? ''}`}>{r.status}</span>
              <div className="grow">
                <strong>{r.course?.code}</strong> {r.course?.name}
                <div className="muted small">
                  {r.reasonType} · sent {formatDate(r.submittedAt)} by {r.advisor?.fullName ?? '—'}
                </div>
                <div className="small">{r.reason}</div>
                {r.responseNote && (
                  <div className="small">
                    <span className="muted">Coordinator{r.decidedBy ? ` (${r.decidedBy.fullName})` : ''}:</span> {r.responseNote}
                  </div>
                )}
              </div>
              {user.role === 'coordinator' && (
                <Link to={`/mandatory-removals/${r._id}`} className="btn btn-secondary btn-sm">
                  {r.status === 'Pending' ? 'Decide' : 'Open'}
                </Link>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
