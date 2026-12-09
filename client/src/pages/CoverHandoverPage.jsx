// CoverHandoverPage.jsx — one covered student's handover pack (Sprint 3: advisor cover, Member 3)
//
// For the covering Advisor (also opened by the original Advisor and the Coordinator):
//   the original Advisor's note, advising status, draft, preferences, everything still open
//   (slot changes, extra hours, removals, exit exams), graduation plan and the risk case.
// Covering Advisor actions:
//   - decline within the window (the student moves to the next least busy advisor)
//   - write a return summary for the original Advisor
//   - ask the original Advisor to withdraw their pending extra-hours request (only they may, Req 96)

import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import BackLink from '../components/BackLink';
import { formatDate } from '../constants';
import Button from '../components/Button';
import FormInput from '../components/FormInput';
import { useAuth } from '../context/AuthContext';
import { getErrorMessage } from '../services/api';
import { getCoverAssignment, declineCover, saveReturnSummary, suggestWithdraw } from '../services/coverApi';
import { COVER_BADGE, PLAIN_CASE } from './AvailabilityPage';

const formatDateTime = (v) => (v ? new Date(v).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' }) : '—');
const LEVEL_BADGE = { High: 'badge-danger', Medium: 'badge-warning', Low: 'badge-success' };

function OpenList({ title, items, render }) {
  if (!items.length) return null;
  return (
    <div style={{ marginBottom: '0.75rem' }}>
      <strong>{title}</strong>
      <ul style={{ margin: '0.25rem 0 0', paddingLeft: '1.1rem', display: 'grid', gap: '0.35rem' }}>
        {items.map((i) => (
          <li key={i._id}>{render ? render(i) : i.text} <span className="muted small">since {formatDate(i.at)}</span></li>
        ))}
      </ul>
    </div>
  );
}

export default function CoverHandoverPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [declining, setDeclining] = useState(false);
  const [reason, setReason] = useState('');
  const [summary, setSummary] = useState('');
  const [busy, setBusy] = useState(null);
  const [withdrawNote, setWithdrawNote] = useState({});

  const load = useCallback(() => {
    getCoverAssignment(id)
      .then((d) => {
        setData(d);
        setSummary(d.assignment.returnSummary ?? '');
        setError('');
      })
      .catch((err) => setError(getErrorMessage(err)));
  }, [id]);
  useEffect(load, [load]);

  const run = async (kind, call, after) => {
    setBusy(kind);
    setError('');
    setSuccess('');
    try {
      const result = await call();
      after(result);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  const back = <BackLink to={user?.role === 'coordinator' ? '/coverage' : '/availability'}>Back</BackLink>;
  if (!data) return <>{back}{error ? <div className="alert alert-error">{error}</div> : <span className="spinner" aria-label="Loading" />}</>;

  const { assignment: a, handover: h, absence } = data;
  const covering = data.isCovering && a.status === 'Active';
  const nothingOpen = Object.values(h.open).every((list) => !list.length);

  return (
    <>
      {back}
      <div className="page-header">
        <div>
          <h1>Handover: {h.student.fullName}</h1>
          <p className="subtitle">
            {h.student.studentId} · {h.student.major} semester {h.student.currentSemester} · covering for {absence.advisor?.fullName}{' '}
            ({absence.type.toLowerCase()}, {absence.endDate ? `until ${formatDate(absence.endDate)}` : 'end date not known yet'})
          </p>
        </div>
        <div className="actions">
          <span className={`badge ${COVER_BADGE[a.status] ?? ''}`} style={PLAIN_CASE}>{a.status}</span>
          <Link to={`/advising/students/${h.student._id}`} className="btn btn-secondary">Advising page</Link>
        </div>
      </div>
      {error && <div className="alert alert-error">{error}</div>}
      {success && <div className="alert alert-success">{success}</div>}

      <div className="card">
        <h2>Note from {absence.advisor?.fullName}</h2>
        {h.note ? <p style={{ whiteSpace: 'pre-wrap', margin: 0 }}>{h.note}</p> : <p className="muted" style={{ margin: 0 }}>No note was left. Everything below comes from the student&apos;s record.</p>}
        {/* covering advisors who went away too and handed the student on */}
        {h.earlierNotes.map((n, i) => (
          <div key={i} style={{ marginTop: '1rem' }}>
            <strong>From {n.from}, who covered earlier</strong>
            <p style={{ whiteSpace: 'pre-wrap', margin: '0.25rem 0 0' }}>{n.text}</p>
          </div>
        ))}
      </div>

      <div className="grid-2">
        <div className="card">
          <h2>Where the student stands</h2>
          <dl className="details">
            <div><dt>Advising status</dt><dd>{h.status.workflowStatus}{h.status.blockingStep && <div className="muted small">{h.status.blockingStep}</div>}</dd></div>
            <div><dt>Advising reason</dt><dd>{h.student.advisingReason ?? '—'}</dd></div>
            <div><dt>Standing</dt><dd>{h.student.academicStanding} {h.student.gpa != null && `(GPA ${h.student.gpa})`}</dd></div>
            <div><dt>Draft schedule</dt><dd>{h.draft ? `${h.draft.status}, ${h.draft.courses} course${h.draft.courses === 1 ? '' : 's'}` : 'Not created yet'}</dd></div>
            <div><dt>Preferences</dt><dd>{h.preferences ? `${h.preferences.count} submitted` : 'None submitted'}</dd></div>
            <div><dt>Advising deadline</dt><dd>{formatDate(h.deadline)}</dd></div>
          </dl>
          {h.graduationPlan.length > 0 && (
            <p className="muted small" style={{ marginBottom: 0 }}>
              Graduation plan: {h.graduationPlan.map((p) => (p.status === 'Draft' ? p.note : `${p.status} (${formatDate(p.updatedAt)})`)).join(' · ')}
            </p>
          )}
        </div>

        <div className="card">
          <h2>Early warning</h2>
          {h.risk ? (
            <>
              <p style={{ marginTop: 0 }}>
                <span className={`badge ${LEVEL_BADGE[h.risk.level] ?? ''}`}>{h.risk.level} risk</span> <span className="muted">{h.risk.score} points · {h.risk.status}</span>
              </p>
              <ul style={{ margin: 0, paddingLeft: '1.1rem' }}>{h.risk.reasons.map((r) => <li key={r}>{r}</li>)}</ul>
              <p className="muted small">
                {h.risk.warningSentAt ? `Warning sent ${formatDate(h.risk.warningSentAt)}` : 'No warning sent yet'}
                {h.risk.acknowledgedAt && ' · acknowledged'}
                {h.risk.meetingRequestedAt && ' · the student asked for a meeting'}
              </p>
              <Link to={`/at-risk/${h.risk._id}`}>Open the at-risk case</Link>
            </>
          ) : (
            <p className="muted" style={{ margin: 0 }}>Not flagged as at risk.</p>
          )}
        </div>
      </div>

      <div className="card">
        <h2>Still open</h2>
        {nothingOpen && <p className="muted" style={{ margin: 0 }}>Nothing is waiting.</p>}
        <OpenList title="Slot-change requests" items={h.open.slotChanges} />
        <OpenList
          title="Extra hours"
          items={h.open.extraHours}
          render={(i) => (
            <>
              {i.text} <span className="muted small">requested by {i.requestedBy}</span>
              {covering && i.canSuggestWithdraw && (
                <div style={{ marginTop: '0.35rem' }}>
                  <FormInput
                    label={`Why it should be withdrawn (sent to ${absence.advisor?.fullName}, who alone can withdraw it)`}
                    name={`withdraw-${i._id}`}
                    maxLength={1000}
                    value={withdrawNote[i._id] ?? ''}
                    onChange={(e) => setWithdrawNote((n) => ({ ...n, [i._id]: e.target.value }))}
                  />
                  <Button
                    size="sm"
                    variant="secondary"
                    loading={busy === `w-${i._id}`}
                    onClick={() =>
                      run(`w-${i._id}`, () => suggestWithdraw(a._id, i._id, withdrawNote[i._id] ?? ''), () => {
                        setSuccess(`${absence.advisor?.fullName} was asked to withdraw it.`);
                        load();
                      })
                    }
                  >
                    Ask {absence.advisor?.fullName} to withdraw it
                  </Button>
                </div>
              )}
            </>
          )}
        />
        <OpenList title="Mandatory-course removals" items={h.open.removals} />
        <OpenList title="Exit exams" items={h.open.exitExams} />
      </div>

      {covering && (
        <div className="grid-2">
          <div className="card">
            <h2>Notes for {absence.advisor?.fullName}&apos;s return</h2>
            <FormInput
              label="What you did and what is left"
              as="textarea"
              name="summary"
              rows={5}
              maxLength={3000}
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              hint="Sent to them when they are back"
            />
            <Button variant="secondary" loading={busy === 'summary'} onClick={() => run('summary', () => saveReturnSummary(a._id, summary), () => setSuccess('Saved.'))}>
              Save notes
            </Button>
          </div>

          <div className="card">
            <h2>Decline this cover</h2>
            {a.canDecline ? (
              declining ? (
                <>
                  <FormInput label="Reason" as="textarea" name="reason" rows={3} maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} />
                  <div className="row">
                    <Button
                      variant="danger"
                      loading={busy === 'decline'}
                      disabled={!reason.trim()}
                      onClick={() =>
                        run('decline', () => declineCover(a._id, reason), (r) =>
                          navigate('/availability', {
                            replace: true,
                            state: { message: `You declined. ${h.student.fullName} is now covered by ${r.next.coveringAdvisor?.fullName}.` },
                          })
                        )
                      }
                    >
                      Decline
                    </Button>
                    <Button variant="secondary" onClick={() => setDeclining(false)}>Cancel</Button>
                  </div>
                </>
              ) : (
                <>
                  <p className="muted" style={{ marginTop: 0 }}>
                    You can decline until {formatDateTime(a.declineDeadline)}. The student then moves to the next least busy advisor.
                  </p>
                  <Button variant="secondary" onClick={() => setDeclining(true)}>Decline…</Button>
                </>
              )
            ) : (
              <p className="muted" style={{ margin: 0 }}>The time to decline has passed. Ask the Coordinator if you cannot keep this student.</p>
            )}
          </div>
        </div>
      )}

      {a.returnSummary && !covering && (
        <div className="card">
          <h2>Notes from {a.coveringAdvisor?.fullName}</h2>
          <p style={{ whiteSpace: 'pre-wrap', margin: 0 }}>{a.returnSummary}</p>
        </div>
      )}

      <div className="card">
        <h2>History</h2>
        <ol style={{ margin: 0, paddingLeft: '1.25rem', display: 'grid', gap: '0.35rem' }}>
          {a.history.map((e, i) => (
            <li key={`${i}-${e.at}`}>
              <strong>{e.event}</strong> <span className="muted">· {formatDateTime(e.at)} · {e.by ?? 'System'}</span>
              {e.note && <div className="muted small">{e.note}</div>}
            </li>
          ))}
        </ol>
      </div>
    </>
  );
}
