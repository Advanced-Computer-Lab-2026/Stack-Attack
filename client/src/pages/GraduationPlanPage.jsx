// GraduationPlanPage.jsx — graduation plans and exit-exam requests
// Owner: Member 5 — Graduation plans & exit exams (back end); page by Member 1
//
// Advisor:     my advising students -> open one to build their plan (Req 103-107),
//              and the exit-exam requests I sent with their decisions (Req 108)
//              and the plans I submitted with their decisions (Req 110, Member 7)
// Coordinator: review submitted plans: search, filter, accept or reject (Req 110-113, Member 7),
//              and decide exit-exam requests with a response note (Req 109).

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Table from '../components/Table';
import FormInput from '../components/FormInput';
import Button from '../components/Button';
import IconButton from '../components/IconButton';
import { useAuth } from '../context/AuthContext';
import { getErrorMessage } from '../services/api';
import { listAdvisingStudents } from '../services/advisingApi';
import { listExitExams, decideExitExam } from '../services/graduationApi';
import GraduationPlanReview from '../components/GraduationPlanReview';
import { statusBadgeClass } from '../constants';
import BackLink from '../components/BackLink';
import FilterBar from '../components/FilterBar';

const formatDate = (value) => (value ? new Date(value).toLocaleString() : '—');

function ExitExamTable({ items, loading, onDecide }) {
  return (
    <Table
      columns={[
        { key: 'createdAt', header: 'Requested', render: (r) => formatDate(r.createdAt) },
        { key: 'student', header: 'Student', render: (r) => (<>{r.student?.fullName}<div className="muted small nowrap">{r.student?.studentId}</div></>) },
        { key: 'course', header: 'Course', render: (r) => (r.course ? <><span className="nowrap">{r.course.code}</span><div className="muted small">{r.course.name}</div></> : '—') },
        { key: 'advisor', header: 'Advisor', render: (r) => r.advisor?.fullName ?? '—' },
        { key: 'reason', header: 'Reason' },
        { key: 'status', header: 'Status', render: (r) => <span className={`badge ${statusBadgeClass(r.status)}`}>{r.status}</span> },
        { key: 'responseNote', header: 'Coordinator note', render: (r) => r.responseNote || <span className="muted">—</span> },
        ...(onDecide
          ? [{ key: 'actions', header: '', render: (r) => r.status === 'Pending' && <Button size="sm" onClick={() => onDecide(r)}>Decide</Button> }]
          : []),
      ]}
      rows={items}
      loading={loading}
      emptyMessage="No exit-exam requests"
    />
  );
}

function CoordinatorView() {
  const [status, setStatus] = useState('Pending');
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [deciding, setDeciding] = useState(null); // the request being decided
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState({ type: '', text: '' });

  const load = useCallback(() => {
    setLoading(true);
    return listExitExams(status ? { status } : {})
      .then((d) => setItems(d.items))
      .catch((err) => setMessage({ type: 'error', text: getErrorMessage(err) }))
      .finally(() => setLoading(false));
  }, [status]);

  useEffect(() => {
    load();
  }, [load]);

  const decide = async (decision) => {
    if (!note.trim()) {
      setMessage({ type: 'error', text: 'Write a response note for the advisor and the student.' });
      return;
    }
    setBusy(true);
    try {
      await decideExitExam(deciding._id, decision, note.trim());
      setMessage({ type: 'success', text: `Exit-exam request for ${deciding.student?.fullName} ${decision.toLowerCase()}. The advisor and student were notified.` });
      setDeciding(null);
      setNote('');
      await load();
    } catch (err) {
      setMessage({ type: 'error', text: getErrorMessage(err) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <GraduationPlanReview isCoordinator />
      {message.text && <div className={`alert alert-${message.type}`}>{message.text}</div>}
      <div className="card">
        <div className="card-header">
          <h2>Exit-exam requests</h2>
        </div>
        {/* the same filter icon as every other list (Pending is chosen at first) */}
        <FilterBar
          filters={[{ key: 'status', label: 'Status', options: ['Pending', 'Approved', 'Rejected'].map((value) => ({ value })) }]}
          values={{ status }}
          onChange={(_, value) => setStatus(value)}
          onClear={() => setStatus('')}
          count={items.length}
          noun="request"
          loading={loading}
        />
        {deciding && (
          <section className="decide-panel" aria-label="Decide this exit-exam request">
            <div className="decide-panel-head">
              <h3>Decide: {deciding.student?.fullName}</h3>
              <IconButton icon="close" label="Close" onClick={() => { setDeciding(null); setNote(''); }} />
            </div>
            <dl className="details">
              <div><dt>Student ID</dt><dd>{deciding.student?.studentId ?? '—'}</dd></div>
              <div><dt>Course</dt><dd>{deciding.course?.code} {deciding.course?.name}</dd></div>
              <div><dt>Advisor</dt><dd>{deciding.advisor?.fullName ?? '—'}</dd></div>
            </dl>
            <p className="decide-panel-reason"><span className="muted">Reason:</span> {deciding.reason}</p>
            <FormInput
              label="Response note (required)"
              as="textarea"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              rows={3}
              maxLength={1000}
              hint="The advisor and student see it with the decision."
            />
            <div className="row">
              <Button variant="secondary" loading={busy} disabled={busy || !note.trim()} onClick={() => decide('Approved')}>Approve</Button>
              <Button variant="danger" loading={busy} disabled={busy || !note.trim()} onClick={() => decide('Rejected')}>Reject</Button>
            </div>
          </section>
        )}
        <ExitExamTable items={items} loading={loading} onDecide={(r) => { setDeciding(r); setNote(''); setMessage({ type: '', text: '' }); }} />
      </div>
    </>
  );
}

function AdvisorView() {
  const navigate = useNavigate();
  const [mineOnly, setMineOnly] = useState(true);
  const [search, setSearch] = useState('');
  const [students, setStudents] = useState([]);
  const [exams, setExams] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    setLoading(true);
    Promise.all([listAdvisingStudents(mineOnly ? { advisor: 'me' } : {}), listExitExams()])
      .then(([s, e]) => {
        setStudents(s.items);
        setExams(e.items);
        setError('');
      })
      .catch((err) => setError(getErrorMessage(err)))
      .finally(() => setLoading(false));
  }, [mineOnly]);

  const shown = useMemo(() => {
    const text = search.trim().toLowerCase();
    return students.filter((s) => !text || [s.fullName, s.studentId, s.email].some((v) => v?.toLowerCase().includes(text)));
  }, [students, search]);

  return (
    <>
      {error && <div className="alert alert-error">{error}</div>}
      <div className="card">
        <div className="card-header">
          <h2>Advising students</h2>
          <label className="checkbox">
            <input type="checkbox" checked={mineOnly} onChange={(e) => setMineOnly(e.target.checked)} />
            Only my assigned students
          </label>
        </div>
        <FormInput label="Search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Name, GUC email or student ID" />
        <Table
          columns={[
            { key: 'studentId', header: 'Student ID' },
            { key: 'fullName', header: 'Name' },
            { key: 'major', header: 'Major' },
            { key: 'currentSemester', header: 'Semester' },
            { key: 'advisor', header: 'Advisor', render: (s) => s.advisor?.fullName ?? <span className="muted">—</span> },
            { key: 'open', header: '', render: () => <span className="muted small">Open plan →</span> },
          ]}
          rows={shown}
          loading={loading}
          emptyMessage={mineOnly ? 'You have no assigned advising students' : 'No advising students'}
          onRowClick={(s) => navigate(`/graduation/students/${s._id}`)}
        />
      </div>
      <GraduationPlanReview />
      <div className="card">
        <div className="card-header">
          <h2>My exit-exam requests</h2>
          <span className="badge badge-primary">{exams.length}</span>
        </div>
        <ExitExamTable items={exams} loading={loading} />
      </div>
    </>
  );
}

export default function GraduationPlanPage() {
  const { user } = useAuth();
  const isCoordinator = user?.role === 'coordinator';
  return (
    <>
      <BackLink to="/home">Back to home</BackLink>
      <div className="page-header">
        <div>
          <h1>Graduation plans</h1>
          <p className="subtitle">
            {isCoordinator
              ? 'Review submitted graduation plans and decide exit-exam requests. Every decision needs a note.'
              : 'Plan every remaining course of an advising student over the next three terms, or request an exit exam.'}
          </p>
        </div>
      </div>
      {isCoordinator ? <CoordinatorView /> : <AdvisorView />}
    </>
  );
}
