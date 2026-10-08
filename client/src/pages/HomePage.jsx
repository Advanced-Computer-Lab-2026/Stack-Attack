// HomePage.jsx — every role's own home screen (the logo and "Home" link here)
// Owner: Whole team (shared)
//
// Each role gets its own hero (message, colours, main actions), its own live
// numbers and its own checklist. Each number loads on its own, so one failing
// call shows "—" instead of breaking the page.

import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { navLinksFor } from '../routes';
import Icon from '../components/Icons';
import { NAV_ICONS } from '../components/Navbar';
import { ShinyButton } from '@/components/ui/shiny-button';
import AnimatedGradient from '@/components/ui/animated-gradient';
import { getTheme } from '../theme';
import { Calendar } from '@/components/ui/calendar';
import { getMyNotifications } from '../services/notificationApi';
import { getMyWallet } from '../services/paymentApi';
import { getMyPreferences, listAdvisingStudents } from '../services/advisingApi';
import { safeInternalPath } from '../lib/safeLink';

// What each role sees first. Every path here is one that role may open.
const ROLE_HOME = {
  normal: {
    lead: 'Your week at a glance: classes, rooms and group swaps, all in one calm place.',
    primary: { to: '/my-schedule', label: 'Open my schedule' },
    secondary: { to: '/swaps', label: 'Find a group swap' },
    week: ['on', '', 'hot', 'soft', '', 'sky', 'on', '', 'on', '', 'on', '', 'soft', 'hot', ''],
    checklist: ['Check today’s rooms before you leave home', 'Look for a group swap if a slot clashes', 'Turn on notifications so schedule changes reach you'],
  },
  advising: {
    lead: 'Plan your next term: rank your preferences before the deadline and keep an eye on your wallet.',
    primary: { to: '/preferences', label: 'Set my preferences' },
    secondary: { to: '/academic-history', label: 'Academic history' },
    week: ['on', 'sky', '', 'on', '', '', 'hot', 'next', 'soft', '', 'on', '', '', 'sky', 'on'],
    checklist: ['Rank your preferred courses and days off', 'Review your academic history and missing courses', 'Keep enough balance in your wallet for advising'],
  },
  advisor: {
    lead: 'See who needs you today and keep every advising student on track.',
    primary: { to: '/advising', label: 'Open my students' },
    secondary: { to: '/notifications', label: 'Notifications' },
    week: ['on', 'sky', '', 'soft', '', 'hot', '', 'on', 'soft', '', 'next', '', 'on', '', 'sky'],
    checklist: ['Filter the list to your assigned students', 'Open a student to read their preferences', 'Check their academic history before advising'],
  },
  coordinator: {
    lead: 'Keep groups, advisors and advising students moving, all from one place.',
    primary: { to: '/templates', label: 'Group schedules' },
    secondary: { to: '/advisors', label: 'Manage advisors' },
    week: ['on', 'hot', 'on', '', 'soft', 'sky', '', 'on', 'on', 'on', '', 'next', 'soft', '', 'hot'],
    checklist: ['Publish group schedules for each major and semester', 'Assign an advisor to every advising student', 'Follow up on students who have not sent preferences'],
  },
  admin: {
    lead: 'Run the term: terms, the course catalogue and course offerings for the whole university.',
    primary: { to: '/catalogue', label: 'Terms & courses' },
    secondary: { to: '/offerings', label: 'Offerings' },
    week: ['on', '', 'hot', '', 'on', 'sky', 'soft', 'sky', 'soft', 'sky', 'on', '', 'hot', '', 'next'],
    checklist: ['Set the current term and its advising deadline', 'Keep the course catalogue up to date', 'Publish offerings so coordinators can build groups'],
  },
};

// The hero's moving background: soft cream, orange and crimson tints (light)
// or deep slate tints (dark), slow, and still for people who ask their system
// for reduced motion. Kept light enough that the hero text stays readable.
function useHeroGradient() {
  const [theme, setThemeState] = useState(getTheme);
  const [reduce, setReduce] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  useEffect(() => {
    const onTheme = (e) => setThemeState(e.detail);
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onMotion = () => setReduce(mq.matches);
    window.addEventListener('themechange', onTheme);
    mq.addEventListener('change', onMotion);
    return () => {
      window.removeEventListener('themechange', onTheme);
      mq.removeEventListener('change', onMotion);
    };
  }, []);
  return useMemo(
    () => ({
      preset: 'custom',
      ...(theme === 'dark'
        ? { color1: '#1a282f', color2: '#3a2326', color3: '#2b2a1f' }
        : { color1: '#fdf0d5', color2: '#ffe0c2', color3: '#fde3df' }),
      rotation: -20,
      proportion: 45,
      scale: 0.6,
      speed: reduce ? 0 : 6,
      distortion: 8,
      swirl: 55,
      swirlIterations: 6,
      softness: 100,
      shape: 'Checks',
      shapeSize: 30,
    }),
    [theme, reduce]
  );
}

function greeting() {
  const h = new Date().getHours();
  if (h < 12) return 'Good morning';
  if (h < 18) return 'Good afternoon';
  return 'Good evening';
}

// Loads one value; "—" if that call fails instead of breaking the page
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
      <div className="stat-value" key={String(value)}>
        {value}
      </div>
      {hint && <div className="stat-hint">{hint}</div>}
    </div>
  );
}

const countOf = (data) => data?.total ?? data?.items?.length ?? 0;
const formatDay = (value) => new Date(value).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
const ordinal = (n) => (n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');

export default function HomePage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const role = user.role;
  const isAdvisingStudent = role === 'student' && user.studentType === 'advising';
  const key = role === 'student' ? (isAdvisingStudent ? 'advising' : 'normal') : role;
  const copy = ROLE_HOME[key] || ROLE_HOME.normal;
  const heroGradient = useHeroGradient();

  const notifications = useValue(() => getMyNotifications({ limit: 4 }));
  const wallet = useValue(getMyWallet, isAdvisingStudent);
  const prefs = useValue(getMyPreferences, isAdvisingStudent);
  const mine = useValue(() => listAdvisingStudents({ advisor: 'me' }), role === 'advisor');
  const allAdvising = useValue(() => listAdvisingStudents(), role === 'advisor' || role === 'coordinator');

  // "Dr. Salma Adel" -> "Dr. Salma", "Mariam Hassan" -> "Mariam"
  const nameParts = user.fullName.split(' ').filter(Boolean);
  const firstName = /^(dr|prof|eng|mr|mrs|ms)\.?$/i.test(nameParts[0] || '') ? nameParts.slice(0, 2).join(' ') : nameParts[0];
  const roleLabel = role === 'student' ? `${isAdvisingStudent ? 'Advising' : 'Normal'} student` : role[0].toUpperCase() + role.slice(1);
  const dateLabel = new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
  const shortcuts = navLinksFor(user).filter((l) => l.path !== '/home');

  // calendar: today, plus the advising deadline when it falls in this month
  const today = new Date();
  const highlightedDays = [today.getDate()];
  const deadline = prefs.value?.advisingDeadline ? new Date(prefs.value.advisingDeadline) : null;
  const deadlineThisMonth = deadline && deadline.getMonth() === today.getMonth() && deadline.getFullYear() === today.getFullYear();
  if (deadlineThisMonth) highlightedDays.push(deadline.getDate());
  const calendarNote = deadlineThisMonth
    ? `Today and your advising deadline (${formatDay(deadline)}) are highlighted.`
    : 'Today is highlighted. Plan your week from here.';

  return (
    <>
      <section className="home-hero" data-role={key === 'normal' || key === 'advising' ? 'student' : key} aria-labelledby="home-title">
        <AnimatedGradient config={heroGradient} className="hero-gradient" />
        <div>
          <p className="eyebrow">
            <span>{roleLabel}</span>
            <span className="eyebrow-date">{dateLabel}</span>
          </p>
          <h1 id="home-title">
            {greeting()}, {firstName}
          </h1>
          <p className="home-hero-lead">{copy.lead}</p>
          <div className="home-hero-actions">
            <ShinyButton className="brand" onClick={() => navigate(copy.primary.to)}>
              {copy.primary.label}
            </ShinyButton>
            <Link to={copy.secondary.to} className="btn btn-secondary">
              {copy.secondary.label}
            </Link>
          </div>
        </div>
        <div className="home-hero-art" aria-hidden="true">
          <div className="hero-week">
            {copy.week.map((cell, i) => (
              <i key={i} className={cell || undefined} />
            ))}
          </div>
        </div>
      </section>

      <div className="stat-grid">
        {isAdvisingStudent && (
          <>
            <Stat label="Wallet balance" state={wallet} render={(v) => `${Number(v.balance).toLocaleString()} EGP`} tone="sky" />
            <Stat
              label="Preferences"
              state={prefs}
              render={(v) => (v.submitted ? 'Sent' : v.isOpen ? 'Not sent yet' : 'Closed')}
              hint={prefs.value?.advisingDeadline ? `Deadline ${formatDay(prefs.value.advisingDeadline)}` : undefined}
              tone={prefs.value && !prefs.value.submitted && prefs.value.isOpen ? 'pink' : 'blue'}
            />
          </>
        )}
        {role === 'advisor' && (
          <>
            <Stat label="My advising students" state={mine} render={countOf} />
            <Stat label="All advising students" state={allAdvising} render={countOf} tone="blue" />
          </>
        )}
        {role === 'coordinator' && <Stat label="Advising students" state={allAdvising} render={countOf} tone="plum" />}
        <Stat
          label="Unread notifications"
          state={notifications}
          render={(v) => v.unreadCount}
          hint={<Link to="/notifications">See all</Link>}
          tone={role === 'admin' ? 'pink' : role === 'coordinator' ? 'sky' : undefined}
        />
      </div>

      <div className="split">
        <div className="card">
          <div className="section-title">
            <h2>Jump back in</h2>
          </div>
          <div className="shortcuts">
            {shortcuts.map((l) => (
              <Link key={l.path} to={l.path} className="shortcut">
                <span className="nav-icon">
                  <Icon name={NAV_ICONS[l.path]} />
                </span>
                {l.nav}
              </Link>
            ))}
          </div>
        </div>

        <div>
          <div className="home-calendar">
            <Calendar
              title="This month"
              description={calendarNote}
              actionLabel={copy.primary.label}
              linkTo={copy.primary.to}
              caption={`Today is the ${today.getDate()}${ordinal(today.getDate())}`}
              highlightedDays={highlightedDays}
            />
          </div>

          <div className="card">
            <div className="card-header">
              <h2>Latest notifications</h2>
              <Link to="/notifications">See all</Link>
            </div>
            {notifications.loading ? (
              <p className="muted">Loading…</p>
            ) : notifications.failed ? (
              <p className="muted">Notifications could not be loaded. Try again in a moment.</p>
            ) : notifications.value.items.length === 0 ? (
              <p className="muted">You’re all caught up.</p>
            ) : (
              <ul className="list">
                {notifications.value.items.map((n) => {
                  const target = safeInternalPath(n.link);
                  return (
                    <li key={n._id} className="list-item">
                      {!n.isRead && <span className="dot" aria-label="Unread" />}
                      <div className="grow">
                        <strong>{target ? <Link to={target}>{n.title}</Link> : n.title}</strong>
                        <div className="muted small">{n.message}</div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          <div className="card">
            <h2>Good to do this week</h2>
            <ul className="tips">
              {copy.checklist.map((t) => (
                <li key={t}>{t}</li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </>
  );
}
