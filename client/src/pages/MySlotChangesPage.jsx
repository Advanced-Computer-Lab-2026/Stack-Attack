// MySlotChangesPage.jsx — an advising student asks to change a slot and follows the requests
// Owner: Member 4 (back end), page by Member 1
//
// Req 40: while the schedule is Ready for Student Review and before the advising deadline, ask to
//         change ONE assigned lecture, tutorial or lab, with an optional note. The Advisor or
//         Coordinator decides; the slot only changes if they approve.
// Req 41: my requests with their status and the Advisor / Coordinator response
// Req 42: withdraw a request while it is still pending

import { useEffect, useState } from 'react';
import Button from '../components/Button';
import FormInput from '../components/FormInput';
import { getErrorMessage } from '../services/api';
import {
  getMySlotChangeOptions,
  submitSlotChangeRequest,
  listMySlotChangeRequests,
  withdrawSlotChangeRequest,
} from '../services/requestApi';
import { capitalize } from '../constants';

const STATUS_BADGE = { Pending: 'badge-warning', Approved: 'badge-success', Rejected: 'badge-danger', Withdrawn: '' };
const TYPE_BADGE = { lecture: 'badge-primary', tutorial: 'badge-accent', lab: 'badge-success' };
const formatDateTime = (value) => (value ? new Date(value).toLocaleString() : '—');
const slotText = (s) =>
  s ? `Group ${s.groupNumber} · ${s.day} ${s.startTime}–${s.endTime}${s.room ? ` · ${s.room}` : ''}` : '—';

export default function MySlotChangesPage() {
  const [options, setOptions] = useState(null);
  const [requests, setRequests] = useState(null);
  const [chosen, setChosen] = useState(null); // the slot the form is open for
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(null); // 'submit' | request id being withdrawn
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const load = () =>
    Promise.all([getMySlotChangeOptions(), listMySlotChangeRequests()])
      .then(([o, r]) => {
        setOptions(o);
        setRequests(r);
      })
      .catch((err) => setError(getErrorMessage(err)));

  useEffect(() => {
    load();
  }, []);

  // Req 40
  const submit = async (e) => {
    e.preventDefault();
    setBusy('submit');
    setError('');
    setSuccess('');
    try {
      const created = await submitSlotChangeRequest({
        course: chosen.course._id,
        componentType: chosen.componentType,
        currentSlotId: chosen.currentSlot._id,
        preferenceNote: note.trim(),
      });
      setSuccess(`Request sent: change your ${created.course?.code} ${created.componentType}. Your advisor will review it.`);
      setChosen(null);
      setNote('');
      await load();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  // Req 42
  const withdraw = async (r) => {
    setBusy(r._id);
    setError('');
    setSuccess('');
    try {
      await withdrawSlotChangeRequest(r._id);
      setSuccess(`Your ${r.course?.code} ${r.componentType} request was withdrawn.`);
      await load();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  if (!options || !requests) {
    return error ? (
      <div className="alert alert-error">{error}</div>
    ) : (
      <div className="loading-block">
        <span className="spinner" aria-label="Loading" />
      </div>
    );
  }

  const counts = requests.counts ?? {};

  return (
    <>
      <div className="page-header">
        <div>
          <h1>Slot changes</h1>
          <p className="subtitle">
            Ask to move one of your lectures, tutorials or labs to another group before your schedule is processed.
            {options.advisingDeadline && ` Deadline: ${formatDateTime(options.advisingDeadline)}.`}
          </p>
        </div>
      </div>

      {error && <div className="alert alert-error">{error}</div>}
      {success && <div className="alert alert-success">{success}</div>}

      {/* Req 40 */}
      <div className="card">
        <div className="card-header">
          <h2>Request a change</h2>
          {options.scheduleStatus && <span className="badge badge-primary">{options.scheduleStatus}</span>}
        </div>

        {!options.canRequest && <div className="alert alert-info">{options.reason}</div>}

        {options.slots.length === 0 ? (
          <p className="muted">Your slots appear here once your advisor sends your schedule for review.</p>
        ) : (
          <ul className="list">
            {options.slots.map((s) => {
              const open = chosen?.currentSlot._id === s.currentSlot._id;
              return (
                <li key={s.currentSlot._id} className="list-item" style={{ flexWrap: 'wrap' }}>
                  <span className={`badge ${TYPE_BADGE[s.componentType] ?? ''}`}>{s.componentType}</span>
                  <div className="grow">
                    <strong>{s.course.code}</strong> {s.course.name}
                    <div className="muted small">{slotText(s.currentSlot)}</div>
                  </div>
                  {s.hasPendingRequest ? (
                    <span className="badge badge-warning">Request pending</span>
                  ) : (
                    options.canRequest && !open && (
                      <Button variant="secondary" size="sm" disabled={busy !== null} onClick={() => { setChosen(s); setNote(''); setSuccess(''); }}>
                        Request change
                      </Button>
                    )
                  )}
                  {open && (
                    <form onSubmit={submit} style={{ flexBasis: '100%' }}>
                      <FormInput
                        label={`Why change your ${s.course.code} ${s.componentType}? (optional)`}
                        as="textarea"
                        name="note"
                        value={note}
                        maxLength={500}
                        onChange={(e) => setNote(e.target.value)}
                        placeholder="e.g. Any Sunday group, I work on Saturday mornings"
                        hint={`${note.trim().length}/500. Your advisor picks the new group.`}
                      />
                      <div className="row">
                        <Button type="submit" size="sm" loading={busy === 'submit'} disabled={busy !== null}>
                          Send request
                        </Button>
                        <Button variant="secondary" size="sm" disabled={busy !== null} onClick={() => setChosen(null)}>
                          Cancel
                        </Button>
                      </div>
                    </form>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {/* Req 41, 42 */}
      <div className="card">
        <div className="card-header">
          <h2>My requests</h2>
          <div className="row" style={{ gap: '0.5rem', flexWrap: 'wrap' }}>
            {Object.entries(counts)
              .filter(([, n]) => n > 0)
              .map(([status, n]) => (
                <span key={status} className={`badge ${STATUS_BADGE[status] ?? ''}`}>
                  {n} {status}
                </span>
              ))}
          </div>
        </div>

        {requests.items.length === 0 ? (
          <p className="muted">You have not asked for any slot changes yet.</p>
        ) : (
          <ul className="list">
            {requests.items.map((r) => (
              <li key={r._id} className="list-item">
                <span className={`badge ${STATUS_BADGE[r.status] ?? ''}`}>{r.status}</span>
                <div className="grow">
                  <strong>{r.course?.code}</strong> {r.course?.name} · {capitalize(r.componentType ?? '')}
                  <div className="small">From: {slotText(r.currentSlot)}</div>
                  {r.approvedSlot && <div className="small">Moved to: {slotText(r.approvedSlot)}</div>}
                  {r.preferenceNote && <div className="muted small">Your note: {r.preferenceNote}</div>}
                  {r.respondedBy && (
                    <div className="small">
                      <span className="muted">
                        {r.respondedBy.role} {r.respondedBy.fullName}, {formatDateTime(r.respondedAt)}:
                      </span>{' '}
                      {r.responseNote || (r.status === 'Approved' ? 'Approved' : 'Rejected')}
                    </div>
                  )}
                  <div className="muted small">
                    Sent {formatDateTime(r.submittedAt)}
                    {r.withdrawnAt && ` · withdrawn ${formatDateTime(r.withdrawnAt)}`}
                  </div>
                </div>
                {r.status === 'Pending' && (
                  <Button variant="secondary" size="sm" loading={busy === r._id} disabled={busy !== null} onClick={() => withdraw(r)}>
                    Withdraw
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  );
}
