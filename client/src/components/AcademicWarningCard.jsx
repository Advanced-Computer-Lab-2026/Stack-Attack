// AcademicWarningCard.jsx — the advising student's academic warning, on their Home page
// Sprint 3 extra feature: early-warning system (Member 3)
//
// Shows nothing unless the student's Advisor has sent them a warning. Then: the message,
// why they were flagged with a next step for each reason, and two actions:
//   - Acknowledge (the Advisor is notified)
//   - Request a meeting with an optional note (the Advisor is notified)

import { useEffect, useState } from 'react';
import Button from './Button';
import FormInput from './FormInput';
import { getErrorMessage } from '../services/api';
import { getMyWarning, acknowledgeMyWarning, requestRiskMeeting } from '../services/riskApi';

const formatDateTime = (value) => (value ? new Date(value).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' }) : '—');

export default function AcademicWarningCard() {
  const [warning, setWarning] = useState(null);
  const [showMessage, setShowMessage] = useState(false);
  const [asking, setAsking] = useState(false);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    getMyWarning()
      .then((data) => setWarning(data.warning))
      .catch(() => setWarning(null)); // the Home page still works without it
  }, []);

  if (!warning) return null;

  const run = async (kind, call) => {
    setBusy(kind);
    setError('');
    try {
      const data = await call();
      setWarning(data.warning);
      setAsking(false);
      setNote('');
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  const advisor = warning.advisor?.fullName ?? 'your advisor';

  return (
    <div className="card" role="region" aria-label="Academic warning" style={{ borderLeft: '4px solid var(--color-danger)' }}>
      <div className="card-header">
        <h2>Academic warning from {advisor}</h2>
        <span className="muted">{formatDateTime(warning.warning.sentAt)}</span>
      </div>
      {error && <div className="alert alert-error">{error}</div>}

      <p style={{ marginTop: 0 }}>
        <strong>{warning.warning.subject}</strong>
      </p>

      <h3 style={{ margin: '0.75rem 0 0.4rem' }}>Why you received it</h3>
      <ul style={{ margin: 0, paddingLeft: '1.1rem', display: 'grid', gap: '0.4rem' }}>
        {warning.reasons.map((r) => (
          <li key={r.text}>{r.text}</li>
        ))}
      </ul>

      <h3 style={{ margin: '0.9rem 0 0.4rem' }}>What to do next</h3>
      <ul style={{ margin: 0, paddingLeft: '1.1rem', display: 'grid', gap: '0.4rem' }}>
        {warning.nextSteps.map((s) => (
          <li key={s}>{s}</li>
        ))}
      </ul>

      <Button variant="ghost" size="sm" style={{ marginTop: '0.75rem' }} onClick={() => setShowMessage((v) => !v)}>
        {showMessage ? 'Hide the message' : `Read the message from ${advisor}`}
      </Button>
      {showMessage && (
        <pre style={{ whiteSpace: 'pre-wrap', fontFamily: 'inherit', marginTop: '0.5rem' }} className="muted">
          {warning.warning.message}
        </pre>
      )}

      <div style={{ marginTop: '1rem' }}>
        {warning.meetingRequest ? (
          <div className="alert alert-success" style={{ marginBottom: 0 }}>
            You asked {advisor} for a meeting on {formatDateTime(warning.meetingRequest.at)}. They will get back to you.
          </div>
        ) : asking ? (
          <>
            <FormInput
              label={`Message to ${advisor} (optional)`}
              as="textarea"
              name="meetingNote"
              rows={3}
              maxLength={1000}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="e.g. I can meet on Sunday or Tuesday after 2 pm"
            />
            <div className="row">
              <Button loading={busy === 'meeting'} onClick={() => run('meeting', () => requestRiskMeeting(note))}>
                Send meeting request
              </Button>
              <Button variant="secondary" onClick={() => setAsking(false)}>
                Cancel
              </Button>
            </div>
          </>
        ) : (
          <div className="row" style={{ flexWrap: 'wrap' }}>
            {warning.status === 'Acknowledged' ? (
              <span className="badge badge-success">Acknowledged {formatDateTime(warning.acknowledgedAt)}</span>
            ) : (
              <Button loading={busy === 'ack'} onClick={() => run('ack', acknowledgeMyWarning)}>
                I have read this
              </Button>
            )}
            <Button variant="secondary" onClick={() => setAsking(true)}>
              Request a meeting
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
