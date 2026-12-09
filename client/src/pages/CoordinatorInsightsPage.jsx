// CoordinatorInsightsPage.jsx — grade trends of advising vs regular students
//
// Two views, both calculated by the server:
//  - This semester (default): one notch for every assignment, quiz, midterm and final.
//    The lines show the running average of everything graded so far; hover a notch to
//    see that one assessment's own average. Only the first and last assignment and quiz,
//    the midterm and the final are written on the axis.
//  - Across semesters: the average final grade per term.
// Grades use the German scale (1.0 = best), so the chart is flipped: higher = better.
// The page reloads the numbers on a timer so grades entered while it is open show up.

import { useCallback, useEffect, useMemo, useState } from 'react';
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import BackLink from '../components/BackLink';
import FilterBar from '../components/FilterBar';
import Icon from '../components/Icons';
import { getErrorMessage } from '../services/api';
import { getInsights, getSemesterInsights } from '../services/insightsApi';

const REFRESH_MS = 30 * 1000;
const ADVISING_COLOR = '#731219';
const REGULAR_COLOR = '#161412';
const AXIS_COLOR = '#5e574d';

const fmt = (n) => (n === null || n === undefined ? '—' : n.toFixed(2));
const formatTime = (value) => (value ? new Date(value).toLocaleTimeString('en-GB') : '—');
const semesterKey = (s) => `${s.academicYear}|${s.term}`;
const semesterLabel = (s) => `${s.term} ${s.academicYear}`;
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

// indexes of the first and last assessment of each type: only these get a label on the axis
function labelledIndexes(points) {
  const shown = new Set();
  points.forEach((p, i) => {
    if (i === 0 || points[i - 1].type !== p.type) shown.add(i);
    if (i === points.length - 1 || points[i + 1].type !== p.type) shown.add(i);
  });
  return shown;
}

function ChartTooltip({ active, payload, view }) {
  if (!active || !payload?.length) return null;
  const row = payload[0].payload;
  return (
    <div style={{ background: '#fff', border: '1px solid var(--color-border)', borderRadius: 8, padding: '8px 12px', fontSize: 13 }}>
      <strong>{row.label}</strong>
      {[['Advising students', 'advising', ADVISING_COLOR], ['Regular students', 'regular', REGULAR_COLOR]].map(([name, key, color]) => (
        <div key={key} style={{ color }}>
          {name}: {fmt(row[key])}
          {view === 'semester' ? ` on this one (${plural(row[`${key}Count`], 'grade')})` : ` (${plural(row[`${key}Count`], 'grade')})`}
        </div>
      ))}
      {view === 'semester' && (
        <div className="muted small" style={{ marginTop: 4 }}>
          Running average: advising {fmt(row.advisingRunning)}, regular {fmt(row.regularRunning)}
        </div>
      )}
    </div>
  );
}

export default function CoordinatorInsightsPage() {
  const [view, setView] = useState('semester');
  const [semesterData, setSemesterData] = useState(null);
  const [termsData, setTermsData] = useState(null);
  const [semester, setSemester] = useState(''); // '' = latest
  const [course, setCourse] = useState('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(() => {
    setLoading(true);
    const [academicYear, term] = semester ? semester.split('|') : [];
    Promise.all([getSemesterInsights(academicYear ? { academicYear, term } : undefined), getInsights()])
      .then(([s, t]) => {
        setSemesterData(s);
        setTermsData(t);
        setError('');
      })
      .catch((err) => setError(getErrorMessage(err)))
      .finally(() => setLoading(false));
  }, [semester]);

  useEffect(() => {
    load();
    const timer = setInterval(load, REFRESH_MS);
    return () => clearInterval(timer);
  }, [load]);

  const data = view === 'semester' ? semesterData : termsData;
  const courses = data?.courses ?? [];

  // a course picked in one view may not exist in the other
  const courseKey = course === 'all' || courses.some((c) => c._id === course) ? course : 'all';

  const rows = useMemo(() => {
    const series = data?.series[courseKey] ?? [];
    if (view === 'semester') {
      return series.map((p) => ({
        label: p.name,
        type: p.type,
        advising: p.advising.average,
        regular: p.regular.average,
        advisingCount: p.advising.count,
        regularCount: p.regular.count,
        advisingRunning: p.advising.runningAverage,
        regularRunning: p.regular.runningAverage,
      }));
    }
    return series.map((p) => ({
      label: p.term,
      advising: p.advising.average,
      regular: p.regular.average,
      advisingCount: p.advising.count,
      regularCount: p.regular.count,
    }));
  }, [data, courseKey, view]);

  const shown = useMemo(() => labelledIndexes(rows), [rows]);

  // the plotted lines: running average inside a semester, the term average across semesters
  const plotted = useMemo(
    () => rows.map((r) => (view === 'semester' ? { ...r, advising_line: r.advisingRunning, regular_line: r.regularRunning } : { ...r, advising_line: r.advising, regular_line: r.regular })),
    [rows, view]
  );

  const latest = (key) => [...plotted].reverse().find((r) => r[key] !== null)?.[key] ?? null;
  const latestAdvising = latest('advising_line');
  const latestRegular = latest('regular_line');
  const gap = latestAdvising !== null && latestRegular !== null ? latestAdvising - latestRegular : null;
  const hasData = plotted.some((r) => r.advising_line !== null || r.regular_line !== null);
  const statHint = view === 'semester' ? 'all assessments so far' : 'average grade, latest term';

  return (
    <>
      <BackLink to="/home">Back to home</BackLink>
      <div className="page-header">
        <div>
          <h1>Insights</h1>
          <p className="subtitle">
            How advising students compare with regular students for the {data?.faculty ?? 'MET'} faculty.
            On the German scale 1.0 is the best grade, so higher on the chart means better.
          </p>
        </div>
      </div>

      {error && <div className="alert alert-error">{error}</div>}
      {!data && loading && <div className="card muted">Loading the insights…</div>}

      {data && (
        <>
          <div className="stat-grid">
            <div className="stat violet">
              <div className="stat-label">Advising students</div>
              <div className="stat-value">{fmt(latestAdvising)}</div>
              <div className="stat-hint">{statHint}</div>
            </div>
            <div className="stat lime">
              <div className="stat-label">Regular students</div>
              <div className="stat-value">{fmt(latestRegular)}</div>
              <div className="stat-hint">{statHint}</div>
            </div>
            <div className="stat">
              <div className="stat-label">Gap</div>
              <div className="stat-value">{gap === null ? '—' : `${gap > 0 ? '+' : ''}${gap.toFixed(2)}`}</div>
              <div className="stat-hint">
                {gap === null ? 'needs grades from both groups' : gap > 0 ? 'advising students are behind' : gap < 0 ? 'advising students are ahead' : 'no difference'}
              </div>
            </div>
          </div>

          <div className="card">
            <div className="row" style={{ justifyContent: 'space-between', alignItems: 'flex-end' }}>
              <div className="tabs" role="tablist">
                <button type="button" role="tab" aria-selected={view === 'semester'} className={`tab${view === 'semester' ? ' active' : ''}`} onClick={() => setView('semester')}>
                  This semester
                </button>
                <button type="button" role="tab" aria-selected={view === 'terms'} className={`tab${view === 'terms' ? ' active' : ''}`} onClick={() => setView('terms')}>
                  Across semesters
                </button>
              </div>
            </div>

            <FilterBar
              filters={[
                ...(view === 'semester' && (semesterData?.semesters.length ?? 0) > 0
                  ? [{ key: 'semester', label: 'Semester', options: semesterData.semesters.map((s) => ({ value: semesterKey(s), label: semesterLabel(s) })) }]
                  : []),
                { key: 'course', label: 'Course', options: courses.map((c) => ({ value: c._id, label: `${c.code} — ${c.name}` })) },
              ]}
              values={{ semester, course: courseKey === 'all' ? '' : courseKey }}
              onChange={(key, value) => (key === 'semester' ? setSemester(value) : setCourse(value || 'all'))}
              onClear={() => {
                setSemester('');
                setCourse('all');
              }}
            />

            <div className="row" style={{ gap: 16, margin: '12px 0', justifyContent: 'space-between' }}>
              <div className="row" style={{ gap: 16 }}>
                <span className="small"><span style={{ display: 'inline-block', width: 10, height: 10, borderRadius: 2, background: ADVISING_COLOR, marginRight: 6 }} />Advising students</span>
                <span className="small"><span style={{ display: 'inline-block', width: 10, height: 10, borderRadius: 2, background: REGULAR_COLOR, marginRight: 6 }} />Regular students (dashed)</span>
              </div>
              <div className="row" style={{ gap: 8 }}>
                <span className="muted small">
                  {view === 'semester' ? `${semesterData?.semester ? `${semesterLabel(semesterData.semester)}. ` : ''}Hover any notch to see that assessment. ` : ''}Updated {formatTime(data.generatedAt)}, refreshes every 30 seconds.
                </span>
                <button
                  type="button"
                  className={`page-icon-btn${loading && data ? ' spinning' : ''}`}
                  aria-label="Refresh"
                  title="Refresh"
                  onClick={load}
                  disabled={loading && Boolean(data)}
                >
                  <Icon name="refresh" size={20} />
                </button>
              </div>
            </div>

            {hasData ? (
              <div style={{ width: '100%', height: 340 }}>
                <ResponsiveContainer>
                  <LineChart data={plotted} margin={{ top: 8, right: 16, bottom: 8, left: 0 }}>
                    <CartesianGrid vertical={false} stroke="var(--color-border)" />
                    <XAxis
                      dataKey="label"
                      interval={0}
                      tickLine
                      tickSize={8}
                      angle={-35}
                      textAnchor="end"
                      height={70}
                      tick={{ fontSize: 12, fill: AXIS_COLOR }}
                      tickFormatter={(value, index) => (view === 'semester' && !shown.has(index) ? '' : value)}
                    />
                    <YAxis
                      reversed
                      domain={[1, 5]}
                      ticks={[1, 2, 3, 4, 5]}
                      tick={{ fontSize: 12, fill: AXIS_COLOR }}
                      label={{ value: view === 'semester' ? 'Running average' : 'Average grade', angle: -90, position: 'insideLeft', style: { fontSize: 12, fill: AXIS_COLOR } }}
                    />
                    <Tooltip content={<ChartTooltip view={view} />} />
                    <Line type="monotone" dataKey="advising_line" name="Advising students" stroke={ADVISING_COLOR}
                      strokeWidth={2.5} dot={{ r: 3 }} activeDot={{ r: 6 }} connectNulls isAnimationActive={false} />
                    <Line type="monotone" dataKey="regular_line" name="Regular students" stroke={REGULAR_COLOR}
                      strokeWidth={2} strokeDasharray="6 4" dot={{ r: 3, strokeDasharray: '' }} activeDot={{ r: 6 }} connectNulls isAnimationActive={false} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <p className="muted">
                {view === 'semester' ? 'No assessment grades have been recorded for this semester yet.' : 'No grades have been recorded for this course yet.'}
              </p>
            )}
          </div>
        </>
      )}
    </>
  );
}
