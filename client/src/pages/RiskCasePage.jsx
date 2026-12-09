// RiskCasePage.jsx — one at-risk case (Sprint 3 extra feature: early-warning system, Member 3)
//
// Why the student was flagged (every rule with its points and the suggested next step),
// and the Advisor's work on the case:
//   1. send a warning: pick a template (already filled in for this student), edit it, send
//      (in-app notification + email)
//   2. record follow-up actions with a next follow-up date (the Advisor is reminded that day)
//   3. close the case with an outcome
// The full history (flagged, level changes, warning, acknowledgement, meeting request,
// actions, closing) is at the bottom.

import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import BackLink from '../components/BackLink';
import Button from '../components/Button';
import FormInput from '../components/FormInput';
import { formatDate } from '../constants';
import { getErrorMessage } from '../services/api';
import { getRiskCase, sendRiskWarning, addRiskAction, closeRiskCase } from '../services/riskApi';
import { LEVEL_BADGE, STATUS_BADGE } from './AtRiskStudentsPage';

const formatDateTime = (value) => (value ? new Date(value).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' }) : '—');
const sectionHeading = { margin: '1.25rem 0 0.5rem' };
const ROLE = { student: 'Student', advisor: 'Advisor', coordinator: 'Coordinator' };

function WarningForm({ c, onDone }) {
  const [template, setTemplate] = useState(c.templates[0]?.key ?? '');
  const chosen = c.templates.find((t) => t.key === template);
  const [subject, setSubject] = useState(chosen?.subject ?? '');
  const [message, setMessage] = useState(chosen?.message ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const pick = (key) => {
    const t = c.templates.find((x) => x.key === key);
    setTemplate(key);
    setSubject(t?.subject ?? '');
    setMessage(t?.message ?? '');
  };

  const send = async () => {
    setBusy(true);
    setError('');
    try {
      onDone(await sendRiskWarning(c._id, { template, subject, message }), 'Warning sent to the student (in-app and by email).');
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="card">
      <h2>{c.warning ? 'Send another warning' : 'Contact the student'}</h2>
      <p className="muted" style={{ marginTop: 0 }}>
        Templates are filled in with this student's reasons and next steps. Edit anything before sending.
      </p>
      {error && <div className="alert alert-error">{error}</div>}
      <FormInput
        label="Template"
        as="select"
        name="template"
        value={template}
        onChange={(e) => pick(e.target.value)}
        options={c.templates.map((t) => ({ value: t.key, label: t.label }))}
      />
      <FormInput label="Subject" name="subject" value={subject} maxLength={200} onChange={(e) => setSubject(e.target.value)} />
      <FormInput label="Message" as="textarea" name="message" rows={12} value={message} maxLength={5000} onChange={(e) => setMessage(e.target.value)} />
      <Button loading={busy} disabled={!subject.trim() || !message.trim()} onClick={send}>
        Send warning
      </Button>
    </div>
  );
}

function ActionForm({ c, onDone }) {
  const [type, setType] = useState(c.options.actionTypes[0]);
  const [note, setNote] = useState('');
  const [nextFollowUp, setNextFollowUp] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  // today's LOCAL date as YYYY-MM-DD (toISOString would give the UTC date, a day early after midnight in Egypt)
  const now = new Date();
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;

  const save = async () => {
    setBusy(true);
    setError('');
    try {
      const updated = await addRiskAction(c._id, { type, note, nextFollowUp: nextFollowUp || null });
      setNote('');
      setNextFollowUp('');
      onDone(updated, nextFollowUp ? `Action saved. You will be reminded on ${formatDate(nextFollowUp)}.` : 'Action saved.');
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="card">
      <h2>Record a follow-up</h2>
      {error && <div className="alert alert-error">{error}</div>}
      <div className="grid-2">
        <FormInput
          label="What was done"
          as="select"
          name="type"
          value={type}
          onChange={(e) => setType(e.target.value)}
          options={c.options.actionTypes.map((t) => ({ value: t, label: t }))}
        />
        <FormInput
          label="Next follow-up (optional)"
          type="date"
          name="nextFollowUp"
          min={today}
          value={nextFollowUp}
          onChange={(e) => setNextFollowUp(e.target.value)}
          hint="You get a reminder on this day"
        />
      </div>
      <FormInput label="Note" as="textarea" name="note" rows={3} maxLength={2000} value={note} onChange={(e) => setNote(e.target.value)} />
      <Button variant="secondary" loading={busy} onClick={save}>
        Save action
      </Button>
    </div>
  );
}

function CloseForm({ c, onDone }) {
  const [outcome, setOutcome] = useState(c.level === 'Low' ? 'Improved' : '');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const close = async () => {
    setBusy(true);
    setError('');
    try {
      onDone(await closeRiskCase(c._id, { outcome, note }), `Case closed: ${outcome}.`);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="card">
      <h2>Close the case</h2>
      {c.level === 'Low' && (
        <div className="alert alert-success">This student is below the risk threshold now. You can close the case as Improved.</div>
      )}
      {error && <div className="alert alert-error">{error}</div>}
      <FormInput
        label="Outcome"
        as="select"
        name="outcome"
        value={outcome}
        placeholder="Choose an outcome"
        onChange={(e) => setOutcome(e.target.value)}
        options={c.options.outcomes.map((o) => ({ value: o, label: o }))}
      />
      <FormInput label="Closing note" as="textarea" name="closingNote" rows={3} maxLength={2000} value={note} onChange={(e) => setNote(e.target.value)} />
      <Button variant="danger" loading={busy} disabled={!outcome || !note.trim()} onClick={close}>
        Close case
      </Button>
    </div>
  );
}

export default function RiskCasePage() {
  const { id } = useParams();
  const [c, setCase] = useState(null);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  useEffect(() => {
    setCase(null);
    setSuccess('');
    getRiskCase(id)
      .then(setCase)
      .catch((err) => setError(getErrorMessage(err)));
  }, [id]);

  const handleDone = (updated, message) => {
    setCase(updated);
    setSuccess(message);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const back = <BackLink to="/at-risk">Back to at-risk students</BackLink>;
  if (!c) {
    return (
      <>
        {back}
        {error ? <div className="alert alert-error">{error}</div> : <span className="spinner" aria-label="Loading" />}
      </>
    );
  }

  const open = c.status !== 'Closed';

  return (
    <>
      {back}
      <div className="page-header">
        <div>
          <h1>{c.student?.fullName}</h1>
          <p className="subtitle">
            {c.student?.studentId} · {c.student?.major} semester {c.student?.currentSemester} · {c.term}
          </p>
        </div>
        <div className="actions">
          <Link to={`/advising/students/${c.student?._id}`} className="btn btn-secondary">
            Advising page
          </Link>
        </div>
      </div>

      {success && <div className="alert alert-success">{success}</div>}

      <div className="grid-2">
        <div className="card">
          <div className="card-header">
            <h2>Risk</h2>
            <span>
              <span className={`badge ${LEVEL_BADGE[c.level] ?? ''}`}>{c.level}</span>{' '}
              <span className={`badge ${STATUS_BADGE[c.status] ?? ''}`}>{c.status}</span>
            </span>
          </div>
          <dl className="details">
            <div><dt>Score</dt><dd>{c.score} points</dd></div>
            <div><dt>Highest level reached</dt><dd>{c.peakLevel}</dd></div>
            <div><dt>Flagged on</dt><dd>{formatDate(c.flaggedAt)}</dd></div>
            <div><dt>Last checked</dt><dd>{formatDateTime(c.lastEvaluatedAt)}</dd></div>
            <div><dt>Academic standing</dt><dd>{c.student?.academicStanding} {c.student?.gpa != null && `(GPA ${c.student.gpa})`}</dd></div>
            <div><dt>Advisor</dt><dd>{c.advisor?.fullName ?? 'Not assigned'}</dd></div>
          </dl>
          {c.outcome && (
            <p>
              <strong>Closed as {c.outcome}</strong> on {formatDate(c.closedAt)} by {c.closedBy}: {c.closingNote}
            </p>
          )}
        </div>

        <div className="card">
          <h2>Why this student was flagged</h2>
          {c.reasons.length === 0 ? (
            <p className="muted">No rule applies any more: the student is below the risk threshold.</p>
          ) : (
            <ul style={{ margin: 0, paddingLeft: '1.1rem', display: 'grid', gap: '0.6rem' }}>
              {c.reasons.map((r) => (
                <li key={r.rule}>
                  <strong>{r.text}</strong> <span className="muted">(+{r.points})</span>
                  {r.nextStep && <div className="muted small">Next step: {r.nextStep}</div>}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {(c.warning || c.meetingRequest) && (
        <div className="card">
          <h2>Contact with the student</h2>
          {c.warning && (
            <>
              <p style={{ marginTop: 0 }}>
                <strong>{c.warning.subject}</strong>{' '}
                <span className="muted">
                  sent {formatDateTime(c.warning.sentAt)} by {c.warning.sentBy}
                  {c.acknowledgedAt ? ` · acknowledged ${formatDateTime(c.acknowledgedAt)}` : ' · not acknowledged yet'}
                </span>
              </p>
              <pre style={{ whiteSpace: 'pre-wrap', fontFamily: 'inherit', margin: 0 }} className="muted">
                {c.warning.message}
              </pre>
            </>
          )}
          {c.meetingRequest && (
            <div className="alert alert-info" style={{ marginTop: '1rem', marginBottom: 0 }}>
              The student asked for a meeting on {formatDateTime(c.meetingRequest.at)}
              {c.meetingRequest.note ? `: "${c.meetingRequest.note}"` : '.'}
            </div>
          )}
        </div>
      )}

      {open && <WarningForm key={`${c._id}-${c.warning?.sentAt ?? ''}`} c={c} onDone={handleDone} />}

      {c.actions.length > 0 && (
        <div className="card">
          <h2>Follow-up actions</h2>
          <ul style={{ margin: 0, paddingLeft: '1.1rem', display: 'grid', gap: '0.5rem' }}>
            {c.actions.map((a) => (
              <li key={a._id}>
                <strong>{a.type}</strong> <span className="muted">· {formatDateTime(a.at)} · {a.by}</span>
                {a.note && <div>{a.note}</div>}
                {a.nextFollowUp && <div className="muted small">Next follow-up: {formatDate(a.nextFollowUp)}</div>}
              </li>
            ))}
          </ul>
        </div>
      )}

      {open && (
        <div className="grid-2">
          <ActionForm c={c} onDone={handleDone} />
          <CloseForm c={c} onDone={handleDone} />
        </div>
      )}

      <div className="card">
        <h2 style={sectionHeading}>History</h2>
        <ol style={{ margin: 0, paddingLeft: '1.25rem', display: 'grid', gap: '0.35rem' }}>
          {c.history.map((h, i) => (
            <li key={`${i}-${h.at}`}>
              <strong>{h.event}</strong>
              <span className="muted">
                {' '}
                · {formatDateTime(h.at)} · {h.by ? `${h.by.fullName} (${ROLE[h.by.role] ?? h.by.role})` : 'System'}
              </span>
              {h.note && <div className="muted small">{h.note}</div>}
            </li>
          ))}
        </ol>
      </div>
    </>
  );
}
