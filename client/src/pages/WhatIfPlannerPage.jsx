// WhatIfPlannerPage.jsx — try course combinations before registering
//
// A private sandbox for the student: move each remaining course between the next terms and
// see the effect on credit hours, prerequisites, workload, GPA and probation risk, and the
// expected graduation term. Nothing is saved unless the student keeps a plan (see
// components/PlannerSavedPlans.jsx, up to 5 private plans to compare). All rules are checked by the server
// (utils/planRules.js); this page only holds the plan and shows the result.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import BackLink from '../components/BackLink';
import Button from '../components/Button';
import FilterBar from '../components/FilterBar';
import PlannerSavedPlans from '../components/PlannerSavedPlans';
import { getErrorMessage } from '../services/api';
import { evaluatePlan, getPlannerData, getScenario } from '../services/plannerApi';
import '../styles/planner.css';

const SCENARIOS = [
  { key: 'orig', label: 'Original plan' },
  { key: 'h18', label: 'Take 18 hours' },
  { key: 'early', label: 'Graduate a term earlier' },
];
const RISK_CLASS = { None: 'wi-green', Low: 'wi-amber', Medium: 'wi-amber', High: 'wi-red' };
const WORKLOAD_CLASS = { Light: 'wi-green', Moderate: 'wi-amber', Heavy: 'wi-red' };
const termLabel = (t) => `${t.season} ${t.academicYear}`;
const TERM_FILTERS = [{ key: 'terms', label: 'Terms shown', options: [{ value: '6', label: 'Next 6 terms' }, { value: 'all', label: 'Until graduation' }] }];
const dotColor = (rate) => (rate === null ? 'transparent' : rate < 65 ? '#a8131a' : rate < 80 ? '#c58a00' : '#2f6b3a');
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

export default function WhatIfPlannerPage() {
  const [termsOption, setTermsOption] = useState('6');
  const [data, setData] = useState(null);
  const [placements, setPlacements] = useState({});
  const [result, setResult] = useState(null);
  const [scenario, setScenario] = useState('orig');
  const [note, setNote] = useState('');
  const [tab, setTab] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const requestId = useRef(0);
  const openPlan = useRef(null); // placements of a saved plan waiting for its terms to load

  // "Open" on a saved plan: switch to its term range if needed, then use its placements
  const openSaved = (plan) => {
    setError('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
    if (plan.terms === termsOption) {
      setPlacements(plan.placements);
      setScenario('');
      setNote('');
      return;
    }
    openPlan.current = plan.placements;
    setTermsOption(plan.terms);
  };

  const load = useCallback((option) => {
    setError('');
    setResult(null);
    getPlannerData(option)
      .then((d) => {
        setData(d);
        // a saved plan that was opened: use its placements instead of the original plan
        setPlacements(openPlan.current ?? d.placements);
        setScenario(openPlan.current ? '' : 'orig');
        openPlan.current = null;
        setNote('');
        // open on the earliest semester that still has courses to take
        const semesters = [...new Set(d.courses.filter((c) => !c.repeat).map((c) => c.semester))].sort((a, b) => a - b);
        setTab(semesters.length ? String(semesters[0]) : d.courses.some((c) => c.repeat) ? 'repeat' : 'all');
      })
      .catch((err) => setError(getErrorMessage(err)));
  }, []);

  useEffect(() => load(termsOption), [load, termsOption]);

  // re-check the plan shortly after every change (the server applies all the rules)
  useEffect(() => {
    if (!data) return undefined;
    const id = ++requestId.current;
    setBusy(true);
    const timer = setTimeout(() => {
      evaluatePlan(placements, termsOption)
        .then((r) => {
          if (id === requestId.current) setResult(r);
        })
        .catch((err) => id === requestId.current && setError(getErrorMessage(err)))
        .finally(() => id === requestId.current && setBusy(false));
    }, 150);
    return () => clearTimeout(timer);
  }, [placements, data, termsOption]);

  const tabs = useMemo(() => {
    if (!data) return [];
    const bySemester = new Map();
    data.courses.filter((c) => !c.repeat).forEach((c) => bySemester.set(c.semester, (bySemester.get(c.semester) ?? 0) + 1));
    const list = [...bySemester.entries()].sort((a, b) => a[0] - b[0]).map(([s, n]) => ({ key: String(s), label: s === null ? 'Other' : `Semester ${s}`, count: n }));
    const repeats = data.courses.filter((c) => c.repeat).length;
    if (repeats) list.push({ key: 'repeat', label: 'Repeat', count: repeats });
    list.push({ key: 'all', label: 'All', count: data.courses.length });
    return list;
  }, [data]);

  const visible = useMemo(() => {
    if (!data) return [];
    return data.courses.filter((c) => (tab === 'all' ? true : tab === 'repeat' ? c.repeat : !c.repeat && String(c.semester) === tab));
  }, [data, tab]);

  const issuesByCourse = useMemo(() => {
    const map = {};
    (result?.issues ?? []).forEach((i) => (map[i.courseId] = [...(map[i.courseId] ?? []), i.text]));
    return map;
  }, [result]);

  const courseByCode = useMemo(() => Object.fromEntries((data?.courses ?? []).map((c) => [c.id, c])), [data]);

  const move = (course, delta) => {
    const last = data.terms.length - 1;
    const current = placements[course.id];
    const next = current === undefined ? 0 : Math.max(0, Math.min(last, current + delta));
    setPlacements({ ...placements, [course.id]: next });
    setScenario('');
    setNote('');
  };

  const pickScenario = async (key) => {
    setScenario(key);
    setNote('');
    if (key === 'orig') return setPlacements(data.placements);
    try {
      const s = await getScenario(key, termsOption);
      setPlacements(s.placements);
      setNote(s.note || '');
    } catch (err) {
      setError(getErrorMessage(err));
    }
    return undefined;
  };

  const first = result?.terms[0];
  const graduation = result?.graduation;

  return (
    <div className="wi">
      <BackLink to="/home">Back to home</BackLink>
      <div className="page-header">
        <div>
          <h1>What-if planner</h1>
          <p className="subtitle">
            Try course combinations before you register. This is private to you, and nothing is saved unless you save a plan.
            {data && ` Semester ${data.student.currentSemester} · GPA ${data.student.gpa ?? '—'} · ${data.student.earnedHours} hours earned.`}
          </p>
        </div>
      </div>

      {error && <div className="alert alert-error">{error}</div>}
      {!data && !error && <div className="card muted">Loading your courses…</div>}

      {data && data.courses.length === 0 && <div className="card muted">You have no remaining courses to plan.</div>}

      {data && data.courses.length > 0 && (
        <>
          <div className="stat-grid" aria-live="polite">
            <div className="stat">
              <div className="stat-label">Hours next term</div>
              <div className={`stat-value ${first?.over ? 'wi-red' : ''}`}>
                {first ? first.hours : '—'}
                <span className="muted small"> / {data.terms[0].limit}</span>
              </div>
              <div className={`wi-meter ${first?.over ? 'over' : ''}`}><span style={{ width: `${Math.min(100, ((first?.hours ?? 0) / data.terms[0].limit) * 100)}%` }} /></div>
            </div>
            <div className="stat">
              <div className="stat-label">Graduation</div>
              <div className="stat-value wi-value-sm">{graduation ? graduation.label ?? 'Later than shown' : '—'}</div>
              {graduation && (
                <div className={`stat-hint ${graduation.deltaTerms < 0 ? 'wi-green' : graduation.deltaTerms > 0 ? 'wi-red' : ''}`}>
                  {graduation.deltaTerms === null ? 'not all courses fit' : graduation.deltaTerms === 0 ? 'On the original date' : graduation.deltaTerms < 0 ? `${plural(Math.abs(graduation.deltaTerms), 'term')} earlier` : `${plural(graduation.deltaTerms, 'term')} later`}
                </div>
              )}
            </div>
            <div className="stat">
              <div className="stat-label" title="Your cumulative GPA after next term, estimated from how past students did in these courses and your own GPA">Estimated GPA after next term</div>
              <div className="stat-value">{result ? result.gpa.likely.toFixed(2) : '—'}</div>
              <div className="stat-hint">{result ? `range ${result.gpa.best.toFixed(2)} to ${result.gpa.worst.toFixed(2)}` : ' '}</div>
            </div>
            <div className="stat">
              <div className="stat-label">Probation risk</div>
              <div className={`stat-value wi-value-sm ${result ? RISK_CLASS[result.risk] : ''}`}>{result ? result.risk : '—'}</div>
              <div className="stat-hint">line at {result ? result.gpa.line.toFixed(2) : '3.70'}</div>
            </div>
          </div>

          <div className="wi-toolbar">
            <span className="muted small">Quick scenarios</span>
            {SCENARIOS.map((s) => (
              <Button key={s.key} size="sm" variant={scenario === s.key ? 'primary' : 'secondary'} aria-pressed={scenario === s.key} onClick={() => pickScenario(s.key)}>{s.label}</Button>
            ))}
          </div>
          <FilterBar
            filters={TERM_FILTERS}
            values={{ terms: termsOption === '6' ? '' : termsOption }}
            onChange={(_key, value) => setTermsOption(value || '6')}
            onClear={() => setTermsOption('6')}
            count={data.terms.length}
            noun="term"
          />
          {note && <div className="alert alert-info" style={{ marginBottom: 'var(--space-3)' }}>{note}</div>}

          <div className="card">
            <h3 style={{ marginTop: 0 }}>Courses by the semester you should take them in</h3>
            <div className="tabs" role="tablist">
              {tabs.map((t) => (
                <button key={t.key} type="button" role="tab" aria-selected={tab === t.key} className={`tab${tab === t.key ? ' active' : ''}`} onClick={() => setTab(t.key)}>
                  {t.label} ({t.count})
                </button>
              ))}
            </div>
            <p className="muted small" style={{ margin: '10px 0 4px' }}>
              Use the arrow buttons to move a course to an earlier or later term. Dot colour: green easy, amber moderate, red hard, an empty ring means there are too few past grades to tell.
            </p>
            {visible.map((c) => {
              const t = placements[c.id];
              const last = data.terms.length - 1;
              return (
                <div key={c.id}>
                  <div className="wi-course">
                    <span className={`wi-dot${c.passRate === null ? ' empty' : ''}`} style={{ background: dotColor(c.passRate) }} title={c.passRate === null ? 'Not enough past grades to tell how hard this course is' : `${c.passRate}% of past students passed`} />
                    <div className="wi-course-main"><strong>{c.code}</strong> <span className="muted small">{c.hours} h · {c.name}{c.offeringSeason !== 'Any' ? ` · ${c.offeringSeason} only` : ''}</span></div>
                    <div className="wi-stepper">
                      <Button size="sm" variant="secondary" className="wi-arrow" onClick={() => move(c, -1)} disabled={t === undefined || t === 0} aria-label={`Move ${c.code} earlier`}>‹</Button>
                      <span className="wi-term">{t === undefined ? 'Not placed' : termLabel(data.terms[t])}</span>
                      <Button size="sm" variant="secondary" className="wi-arrow" onClick={() => move(c, 1)} disabled={t === last} aria-label={`Move ${c.code} later`}>›</Button>
                    </div>
                  </div>
                  {(issuesByCourse[c.id] ?? []).map((text) => <div key={text} className="wi-issue">{text}</div>)}
                </div>
              );
            })}
          </div>

          <div className="card" style={{ marginTop: 'var(--space-4)' }}>
            <h3 style={{ marginTop: 0 }}>Term by term</h3>
            {(result?.terms ?? []).filter((t) => t.hours > 0).map((t) => (
              <div key={t.index} className="wi-termrow">
                <div>{t.label}<div className={`small ${t.over ? 'wi-red' : 'muted'}`} style={{ fontWeight: 400 }}>{t.hours} / {t.limit} h · <span className={WORKLOAD_CLASS[t.workload]} style={{ fontWeight: 600 }}>{t.workload}</span></div></div>
                <div>{t.courseIds.map((id) => <span key={id} className="wi-chip">{courseByCode[id]?.code}</span>)}</div>
              </div>
            ))}
            {!result && <p className="muted">Checking your plan…</p>}
          </div>

          <div className="card" style={{ marginTop: 'var(--space-4)' }}>
            <h3 style={{ marginTop: 0 }}>What this means{busy ? ' …' : ''}</h3>
            {(result?.messages ?? []).map((m, i) => <div key={i} className={`wi-msg ${m.level}`}>{m.text}</div>)}
          </div>

          <PlannerSavedPlans placements={placements} termsOption={termsOption} disabled={!result} onLoad={openSaved} />
        </>
      )}
    </div>
  );
}
