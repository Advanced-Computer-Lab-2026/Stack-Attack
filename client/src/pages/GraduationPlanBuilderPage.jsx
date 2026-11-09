// GraduationPlanBuilderPage.jsx — an Advisor builds one student's graduation plan
// Owner: Member 5 — Graduation plans & exit exams (back end); page by Member 1
//
// Req 103  place every remaining course in one of the next Winter, Spring or Summer terms
// Req 104  edit the plan while it is a draft     Req 105  delete it while it is a draft
// Req 106  save it unfinished as a private draft  Req 107  submit it (read-only afterwards)
// Req 108  request an exit exam for the ONE remaining failed course that can't be placed
// The server checks every rule (seasons, prerequisite order, hour limits) and
// returns the problems, which are listed above the plan.

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import Table from '../components/Table';
import FormInput from '../components/FormInput';
import Button from '../components/Button';
import { getErrorMessage } from '../services/api';
import {
  getPlanningInfo, getPlan, createPlan, updatePlan, deletePlan, submitPlan, requestExitExam, getPlanIssues,
} from '../services/graduationApi';

const termKey = (t) => `${t.season} ${t.academicYear}`;
const STATUS_BADGE = { Draft: 'badge-primary', Submitted: 'badge-warning', Accepted: 'badge-success', Pending: 'badge-warning', Approved: 'badge-success', Rejected: 'badge-danger' };

export default function GraduationPlanBuilderPage() {
  const { studentId } = useParams();
  const [info, setInfo] = useState(null);
  const [plan, setPlan] = useState(null);
  const [planHidden, setPlanHidden] = useState(false); // another advisor's private draft
  const [placement, setPlacement] = useState({}); // courseId -> term key ('' = not placed)
  const [issues, setIssues] = useState([]);
  const [message, setMessage] = useState({ type: '', text: '' });
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [reason, setReason] = useState('');

  const load = useCallback(async () => {
    const data = await getPlanningInfo(studentId);
    setInfo(data);
    let current = null;
    setPlanHidden(false);
    if (data.existingPlan) {
      try {
        current = await getPlan(data.existingPlan._id);
      } catch {
        setPlanHidden(true);
      }
    }
    setPlan(current);
    const map = {};
    current?.terms.forEach((t) => t.courses.forEach((c) => { map[String(c._id ?? c)] = termKey(t); }));
    setPlacement(map);
  }, [studentId]);

  useEffect(() => {
    load()
      .catch((err) => setMessage({ type: 'error', text: getErrorMessage(err) }))
      .finally(() => setLoading(false));
  }, [load]);

  const editable = !planHidden && (!plan || plan.status === 'Draft');
  const courses = info?.remainingCourses ?? [];
  const failedCourse = courses.find((c) => c.previouslyFailed);
  const exitApproved = info?.exitExam?.status === 'Approved';

  const perTerm = useMemo(
    () => (info?.upcomingTerms ?? []).map((t) => {
      const placed = courses.filter((c) => placement[String(c.courseId)] === termKey(t));
      return { ...t, key: termKey(t), placed, hours: placed.reduce((sum, c) => sum + c.creditHours, 0) };
    }),
    [info, courses, placement]
  );
  const unplaced = courses.filter((c) => !placement[String(c.courseId)]);

  const termsBody = () => perTerm.map((t) => ({ season: t.season, academicYear: t.academicYear, courses: t.placed.map((c) => c.courseId) }));

  const act = async (name, action, success) => {
    setBusy(name);
    setIssues([]);
    setMessage({ type: '', text: '' });
    try {
      await action();
      setMessage({ type: 'success', text: success });
      setConfirmDelete(false);
      await load();
    } catch (err) {
      setIssues(getPlanIssues(err));
      setMessage({ type: 'error', text: getErrorMessage(err) });
    } finally {
      setBusy('');
    }
  };

  const save = (asDraft) => act(asDraft ? 'draft' : 'save',
    () => (plan ? updatePlan(plan._id, termsBody(), asDraft) : createPlan(studentId, termsBody(), asDraft)),
    asDraft ? 'Draft saved. Only you can see it.' : 'Plan saved: every rule is met. You can submit it now.');

  if (loading) return <div className="loading-block"><span className="spinner" aria-label="Loading" /></div>;

  return (
    <>
      <div className="page-header">
        <div>
          <h1>Graduation plan{info ? `: ${info.student.fullName}` : ''}</h1>
          {info && (
            <p className="subtitle">
              {info.student.studentId} · {info.student.major} · semester {info.student.currentSemester} · {info.student.academicStanding}
            </p>
          )}
        </div>
        <div className="actions">
          <Link to="/graduation" className="btn btn-secondary">Back to graduation plans</Link>
        </div>
      </div>

      {message.text && <div className={`alert alert-${message.type}`}>{message.text}</div>}
      {issues.length > 0 && (
        <div className="alert alert-error">
          <strong>Fix these before the plan can be saved or submitted:</strong>
          <ul>{issues.map((i) => <li key={i}>{i}</li>)}</ul>
        </div>
      )}

      {info && (
        <>
          <div className="card">
            <div className="card-header">
              <h2>Plan status</h2>
              {plan ? <span className={`badge ${STATUS_BADGE[plan.status]}`}>{plan.status}</span> : <span className="badge badge-primary">No plan yet</span>}
            </div>
            {planHidden && <p>Another advisor has a private draft plan for this student, so it can't be viewed or edited here.</p>}
            {plan?.status === 'Submitted' && <p>Submitted {new Date(plan.submittedAt).toLocaleString()}. It is read-only while the coordinator reviews it.</p>}
            {plan?.status === 'Accepted' && <p>The coordinator accepted this plan. The student can now see it.</p>}
            {plan?.status === 'Draft' && plan.responseNote && (
              <div className="alert alert-info">The coordinator returned this plan: “{plan.responseNote}”. Edit it and submit again.</div>
            )}
            {!plan && !planHidden && <p className="muted">Place each remaining course in a term, then save. You can save an unfinished plan as a private draft.</p>}
          </div>

          <div className="stat-grid">
            {perTerm.map((t) => (
              <div key={t.key} className={`stat ${t.hours > t.creditHourLimit ? 'red' : 'lime'}`}>
                <div className="stat-label">{t.key}</div>
                <div className="stat-value">{t.hours} / {t.creditHourLimit} h</div>
                <div className="stat-hint">
                  semester {t.semester} · {t.placed.length} course{t.placed.length === 1 ? '' : 's'}
                  {t.hours > t.creditHourLimit && ' · over the limit'}
                </div>
              </div>
            ))}
            <div className="stat">
              <div className="stat-label">Not placed yet</div>
              <div className="stat-value">{unplaced.length}</div>
              <div className="stat-hint">of {courses.length} remaining courses</div>
            </div>
          </div>

          <div className="card">
            <div className="card-header">
              <h2>Remaining courses</h2>
              <span className="badge badge-primary">{courses.length}</span>
            </div>
            <Table
              rowKey="courseId"
              columns={[
                { key: 'code', header: 'Course', render: (c) => (<>{c.code}<div className="muted small">{c.name}</div></>) },
                { key: 'creditHours', header: 'Hours' },
                { key: 'offeringSeason', header: 'Offered in', render: (c) => (c.offeringSeason === 'Any' ? 'Any term' : c.offeringSeason) },
                { key: 'prerequisites', header: 'Prerequisites', render: (c) => c.prerequisites.join(', ') || <span className="muted">None</span> },
                {
                  key: 'flags',
                  header: '',
                  render: (c) => c.previouslyFailed && (
                    <span className={`badge ${exitApproved && String(info.exitExam.course) === String(c.courseId) ? 'badge-success' : 'badge-danger'}`}>
                      {exitApproved && String(info.exitExam.course) === String(c.courseId) ? 'Covered by exit exam' : 'Failed before'}
                    </span>
                  ),
                },
                {
                  key: 'term',
                  header: 'Term',
                  render: (c) => (
                    <FormInput as="select" aria-label={`Term for ${c.code}`} disabled={!editable}
                      value={placement[String(c.courseId)] || ''} placeholder="Not placed"
                      onChange={(e) => setPlacement((p) => ({ ...p, [String(c.courseId)]: e.target.value }))}
                      options={perTerm.map((t) => ({ value: t.key, label: t.key }))} />
                  ),
                },
              ]}
              rows={courses}
              emptyMessage="This student has no remaining courses"
            />
            {editable && (
              <div className="row" style={{ marginTop: 'var(--space-4)' }}>
                <Button variant="secondary" loading={busy === 'draft'} onClick={() => save(true)}>Save as draft</Button>
                <Button variant="secondary" loading={busy === 'save'} onClick={() => save(false)}>Check and save plan</Button>
                {plan && (
                  <Button loading={busy === 'submit'}
                    onClick={() => act('submit', () => submitPlan(plan._id), 'Plan submitted. The coordinators were notified.')}>
                    Submit for review
                  </Button>
                )}
                {plan && !confirmDelete && <Button variant="ghost" onClick={() => setConfirmDelete(true)}>Delete plan</Button>}
              </div>
            )}
            {confirmDelete && (
              <div className="alert alert-info" style={{ marginTop: 'var(--space-3)' }}>
                <div className="row">
                  <span>Delete this draft plan? This can't be undone.</span>
                  <Button variant="danger" size="sm" loading={busy === 'delete'}
                    onClick={() => act('delete', () => deletePlan(plan._id), 'Draft plan deleted.')}>Yes, delete</Button>
                  <Button variant="secondary" size="sm" onClick={() => setConfirmDelete(false)}>Cancel</Button>
                </div>
              </div>
            )}
          </div>

          {(info.remainingFailedCount === 1 || info.exitExam) && (
            <div className="card">
              <div className="card-header">
                <h2>Exit exam</h2>
                {info.exitExam && <span className={`badge ${STATUS_BADGE[info.exitExam.status]}`}>{info.exitExam.status}</span>}
              </div>
              {info.exitExam && (
                <p>
                  Latest request: {info.exitExam.status}
                  {info.exitExam.responseNote ? `. Coordinator note: “${info.exitExam.responseNote}”` : ''}
                  {exitApproved && '. The failed course may be left out of the plan.'}
                </p>
              )}
              {info.remainingFailedCount === 1 && failedCourse && (!info.exitExam || info.exitExam.status === 'Rejected') && (
                <>
                  <p className="muted">
                    {failedCourse.code} is this student's only remaining failed course. If it can't be placed in the next
                    three terms, ask the coordinator to replace it with an exit exam.
                  </p>
                  <FormInput label="Why it can't be placed" as="textarea" rows={3} maxLength={1000}
                    value={reason} onChange={(e) => setReason(e.target.value)} />
                  <Button loading={busy === 'exit'} disabled={!reason.trim()}
                    onClick={() => act('exit', () => requestExitExam(studentId, failedCourse.courseId, reason.trim()).then(() => setReason('')),
                      'Exit-exam request sent. The coordinators were notified.')}>
                    Request exit exam for {failedCourse.code}
                  </Button>
                </>
              )}
            </div>
          )}
        </>
      )}
    </>
  );
}
