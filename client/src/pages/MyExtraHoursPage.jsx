// MyExtraHoursPage.jsx — an advising student's extra-hours requests and how to settle them
// Owner: Member 3 — Extra hours & payments
//
// Req 88: a Coordinator-approved request with its courses, credit hours, price per hour,
//         subtotals and total cost
// Req 90: choose to pay now or add the amount to the next installment. The request stays
//         "Awaiting Payment Choice" until one option is confirmed.
// Req 91: pay now from the wallet (needs the whole amount) or through the sandbox gateway;
//         the hours are applied only after a successful payment
// Req 92: confirm the next-installment deferral: an outstanding charge, hours applied at once
// Req 93: retry a failed or cancelled gateway payment

import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Button from '../components/Button';
import { getErrorMessage } from '../services/api';
import {
  getMyExtraHours,
  payExtraHoursWithWallet,
  startExtraHoursCheckout,
  deferExtraHours,
} from '../services/extraHoursApi';

const egp = (amount) => `${Number(amount ?? 0).toLocaleString()} EGP`;
const formatDate = (value) => (value ? new Date(value).toLocaleDateString() : '—');

const DECISION_BADGE = { Pending: 'badge-warning', Approved: 'badge-success', Rejected: 'badge-danger' };
const SETTLEMENT_BADGE = {
  'Awaiting Payment Choice': 'badge-warning',
  Paid: 'badge-success',
  'Deferred to Next Installment': 'badge-primary',
  Failed: 'badge-danger',
  Cancelled: 'badge-danger',
  Refunded: '',
};

const sectionHeading = { margin: '1.25rem 0 0.5rem' };

// Req 90-93: the choice, then a confirmation of the chosen option
function SettleForm({ request, walletBalance, onDone }) {
  const navigate = useNavigate();
  const [choice, setChoice] = useState(''); // 'wallet' | 'gateway' | 'defer'
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const enoughInWallet = walletBalance >= request.totalCost;
  const retry = ['Failed', 'Cancelled'].includes(request.settlementStatus);

  const confirm = async () => {
    setBusy(true);
    setError('');
    try {
      if (choice === 'wallet') {
        await payExtraHoursWithWallet(request._id);
        onDone('Paid from your wallet. The extra hours and courses are now in your schedule.');
      } else if (choice === 'defer') {
        await deferExtraHours(request._id);
        onDone('Added to your next installment. The extra hours and courses are now in your schedule.');
      } else {
        const { payment } = await startExtraHoursCheckout(request._id);
        navigate(`/my-extra-hours/checkout/${payment._id}`);
      }
    } catch (err) {
      setError(getErrorMessage(err));
      setBusy(false);
    }
  };

  const options = [
    {
      value: 'wallet',
      label: 'Pay now from my wallet',
      hint: enoughInWallet
        ? `Your balance is ${egp(walletBalance)}.`
        : `Your balance is ${egp(walletBalance)}, which is not enough.`,
      disabled: !enoughInWallet,
    },
    { value: 'gateway', label: 'Pay now by card (payment gateway)', hint: 'Opens the sandbox checkout.' },
    {
      value: 'defer',
      label: 'Add to my next university installment',
      hint: 'Nothing is charged now; the amount is added to your next installment.',
    },
  ];

  return (
    <>
      <h3 style={sectionHeading}>{retry ? 'Try the payment again' : 'How do you want to settle it?'}</h3>
      {retry && (
        <div className="alert alert-info">
          The last gateway payment {request.settlementStatus === 'Failed' ? 'failed' : 'was cancelled'}. Nothing
          was charged. Choose an option to try again.
        </div>
      )}
      {error && <div className="alert alert-error">{error}</div>}
      <div role="radiogroup" aria-label="Settlement option" style={{ display: 'grid', gap: '0.5rem' }}>
        {options.map((o) => (
          <label key={o.value} className="checkbox" style={{ opacity: o.disabled ? 0.6 : 1 }}>
            <input
              type="radio"
              name={`settle-${request._id}`}
              value={o.value}
              checked={choice === o.value}
              disabled={o.disabled || busy}
              onChange={() => setChoice(o.value)}
            />
            <span>
              {o.label} <span className="muted">— {o.hint}</span>
            </span>
          </label>
        ))}
      </div>
      {choice && (
        <div className="row" style={{ marginTop: '1rem', flexWrap: 'wrap' }}>
          <Button loading={busy} onClick={confirm}>
            {choice === 'wallet' && `Confirm: pay ${egp(request.totalCost)} from my wallet`}
            {choice === 'gateway' && `Continue to checkout (${egp(request.totalCost)})`}
            {choice === 'defer' && `Confirm: add ${egp(request.totalCost)} to my next installment`}
          </Button>
          <Button variant="secondary" disabled={busy} onClick={() => setChoice('')}>
            Cancel
          </Button>
        </div>
      )}
    </>
  );
}

function RequestCard({ request, walletBalance, onDone }) {
  const navigate = useNavigate();
  return (
    <div className="card">
      <div className="card-header">
        <h2>
          {request.requestedHours} extra hours — {egp(request.totalCost)}
        </h2>
        <span>
          <span className={`badge ${DECISION_BADGE[request.decision] ?? ''}`}>{request.decision}</span>{' '}
          {request.settlementStatus && (
            <span className={`badge ${SETTLEMENT_BADGE[request.settlementStatus] ?? ''}`}>
              {request.settlementStatus}
            </span>
          )}
        </span>
      </div>
      <p className="muted" style={{ marginTop: 0 }}>
        {request.term} · requested by {request.advisor?.fullName ?? 'your Advisor'} on {formatDate(request.createdAt)}
        {request.responseNote && ` · Coordinator note: ${request.responseNote}`}
      </p>

      {/* Req 88: courses, hours, price per hour, subtotals and total */}
      <div style={{ overflowX: 'auto' }}>
        <table className="table">
          <thead>
            <tr>
              <th>Course</th>
              <th>Type</th>
              <th>Credit hours</th>
              <th>Price / hour</th>
              <th>Subtotal</th>
            </tr>
          </thead>
          <tbody>
            {request.courses.map((c) => (
              <tr key={String(c.courseId)}>
                <td>
                  <strong>{c.code}</strong> {c.name}
                </td>
                <td>{c.isRepeat ? 'Repeated' : 'New'}</td>
                <td>{c.hours}</td>
                <td>{egp(c.pricePerHour)}</td>
                <td>{egp(c.subtotal)}</td>
              </tr>
            ))}
            <tr>
              <td colSpan={2}>
                <strong>Total</strong>
              </td>
              <td>
                <strong>{request.requestedHours}</strong>
              </td>
              <td />
              <td>
                <strong>{egp(request.totalCost)}</strong>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      {request.openCheckout && (
        <div className="alert alert-info" style={{ marginTop: '1rem' }}>
          A checkout is still open for this request.{' '}
          <Button size="sm" onClick={() => navigate(`/my-extra-hours/checkout/${request.openCheckout}`)}>
            Return to checkout
          </Button>
        </div>
      )}

      {request.canSettle && <SettleForm request={request} walletBalance={walletBalance} onDone={onDone} />}

      {request.settlementStatus === 'Paid' && (
        <p>The extra hours and courses have been added to your schedule.</p>
      )}
      {request.settlementStatus === 'Deferred to Next Installment' && (
        <p>
          {egp(request.totalCost)} will be added to{' '}
          <strong>{request.payments.find((p) => p.status === 'Outstanding')?.installment ?? 'your next installment'}</strong>.
          The extra hours and courses are already in your schedule.
        </p>
      )}
    </div>
  );
}

export default function MyExtraHoursPage() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const load = useCallback(async () => {
    try {
      setData(await getMyExtraHours());
      setError('');
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleDone = (message) => {
    setSuccess(message);
    load();
  };

  const approved = data?.items.filter((r) => r.decision === 'Approved') ?? [];
  const others = data?.items.filter((r) => r.decision !== 'Approved') ?? [];

  return (
    <>
      <div className="page-header">
        <div>
          <h1>Extra hours</h1>
          <p className="subtitle">Extra credit hours your Advisor requested for you</p>
        </div>
        {data && (
          <div className="actions">
            <span className="muted">Wallet balance: {egp(data.walletBalance)}</span>
          </div>
        )}
      </div>

      {loading && <span className="spinner" aria-label="Loading" />}
      {error && <div className="alert alert-error">{error}</div>}
      {success && <div className="alert alert-success">{success}</div>}

      {data && approved.length === 0 && others.length === 0 && (
        <div className="card">
          <p className="muted">You have no extra-hours requests.</p>
        </div>
      )}

      {approved.map((r) => (
        <RequestCard key={r._id} request={r} walletBalance={data.walletBalance} onDone={handleDone} />
      ))}

      {others.length > 0 && (
        <div className="card">
          <h2>Other requests</h2>
          <div style={{ overflowX: 'auto' }}>
            <table className="table">
              <thead>
                <tr>
                  <th>Submitted</th>
                  <th>Courses</th>
                  <th>Hours</th>
                  <th>Cost</th>
                  <th>Decision</th>
                  <th>Note</th>
                </tr>
              </thead>
              <tbody>
                {others.map((r) => (
                  <tr key={r._id}>
                    <td>{formatDate(r.createdAt)}</td>
                    <td>{r.courses.map((c) => c.code).join(', ')}</td>
                    <td>{r.requestedHours}</td>
                    <td>{egp(r.totalCost)}</td>
                    <td>
                      <span className={`badge ${DECISION_BADGE[r.decision] ?? ''}`}>
                        {r.decision === 'Pending' ? 'Waiting for the Coordinator' : r.decision}
                      </span>
                    </td>
                    <td>{r.responseNote || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </>
  );
}
