// HomePage.jsx — the dashboard every role lands on (the logo links here)
// Owner: Whole team (shared)
//
// A greeting, a few live numbers for this role, today's classes for students,
// the latest notifications and shortcuts to every page this user can open.
// Each number loads on its own, so one failing call never blanks the page.

import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { navLinksFor } from '../routes';
import { todayName, capitalize } from '../constants';
import Icon from '../components/Icons';
import { getMySchedule, getMyCourses, listTemplates } from '../services/scheduleApi';
import { getMyWallet } from '../services/paymentApi';
import { getMyAdvisor, listStudents } from '../services/studentApi';
import { listAdvisingStudents } from '../services/advisingApi';
import { listCourses, listTerms, listOfferings } from '../services/courseApi';
import { getMyNotifications } from '../services/notificationApi';

function greeting() {
  const h = new Date().getHours();
  if (h < 12) return 'Good morning';
  if (h < 18) return 'Good afternoon';
  return 'Good evening';
}

// Loads one value; shows "—" if that call fails instead of breaking the page
function useValue(load, enabled = true) {
  const [state, setState] = useState({ loading: enabled, value: null, failed: false });
  useEffect(() => {
    if (!enabled) return undefined;
    let cancelled = false;
    load()
      .then((value) => !cancelled && setState({ loading: false, value, failed: false }))
      .catch(() => !cancelled && setState({ loading: false, value: null, failed: true }));
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled]);
  return state;
}

function Stat({ label, state, render, hint, tone }) {
  let value = '…';
  if (!state.loading) value = state.failed || state.value === null ? '—' : render(state.value);
  return (
    <div className={`stat ${tone || ''}`}>
      <div className="stat-label">{label}</div>
      <div className="stat-value">{value}</div>
      {hint && <div className="stat-hint">{hint}</div>}
    </div>
  );
}

export default function HomePage() {
  const { user } = useAuth();
  const isStudent = user.role === 'student';
  const isAdvisingStudent = isStudent && user.studentType === 'advising';
  const role = user.role;

  const schedule = useValue(getMySchedule, isStudent);
  const courses = useValue(getMyCourses, isStudent);
  const wallet = useValue(getMyWallet, isAdvisingStudent);
  const advisor = useValue(getMyAdvisor, isAdvisingStudent);
  const myAdvisees = useValue(() => listAdvisingStudents({ advisor: 'me' }), role === 'advisor');
  const advising = useValue(() => listAdvisingStudents(), role === 'coordinator');
  const students = useValue(() => listStudents(), role === 'coordinator' || role === 'admin');
  const templates = useValue(() => listTemplates(), role === 'coordinator');
  const courseList = useValue(listCourses, role === 'admin');
  const terms = useValue(listTerms, role === 'admin');
  const offerings = useValue(
    () => listTerms().then(({ items }) => {
      const current = items.find((t) => t.isCurrent);
      return current ? listOfferings(current._id) : { items: [], total: 0 };
    }),
    role === 'admin'
  );
  const notifications = useValue(() => getMyNotifications({ limit: 4 }));

  const firstName = user.fullName.split(' ')[0];
  const today = todayName();
  const todaysClasses = schedule.value?.calendar?.[today] || [];
  const shortcuts = navLinksFor(user).filter((l) => l.path !== '/home');
  const roleLabel = isStudent ? `${capitalize(user.studentType)} student` : capitalize(role);
  const dateLabel = new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });

  return (
    <>
      <div className="hello">
        <h1>
          {greeting()}, {firstName}
        </h1>
        <p>
          {roleLabel} · {dateLabel}
        </p>
      </div>

      <div className="stat-grid">
        {isStudent && !schedule.failed && (
          <>
            <Stat label="Classes today" state={schedule} render={() => todaysClasses.length} hint={today === 'Friday' ? 'Fridays are off' : today} />
            <Stat label="Registered credit hours" state={courses} render={(v) => v.totalCreditHours} hint={courses.value ? `${courses.value.total} courses` : 'Current term'} tone="violet" />
            {schedule.value?.groupNumber && <Stat label="My group" state={schedule} render={(v) => v.groupNumber} tone="lime" />}
          </>
        )}
        {isAdvisingStudent && (
          <>
            <Stat label="Wallet balance" state={wallet} render={(v) => `${Number(v.balance).toLocaleString()} EGP`} tone="lime" />
            <Stat label="My advisor" state={advisor} render={(v) => v.advisor.fullName.split(' ')[0]} hint={advisor.value?.advisor?.email || (advisor.failed ? 'No advisor assigned yet' : '')} tone="red" />
          </>
        )}
        {role === 'advisor' && <Stat label="My advising students" state={myAdvisees} render={(v) => v.total} />}
        {role === 'coordinator' && (
          <>
            <Stat label="Advising students" state={advising} render={(v) => v.total} />
            <Stat label="All students" state={students} render={(v) => v.total} tone="violet" />
            <Stat label="Group schedules" state={templates} render={(v) => v.total} tone="lime" />
          </>
        )}
        {role === 'admin' && (
          <>
            <Stat label="Courses in the catalogue" state={courseList} render={(v) => v.total} />
            <Stat label="Terms" state={terms} render={(v) => v.total} tone="violet" />
            <Stat label="Offerings this term" state={offerings} render={(v) => v.total} tone="lime" />
            <Stat label="Students" state={students} render={(v) => v.total} tone="red" />
          </>
        )}
        <Stat label="Unread notifications" state={notifications} render={(v) => v.unreadCount} tone={isStudent ? undefined : 'red'} />
      </div>

      <div className="split">
        <div>
          {isStudent && (
            <div className="card">
              <div className="card-header">
                <h2>Today · {today}</h2>
                <Link to="/my-schedule">Full week</Link>
              </div>
              {schedule.loading ? (
                <p className="muted">Loading…</p>
              ) : schedule.failed ? (
                <p className="muted">You don't have a schedule for this term yet.</p>
              ) : todaysClasses.length === 0 ? (
                <p className="muted">No classes today.</p>
              ) : (
                <ul className="list">
                  {todaysClasses.map((c, i) => (
                    <li key={i} className="list-item">
                      <span className={`badge ${c.type === 'lecture' ? 'badge-primary' : c.type === 'lab' ? 'badge-success' : 'badge-accent'}`}>{c.type}</span>
                      <div className="grow">
                        <strong>{c.courseCode}</strong> {c.courseName}
                        <div className="muted small">Room {c.room}</div>
                      </div>
                      <span className="small">
                        {c.startTime}–{c.endTime}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          <div className="card">
            <h2>Go to</h2>
            <div className="shortcuts">
              {shortcuts.map((l) => (
                <Link key={l.path} to={l.path} className="shortcut">
                  {l.nav}
                  <Icon name="arrow" />
                </Link>
              ))}
            </div>
          </div>
        </div>

        <div className="card">
          <div className="card-header">
            <h2>Latest notifications</h2>
            <Link to="/notifications">See all</Link>
          </div>
          {notifications.loading ? (
            <p className="muted">Loading…</p>
          ) : !notifications.value || notifications.value.items.length === 0 ? (
            <p className="muted">Nothing new.</p>
          ) : (
            <ul className="list">
              {notifications.value.items.map((n) => (
                <li key={n._id} className={`list-item${n.isRead ? '' : ' unread'}`}>
                  {!n.isRead && <span className="dot" aria-hidden="true" />}
                  <div className="grow">
                    <strong>{n.title}</strong>
                    <div className="muted small">{n.message}</div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </>
  );
}
