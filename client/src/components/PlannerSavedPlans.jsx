// PlannerSavedPlans.jsx — keep what-if plans and compare them side by side
//
// Part of the What-if planner. Saved plans are private to the student. Only the choices are
// saved; the numbers shown here come from the server again every time, so they always follow
// the current rules.

import { useCallback, useEffect, useState } from 'react';
import Button from './Button';
import { formatDate } from '../constants';
import { getErrorMessage } from '../services/api';
import { deletePlan, listSavedPlans, renamePlan, savePlan, shareScenario, unshareScenario } from '../services/plannerApi';

const MAX_COMPARE = 3;
const RISK_CLASS = { None: 'wi-green', Low: 'wi-amber', Medium: 'wi-amber', High: 'wi-red' };
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
export const RESPONSE_LABEL = { comment: 'Comment', approved: 'Approved', changes: 'Changes suggested' };

const graduationText = (g) => {
  if (!g || g.deltaTerms === null) return { main: 'Later than shown', sub: 'not all courses fit' };
  const sub = g.deltaTerms === 0 ? 'on the original date' : g.deltaTerms < 0 ? `${plural(Math.abs(g.deltaTerms), 'term')} earlier` : `${plural(g.deltaTerms, 'term')} later`;
  return { main: g.label, sub };
};

const heaviest = (result) => result.terms.filter((t) => t.hours > 0).reduce((a, b) => (b.hours > (a?.hours ?? -1) ? b : a), null);

// The rows of the comparison table, one function per row
const ROWS = [
  { label: 'Graduation', cell: (r) => graduationText(r.graduation).main, sub: (r) => graduationText(r.graduation).sub },
  { label: 'Hours next term', cell: (r) => `${r.terms[0]?.hours ?? 0} / ${r.terms[0]?.limit ?? '—'}`, sub: (r) => (r.terms[0]?.over ? 'over the allowance' : r.terms[0]?.workload?.toLowerCase()), cls: (r) => (r.terms[0]?.over ? 'wi-red' : '') },
  { label: 'Heaviest term', cell: (r) => (heaviest(r) ? `${heaviest(r).hours} h` : '—'), sub: (r) => heaviest(r)?.label },
  { label: 'Estimated GPA after next term', cell: (r) => r.gpa.likely.toFixed(2), sub: (r) => `range ${r.gpa.best.toFixed(2)} to ${r.gpa.worst.toFixed(2)}` },
  { label: 'Probation risk', cell: (r) => r.risk, cls: (r) => RISK_CLASS[r.risk] },
  { label: 'Warnings', cell: (r) => r.messages.filter((m) => m.level === 'bad' || m.level === 'warn').length, sub: (r) => r.messages.filter((m) => m.level === 'bad' || m.level === 'warn').map((m) => m.text)[0] },
];

export default function PlannerSavedPlans({ placements, termsOption, disabled, onLoad }) {
  const [plans, setPlans] = useState([]);
  const [max, setMax] = useState(5);
  const [advisorName, setAdvisorName] = useState(null); // set only when this student may share
  const [name, setName] = useState('');
  const [picked, setPicked] = useState([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(() => {
    listSavedPlans()
      .then((d) => {
        setPlans(d.scenarios);
        setMax(d.max);
        setAdvisorName(d.canShare ? d.advisorName : null);
        setPicked((p) => p.filter((id) => d.scenarios.some((s) => s.id === id)));
      })
      .catch((err) => setError(getErrorMessage(err)));
  }, []);

  useEffect(refresh, [refresh]);

  const run = async (action) => {
    setBusy(true);
    setError('');
    try {
      await action();
      refresh();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const save = (e) => {
    e.preventDefault();
    run(async () => {
      await savePlan(name, placements, termsOption);
      setName('');
    });
  };

  const rename = (plan) => {
    const next = window.prompt('New name for this plan', plan.name);
    if (next && next.trim() && next.trim() !== plan.name) run(() => renamePlan(plan.id, next.trim()));
  };

  const remove = (plan) => {
    if (window.confirm(`Delete "${plan.name}"? This cannot be undone.`)) run(() => deletePlan(plan.id));
  };

  const share = (plan) => {
    if (window.confirm(`Share "${plan.name}" with your advisor ${advisorName} and the coordinators? They will be able to see this plan and respond to it. You can stop sharing at any time.`)) run(() => shareScenario(plan.id));
  };

  const stopSharing = (plan) => {
    if (window.confirm(`Stop sharing "${plan.name}"? It becomes private again and your advisor's responses to it are removed.`)) run(() => unshareScenario(plan.id));
  };

  const toggle = (id) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : p.length < MAX_COMPARE ? [...p, id] : p));

  const compared = plans.filter((p) => picked.includes(p.id));
  const full = plans.length >= max;

  return (
    <div className="card" style={{ marginTop: 'var(--space-4)' }}>
      <h3 style={{ marginTop: 0 }}>My saved plans</h3>
      <p className="muted small" style={{ marginTop: 0 }}>
        Keep up to {max} plans and compare them. Saved plans are private to you{advisorName ? `, unless you press Share to send one to your advisor (${advisorName}) and the coordinators` : ''}. Their numbers are always checked again against today's rules.
      </p>

      {error && <div className="alert alert-error">{error}</div>}

      <form className="wi-save" onSubmit={save}>
        <input className="input" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} placeholder={full ? `You have ${max} plans. Delete one to save another.` : 'Name this plan, for example "Light spring"'} aria-label="Plan name" disabled={full || disabled} />
        <Button type="submit" size="sm" disabled={busy || full || disabled || !name.trim()}>Save this plan</Button>
      </form>

      {plans.length === 0 && <p className="muted" style={{ marginBottom: 0 }}>You have not saved a plan yet.</p>}

      {plans.map((p) => (
        <div key={p.id} className="wi-saved">
          <label className="wi-saved-pick">
            <input type="checkbox" checked={picked.includes(p.id)} onChange={() => toggle(p.id)} disabled={!picked.includes(p.id) && picked.length >= MAX_COMPARE} aria-label={`Compare ${p.name}`} />
            <span>
              <strong>{p.name}</strong>
              <span className="muted small"> · {graduationText(p.result.graduation).main} · risk {p.result.risk} · {p.terms === 'all' ? 'until graduation' : 'next 6 terms'}</span>
            </span>
          </label>
          <div className="wi-actions">
            <Button size="sm" variant="secondary" onClick={() => onLoad(p)}>Open</Button>
            <Button size="sm" variant="secondary" onClick={() => rename(p)} disabled={busy}>Rename</Button>
            {advisorName && (p.sharedAt
              ? <Button size="sm" variant="secondary" onClick={() => stopSharing(p)} disabled={busy}>Stop sharing</Button>
              : <Button size="sm" onClick={() => share(p)} disabled={busy}>Share</Button>)}
            <Button size="sm" variant="danger" onClick={() => remove(p)} disabled={busy}>Delete</Button>
          </div>
          {p.sharedAt && (
            <div className="wi-shared">
              <span className="badge badge-accent">Shared</span> <span className="muted small">with {advisorName ?? 'your advisor'}</span>
              {p.responses.length === 0 && <span className="muted small"> No response yet.</span>}
              {p.responses.map((r, i) => (
                <div key={i} className={`wi-response ${r.status}`}>
                  <strong>{RESPONSE_LABEL[r.status]}</strong> <span className="muted small">{r.by}, {formatDate(r.at)}</span>
                  {r.text && <div>{r.text}</div>}
                </div>
              ))}
            </div>
          )}
        </div>
      ))}

      {plans.length >= 2 && compared.length < 2 && <p className="muted small" style={{ marginBottom: 0 }}>Tick two or three plans to compare them.</p>}

      {compared.length >= 2 && (
        <div className="table-wrap" style={{ marginTop: 'var(--space-3)' }}>
          <table className="table">
            <thead>
              <tr>
                <th />
                {compared.map((p) => <th key={p.id}>{p.name}</th>)}
              </tr>
            </thead>
            <tbody>
              {ROWS.map((row) => (
                <tr key={row.label}>
                  <th scope="row">{row.label}</th>
                  {compared.map((p) => (
                    <td key={p.id}>
                      <div className={row.cls ? row.cls(p.result) : ''} style={{ fontWeight: 700 }}>{row.cell(p.result)}</div>
                      {row.sub && <div className="muted small">{row.sub(p.result)}</div>}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
