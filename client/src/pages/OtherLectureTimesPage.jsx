// OtherLectureTimesPage.jsx — Sprint 3 extra feature: Lecture Finder
// Owner: Member 1 — Scrum & Integration
//
// Every OTHER lecture (or, on the second tab, tutorial) of the student's courses in
// one week grid, so they can sit in on another group when they have free time, when
// one of their classes is cancelled, or when they want to hear it again. Labs are
// never shown. View only: nothing here changes the schedule, and no seats are shown.
// Only appears once the student can see their schedule (same rule as My schedule).

import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import Timetable from '../components/Timetable';
import BackLink from '../components/BackLink';
import FilterBar from '../components/FilterBar';
import { getErrorMessage } from '../services/api';
import { getOtherSessions } from '../services/scheduleApi';
import { DAYS, termLabel, todayName } from '../constants';

const TABS = [
  { key: 'lecture', label: 'Other lectures', one: 'lecture', many: 'lectures' },
  { key: 'tutorial', label: 'Other tutorials', one: 'tutorial', many: 'tutorials' },
];

const overlaps = (a, b) => a.day === b.day && a.startTime < b.endTime && b.startTime < a.endTime;
const byTime = (a, b) => DAYS.indexOf(a.day) - DAYS.indexOf(b.day) || a.startTime.localeCompare(b.startTime);
const nowTime = () => new Date().toTimeString().slice(0, 5); // "HH:mm"

export default function OtherLectureTimesPage() {
  const [data, setData] = useState(null); // { term, mine, courses }
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [tab, setTab] = useState('lecture'); // one type at a time: lectures or tutorials
  // each tab keeps its own choices: the course filter ([] = all my courses) and "Show my classes"
  const [courseBy, setCourseBy] = useState({ lecture: [], tutorial: [] });
  const [showMineBy, setShowMineBy] = useState({ lecture: false, tutorial: false });
  const course = courseBy[tab];
  const showMine = showMineBy[tab];
  const setCourse = (value) => setCourseBy((prev) => ({ ...prev, [tab]: value }));
  const setShowMine = (value) => setShowMineBy((prev) => ({ ...prev, [tab]: value }));

  useEffect(() => {
    let cancelled = false;
    getOtherSessions(true) // lectures and tutorials together; the tabs only filter
      .then((d) => !cancelled && setData(d))
      .catch((err) => !cancelled && setError(getErrorMessage(err)))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, []);

  const current = TABS.find((t) => t.key === tab);
  const shownCourses = course; // the courses picked in the filter; [] = all my courses

  // the other sessions of this type (and course), each marked free or clashing
  const others = useMemo(() => {
    if (!data) return [];
    return data.courses
      .filter((c) => !shownCourses.length || shownCourses.includes(c.code))
      .flatMap((c) =>
        c.sessions
          .filter((s) => s.type === tab)
          .map((s) => ({
            ...s,
            courseCode: c.code,
            courseName: c.name,
            clash: data.mine.find((m) => overlaps(m, s)) || null,
          }))
      );
  }, [data, shownCourses, tab]);

  const free = others.filter((s) => !s.clash);

  // the grid:
  //  - my classes hidden (default): every other session; clashing ones carry a small note
  //  - my classes shown: my classes in small grey boxes + only the sessions I am free for
  //    (the clashing ones are still listed under "By course")
  const calendar = useMemo(() => {
    const cal = {};
    DAYS.forEach((day) => {
      cal[day] = [
        ...(showMine ? (data?.mine || []).filter((m) => m.day === day).map((m) => ({ ...m, className: 'mine' })) : []),
        ...others
          .filter((s) => s.day === day && !(showMine && s.clash))
          .map((s) => (s.clash ? { ...s, note: 'Clashes with your class' } : s)),
      ];
    });
    return cal;
  }, [data, others, showMine]);

  const today = todayName();
  const laterToday = free.filter((s) => s.day === today && s.endTime > nowTime()).sort(byTime);

  if (loading) {
    return (
      <div className="loading-block">
        <span className="spinner" aria-label="Loading" />
      </div>
    );
  }

  const header = (
    <>
      <BackLink to="/my-schedule">Back to my schedule</BackLink>
      <div className="page-header">
        <div>
          <h1>Find another class</h1>
          <p className="subtitle">
            {data ? `${termLabel(data.term)} · ` : ''}Free time, a cancelled class, or want to hear it again? Sit in on another
            group.
          </p>
        </div>
      </div>
    </>
  );

  // no visible schedule yet (or it was reopened): explain, don't show an empty grid
  if (!data) {
    return (
      <>
        {header}
        <div className="card">
          <div className="alert alert-info">{error}</div>
          <p className="muted">You can find another class here once your schedule is ready.</p>
          <Link to="/my-schedule" className="btn btn-secondary">Go to my schedule</Link>
        </div>
      </>
    );
  }

  return (
    <>
      {header}

      <div className="tabs" role="tablist">
        {TABS.map((t) => (
          <button key={t.key} type="button" role="tab" aria-selected={tab === t.key}
            className={`tab${tab === t.key ? ' active' : ''}`} onClick={() => setTab(t.key)}>
            {t.label}
          </button>
        ))}
      </div>

      {laterToday.length > 0 && (
        <div className="card">
          <div className="card-header">
            <h2>Later today</h2>
          </div>
          <ul className="list">
            {laterToday.map((s) => (
              <li key={s._id} className="list-item">
                <div className="grow">
                  <strong>{s.courseCode}</strong> {current.one} · {s.startTime}–{s.endTime}
                  <div className="muted small">
                    Room {s.room} · Group {s.groupNumber}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="card">
        {/* the legend at the top right, where My schedule has it; "Your classes" is also the switch */}
        <div className="card-header finder-legend-row">
          <div className="legend">
            <span className={tab}>{current.label}</span>
            <label className="legend-toggle" title="Show my classes in grey">
              <input type="checkbox" checked={showMine} onChange={(e) => setShowMine(e.target.checked)} />
              <span className="mine">Your classes</span>
            </label>
          </div>
        </div>

        {/* the app's filter icon on the right; chips (one per course) on their own line below */}
        <div className="finder-controls">
          <FilterBar
            filters={[{ key: 'course', label: 'Course', multiple: true, options: data.courses.map((c) => ({ value: c.code, label: `${c.code} · ${c.name}` })) }]}
            values={{ course }}
            onChange={(_, value) => setCourse(value)}
            onClear={() => setCourse([])}
          />
        </div>

        <Timetable calendar={calendar} />

        <div className="finder-foot">
          <div>
            <p className="muted small">
          {others.length === 0
            ? `No other ${current.many} this week.`
            : `${others.length} other ${others.length === 1 ? current.one : current.many} this week: ${free.length} ${
                free.length === 1 ? 'fits' : 'fit'
              } your free time${others.length > free.length ? `, ${others.length - free.length} clash with your classes` : ''}.`}
            </p>
            <p className="muted small">
              For learning only: attendance still counts in your own group.
              {tab === 'tutorial' && ' Ask the TA before joining another group’s tutorial.'}
            </p>
          </div>
        </div>
      </div>

      <div className="card">
        <div className="card-header">
          <h2>By course</h2>
        </div>
        {data.courses
          .filter((c) => !shownCourses.length || shownCourses.includes(c.code))
          .map((c) => {
            const sessions = others.filter((s) => s.courseCode === c.code);
            return (
              <div key={c.code} className="finder-course">
                <h3>
                  {c.code} · {c.name}
                </h3>
                {c.instructors?.length > 0 && <p className="muted small">Lecturers: {c.instructors.join(', ')}</p>}
                {sessions.length === 0 ? (
                  <p className="muted small">No other {current.many} for this course this term.</p>
                ) : (
                  <ul className="list">
                    {sessions.map((s) => (
                      <li key={s._id} className="list-item">
                        <div className="grow">
                          {s.day}, {s.startTime}–{s.endTime}
                          <div className="muted small">
                            Room {s.room} · Group {s.groupNumber}
                          </div>
                        </div>
                        {s.clash ? (
                          <span className="muted small">
                            Clashes with your {s.clash.courseCode} {s.clash.type}
                          </span>
                        ) : (
                          <span className="badge badge-success">You're free</span>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            );
          })}
      </div>
    </>
  );
}
