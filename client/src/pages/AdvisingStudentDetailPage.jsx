// AdvisingStudentDetailPage.jsx — one advising student, as an advisor sees them
// Owner: Member 6 — Advising Builder
//
// Req 53: the advising details of the student chosen in the advising list
// Req 58: the student's scheduling preferences (StudentPreferencesCard)
// Req 59: credit-hour allowance and bachelor-project eligibility (AdvisingOverviewCard)
// Req 62: create the student's advising draft (AdvisingDraftCard), with the preferences shown below it
// Req 64: ask the Coordinator to remove a mandatory course (RemovalRequestsCard)
// Req 60: add the bachelor project and its courses (BachelorProjectCard)
// Academic history, transcript and mandatory courses (Req 54-56, 61) are Member 1's
// pages; the "Academic history" button opens them.

import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import Button from '../components/Button';
import AdvisingDraftCard from '../components/AdvisingDraftCard';
import AdvisingOverviewCard from '../components/AdvisingOverviewCard';
import BachelorProjectCard from '../components/BachelorProjectCard';
import RemovalRequestsCard from '../components/RemovalRequestsCard';
import ExtraHoursRequestCard from '../components/ExtraHoursRequestCard';
import StudentPreferencesCard from '../components/StudentPreferencesCard';
import StudentScheduleCard from '../components/StudentScheduleCard';
import { getErrorMessage } from '../services/api';
import { getAdvisingStudent } from '../services/advisingApi';

const formatDateTime = (value) => (value ? new Date(value).toLocaleString() : '—');
const formatDate = (value) => (value ? new Date(value).toLocaleDateString() : '—');

function Detail({ label, children }) {
  return (
    <div className="row">
      <span className="muted">{label}:</span>
      <span>{children ?? '—'}</span>
    </div>
  );
}

export default function AdvisingStudentDetailPage() {
  const { studentId } = useParams();
  const navigate = useNavigate();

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

  const backButton = (
    <Button variant="secondary" onClick={() => navigate('/advising')}>
      Back to advising students
    </Button>
  );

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
        <div className="page-header">
          <h1>Student details</h1>
          <div className="actions">{backButton}</div>
        </div>
        <div className="alert alert-error">{error || 'Student not found'}</div>
      </>
    );
  }

  const onProbation = student.academicStanding?.toLowerCase().includes('probation');

  return (
    <>
      <div className="page-header">
        <div>
          <h1>{student.fullName}</h1>
          <p className="subtitle">
            {student.studentId} — {student.email}
          </p>
        </div>
        <div className="actions">
          {backButton}
          <Button onClick={() => navigate(`/advising/students/${student._id}/history`)}>Academic history</Button>
        </div>
      </div>

      <div className="grid-2">
        <div className="card">
          <h2>Student</h2>
          <Detail label="Faculty">{student.faculty}</Detail>
          <Detail label="Major">{student.major}</Detail>
          <Detail label="Current semester">{student.currentSemester}</Detail>
          <Detail label="GPA">{student.gpa}</Detail>
          <Detail label="Completed hours">{student.completedHours}</Detail>
          <Detail label="Academic standing">
            <span className={`badge ${onProbation ? 'badge-warning' : 'badge-success'}`}>{student.academicStanding}</span>
          </Detail>
          <Detail label="Account">
            <span className={`badge ${student.isActive ? 'badge-success' : 'badge-danger'}`}>
              {student.isActive ? 'Active' : 'Inactive'}
            </span>
          </Detail>
        </div>

        <div className="card">
          <h2>Advising</h2>
          <Detail label="Advisor">{student.advisor?.fullName ?? 'Not assigned'}</Detail>
          <Detail label="Advising reason">{student.advisingReason}</Detail>
          <Detail label="Schedule status">
            <span className="badge badge-primary">{student.workflowStatus}</span>
          </Detail>
          <Detail label="Blocking step">{student.blockingStep}</Detail>
          <Detail label="Last update">{formatDateTime(student.workflowUpdatedAt)}</Detail>

          {student.advisorHistory.length > 0 && (
            <>
              {/* Space above so the heading doesn't touch "Last update", and less below so it sits with its list */}
              <h3 style={{ margin: '1.25rem 0 0.5rem' }}>Advisor history</h3>
              <ul style={{ marginTop: 0 }}>
                {student.advisorHistory.map((h, i) => (
                  <li key={`${i}-${h.assignedAt}`}>
                    {h.advisor?.fullName ?? 'Unknown advisor'}: {formatDate(h.assignedAt)} to{' '}
                    {h.unassignedAt ? formatDate(h.unassignedAt) : 'now'}
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      </div>

      {/* Req 59: credit-hour allowance and bachelor-project eligibility */}
      <AdvisingOverviewCard studentId={student._id} />

      {/* Req 62: the advising draft, with the student's preferences right below it */}
      <AdvisingDraftCard
        studentId={student._id}
        onCreated={handleDraftCreated}
        onCoursesChanged={() => setCoursesKey((k) => k + 1)}
      />
      <StudentPreferencesCard studentId={student._id} />

      {/* Req 64: remove a mandatory course (the Coordinator decides) */}
      <RemovalRequestsCard key={`removal-${draftKey}-${coursesKey}`} studentId={student._id} />

      {/* Req 60: the bachelor project */}
      <BachelorProjectCard key={`bachelor-${draftKey}-${coursesKey}`} studentId={student._id} />

      {/* Req 83, 96: extra credit hours for this student */}
      <ExtraHoursRequestCard studentId={student._id} />

      {/* Req 31: advisors and coordinators see the student's schedule */}
      <StudentScheduleCard studentId={student._id} />
    </>
  );
}