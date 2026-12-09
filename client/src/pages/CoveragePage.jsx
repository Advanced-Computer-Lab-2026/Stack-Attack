// CoveragePage.jsx — the Coordinator's view of advisor cover (Sprint 3 extra feature, Member 3)
//
//  - Covers: every student covered right now; the ones nobody could take are listed first.
//    Move any of them to a chosen advisor.
//  - Absences: who is away or busy, now and next; end one early.
//  - Workload: every advisor's workload score and how many students they cover.
//  - Mark an advisor away (for example when they call in sick); the cover limit and decline window.

import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import BackLink from '../components/BackLink';
import Button from '../components/Button';
import FormInput from '../components/FormInput';
import Table from '../components/Table';
import { formatDate } from '../constants';
import { getErrorMessage } from '../services/api';
import { getCoverOverview, moveCover, createAbsence, endAbsence, saveCoverSettings } from '../services/coverApi';
import { COVER_BADGE, ABSENCE_BADGE, PLAIN_CASE } from './AvailabilityPage';

function MoveControl({ c, workload, onDone }) {
  const [advisorId, setAdvisorId] = useState('');
  const [busy, setBusy] = useState(false);
  const choices = workload
    .filter((w) => !w.away && String(w.advisor._id) !== String(c.originalAdvisor?._id) && String(w.advisor._id) !== String(c.coveringAdvisor?._id))
    .sort((x, y) => x.score - y.score);
  const move = async () => {
    setBusy(true);
    try {
      const { next } = await moveCover(c._id, advisorId);
      onDone(`${c.student?.fullName} is now covered by ${next.coveringAdvisor?.fullName}.`);
    } catch (err) {
      onDone(getErrorMessage(err), true);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="row" style={{ flexWrap: 'nowrap', gap: '0.5rem' }}>
      <select className="input" style={{ minWidth: '11rem' }} value={advisorId} onChange={(e) => setAdvisorId(e.target.value)} aria-label={`Move ${c.student?.fullName} to`}>
        <option value="">Move to…</option>
        {choices.map((w) => (
          <option key={w.advisor._id} value={w.advisor._id}>
            {w.advisor.fullName} (workload {w.score}{w.atLimit ? ', at limit' : ''})
          </option>
        ))}
      </select>
      <Button size="sm" disabled={!advisorId} loading={busy} onClick={move}>Move</Button>
    </div>
  );
}

function MarkAwayCard({ data, onDone }) {
  const [advisorId, setAdvisorId] = useState('');
  const [type, setType] = useState('Sick leave');
  const [endDate, setEndDate] = useState('');
  const [startDate, setStartDate] = useState('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const away = new Set(data.absences.filter((a) => ['Active', 'Scheduled'].includes(a.status)).map((a) => String(a.advisor?._id)));
  const submit = async () => {
    setBusy(true);
    try {
      const { result } = await createAbsence({ advisorId, type, startDate: type === 'Sick leave' ? null : startDate, endDate: endDate || null, reason });
      onDone(result ? `Marked away. ${result.covered} covered${result.needsCover ? `, ${result.needsCover} need cover` : ''}.` : 'Absence scheduled.');
      setAdvisorId('');
    } catch (err) {
      onDone(getErrorMessage(err), true);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="card">
      <h2>Mark an advisor away</h2>
      <div className="grid-3">
        <FormInput
          label="Advisor"
          as="select"
          name="advisorId"
          value={advisorId}
          placeholder="Choose an advisor"
          onChange={(e) => setAdvisorId(e.target.value)}
          options={data.workload.filter((w) => !away.has(String(w.advisor._id))).map((w) => ({ value: w.advisor._id, label: w.advisor.fullName }))}
        />
        <FormInput label="Type" as="select" name="type" value={type} onChange={(e) => setType(e.target.value)} options={data.types.map((t) => ({ value: t, label: t }))} />
        {type !== 'Sick leave' && <FormInput label="First day away" type="date" name="startDate" value={startDate} onChange={(e) => setStartDate(e.target.value)} />}
        <FormInput label={type === 'Sick leave' ? 'Last day away (optional)' : 'Last day away'} type="date" name="endDate" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
      </div>
      <FormInput label="Reason (optional, private)" name="reason" maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} />
      <Button loading={busy} disabled={!advisorId || (type !== 'Sick leave' && (!startDate || !endDate))} onClick={submit}>
        Mark away
      </Button>
    </div>
  );
}

function SettingsCard({ settings, onDone }) {
  const [max, setMax] = useState(settings.maxCoverLoad);
  const [hours, setHours] = useState(settings.declineWindowHours);
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    try {
      await saveCoverSettings({ maxCoverLoad: Number(max), declineWindowHours: Number(hours) });
      onDone('Cover settings saved.');
    } catch (err) {
      onDone(getErrorMessage(err), true);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="card">
      <h2>Cover settings</h2>
      <div className="grid-2">
        <FormInput label="Most students one advisor may cover" type="number" min="1" max="50" name="max" value={max} onChange={(e) => setMax(e.target.value)} />
        <FormInput label="Hours to decline a cover" type="number" min="1" max="168" name="hours" value={hours} onChange={(e) => setHours(e.target.value)} />
      </div>
      <Button variant="secondary" loading={busy} onClick={save}>Save settings</Button>
    </div>
  );
}

export default function CoveragePage() {
  const [data, setData] = useState(null);
  const [tab, setTab] = useState('covers');
  const [message, setMessage] = useState(null);

  const load = useCallback(() => {
    getCoverOverview()
      .then(setData)
      .catch((err) => setMessage({ text: getErrorMessage(err), error: true }));
  }, []);
  useEffect(load, [load]);

  const done = (text, error = false) => {
    setMessage({ text, error });
    if (!error) load();
  };

  const covers = data ? [...data.assignments].sort((x, y) => (y.status === 'Needs cover') - (x.status === 'Needs cover')) : [];
  const needs = covers.filter((c) => c.status === 'Needs cover').length;

  return (
    <>
      <BackLink to="/home">Back to home</BackLink>
      <div className="page-header">
        <div>
          <h1>Advisor cover</h1>
          <p className="subtitle">Advisors who are away, the students covering advisors took over, and everyone&apos;s workload.</p>
        </div>
      </div>
      {message && <div className={`alert ${message.error ? 'alert-error' : 'alert-success'}`}>{message.text}</div>}
      {needs > 0 && <div className="alert alert-error">{needs} student{needs === 1 ? ' needs' : 's need'} cover: no advisor was free. Move them below.</div>}
      {!data && <span className="spinner" aria-label="Loading" />}

      {data && (
        <>
          <div className="tabs" role="tablist">
            {[
              ['covers', `Covers (${covers.length})`],
              ['absences', 'Absences'],
              ['workload', 'Workload'],
              ['manage', 'Mark away & settings'],
            ].map(([key, label]) => (
              <button key={key} type="button" role="tab" aria-selected={tab === key} className={`tab${tab === key ? ' active' : ''}`} onClick={() => setTab(key)}>
                {label}
              </button>
            ))}
          </div>

          {tab === 'covers' && (
            <div className="card">
              <Table
                columns={[
                  { key: 'student', header: 'Student', render: (c) => <Link to={`/cover/${c._id}`}>{c.student?.fullName} ({c.student?.studentId})</Link> },
                  { key: 'original', header: 'Advisor away', render: (c) => c.originalAdvisor?.fullName },
                  { key: 'covering', header: 'Covered by', render: (c) => c.coveringAdvisor?.fullName ?? <span className="muted">Nobody yet</span> },
                  { key: 'status', header: 'Status', render: (c) => <span className={`badge ${COVER_BADGE[c.status] ?? ''}`} style={PLAIN_CASE}>{c.status}</span> },
                  { key: 'move', header: 'Move', render: (c) => <MoveControl c={c} workload={data.workload} onDone={done} /> },
                ]}
                rows={covers}
                emptyMessage="No advisor is away right now"
              />
            </div>
          )}

          {tab === 'absences' && (
            <div className="card">
              <Table
                columns={[
                  { key: 'advisor', header: 'Advisor', render: (a) => a.advisor?.fullName },
                  { key: 'type', header: 'Type' },
                  { key: 'startDate', header: 'From', render: (a) => formatDate(a.startDate) },
                  { key: 'endDate', header: 'Last day', render: (a) => (a.endDate ? formatDate(a.endDate) : 'Not known') },
                  { key: 'reason', header: 'Reason', render: (a) => a.reason || <span className="muted">—</span> },
                  { key: 'status', header: 'Status', render: (a) => <span className={`badge ${ABSENCE_BADGE[a.status] ?? ''}`} style={PLAIN_CASE}>{a.status}</span> },
                  {
                    key: 'end',
                    header: '',
                    render: (a) =>
                      a.status === 'Active' ? (
                        <Button size="sm" variant="secondary" onClick={() => endAbsence(a._id).then(() => done(`${a.advisor?.fullName}'s absence ended; students returned.`)).catch((e) => done(getErrorMessage(e), true))}>
                          End now
                        </Button>
                      ) : null,
                  },
                ]}
                rows={data.absences}
                emptyMessage="No absences in the last 30 days"
              />
            </div>
          )}

          {tab === 'workload' && (
            <div className="card">
              <p className="muted" style={{ marginTop: 0 }}>
                Workload = assigned students + open drafts + pending slot changes + 2 × open High-risk cases. New covers go to the lowest score.
              </p>
              <Table
                columns={[
                  { key: 'advisor', header: 'Advisor', render: (w) => w.advisor.fullName },
                  { key: 'score', header: 'Workload' },
                  { key: 'students', header: 'Students' },
                  { key: 'drafts', header: 'Open drafts' },
                  { key: 'slotChanges', header: 'Slot changes' },
                  { key: 'highRisk', header: 'High risk' },
                  { key: 'covering', header: 'Covering', render: (w) => `${w.covering}${w.atLimit ? ' (limit)' : ''}` },
                  { key: 'away', header: 'Away', render: (w) => (w.away ? <span className="badge badge-warning" style={PLAIN_CASE}>{w.away}</span> : '—') },
                ]}
                rows={[...data.workload].map((w) => ({ ...w, _id: w.advisor._id })).sort((x, y) => x.score - y.score)}
              />
            </div>
          )}

          {tab === 'manage' && (
            <div className="grid-2">
              <MarkAwayCard data={data} onDone={done} />
              <SettingsCard settings={data.settings} onDone={done} />
            </div>
          )}
        </>
      )}
    </>
  );
}
