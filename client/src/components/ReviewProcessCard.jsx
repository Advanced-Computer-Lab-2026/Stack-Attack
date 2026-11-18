// ReviewProcessCard.jsx — the last two steps of an advising schedule
// Owner: Member 6 — Advising Builder
//
//   <ReviewProcessCard studentId={id} reloadKey={n} onStatusChanged={(result) => ...} />
//
// Req 80: mark the schedule Ready for Student Review (only when Req 79 finds no blocking issue).
//         The student can then see it read-only and send slot-change requests.
// Req 81: process the schedule. Blocked while a slot-change request is pending or an
//         approval or payment choice is unresolved. Processing makes it final.
// reloadKey: change it to check again (after a course or slot changes).
// onStatusChanged: called after 80 or 81, with { draft, hours, student }.

import { useEffect, useState } from 'react';
import Button from './Button';
import { getErrorMessage } from '../services/api';
import { getNextSteps, markReadyForReview, processSchedule } from '../services/advisingApi';
import { formatDate, statusBadgeClass } from '../constants';

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

// Same table layout as the Validation and courses cards
const stepCell = { width: '1%', whiteSpace: 'nowrap' };
const actionCell = { width: '1%', whiteSpace: 'nowrap', textAlign: 'right' };

// A finished step: a green "Done · 18 Nov 2026" badge
function DoneBadge({ date }) {
  return <span className="badge badge-success">Done{date ? ` · ${formatDate(date)}` : ''}</span>;
}

export default function ReviewProcessCard({ studentId, reloadKey, onStatusChanged }) {
  const [steps, setSteps] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(null); // 'ready' | 'process'
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [recheck, setRecheck] = useState(0); // goes up after 80 / 81

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    getNextSteps(studentId)
      .then((data) => !cancelled && setSteps(data))
      .catch((err) => !cancelled && setError(getErrorMessage(err)))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [studentId, reloadKey, recheck]);

  async function run(step, action, message) {
    setBusy(step);
    setError('');
    setSuccess('');
    try {
      const result = await action(studentId);
      setSuccess(message);
      setConfirming(false);
      onStatusChanged?.(result);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusy(null);
      setRecheck((n) => n + 1);
    }
  }

  const status = steps?.status;
  const isDraft = status === 'Draft' || status === 'Reopened';
  const isReady = status === 'Ready for Student Review';
  const isProcessed = status === 'Processed';

  return (
    <div className="card">
      <div className="card-header">
        <h2>Review and process</h2>
        {status && <span className={`badge ${statusBadgeClass(status)}`}>{status}</span>}
      </div>

      {error && <div className="alert alert-error">{error}</div>}
      {success && <div className="alert alert-success">{success}</div>}
      {loading && !steps && <span className="spinner" aria-label="Loading" />}

      {steps && (
        <div style={{ overflowX: 'auto' }}>
          <table className="table">
            <thead>
              <tr>
                <th>Step</th>
                <th>Status</th>
                <th aria-label="Actions" />
              </tr>
            </thead>
            <tbody>
              {/* ----- Req 80 ----- */}
              <tr>
                <td style={stepCell}>Ready for student review</td>
                <td>
                  {isDraft && !steps.ready.allowed &&
                    `${plural(steps.ready.blockers.length, 'blocking issue')} to fix in Validation`}
                  {isDraft && steps.ready.allowed && 'Ready to send to the student'}
                  {!isDraft && <DoneBadge date={steps.readyForReviewAt} />}
                </td>
                <td style={actionCell}>
                  {isDraft && (
                    <Button
                      size="sm"
                      loading={busy === 'ready'}
                      disabled={busy !== null || !steps.ready.allowed}
                      onClick={() => run('ready', markReadyForReview, 'Marked ready. The student has been notified.')}
                    >
                      Mark ready for review
                    </Button>
                  )}
                </td>
              </tr>

              {/* ----- Req 81 ----- */}
              <tr>
                <td style={stepCell}>Process schedule</td>
                <td>
                  {isDraft && <span className="muted">After the student review</span>}
                  {isReady && steps.process.allowed && 'Ready to process'}
                  {isReady && !steps.process.allowed && (
                    <ul style={{ margin: 0, paddingLeft: '1.1rem' }}>
                      {steps.process.blockers.map((b) => (
                        <li key={b}>{b}</li>
                      ))}
                    </ul>
                  )}
                  {isProcessed && <DoneBadge date={steps.processedAt} />}
                </td>
                <td style={actionCell}>
                  {isReady && !confirming && (
                    <Button size="sm" disabled={busy !== null || !steps.process.allowed} onClick={() => setConfirming(true)}>
                      Process schedule
                    </Button>
                  )}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      )}

      {/* Processing is final, so ask once more */}
      {confirming && (
        <div className="row" style={{ marginTop: '1rem', flexWrap: 'wrap', gap: '0.5rem' }}>
          <span>Make this schedule final?</span>
          <Button
            size="sm"
            loading={busy === 'process'}
            disabled={busy !== null}
            onClick={() => run('process', processSchedule, 'Processed. The student has been notified.')}
          >
            Yes, process
          </Button>
          <Button variant="secondary" size="sm" disabled={busy !== null} onClick={() => setConfirming(false)}>
            Cancel
          </Button>
        </div>
      )}
    </div>
  );
}