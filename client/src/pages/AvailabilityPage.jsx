// AvailabilityPage.jsx — an Advisor's availability (Sprint 3 extra feature: advisor cover, Member 3)
//
//  - Mark yourself away: sick leave (starts now, end date optional), planned leave, or a busy
//    period (you keep your students but get no cover students). Leave handover notes: one for
//    everyone and one per student.
//  - While away: who covers each of your students; edit the notes; "I'm back" ends the absence
//    and every student returns to you.
//  - Students you are covering for others: open the handover, see the decline deadline.

import { useCallback, useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import Button from '../components/Button';
import FormInput from '../components/FormInput';
import Table from '../components/Table';
import BackLink from '../components/BackLink';
import { formatDate } from '../constants';
import { getErrorMessage } from '../services/api';
import { getMyCover, createAbsence, updateAbsenceNotes, endAbsence, cancelAbsence } from '../services/coverApi';

const formatDateTime = (v) => (v ? new Date(v).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' }) : '—');
// .badge capitalises every word ("Away Now"): keep the sentence case of these labels
export const PLAIN_CASE = { textTransform: 'none' };
export const COVER_BADGE = { Active: 'badge-success', 'Needs cover': 'badge-danger', Returned: '', Ended: '', Declined: 'badge-warning', Reassigned: '' };
export const ABSENCE_BADGE = { Active: 'badge-warning', Scheduled: 'badge-info', Ended: '', Cancelled: '' };
const TYPE_HINT = {
  'Sick leave': 'Starts today. Leave the end date empty if you do not know it yet; press "I\'m back" when you return.',
  'Planned leave': 'Starts by itself on the start date and ends after the last day.',
  'Busy period': 'You keep your own students, but you are not given anyone else\'s while busy.',
};

// The handover notes form (general + one per student); used to create and to edit
function NotesFields({ students, general, setGeneral, notes, setNotes }) {
  return (
    <>
      <FormInput
        label="Handover note for every covering advisor (optional)"
        as="textarea"
        name="generalNote"
        rows={3}
        maxLength={2000}
        value={general}
        onChange={(e) => setGeneral(e.target.value)}
        placeholder="e.g. Most of my students have their drafts started; check preferences before adding courses."
      />
      {students.length > 0 && (
        <details>
          <summary style={{ cursor: 'pointer', fontWeight: 700, margin: '0.25rem 0 0.75rem' }}>
            Notes about individual students (optional)
          </summary>
          {students.map((s) => (
            <FormInput
              key={s._id}
              label={`${s.fullName} (${s.studentId})`}
              as="textarea"
              name={`note-${s._id}`}
              rows={2}
              maxLength={2000}
              value={notes[s._id] ?? ''}
              onChange={(e) => setNotes((n) => ({ ...n, [s._id]: e.target.value }))}
            />
          ))}
        </details>
      )}
    </>
  );
}

function MarkAwayForm({ data, onDone }) {
  const [type, setType] = useState('Sick leave');
  const [startDate, setStartDate] = useState(data.today);
  const [endDate, setEndDate] = useState('');
  const [reason, setReason] = useState('');
  const [general, setGeneral] = useState('');
  const [notes, setNotes] = useState({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const submit = async () => {
    setBusy(true);
    setError('');
    try {
      const result = await createAbsence({
        type,
        startDate: type === 'Sick leave' ? data.today : startDate,
        endDate: endDate || null,
        reason,
        generalNote: general,
        studentNotes: Object.entries(notes).map(([student, note]) => ({ student, note })),
      });
      const r = result.result;
      onDone(
        r
          ? `You are marked away. ${r.covered} student${r.covered === 1 ? ' is' : 's are'} covered${r.needsCover ? `; ${r.needsCover} wait for the Coordinator` : ''}.`
          : 'Your absence is scheduled. Your students will be covered on the start date.'
      );
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="card">
      <h2>Mark yourself away</h2>
      {error && <div className="alert alert-error">{error}</div>}
      <div className="grid-3">
        <FormInput label="Type" as="select" name="type" value={type} onChange={(e) => setType(e.target.value)} options={data.types.map((t) => ({ value: t, label: t }))} />
        {type !== 'Sick leave' && (
          <FormInput label="First day away" type="date" name="startDate" min={data.today} value={startDate} onChange={(e) => setStartDate(e.target.value)} />
        )}
        <FormInput
          label={type === 'Sick leave' ? 'Last day away (optional)' : 'Last day away'}
          type="date"
          name="endDate"
          min={type === 'Sick leave' ? data.today : startDate}
          value={endDate}
          onChange={(e) => setEndDate(e.target.value)}
        />
      </div>
      <p className="muted" style={{ marginTop: 0 }}>{TYPE_HINT[type]}</p>
      <FormInput
        label="Reason (optional, private)"
        name="reason"
        maxLength={500}
        value={reason}
        onChange={(e) => setReason(e.target.value)}
        hint="Only the Coordinator sees this. Students are only told that you are away."
      />
      {type !== 'Busy period' && <NotesFields students={data.myStudents} general={general} setGeneral={setGeneral} notes={notes} setNotes={setNotes} />}
      <Button loading={busy} disabled={type !== 'Sick leave' && !endDate} onClick={submit}>
        {type === 'Sick leave' ? 'Mark me away now' : type === 'Busy period' ? 'Save busy period' : 'Schedule leave'}
      </Button>
    </div>
  );
}

function CurrentAbsence({ data, onDone }) {
  const a = data.current;
  const [general, setGeneral] = useState(a.generalNote ?? '');
  const [notes, setNotes] = useState(a.studentNotes ?? {});
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState('');
  // while away, notes are about the students being covered (they are no longer "my students")
  const covered = data.myStudentsCovered.map((c) => c.student).filter(Boolean);
  const noteStudents = a.status === 'Active' ? covered : data.myStudents;

  const run = async (kind, call, message) => {
    setBusy(kind);
    setError('');
    try {
      await call();
      onDone(message);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="card">
      <div className="card-header">
        <h2>
          {a.type} <span className={`badge ${ABSENCE_BADGE[a.status] ?? ''}`} style={PLAIN_CASE}>{a.status === 'Active' ? 'Away now' : 'Scheduled'}</span>
        </h2>
        <div className="row">
          {a.status === 'Active' ? (
            <Button loading={busy === 'end'} onClick={() => run('end', () => endAbsence(a._id), 'Welcome back! Your students are returned to you.')}>
              I&apos;m back
            </Button>
          ) : (
            <Button variant="secondary" loading={busy === 'cancel'} onClick={() => run('cancel', () => cancelAbsence(a._id), 'Absence cancelled.')}>
              Cancel absence
            </Button>
          )}
        </div>
      </div>
      {error && <div className="alert alert-error">{error}</div>}
      <dl className="details">
        <div><dt>From</dt><dd>{formatDate(a.startDate)}</dd></div>
        <div><dt>Last day away</dt><dd>{a.endDate ? formatDate(a.endDate) : 'Not known yet'}</dd></div>
        {a.reason && <div><dt>Reason (private)</dt><dd>{a.reason}</dd></div>}
      </dl>
      {a.type !== 'Busy period' && (
        <>
          <h3 style={{ margin: '1rem 0 0.5rem' }}>Handover notes</h3>
          <NotesFields students={noteStudents} general={general} setGeneral={setGeneral} notes={notes} setNotes={setNotes} />
          <Button
            variant="secondary"
            loading={busy === 'notes'}
            onClick={() =>
              run(
                'notes',
                () => updateAbsenceNotes(a._id, { generalNote: general, studentNotes: Object.entries(notes).map(([student, note]) => ({ student, note })) }),
                'Notes saved. Covering advisors see them in the handover.'
              )
            }
          >
            Save notes
          </Button>
        </>
      )}
    </div>
  );
}

export default function AvailabilityPage() {
  const location = useLocation();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(location.state?.message ?? ''); // e.g. after declining a cover

  const load = useCallback(() => {
    getMyCover()
      .then((d) => {
        setData(d);
        setError('');
      })
      .catch((err) => setError(getErrorMessage(err)));
  }, []);
  useEffect(load, [load]);

  const done = (message) => {
    setSuccess(message);
    load();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const hasCurrent = data?.current?.status === 'Active' || data?.current?.status === 'Scheduled';

  return (
    <>
      <BackLink to="/home">Back to home</BackLink>
      <div className="page-header">
        <div>
          <h1>My availability</h1>
          <p className="subtitle">Away or too busy? Your students are covered by the least busy advisors and come back to you when you return.</p>
        </div>
      </div>
      {error && <div className="alert alert-error">{error}</div>}
      {success && <div className="alert alert-success">{success}</div>}
      {!data && !error && <span className="spinner" aria-label="Loading" />}

      {data && (hasCurrent ? <CurrentAbsence key={data.current._id} data={data} onDone={done} /> : <MarkAwayForm data={data} onDone={done} />)}

      {data && data.myStudentsCovered.length > 0 && (
        <div className="card">
          <h2>Who covers my students</h2>
          <Table
            columns={[
              { key: 'student', header: 'Student', render: (c) => `${c.student?.fullName} (${c.student?.studentId})` },
              { key: 'covering', header: 'Covered by', render: (c) => c.coveringAdvisor?.fullName ?? <span className="muted">Waiting for the Coordinator</span> },
              { key: 'status', header: 'Status', render: (c) => <span className={`badge ${COVER_BADGE[c.status] ?? ''}`} style={PLAIN_CASE}>{c.status}</span> },
              { key: 'summary', header: 'Their notes', render: (c) => c.returnSummary || <span className="muted">—</span> },
            ]}
            rows={data.myStudentsCovered}
            emptyMessage="None"
          />
        </div>
      )}

      {data && (
        <div className="card">
          <h2>Students I am covering</h2>
          <Table
            columns={[
              { key: 'student', header: 'Student', render: (c) => `${c.student?.fullName} (${c.student?.studentId})` },
              { key: 'for', header: 'For', render: (c) => c.originalAdvisor?.fullName },
              { key: 'status', header: 'Status', render: (c) => <span className={`badge ${COVER_BADGE[c.status] ?? ''}`} style={PLAIN_CASE}>{c.status}</span> },
              {
                key: 'decline',
                header: 'Can decline until',
                render: (c) => (c.canDecline ? formatDateTime(c.declineDeadline) : <span className="muted">—</span>),
              },
              { key: 'open', header: '', render: (c) => <Link to={`/cover/${c._id}`}>Open handover</Link> },
            ]}
            rows={data.coveringForOthers}
            emptyMessage="You are not covering anyone"
          />
        </div>
      )}

      {data && data.absences.filter((a) => ['Ended', 'Cancelled'].includes(a.status)).length > 0 && (
        <div className="card">
          <h2>Past absences</h2>
          <Table
            columns={[
              { key: 'type', header: 'Type' },
              { key: 'startDate', header: 'From', render: (a) => formatDate(a.startDate) },
              { key: 'endDate', header: 'Last day', render: (a) => formatDate(a.endDate) },
              { key: 'status', header: 'Status', render: (a) => <span className={`badge ${ABSENCE_BADGE[a.status] ?? ''}`} style={PLAIN_CASE}>{a.status}</span> },
              { key: 'endedAt', header: 'Ended', render: (a) => (a.status === 'Cancelled' ? <span className="muted">Cancelled before it started</span> : formatDateTime(a.endedAt)) },
            ]}
            rows={data.absences.filter((a) => ['Ended', 'Cancelled'].includes(a.status))}
          />
        </div>
      )}
    </>
  );
}
