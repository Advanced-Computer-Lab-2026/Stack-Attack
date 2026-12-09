// SharedPlansPage.jsx — what-if plans that advising students chose to share
//
// Advisors see the plans of their own advising students and can comment, approve, or
// suggest changes. Coordinators see every shared plan and can only read. Approval is advice:
// it does not register the student for anything. The numbers come from the server (the same
// rules the student's planner uses), worked out again each time the plan is opened.

import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import BackLink from '../components/BackLink';
import Button from '../components/Button';
import { RESPONSE_LABEL } from '../components/PlannerSavedPlans';
import { formatDate } from '../constants';
import { getErrorMessage } from '../services/api';
import { getSharedPlan, listSharedPlans, respondToPlan } from '../services/plannerApi';
import '../styles/planner.css';

const RISK_CLASS = { None: 'wi-green', Low: 'wi-amber', Medium: 'wi-amber', High: 'wi-red' };
const WORKLOAD_CLASS = { Light: 'wi-green', Moderate: 'wi-amber', Heavy: 'wi-red' };
const STATUS_BADGE = { new: 'badge-primary', comment: 'badge-info', approved: 'badge-success', changes: 'badge-warning' };
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
const when = (d) => formatDate(d); // "9 Dec 2026", like the rest of the app

function Detail({ id, onChanged }) {
  const [plan, setPlan] = useState(null);
  const [error, setError] = useState('');
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    setError('');
    getSharedPlan(id).then(setPlan).catch((err) => setError(getErrorMessage(err)));
  }, [id]);

  useEffect(() => {
    setPlan(null);
    load();
  }, [load]);

  const send = async (status) => {
    setBusy(true);
    setError('');
    try {
      await respondToPlan(id, status, text);
      setText('');
      load();
      onChanged();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  if (error && !plan) return <div className="alert alert-error">{error}</div>;
  if (!plan) return <div className="card muted">Loading the plan…</div>;

  const { result, student } = plan;
  const g = result.graduation;
  const graduationSub = g.deltaTerms === null ? 'not all courses fit' : g.deltaTerms === 0 ? 'on the original date' : g.deltaTerms < 0 ? `${plural(Math.abs(g.deltaTerms), 'term')} earlier` : `${plural(g.deltaTerms, 'term')} later`;

  return (
    <div className="card" style={{ marginTop: 'var(--space-4)' }}>
      <h3 style={{ marginTop: 0 }}>{plan.name}</h3>
      <p className="muted small" style={{ marginTop: 0 }}>
        {student.name} ({student.studentId}) · {student.major} · semester {student.currentSemester} · GPA {student.gpa ?? '—'} · {student.earnedHours} hours earned · shared {when(plan.sharedAt)}
      </p>

      <div className="stat-grid">
        <div className="stat"><div className="stat-label">Graduation</div><div className="stat-value wi-value-sm">{g.label ?? 'Later than shown'}</div><div className="stat-hint">{graduationSub}</div></div>
        <div className="stat"><div className="stat-label">Estimated GPA after next term</div><div className="stat-value">{result.gpa.likely.toFixed(2)}</div><div className="stat-hint">range {result.gpa.best.toFixed(2)} to {result.gpa.worst.toFixed(2)}</div></div>
        <div className="stat"><div className="stat-label">Probation risk</div><div className={`stat-value wi-value-sm ${RISK_CLASS[result.risk]}`}>{result.risk}</div><div className="stat-hint">line at {result.gpa.line.toFixed(2)}</div></div>
      </div>

      {result.terms.filter((t) => t.hours > 0).map((t) => (
        <div key={t.index} className="wi-termrow">
          <div>{t.label}<div className={`small ${t.over ? 'wi-red' : 'muted'}`} style={{ fontWeight: 400 }}>{t.hours} / {t.limit} h · <span className={WORKLOAD_CLASS[t.workload]} style={{ fontWeight: 600 }}>{t.workload}</span></div></div>
          <div>{t.courseIds.map((cid) => <span key={cid} className="wi-chip" title={plan.courses[cid]?.name}>{plan.courses[cid]?.code}</span>)}</div>
        </div>
      ))}

      <h4>What this means</h4>
      {result.messages.map((m, i) => <div key={i} className={`wi-msg ${m.level}`}>{m.text}</div>)}

      <h4>Responses</h4>
      {plan.responses.length === 0 && <p className="muted small" style={{ marginTop: 0 }}>No response yet.</p>}
      {plan.responses.map((r, i) => (
        <div key={i} className={`wi-response ${r.status}`}>
          <strong>{RESPONSE_LABEL[r.status]}</strong> <span className="muted small">{r.by}, {when(r.at)}</span>
          {r.text && <div>{r.text}</div>}
        </div>
      ))}

      {error && <div className="alert alert-error">{error}</div>}

      {plan.canRespond ? (
        <div style={{ marginTop: 'var(--space-3)' }}>
          <textarea className="input" rows={3} maxLength={1000} value={text} onChange={(e) => setText(e.target.value)} placeholder="A note for the student (required for a comment or suggested changes)" aria-label="Note for the student" />
          <div className="wi-actions" style={{ marginTop: 8 }}>
            <Button size="sm" variant="secondary" onClick={() => send('comment')} disabled={busy || !text.trim()}>Add comment</Button>
            <Button size="sm" variant="secondary" onClick={() => send('changes')} disabled={busy || !text.trim()}>Suggest changes</Button>
            <Button size="sm" onClick={() => send('approved')} disabled={busy}>Approve</Button>
          </div>
          <p className="muted small" style={{ marginBottom: 0 }}>Approving is advice only. It does not register the student for anything. The student is notified.</p>
        </div>
      ) : (
        <p className="muted small">Coordinators can read shared plans. Only the student's advisor can respond.</p>
      )}
    </div>
  );
}

export default function SharedPlansPage() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [params, setParams] = useSearchParams();
  const open = params.get('plan');

  const refresh = useCallback(() => {
    listSharedPlans().then(setData).catch((err) => setError(getErrorMessage(err)));
  }, []);

  useEffect(refresh, [refresh]);

  return (
    <div className="wi">
      <BackLink to="/home">Back to home</BackLink>
      <div className="page-header">
        <div>
          <h1>Shared plans</h1>
          <p className="subtitle">What-if plans that advising students chose to share. Students decide what to share, and can stop at any time.</p>
        </div>
      </div>

      {error && <div className="alert alert-error">{error}</div>}
      {!data && !error && <div className="card muted">Loading…</div>}
      {data && data.plans.length === 0 && <div className="card muted">No student has shared a plan with you yet.</div>}

      {data && data.plans.length > 0 && (
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th>Student</th><th>Plan</th><th>Shared</th><th>Status</th></tr></thead>
            <tbody>
              {data.plans.map((p) => (
                <tr key={p.id} className="clickable" onClick={() => setParams({ plan: p.id })} aria-selected={open === p.id}>
                  <td><strong>{p.student.name}</strong> <span className="muted small">{p.student.studentId} · {p.student.major} · semester {p.student.currentSemester}</span></td>
                  <td>{p.name}</td>
                  <td>{when(p.sharedAt)}</td>
                  <td><span className={`badge ${STATUS_BADGE[p.latest ? p.latest.status : 'new']}`}>{p.latest ? RESPONSE_LABEL[p.latest.status] : 'New'}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {open && data?.plans.some((p) => p.id === open) && <Detail id={open} onChanged={refresh} />}
    </div>
  );
}
