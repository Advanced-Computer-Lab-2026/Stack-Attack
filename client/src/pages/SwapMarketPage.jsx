// SwapMarketPage.jsx — whole-schedule group swaps for normal students
// Owner: Member 5 — Schedules & Swaps (back end); page by Member 1
//
// Req 34  groups with exactly my courses, with their timetables, to compare
// Req 35  request a swap to one or more of those groups (one open request at a time)
// Req 36  open requests I can complete: their timetable, never who asked
// Req 37  complete one: both students trade groups and every slot at once
// Req 38  my requests with their status and, once completed, my new group
// Req 39  withdraw my open request

import { useCallback, useEffect, useState } from 'react';

import Timetable, { TimetableLegend } from '../components/Timetable';
import Table from '../components/Table';
import Button from '../components/Button';
import { getErrorMessage } from '../services/api';
import { getSwapGroups, getMySchedule } from '../services/scheduleApi';
import {
  createSwapRequest, getOpenSwapRequests, completeSwap, getMySwapRequests, withdrawSwapRequest,
} from '../services/swapApi';
import { statusBadgeClass } from '../constants';
import BackLink from '../components/BackLink';

const formatDate = (value) => (value ? new Date(value).toLocaleString() : '—');
const groupList = (numbers = []) => numbers.map((n) => `Group ${n}`).join(', ');

export default function SwapMarketPage() {
  const [loading, setLoading] = useState(true);
  const [mine, setMine] = useState(null); // my schedule (null = none processed yet)
  const [groups, setGroups] = useState([]);
  const [requests, setRequests] = useState([]);
  const [openToMe, setOpenToMe] = useState([]);
  const [shown, setShown] = useState(null); // group number previewed in the timetable
  const [desired, setDesired] = useState([]);
  const [confirm, setConfirm] = useState(null); // { kind: 'complete' | 'withdraw', id }
  const [preview, setPreview] = useState(null); // requestId whose timetable is expanded
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState({ type: '', text: '' });

  const load = useCallback(async () => {
    let schedule = null;
    try {
      schedule = await getMySchedule();
    } catch {
      schedule = null; // no processed schedule yet: the page explains it
    }
    setMine(schedule);
    if (!schedule) return;
    const [g, r, o] = await Promise.all([getSwapGroups(), getMySwapRequests(), getOpenSwapRequests()]);
    setGroups(g.items);
    setRequests(r.items);
    setOpenToMe(o.items);
    // keep the previewed group only if it is still a swap option (after a swap your own group changes)
    setShown((current) => (g.items.some((x) => x.groupNumber === current) ? current : g.items[0]?.groupNumber ?? null));
  }, []);

  useEffect(() => {
    load()
      .catch((err) => setMessage({ type: 'error', text: getErrorMessage(err) }))
      .finally(() => setLoading(false));
  }, [load]);

  const run = async (action, success) => {
    setBusy(true);
    try {
      const result = await action();
      setMessage({ type: 'success', text: success(result) });
      setConfirm(null);
      setDesired([]);
      await load();
    } catch (err) {
      setMessage({ type: 'error', text: getErrorMessage(err) });
    } finally {
      setBusy(false);
    }
  };

  const openRequest = requests.find((r) => r.status === 'Open');
  const toggle = (n) => setDesired((d) => (d.includes(n) ? d.filter((x) => x !== n) : [...d, n].sort((a, b) => a - b)));
  const previewGroup = groups.find((g) => g.groupNumber === shown);

  return (
    <>
      <BackLink to="/my-schedule">Back to my schedule</BackLink>
      <div className="page-header">
        <div>
          <h1>Group swaps</h1>
          <p className="subtitle">
            Swap your whole schedule with a student in another group that takes exactly the same courses
            {mine?.groupNumber ? ` (you are in group ${mine.groupNumber})` : ''}.
          </p>
        </div>
      </div>

      {message.text && <div className={`alert alert-${message.type}`}>{message.text}</div>}

      {loading ? (
        <div className="loading-block"><span className="spinner" aria-label="Loading" /></div>
      ) : !mine ? (
        // no group yet: the empty week, not a sentence
        <div className="card">
          <div className="card-header">
            <h2>Your current group</h2>
            <span className="badge">Not assigned yet</span>
          </div>
          <Timetable calendar={{}} highlightToday={false} />
        </div>
      ) : (
        <>
          {/* Req 38 + 39 */}
          <div className="card">
            <div className="card-header">
              <h2>My swap requests</h2>
              <span className="badge badge-primary">{requests.length}</span>
            </div>
            {confirm?.kind === 'withdraw' && (
              <div className="alert alert-info">
                <div className="row">
                  <span>Withdraw your open swap request? Nobody will be able to complete it any more.</span>
                  <Button variant="danger" size="sm" loading={busy}
                    onClick={() => run(() => withdrawSwapRequest(confirm.id), () => 'Your swap request was withdrawn.')}>
                    Yes, withdraw
                  </Button>
                  <Button variant="secondary" size="sm" onClick={() => setConfirm(null)}>Cancel</Button>
                </div>
              </div>
            )}
            <Table
              columns={[
                { key: 'createdAt', header: 'Requested', render: (r) => formatDate(r.createdAt) },
                { key: 'currentGroupNumber', header: 'From', render: (r) => `Group ${r.currentGroupNumber}` },
                { key: 'desiredGroupNumbers', header: 'Wanted', render: (r) => groupList(r.desiredGroupNumbers) },
                { key: 'status', header: 'Status', render: (r) => <span className={`badge ${statusBadgeClass(r.status)}`}>{r.status}</span> },
                {
                  key: 'result',
                  header: 'Result',
                  render: (r) =>
                    r.status === 'Completed' ? `Now in group ${r.newGroupNumber ?? '—'} (${formatDate(r.completedAt)})`
                      : r.status === 'Withdrawn' ? `Withdrawn ${formatDate(r.withdrawnAt)}`
                        : r.status === 'Expired' ? 'The swap deadline passed' : 'Waiting for a classmate',
                },
                {
                  key: 'actions',
                  header: '',
                  render: (r) => r.status === 'Open' && (
                    <Button variant="ghost" size="sm" onClick={() => setConfirm({ kind: 'withdraw', id: r._id })}>Withdraw</Button>
                  ),
                },
              ]}
              rows={requests}
              emptyMessage="You have not requested a swap yet"
            />
          </div>

          {/* Req 34 + 35 */}
          <div className="card">
            <div className="card-header">
              <h2>Request a swap</h2>
              <TimetableLegend />
            </div>
            {groups.length === 0 ? (
              <p className="muted">No other group takes exactly your courses, so there is nothing to swap to yet.</p>
            ) : (
              <>
                <p className="muted">
                  Compare the groups with exactly your courses, tick the ones you would accept, then send one request.
                  {openRequest && ' You already have an open request: withdraw it first to send a new one.'}
                </p>
                <div className="tabs" role="tablist" aria-label="Eligible groups">
                  {groups.map((g) => (
                    <button key={g.groupNumber} type="button" role="tab" aria-selected={shown === g.groupNumber}
                      className={`tab${shown === g.groupNumber ? ' active' : ''}`} onClick={() => setShown(g.groupNumber)}>
                      Group {g.groupNumber}
                      <span className="count">{g.daysOff.length} days off</span>
                    </button>
                  ))}
                </div>
                {previewGroup && (
                  <div style={{ marginTop: 'var(--space-4)' }}>
                    <Timetable calendar={previewGroup.calendar} highlightToday={false} />
                    <p className="muted small">Days off: {previewGroup.daysOff.join(', ') || 'none'}</p>
                  </div>
                )}
                <div className="row">
                  {groups.map((g) => (
                    <label key={g.groupNumber} className="checkbox">
                      <input type="checkbox" checked={desired.includes(g.groupNumber)} disabled={Boolean(openRequest)}
                        onChange={() => toggle(g.groupNumber)} />
                      Group {g.groupNumber}
                    </label>
                  ))}
                  <Button loading={busy && !confirm} disabled={desired.length === 0 || Boolean(openRequest)}
                    onClick={() => run(() => createSwapRequest(desired), () => `Swap request sent for ${groupList(desired)}.`)}>
                    Send swap request
                  </Button>
                </div>
              </>
            )}
          </div>

          {/* Req 36 + 37 */}
          <div className="card">
            <div className="card-header">
              <h2>Requests you can complete</h2>
              <span className="badge badge-primary">{openToMe.length}</span>
            </div>
            <p className="muted">
              Classmates in other groups who want your group. Completing one swaps your whole schedule with theirs.
              {openRequest && ' Withdraw your own open request before completing one.'}
            </p>
            {confirm?.kind === 'complete' && (
              <div className="alert alert-info">
                <div className="row">
                  <span>Complete this swap? You will move to group {openToMe.find((o) => o.requestId === confirm.id)?.currentGroupNumber} and lose your current slots.</span>
                  <Button loading={busy} onClick={() => run(() => completeSwap(confirm.id), (r) => `Swap completed. You are now in group ${r.newGroupNumber}.`)}>
                    Yes, swap
                  </Button>
                  <Button variant="secondary" size="sm" onClick={() => setConfirm(null)}>Cancel</Button>
                </div>
              </div>
            )}
            <Table
              rowKey="requestId"
              columns={[
                { key: 'currentGroupNumber', header: 'You would move to', render: (o) => `Group ${o.currentGroupNumber}` },
                { key: 'daysOff', header: 'Days off there', render: (o) => o.daysOff.join(', ') || 'none' },
                {
                  key: 'actions',
                  header: '',
                  render: (o) => (
                    <div className="row">
                      <Button variant="secondary" size="sm" onClick={() => setPreview(preview === o.requestId ? null : o.requestId)}>
                        {preview === o.requestId ? 'Hide timetable' : 'View timetable'}
                      </Button>
                      <Button size="sm" disabled={Boolean(openRequest)} onClick={() => setConfirm({ kind: 'complete', id: o.requestId })}>
                        Complete swap
                      </Button>
                    </div>
                  ),
                },
              ]}
              rows={openToMe}
              emptyMessage="Nobody has asked to swap into your group right now"
            />
            {preview && openToMe.find((o) => o.requestId === preview) && (
              <div style={{ marginTop: 'var(--space-4)' }}>
                <h3>Group {openToMe.find((o) => o.requestId === preview).currentGroupNumber} timetable</h3>
                <Timetable calendar={openToMe.find((o) => o.requestId === preview).calendar} highlightToday={false} />
              </div>
            )}
          </div>

          <div className="card">
            <h2>Your current group{mine.groupNumber ? ` (${mine.groupNumber})` : ''}</h2>
            <Timetable calendar={mine.calendar} highlightToday={false} />
          </div>
        </>
      )}
    </>
  );
}
