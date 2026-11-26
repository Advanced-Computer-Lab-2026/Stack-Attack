// home/StaffHome.jsx — home screens for advisors, coordinators and admins
// Owner: Whole team (shared)
//
// Advisor     → "Caseload": your advising students and where each one is.
// Coordinator → "Operations": group schedules, advisors, the advising pipeline.
// Admin       → "Control desk": catalogue, offerings, terms and accounts.
// Each number loads on its own, so one failing call never blanks the page.

import { Link, useNavigate } from 'react-router-dom';
import GlassLink from '../GlassLink';
import { useAuth } from '../../context/AuthContext';
import { BentoCard, Calendar } from '@/components/ui/calendar';
import { listAdvisingStudents, getFilterOptions } from '../../services/advisingApi';
import { listStudents } from '../../services/studentApi';
import { listTemplates } from '../../services/scheduleApi';
import { listCourses, listTerms, listOfferings } from '../../services/courseApi';
import { termLabel, statusBadgeClass, COURSE_TYPES, MAJORS } from '../../constants';
import {
  Bars, LatestNotifications, Meter, QuickActions, TermTimeline,
  countBy, firstName, focusMonth, greeting, show, termDates, todayLabel, useValue,
} from './shared';

const FINISHED = ['Processed'];

// The rows an empty chart still shows (with 0), so the chart keeps its shape
const MAIN_ADVISING_STATUSES = ['Not Started', 'Draft', 'Ready for Student Review', 'Processed'];
const COMMON_ADVISING_REASONS = ['Failed courses', 'Transfer student', 'Out of sequence after failed courses', 'Returning from a leave of absence'];

function useCurrentTerm() {
  return useValue(() => listTerms().then(({ items }) => items.find((t) => t.isCurrent) || null));
}

function TermCalendar({ term, to, cta }) {
  const marks = term.value ? termDates(term.value) : [];
  const month = focusMonth(marks);
  return (
    <BentoCard
      eyebrow={term.value ? termLabel(term.value) : 'Current term'}
      title={month.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })}
      description={term.loading ? 'Loading the term dates…' : marks.length ? 'Deadlines and key dates of the current term.' : undefined} // no term: just the empty month
      to={to}
      cta={cta}
      legend={[
        { tone: 'red', label: 'Deadline' },
        { tone: 'gold', label: 'Registration' },
        { tone: 'ink', label: 'Teaching' },
      ]}
    >
      <Calendar month={month} marks={marks} />
    </BentoCard>
  );
}

function TermCard({ term }) {
  return (
    <div className="card" style={{ height: '100%' }}>
      <div className="card-header">
        <h2>Term dates</h2>
        {term.value && <span className="badge badge-ink">{termLabel(term.value)}</span>}
      </div>
      {term.loading ? <p className="muted">Loading…</p> : <TermTimeline term={term.value} />}
    </div>
  );
}

// ---------------------------------------------------------------- advisor

export function AdvisorHome() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const mine = useValue(() => listAdvisingStudents({ advisor: 'me' }));
  const term = useCurrentTerm();
  const items = mine.value?.items || [];
  const notStarted = items.filter((s) => s.workflowStatus === 'Not Started').length;
  const done = items.filter((s) => FINISHED.includes(s.workflowStatus)).length;
  const inProgress = items.length - notStarted - done;

  return (
    <>
      <section className="home-hero cinematic live">
        <div>
          <div className="eyebrow">Advisor · {todayLabel()}</div>
          <h1>
            {greeting()}, {firstName(user.fullName)}.
          </h1>
          <p className="hero-sub">
            {mine.loading
              ? 'Loading your students…'
              : items.length
                ? `${notStarted} of your students haven't started advising yet.`
                : 'No advising students are assigned to you yet.'}
          </p>
          <div className="hero-actions">
            <GlassLink to="/advising">Open my students</GlassLink>
          </div>
        </div>
        <div className="hero-figure">
          <div className="label">My advising students</div>
          <div className="big">{show(mine, (v) => v.total)}</div>
        </div>
        <div className="hero-kpis">
          <div><b>{mine.loading ? '…' : notStarted}</b><span>Not started</span></div>
          <div><b>{mine.loading ? '…' : inProgress}</b><span>In progress</span></div>
          <div><b>{mine.loading ? '…' : done}</b><span>Processed</span></div>
          <div><b>{mine.loading ? '…' : new Set(items.map((s) => s.major)).size}</b><span>Majors</span></div>
        </div>
      </section>

      <div className="bento">
        <div className="card span-6">
          <h2>Where they are</h2>
          {mine.loading ? <p className="muted">Loading…</p> : <Bars rows={countBy(items, (s) => s.workflowStatus)} labels={MAIN_ADVISING_STATUSES} />}
        </div>
        <div className="card span-6">
          <h2>Why they're in advising</h2>
          {mine.loading ? <p className="muted">Loading…</p> : <Bars rows={countBy(items, (s) => s.advisingReason)} labels={COMMON_ADVISING_REASONS} />}
        </div>
      </div>

      <div className="card">
        <div className="card-header">
          <h2>My students</h2>
          <Link to="/advising">Filter and search</Link>
        </div>
        {mine.loading ? (
          <p className="muted">Loading…</p>
        ) : items.length === 0 ? (
          <p className="muted">When the coordinator assigns students to you they appear here.</p>
        ) : (
          <ul className="list">
            {items.slice(0, 8).map((s) => (
              <li
                key={s._id}
                className="list-item clickable"
                tabIndex={0}
                onClick={() => navigate(`/advising/students/${s._id}`)}
                onKeyDown={(e) => e.key === 'Enter' && navigate(`/advising/students/${s._id}`)}
              >
                <span className="avatar" aria-hidden="true">
                  {s.fullName.split(' ').slice(0, 2).map((p) => p[0]).join('')}
                </span>
                <div className="grow">
                  <strong>{s.fullName}</strong>
                  <div className="muted small">
                    {s.studentId} · {s.major} · Semester {s.currentSemester}
                  </div>
                </div>
                <span className={`badge ${statusBadgeClass(s.workflowStatus)}`}>
                  {s.workflowStatus}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="bento">
        <div className="span-5"><TermCalendar term={term} to="/advising" cta="My students" /></div>
        <div className="span-7"><TermCard term={term} /></div>
      </div>

      <LatestNotifications />
    </>
  );
}

// ---------------------------------------------------------------- coordinator

export function CoordinatorHome() {
  const { user } = useAuth();
  const students = useValue(() => listStudents());
  const advising = useValue(() => listAdvisingStudents());
  const templates = useValue(() => listTemplates());
  const filters = useValue(getFilterOptions);
  const term = useCurrentTerm();

  const all = students.value?.items || [];
  const normal = all.filter((s) => s.studentType === 'normal');
  const unassigned = normal.filter((s) => s.workflowStatus === 'Not Assigned').length;
  const tpl = templates.value?.items || [];
  const published = tpl.filter((t) => t.isPublished).length;
  const advisingItems = advising.value?.items || [];
  const noAdvisor = advisingItems.filter((s) => !s.advisor).length;

  return (
    <>
      <section className="home-hero cinematic live">
        <div>
          <div className="eyebrow">Coordinator · {todayLabel()}</div>
          <h1>
            {greeting()}, {firstName(user.fullName)}.
          </h1>
          <p className="hero-sub">
            {students.loading
              ? 'Loading the operations board…'
              : `${unassigned} normal student${unassigned === 1 ? '' : 's'} still need a group, and ${noAdvisor} advising student${noAdvisor === 1 ? '' : 's'} need an advisor.`}
          </p>
          <div className="hero-actions">
            <GlassLink to="/templates">Group schedules</GlassLink>
            <Link to="/advisors" className="btn btn-secondary">Advisors</Link>
          </div>
        </div>
        <div className="hero-figure">
          <div className="label">Students</div>
          <div className="big">{show(students, (v) => v.total)}</div>
        </div>
        <div className="hero-kpis">
          <div><b>{show(students, () => normal.length)}</b><span>Normal students</span></div>
          <div><b>{show(advising, (v) => v.total)}</b><span>Advising students</span></div>
          <div><b>{show(templates, (v) => v.total)}</b><span>Group schedules</span></div>
          <div><b>{show(filters, (v) => v.advisors.length)}</b><span>Advisors in system</span></div>
        </div>
      </section>

      <div className="bento">
        <div className="card span-6">
          <div className="card-header">
            <h2>Group schedules</h2>
            <Link to="/templates">Manage</Link>
          </div>
          {templates.loading ? (
            <p className="muted">Loading…</p>
          ) : (
            <Meter parts={[{ label: 'Published', value: published }, { label: 'Draft', value: tpl.length - published }]} />
          )}
          <h3 style={{ marginTop: 'var(--space-5)' }}>Normal students</h3>
          {students.loading ? (
            <p className="muted">Loading…</p>
          ) : (
            <Meter parts={[{ label: 'Need a group', value: unassigned }, { label: 'Have a group', value: normal.length - unassigned }]} />
          )}
        </div>
        <div className="card span-6">
          <div className="card-header">
            <h2>Advising pipeline</h2>
            <Link to="/advising">Open</Link>
          </div>
          {advising.loading ? <p className="muted">Loading…</p> : <Bars rows={countBy(advisingItems, (s) => s.workflowStatus)} labels={MAIN_ADVISING_STATUSES} />}
        </div>
      </div>

      <div className="bento">
        <div className="span-6">
          <QuickActions
            items={[
              { to: '/templates', label: 'Build a group schedule', hint: 'Pick slots per major, semester and group' },
              { to: '/templates', label: 'Assign a student to a group', hint: 'Publish first, then assign' },
              { to: '/advisors', label: 'Add or assign an advisor', hint: 'Add by GUC email' },
              { to: '/students', label: 'Find a student', hint: 'Search by name, ID or email' },
            ]}
          />
        </div>
        <div className="span-6"><TermCalendar term={term} to="/templates" cta="Group schedules" /></div>
      </div>

      <LatestNotifications />
    </>
  );
}

// ---------------------------------------------------------------- admin

export function AdminHome() {
  const { user } = useAuth();
  const courses = useValue(listCourses);
  const terms = useValue(listTerms);
  const students = useValue(() => listStudents());
  const current = terms.value?.items?.find((t) => t.isCurrent) || null;
  const offerings = useValue(
    () => listTerms().then(({ items }) => {
      const now = items.find((t) => t.isCurrent);
      return now ? listOfferings(now._id) : { items: [], total: 0 };
    })
  );
  const termState = { loading: terms.loading, failed: terms.failed, value: current };

  const offeringItems = offerings.value?.items || [];
  const published = offeringItems.filter((o) => o.isPublished).length;
  const slots = offeringItems.reduce((sum, o) => sum + (o.slots?.length || 0), 0);
  const all = students.value?.items || [];
  const inactive = all.filter((s) => s.isActive === false).length;
  const courseItems = courses.value?.items || [];

  return (
    <>
      <section className="home-hero cinematic live">
        <div>
          <div className="eyebrow">Admin · {todayLabel()}</div>
          <h1>
            {greeting()}, {firstName(user.fullName)}.
          </h1>
          <p className="hero-sub">
            {offerings.loading
              ? 'Loading the control desk…'
              : current
                ? `${termLabel(current)} has ${offeringItems.length} offering${offeringItems.length === 1 ? '' : 's'}, ${published} published.`
                : 'No term is marked as current. Create or pick one in Terms & courses.'}
          </p>
          <div className="hero-actions">
            <GlassLink to="/offerings">Offerings</GlassLink>
            <Link to="/catalogue" className="btn btn-secondary">Terms & courses</Link>
          </div>
        </div>
        <div className="hero-figure">
          <div className="label">Courses in the catalogue</div>
          <div className="big">{show(courses, (v) => v.total)}</div>
        </div>
        <div className="hero-kpis">
          <div><b>{show(terms, (v) => v.total)}</b><span>Terms</span></div>
          <div><b>{show(offerings, (v) => v.total)}</b><span>Offerings this term</span></div>
          <div><b>{show(offerings, () => slots)}</b><span>Class slots</span></div>
          <div><b>{show(students, (v) => v.total)}</b><span>Student accounts</span></div>
        </div>
      </section>

      <div className="bento">
        <div className="card span-6">
          <div className="card-header">
            <h2>Catalogue by type</h2>
            <Link to="/catalogue">Courses</Link>
          </div>
          {courses.loading ? <p className="muted">Loading…</p> : <Bars rows={countBy(courseItems, (c) => c.courseType)} labels={COURSE_TYPES} />}
          <h3 style={{ marginTop: 'var(--space-5)' }}>By major</h3>
          {courses.loading ? null : <Bars rows={countBy(courseItems.flatMap((c) => (c.majors?.length ? c.majors : ['No major'])).map((m) => ({ m })), (x) => x.m)} labels={MAJORS} />}
        </div>
        <div className="card span-6">
          <div className="card-header">
            <h2>This term's offerings</h2>
            <Link to="/offerings">Manage</Link>
          </div>
          {offerings.loading ? (
            <p className="muted">Loading…</p>
          ) : (
            <Meter parts={[{ label: 'Published', value: published }, { label: 'Hidden', value: offeringItems.length - published }]} />
          )}
          <h3 style={{ marginTop: 'var(--space-5)' }}>Student accounts</h3>
          {students.loading ? (
            <p className="muted">Loading…</p>
          ) : (
            <Meter parts={[{ label: 'Active', value: all.length - inactive }, { label: 'Deactivated', value: inactive }]} />
          )}
        </div>
      </div>

      <div className="bento">
        <div className="span-5"><TermCalendar term={termState} to="/catalogue" cta="Terms" /></div>
        <div className="span-7">
          <QuickActions
            items={[
              { to: '/catalogue', label: 'Add a course', hint: 'Or import many from a CSV file' },
              { to: '/catalogue', label: 'Create a term', hint: 'Dates and deadlines' },
              { to: '/offerings', label: 'Open a course this term', hint: 'Then add its lecture, tutorial and lab slots' },
              { to: '/students', label: 'Activate or deactivate an account', hint: 'Open the student, then change access' },
            ]}
          />
        </div>
      </div>

      <div className="bento">
        <div className="span-6"><TermCard term={termState} /></div>
        <div className="span-6"><LatestNotifications /></div>
      </div>
    </>
  );
}
