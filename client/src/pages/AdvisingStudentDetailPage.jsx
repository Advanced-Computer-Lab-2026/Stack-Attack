// AdvisingStudentDetailPage.jsx — one advising student, as an advisor sees them
// Owner: Member 6 — Advising Builder
//
// Req 53: the advising details of the student chosen in the advising list
// Req 58: the student's scheduling preferences (StudentPreferencesCard)
// Req 59: credit-hour allowance and bachelor-project eligibility (AdvisingOverviewCard)
// Req 62: create the student's advising draft (AdvisingDraftCard), with the preferences shown below it
// Req 64: ask the Coordinator to remove a mandatory course (RemovalRequestsCard)
// Req 60: add the bachelor project and its courses (BachelorProjectCard)
// Req 123: the student's schedule processing / reopening history (Coordinators only)
// Academic history, transcript and mandatory courses (Req 54-56, 61) are Member 1's
// pages; the "Academic history" button opens them.
//
// Layout: the advising overview and one Student card (student + advising details) side by
// side, the current schedule under them, then the advising cards. The text tabs at the top
// (SECTIONS) scroll to each part, and the one being read is underlined.

import { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import Button from '../components/Button';
import AdvisingDraftCard from '../components/AdvisingDraftCard';
import AdvisingOverviewCard from '../components/AdvisingOverviewCard';
import BachelorProjectCard from '../components/BachelorProjectCard';
import RemovalRequestsCard from '../components/RemovalRequestsCard';
import ExtraHoursRequestCard from '../components/ExtraHoursRequestCard';
import StudentPreferencesCard from '../components/StudentPreferencesCard';
import StudentScheduleCard from '../components/StudentScheduleCard';
import ScheduleHistoryCard from '../components/ScheduleHistoryCard';
import { useAuth } from '../context/AuthContext';
import { getErrorMessage } from '../services/api';
import { getAdvisingStudent } from '../services/advisingApi';
import { statusBadgeClass } from '../constants';
import BackLink from '../components/BackLink';

const formatDateTime = (value) => (value ? new Date(value).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' }) : '—');
const formatDate = (value) => (value ? new Date(value).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '—');

// The parts of the page the tabs jump to, in page order ('history' is for Coordinators only)
const SECTIONS = [
  { id: 'overview', label: 'Overview' },
  { id: 'schedule', label: 'Schedule' },
  { id: 'history', label: 'Schedule history', coordinatorOnly: true },
  { id: 'draft', label: 'Advising draft' },
  { id: 'preferences', label: 'Preferences' },
  { id: 'removals', label: 'Course removals' },
  { id: 'bachelor', label: 'Bachelor project' },
  { id: 'extra-hours', label: 'Extra hours' },
];

// Text tabs: clicking one scrolls to its part; the part being read is underlined
function SectionTabs({ sections }) {
  const [active, setActive] = useState(sections[0].id);
  const clicked = useRef(0); // while a click's smooth scroll runs, keep its tab underlined

  useEffect(() => {
    const onScroll = () => {
      if (Date.now() - clicked.current < 800) return;
      // the last part whose top has passed the tabs (or the last one at the very bottom)
      const atBottom = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4;
      let current = sections[0].id;
      for (const { id } of sections) {
        const el = document.getElementById(id);
        if (el && el.getBoundingClientRect().top <= 140) current = id;
      }
      setActive(atBottom ? sections[sections.length - 1].id : current);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [sections]);

  const go = (id) => {
    clicked.current = Date.now();
    setActive(id);
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    document.getElementById(id)?.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
  };

  return (
    <nav className="section-tabs" aria-label="Parts of this page">
      {sections.map((s) => (
        <button
          key={s.id}
          type="button"
          className={active === s.id ? 'active' : undefined}
          aria-current={active === s.id ? 'true' : undefined}
          onClick={() => go(s.id)}
        >
          {s.label}
        </button>
      ))}
    </nav>
  );
}

// One label/value pair in the shared grid (styles: .details in theme.css)
function Detail({ label, children, wide = false }) {
  return (
    <div className={wide ? 'wide' : undefined}>
      <dt>{label}</dt>
      <dd>{children ?? '—'}</dd>
    </div>
  );
}

export default function AdvisingStudentDetailPage() {
  const { studentId } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const isCoordinator = user?.role === 'coordinator';
  const sections = SECTIONS.filter((s) => isCoordinator || !s.coordinatorOnly);

  const [student, setStudent] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    getAdvisingStudent(studentId)
      .then((data) => {
        if (!cancelled) setStudent(data);
      })
      .catch((err) => {
        if (!cancelled) setError(getErrorMessage(err));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [studentId]);

  // Req 60, 64: the removal and bachelor cards need the draft, so they reload once it is created
  const [draftKey, setDraftKey] = useState(0);
  // ...and again whenever the draft's courses change, so their course lists are never out of date
  // (e.g. a course saved as mandatory must disappear from the bachelor card's list)
  const [coursesKey, setCoursesKey] = useState(0);

  // Req 62: after the draft is created, show the new workflow status without reloading
  const handleDraftCreated = (updated) => {
    if (updated) setStudent((s) => ({ ...s, ...updated }));
    setDraftKey((k) => k + 1);
  };

  const backButton = <BackLink to="/advising">Back to advising students</BackLink>;

  if (loading) {
    return (
      <div className="center-screen">
        <span className="spinner" aria-label="Loading" />
      </div>
    );
  }

  if (!student) {
    return (
      <>
        {backButton}
        <div className="page-header">
          <h1>Student details</h1>
        </div>
        <div className="alert alert-error">{error || 'Student not found'}</div>
      </>
    );
  }

  return (
    <>
      {backButton}
      <div className="page-header">
        <div>
          <h1>{student.fullName}</h1>
          <p className="subtitle">
            {student.studentId} — {student.email}
          </p>
        </div>
        <div className="actions">
          <Button onClick={() => navigate(`/advising/students/${student._id}/history`)}>Academic history</Button>
        </div>
      </div>

      <SectionTabs sections={sections} />

      <section id="overview" className="page-section grid-2">
        {/* Req 59: credit-hour allowance (bachelor-project eligibility is in the Bachelor project card below) */}
        <AdvisingOverviewCard studentId={student._id} showBachelor={false} />

        <div className="card student-card">
          <div className="card-header">
            <h2>Student</h2>
            <span className={`badge ${student.isActive ? 'badge-success' : 'badge-danger'}`}>
              {student.isActive ? 'Active account' : 'Inactive account'}
            </span>
          </div>
          <dl className="details">
            <Detail label="Faculty">{student.faculty}</Detail>
            <Detail label="Major">{student.major}</Detail>
            <Detail label="Semester">{student.currentSemester}</Detail>
            <Detail label="GPA">{student.gpa}</Detail>
            <Detail label="Completed hours">{student.completedHours}</Detail>
            <Detail label="Standing">
              <span className={`badge ${statusBadgeClass(student.academicStanding)}`}>{student.academicStanding}</span>
            </Detail>
          </dl>

          <div className="card-section">
            <h2>Advising</h2>
            <dl className="details">
              <Detail label="Advisor">{student.advisor?.fullName ?? 'Not assigned'}</Detail>
              <Detail label="Reason">{student.advisingReason}</Detail>
              <Detail label="Last update">{formatDateTime(student.workflowUpdatedAt)}</Detail>
              <Detail label="Schedule status" wide>
                <span className={`badge ${statusBadgeClass(student.workflowStatus)}`}>{student.workflowStatus}</span>
                {student.blockingStep && <span className="muted">{student.blockingStep}</span>}
              </Detail>
              {student.advisorHistory.length > 0 && (
                <Detail label="Advisor history" wide>
                  {student.advisorHistory.map((h, i) => (
                    <span key={`${i}-${h.assignedAt}`} className="muted">
                      {h.advisor?.fullName ?? 'Unknown advisor'}: {formatDate(h.assignedAt)} to{' '}
                      {h.unassignedAt ? formatDate(h.unassignedAt) : 'now'}
                    </span>
                  ))}
                </Detail>
              )}
            </dl>
          </div>
        </div>
      </section>

      {/* Req 31: advisors and coordinators see the student's schedule */}
      <section id="schedule" className="page-section">
        <StudentScheduleCard studentId={student._id} />
      </section>

      {/* Req 123: this student's schedule history (the activity API is Coordinator/Admin only) */}
      {isCoordinator && (
        <section id="history" className="page-section">
          <ScheduleHistoryCard studentCode={student.studentId} />
        </section>
      )}

      {/* Req 62: the advising draft, with the student's preferences right below it */}
      <section id="draft" className="page-section">
        <AdvisingDraftCard
          studentId={student._id}
          onCreated={handleDraftCreated}
          onCoursesChanged={() => setCoursesKey((k) => k + 1)}
        />
      </section>
      <section id="preferences" className="page-section">
        <StudentPreferencesCard studentId={student._id} />
      </section>

      {/* Req 64: remove a mandatory course (the Coordinator decides) */}
      <section id="removals" className="page-section">
        <RemovalRequestsCard key={`removal-${draftKey}-${coursesKey}`} studentId={student._id} />
      </section>

      {/* Req 60: the bachelor project */}
      <section id="bachelor" className="page-section">
        <BachelorProjectCard key={`bachelor-${draftKey}-${coursesKey}`} studentId={student._id} />
      </section>

      {/* Req 83, 96: extra credit hours for this student */}
      <section id="extra-hours" className="page-section">
        <ExtraHoursRequestCard key={`extra-${draftKey}-${coursesKey}`} studentId={student._id} />
      </section>
    </>
  );
}