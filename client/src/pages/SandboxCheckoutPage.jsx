// SandboxCheckoutPage.jsx — the sandbox payment gateway's checkout page
// Owner: Member 3 — Extra hours & payments
//
// Req 91, 93: the student pays an approved extra-hours amount "by card". This is a
// SANDBOX: no real money moves, and the tester picks the outcome (success, failure or
// cancel) so every path can be tried.
//
// SECURITY (Req 91): the card fields below are never sent to our server or stored
// anywhere. Only the outcome is sent; the server keeps the gateway's transaction reference.

import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import Button from '../components/Button';
import FormInput from '../components/FormInput';
import { getErrorMessage } from '../services/api';
import { getMyPayment, finishCheckout } from '../services/extraHoursApi';

const egp = (amount) => `${Number(amount ?? 0).toLocaleString()} EGP`;

const OUTCOME_MESSAGE = {
  Paid: 'Payment successful. The extra hours and courses are now in your schedule.',
  Failed: 'The payment failed. Nothing was charged; you can try again from the Extra hours page.',
  Cancelled: 'The payment was cancelled. Nothing was charged; you can try again from the Extra hours page.',
};

export default function SandboxCheckoutPage() {
  const { paymentId } = useParams();
  const navigate = useNavigate();
  const [payment, setPayment] = useState(null);
  // Card details live only in this page's memory, for the look of a checkout
  const [card, setCard] = useState({ name: '', number: '', expiry: '', cvv: '' });
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    getMyPayment(paymentId)
      .then((data) => setPayment(data.payment))
      .catch((err) => setError(getErrorMessage(err)));
  }, [paymentId]);

  const finish = async (outcome) => {
    setBusy(outcome);
    setError('');
    try {
      const data = await finishCheckout(paymentId, outcome);
      setPayment(data.payment);
      setCard({ name: '', number: '', expiry: '', cvv: '' });
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  const handleCard = (e) => setCard((c) => ({ ...c, [e.target.name]: e.target.value }));
  const cardComplete = card.name.trim() && card.number.replace(/\s/g, '').length >= 12 && card.expiry && card.cvv;
  const open = payment?.status === 'Pending';

  return (
    <>
      <div className="page-header">
        <div>
          <h1>Sandbox checkout</h1>
          <p className="subtitle">Test payment gateway: no real money is charged</p>
        </div>
        <div className="actions">
          <Button variant="secondary" onClick={() => navigate('/my-extra-hours')}>
            Back to extra hours
          </Button>
        </div>
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      {payment && (
        <div className="card" style={{ maxWidth: '32rem' }}>
          <div className="card-header">
            <h2>{egp(payment.amount)}</h2>
            <span className="muted">Ref. {payment.transactionReference}</span>
          </div>

          {open ? (
            <>
              <FormInput label="Name on card" name="name" value={card.name} onChange={handleCard} autoComplete="off" />
              <FormInput
                label="Card number"
                name="number"
                value={card.number}
                onChange={handleCard}
                inputMode="numeric"
                autoComplete="off"
                placeholder="4242 4242 4242 4242"
              />
              <div className="grid-2">
                <FormInput label="Expiry" name="expiry" value={card.expiry} onChange={handleCard} placeholder="MM/YY" autoComplete="off" />
                <FormInput label="CVV" name="cvv" value={card.cvv} onChange={handleCard} inputMode="numeric" autoComplete="off" />
              </div>
              <p className="muted" style={{ marginTop: 0 }}>
                Card details stay in this page and are never sent to or stored by the platform.
              </p>
              <div className="row" style={{ flexWrap: 'wrap' }}>
                <Button loading={busy === 'success'} disabled={busy !== null || !cardComplete} onClick={() => finish('success')}>
                  Pay {egp(payment.amount)}
                </Button>
                <Button variant="danger" loading={busy === 'failed'} disabled={busy !== null} onClick={() => finish('failed')}>
                  Simulate a declined card
                </Button>
                <Button variant="secondary" loading={busy === 'cancelled'} disabled={busy !== null} onClick={() => finish('cancelled')}>
                  Cancel payment
                </Button>
              </div>
            </>
          ) : (
            <>
              <div className={`alert ${payment.status === 'Paid' ? 'alert-success' : 'alert-error'}`}>
                {OUTCOME_MESSAGE[payment.status] ?? `This checkout is ${payment.status.toLowerCase()}.`}
              </div>
              <Button onClick={() => navigate('/my-extra-hours')}>Back to extra hours</Button>
            </>
          )}
        </div>
      )}
    </>
  );
}
