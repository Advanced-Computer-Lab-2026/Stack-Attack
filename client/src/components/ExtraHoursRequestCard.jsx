// ExtraHoursRequestCard.jsx — extra-hours requests for one advising student
// Owner: Member 3 — Extra hours & payments
//
//   <ExtraHoursRequestCard studentId={id} />      (id = the student's _id)
//
// Req 83: an Advisor chooses courses and the extra hours each one needs; the
//         server checks the rules and works out the itemized cost.
// Req 96: the requesting Advisor can withdraw a request while it is still Pending.
// Req 95: each request's status and decision history ("History" button).
// Coordinators see the same card read-only (they decide requests in Req 87).

import { Fragment, useCallback, useEffect, useState } from 'react';
import Button from './Button';
import ExtraHoursHistory from './ExtraHoursHistory';
import { useAuth } from '../context/AuthContext';
import { getErrorMessage } from '../services/api';
import {
  getExtraHoursOptions,
  listStudentExtraHours,
  createExtraHoursRequest,
  withdrawExtraHoursRequest,
} from '../services/extraHoursApi';
import { statusBadgeClass } from '../constants';

const egp = (amount) => `${Number(amount ?? 0).toLocaleString()} EGP`;
const formatDate = (value) => (value ? new Date(value).toLocaleDateString() : '—');


const tableWrap = { overflowX: 'auto' };
const hoursInput = { width: '5rem' };

export default function ExtraHoursRequestCard({ studentId }) {
  const { user } = useAuth();
  const isAdvisor = user?.role === 'advisor';

  const [options, setOptions] = useState(null);
  const [requests, setRequests] = useState([]);
  const [hours, setHours] = useState({}); // courseId -> hours typed by the advisor
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [withdrawingId, setWithdrawingId] = useState(null);
  const [historyId, setHistoryId] = useState(null); // the request whose history is open (Req 95)
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const load = useCallback(async () => {
    try {
      const [opts, list] = await Promise.all([getExtraHoursOptions(studentId), listStudentExtraHours(studentId)]);
      setOptions(opts);
      setRequests(list.requests);
      setError('');
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [studentId]);

  useEffect(() => {
    load();
  }, [load]);

  const limits = options?.eligibility;
  const chosen = (options?.courses ?? [])
    .map((c) => ({ ...c, hours: Number(hours[c.courseId]) || 0 }))
    .filter((c) => c.hours > 0);
  const totalHours = chosen.reduce((t, c) => t + c.hours, 0);
  const totalCost = chosen.reduce((t, c) => t + c.hours * c.pricePerHour, 0);
  const overLimit = limits && totalHours > limits.maxRequestable;

  const submit = async () => {
    setSaving(true);
    setError('');
    setSuccess('');
    try {
      await createExtraHoursRequest(
        studentId,
        chosen.map((c) => ({ courseId: c.courseId, hours: c.hours }))
      );
      setHours({});
      setSuccess('Extra-hours request sent to the Coordinator.');
      await load();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const withdraw = async (requestId) => {
    setWithdrawingId(requestId);
    setError('');
    setSuccess('');
    try {
      await withdrawExtraHoursRequest(requestId);
      setSuccess('Request withdrawn.');
      await load();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setWithdrawingId(null);
    }
  };

  return (
    <div className="card">
      <div className="card-header">
        <h2>Extra credit hours</h2>
        {options?.term && <span className="muted">{options.term.name}</span>}
      </div>

      {loading && <span className="spinner" aria-label="Loading" />}
      {error && <div className="alert alert-error">{error}</div>}
      {success && <div className="alert alert-success">{success}</div>}

      {limits && (
        <dl className="details">
          <div>
            <dt>Allowance</dt>
            <dd>
              {limits.allowed} hours <span className="muted">Standard {limits.standard}</span>
            </dd>
          </div>
          <div>
            <dt>Extra hours approved</dt>
            <dd>{limits.currentExtra} hours</dd>
          </div>
          <div>
            <dt>Maximum total</dt>
            <dd>
              {limits.probation ? (
                <>
                  {limits.allowed} hours
                  <span className="muted">On probation: no extra hours are allowed</span>
                </>
              ) : (
                <>
                  {limits.maxTotal} hours
                  <span className="muted">
                    {limits.graduatingWithinYear ? 'Graduating within one year' : 'Standard + 3 (not graduating within one year)'}
                  </span>
                </>
              )}
            </dd>
          </div>
          <div>
            <dt>Can still request</dt>
            <dd>
              <strong>{limits.maxRequestable} hours</strong>
            </dd>
          </div>
          <div className="full">
            <dt>Graduating within one year?</dt>
            <dd>
              {limits.graduatingWithinYear ? 'Yes' : 'No'}
              {limits.graduationBasis && <span className="muted">{limits.graduationBasis}</span>}
            </dd>
          </div>
        </dl>
      )}

      {/* Req 83: the request form, for Advisors only */}
      {isAdvisor && limits && (
        <>
          <h3 className="section-title">New request</h3>
          {!limits.canRequest ? (
            <div className="alert alert-info">{limits.blockedReason}</div>
          ) : options.courses.length === 0 ? (
            <p className="muted">No courses can be requested for this student this term.</p>
          ) : (
            <>
              <p className="muted" style={{ marginTop: 0 }}>
                Enter the extra hours each course needs (the part that does not fit in the allowance). Repeated
                courses cost {egp(options.prices.REPEATED)} per hour, new courses {egp(options.prices.NEW)}.
              </p>
              <div style={tableWrap}>
                <table className="table">
                  <thead>
                    <tr>
                      <th>Course</th>
                      <th>Credit hours</th>
                      <th>Type</th>
                      <th>Price / hour</th>
                      <th>Extra hours</th>
                      <th>Subtotal</th>
                    </tr>
                  </thead>
                  <tbody>
                    {options.courses.map((c) => {
                      const value = hours[c.courseId] ?? '';
                      return (
                        <tr key={String(c.courseId)}>
                          <td>
                            <strong>{c.code}</strong> {c.name}
                          </td>
                          <td>{c.creditHours}</td>
                          <td>{c.isRepeat ? 'Repeated' : 'New'}</td>
                          <td>{egp(c.pricePerHour)}</td>
                          <td>
                            <input
                              className="input"
                              style={hoursInput}
                              type="number"
                              min="0"
                              max={c.creditHours}
                              step="1"
                              value={value}
                              aria-label={`Extra hours for ${c.code}`}
                              onChange={(e) => setHours((h) => ({ ...h, [c.courseId]: e.target.value }))}
                            />
                          </td>
                          <td>{value ? egp(Number(value) * c.pricePerHour) : '—'}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <div className="row" style={{ justifyContent: 'space-between', marginTop: '1rem', flexWrap: 'wrap' }}>
                <span>
                  Total: <strong>{totalHours} hours</strong> — <strong>{egp(totalCost)}</strong>
                  {overLimit && (
                    <span className="error" style={{ marginLeft: '0.5rem', color: 'var(--color-danger)' }}>
                      Only {limits.maxRequestable} hours can be requested
                    </span>
                  )}
                </span>
                <Button loading={saving} disabled={totalHours === 0 || overLimit} onClick={submit}>
                  Send request
                </Button>
              </div>
            </>
          )}
        </>
      )}

      <h3 className="section-title">Requests this term</h3>
      {requests.length === 0 ? (
        <p className="muted">None yet.</p>
      ) : (
        <div style={tableWrap}>
          <table className="table">
            <thead>
              <tr>
                <th>Submitted</th>
                <th>Advisor</th>
                <th>Courses</th>
                <th>Hours</th>
                <th>Cost</th>
                <th>Decision</th>
                <th aria-label="Actions" />
              </tr>
            </thead>
            <tbody>
              {requests.map((r) => (
                <Fragment key={r._id}>
                <tr>
                  <td>{formatDate(r.createdAt)}</td>
                  <td>{r.advisor?.fullName ?? '—'}</td>
                  <td>{r.courses.map((c) => `${c.code} (${c.hours} h)`).join(', ')}</td>
                  <td>{r.requestedHours}</td>
                  <td>{egp(r.totalCost)}</td>
                  <td>
                    <span className={`badge ${statusBadgeClass(r.decision)}`}>{r.decision}</span>
                    {r.settlementStatus && <div className="muted">{r.settlementStatus}</div>}
                  </td>
                  <td>
                    <div className="row" style={{ flexWrap: 'nowrap' }}>
                      {/* Req 95 */}
                      <Button
                        variant="ghost"
                        size="sm"
                        aria-expanded={historyId === r._id}
                        onClick={() => setHistoryId(historyId === r._id ? null : r._id)}
                      >
                        History
                      </Button>
                      {/* Req 96: only the requesting Advisor, only while Pending */}
                      {isAdvisor && r.decision === 'Pending' && String(r.advisor?._id) === String(user.id) && (
                        <Button
                          variant="secondary"
                          loading={withdrawingId === r._id}
                          disabled={withdrawingId !== null}
                          onClick={() => withdraw(r._id)}
                        >
                          Withdraw
                        </Button>
                      )}
                    </div>
                  </td>
                </tr>
                {historyId === r._id && (
                  <tr>
                    <td colSpan={7}>
                      <ExtraHoursHistory history={r.history} />
                    </td>
                  </tr>
                )}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
