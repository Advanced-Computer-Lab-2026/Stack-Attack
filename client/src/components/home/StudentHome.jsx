// home/StudentHome.jsx — home screens for the two kinds of student
// Owner: Whole team (shared)
//
// Normal student  → "Today board": next class, group, this month's class days.
// Advising student → "Advising file": wallet, advisor, degree progress ring.

import { Link } from 'react-router-dom';
import GlassLink from '../GlassLink';
import AcademicWarningCard from '../AcademicWarningCard'; // Sprint 3: early-warning system
import CoverNotice from '../CoverNotice'; // Sprint 3: advisor cover
import { useAuth } from '../../context/AuthContext';
import { DAYS, SLOT_TIMES, todayName } from '../../constants';
import { BentoCard, Calendar } from '@/components/ui/calendar';
import { getMySchedule, getMyCourses } from '../../services/scheduleApi';
import { getMyWallet } from '../../services/paymentApi';
import { getMyAdvisor } from '../../services/studentApi';
import { getHistory } from '../../services/academicApi';
import {
  DAY_INDEX, LatestNotifications, Stat, firstName, greeting, show, todayLabel, useValue,
} from './shared';

const nowHHMM = () => new Date().toTimeString().slice(0, 5);

// The class happening now or next: today first, then the following days
function findNextClass(calendar) {
  if (!calendar) return null;
  const today = todayName();
  const time = nowHHMM();
  const byStart = (a, b) => a.startTime.localeCompare(b.startTime);
  const todays = (calendar[today] || []).slice().sort(byStart);
  const current = todays.find((c) => c.startTime <= time && c.endTime > time);
  if (current) return { ...current, when: 'Now', day: today };
  const later = todays.find((c) => c.startTime > time);
  if (later) return { ...later, when: 'Today', day: today };

  const names = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const tomorrow = names[(new Date().getDay() + 1) % 7];
  const start = DAYS.indexOf(today); // -1 on Friday
  for (let step = 1; step <= DAYS.length; step += 1) {
    const day = DAYS[(start + step + DAYS.length) % DAYS.length];
    const first = (calendar[day] || []).slice().sort(byStart)[0];
    if (first) return { ...first, when: day === tomorrow ? 'Tomorrow' : day, day };
  }
  return null;
}

function NextClass({ schedule }) {
  if (schedule.loading) return null;
  const next = findNextClass(schedule.value?.calendar);
  return (
    <div className="next-class">
      {next ? (
        <>
          <div className="time">{next.startTime}</div>
          <div className="what">
            <b>
              {next.when === 'Now' ? 'Happening now: ' : 'Next: '}
              {next.courseCode} {next.type}
            </b>
            <span>
              {next.when === 'Now' ? `until ${next.endTime}` : next.when} · Room {next.room} · {next.courseName}
            </span>
          </div>
        </>
      ) : (
        <div className="what">
          <b>No classes yet</b>
          <span>Your group schedule will show here once a coordinator assigns it.</span>
        </div>
      )}
    </div>
  );
}

function classDays(calendar) {
  if (!calendar) return [];
  return Object.entries(calendar)
    .filter(([, list]) => list.length > 0)
    .map(([day]) => DAY_INDEX[day]);
}

function TodayCard({ schedule }) {
  const today = todayName();
  const classes = (schedule.value?.calendar?.[today] || []).slice().sort((a, b) => a.startTime.localeCompare(b.startTime));
  return (
    <div className="card">
      <div className="card-header">
        <h2>Today · {today}</h2>
        <Link to="/my-schedule">Full week</Link>
      </div>
      {schedule.loading ? (
        <p className="muted">Loading…</p>
      ) : schedule.failed || classes.length === 0 ? (
        // no schedule, or nothing today: today's five slots, empty
        <ul className="today-slots" aria-label={schedule.failed ? 'No schedule yet' : 'No classes today'}>
          {SLOT_TIMES.map((t) => (
            <li key={t.startTime}>
              <span className="small">{t.startTime}–{t.endTime}</span>
            </li>
          ))}
        </ul>
      ) : (
        <ul className="list">
          {classes.map((c, i) => (
            <li key={i} className="list-item">
              <span className={`badge ${c.type === 'lecture' ? 'badge-primary' : c.type === 'lab' ? 'badge-ink' : 'badge-accent'}`}>{c.type}</span>
              <div className="grow">
                <strong>{c.courseCode}</strong> {c.courseName}
                <div className="muted small">Room {c.room}</div>
              </div>
              <span className="small" style={{ fontWeight: 700 }}>
                {c.startTime}–{c.endTime}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function MonthCard({ schedule, to }) {
  const now = new Date();
  const days = classDays(schedule.value?.calendar);
  return (
    <BentoCard
      eyebrow="This month"
      title={now.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })}
      description={days.length ? `You have classes on ${days.length} day${days.length === 1 ? '' : 's'} every week.` : 'Class days appear here once you have a schedule.'}
      to={to}
      cta="Open my week"
      legend={[
        { tone: 'soft', label: 'Class day' },
        { tone: 'gold', label: 'Today' },
      ]}
    >
      <Calendar weeklyDays={days} />
    </BentoCard>
  );
}

export function NormalStudentHome() {
  const { user } = useAuth();
  const schedule = useValue(getMySchedule);
  const courses = useValue(getMyCourses);
  const group = schedule.value?.groupNumber;

  return (
    <>
      <section className="home-hero cinematic live">
        <div>
          <div className="eyebrow">
            {user.major} · Semester {user.currentSemester} · {todayLabel()}
          </div>
          <h1>
            {greeting()}, {firstName(user.fullName)}.
          </h1>
          <p className="hero-sub">Here's your day at a glance.</p>
          <NextClass schedule={schedule} />
          <div className="hero-actions">
            <GlassLink to="/my-schedule">My schedule</GlassLink>
            <Link to="/swaps" className="btn btn-secondary">Group swaps</Link>
          </div>
        </div>
        <div className="hero-figure">
          <div className="label">Your group</div>
          <div className="big">{schedule.loading ? '…' : group ? <>G{group}</> : '—'}</div>
        </div>
      </section>

      <div className="stat-grid">
        <Stat label="Courses this term" value={show(courses, (v) => v.total)} hint="Registered" />
        <Stat label="Credit hours" value={show(courses, (v) => v.totalCreditHours)} tone="violet" />
        <Stat
          label="Days off"
          value={schedule.loading ? '…' : schedule.value ? schedule.value.daysOff?.length ?? 0 : '—'}
          hint={schedule.value?.daysOff?.length ? schedule.value.daysOff.join(', ') : 'Besides Friday'}
          tone="lime"
        />
      </div>

      <div className="bento">
        <div className="span-5"><MonthCard schedule={schedule} to="/my-schedule" /></div>
        <div className="span-7 col-stack">
          <TodayCard schedule={schedule} />
          <LatestNotifications />
        </div>
      </div>
    </>
  );
}

function ProgressRing({ history }) {
  const t = history.value?.totals;
  const done = t?.completedCourses ?? 0;
  const all = t ? t.completedCourses + t.currentCourses + t.remainingCourses : 0;
  const pct = all ? Math.round((done / all) * 100) : 0;
  return (
    <div className="card">
      <div className="card-header">
        <h2>Degree progress</h2>
        <Link to="/academic-history">History</Link>
      </div>
      {history.loading ? (
        <p className="muted">Loading…</p>
      ) : history.failed ? (
        <p className="muted">Your academic record could not be loaded.</p>
      ) : (
        <div className="row" style={{ gap: 'var(--space-5)', alignItems: 'center' }}>
          <div className="ring" style={{ '--p': pct }} role="img" aria-label={`${pct}% of courses completed`}>
            <div>
              <b>{pct}%</b>
              <span>completed</span>
            </div>
          </div>
          <dl className="details" style={{ flex: 1, gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' }}>
            <div><dt>Completed</dt><dd>{t.completedCourses} courses</dd></div>
            <div><dt>This term</dt><dd>{t.currentCourses} courses · {t.currentHours} h</dd></div>
            <div><dt>Remaining</dt><dd>{t.remainingCourses} courses · {t.remainingHours} h</dd></div>
            <div><dt>GPA</dt><dd>{history.value.student?.gpa ?? '—'}</dd></div>
          </dl>
        </div>
      )}
    </div>
  );
}

export function AdvisingStudentHome() {
  const { user } = useAuth();
  const wallet = useValue(getMyWallet);
  const advisor = useValue(getMyAdvisor);
  const history = useValue(() => getHistory('me'));
  const schedule = useValue(getMySchedule);
  const onProbation = user.academicStanding === 'Probation';
  const advisorName = advisor.value?.advisor?.fullName;

  return (
    <>
      <section className="home-hero cinematic live">
        <div>
          <div className="eyebrow">
            Advising student · {user.major} · Semester {user.currentSemester}
          </div>
          <h1>
            {greeting()}, {firstName(user.fullName)}.
          </h1>
          <p className="hero-sub">
            {advisor.loading
              ? 'Loading your advisor…'
              : advisorName
                ? `${advisorName} is your advisor this term. Keep your preferences up to date so your plan fits you.`
                : 'No advisor has been assigned to you yet. Your coordinator will pick one soon.'}
          </p>
          <div className="hero-actions">
            <GlassLink to="/preferences">My preferences</GlassLink>
            <Link to="/academic-history" className="btn btn-secondary">Academic history</Link>
          </div>
        </div>
        <div className="hero-figure hero-wallet">
          <div className="label">Wallet balance</div>
          <div className="big">
            {show(wallet, (v) => Number(v.balance).toLocaleString())}
            <small>EGP</small>
          </div>
          <Link to="/wallet" className="small" style={{ color: 'var(--guc-cream)' }}>See transactions</Link>
        </div>
      </section>

      {/* Sprint 3 advisor cover: shown only while the student's advisor is away */}
      <CoverNotice />

      {/* Sprint 3 early-warning system: shown only after the Advisor sends a warning */}
      <AcademicWarningCard />

      <div className="stat-grid">
        <Stat
          label="Academic standing"
          value={<span style={{ fontSize: 26 }}>{user.academicStanding || '—'}</span>}
          hint={onProbation ? 'Your advisor will help you plan your way back' : 'Keep it up'}
          tone={onProbation ? 'red' : 'lime'}
        />
        <Stat label="Advising status" value={<span style={{ fontSize: 26 }}>{user.scheduleStatus || 'Not started'}</span>} tone="violet" />
        <Stat label="My advisor" value={<span style={{ fontSize: 26 }}>{show(advisor, (v) => v.advisor.fullName)}</span>} hint={advisor.value?.advisor?.email} />
      </div>

      <div className="bento">
        <div className="span-7 col-stack">
          <ProgressRing history={history} />
          <LatestNotifications />
        </div>
        <div className="span-5"><MonthCard schedule={schedule} to="/my-schedule" /></div>
      </div>
    </>
  );
}
