// StudentDetailPage.jsx — one student's full details
// Owner: Member 3 — Student & Advisor Admin
//
// Req 6-9: everything the directory knows about one student.
// Req 10 (admin only): activate or deactivate the account, with a confirmation.
// Req 62 (Member 6): for an advising student, a coordinator can create the advising
// draft here too, with the student's preferences shown below it.

import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import Button from '../components/Button';
import StudentScheduleCard from '../components/StudentScheduleCard';
import AdvisingDraftCard from '../components/AdvisingDraftCard';
import AdvisingOverviewCard from '../components/AdvisingOverviewCard';
import StudentPreferencesCard from '../components/StudentPreferencesCard';
import ScheduleHistoryCard from '../components/ScheduleHistoryCard';
import { getErrorMessage } from '../services/api';
import { getStudent, setAccountActive } from '../services/studentApi';
import { capitalize, formatDate, statusBadgeClass } from '../constants';
import BackLink from '../components/BackLink';

export default function StudentDetailPage() {
  const { id } = useParams();
  const { user } = useAuth();
  const [student, setStudent] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [confirming, setConfirming] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;
    getStudent(id)
      .then((data) => !cancelled && setStudent(data.student))
      .catch((err) => !cancelled && setError(getErrorMessage(err)))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [id]);

  const toggleActive = async () => {
    setSaving(true);
    setError('');
    setSuccess('');
    try {
      const data = await setAccountActive(student._id, !student.isActive);
      setStudent((s) => ({ ...s, isActive: data.user.isActive }));
      setSuccess(data.message);
      setConfirming(false);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  // Req 62: after the draft is created, show the new schedule status without reloading
  const handleDraftCreated = (updated) => {
    if (updated) setStudent((s) => ({ ...s, ...updated }));
  };

  if (loading) {
    return (
      <div className="loading-block">
        <span className="spinner" aria-label="Loading" />
      </div>
    );
  }

  // Req 62: only coordinators may use the advising draft here (admins cannot), and only for advising students
  const showAdvisingDraft = user.role === 'coordinator' && student?.studentType === 'advising';

  return (
    <>
      <BackLink to="/students">Back to students</BackLink>

      <div className="page-header">
        <div>
          <h1>{student ? student.fullName : 'Student'}</h1>
          {student && (
            <p className="subtitle">
              {student.studentId} · {student.email}
            </p>
          )}
        </div>
      </div>

      {error && <div className="alert alert-error">{error}</div>}
      {success && <div className="alert alert-success">{success}</div>}

      {student && (
        <>
          <div className="card">
            <div className="card-header">
              <h2>Student details</h2>
              {student.isActive ? <span className="badge badge-success">Active account</span> : <span className="badge badge-danger">Deactivated</span>}
            </div>
            <dl className="details">
              <div><dt>Student ID</dt><dd>{student.studentId}</dd></div>
              <div><dt>GUC email</dt><dd>{student.email}</dd></div>
              <div><dt>Student type</dt><dd>{capitalize(student.studentType)}</dd></div>
              <div><dt>Faculty</dt><dd>{student.faculty || '—'}</dd></div>
              <div><dt>Major</dt><dd>{student.major}</dd></div>
              <div><dt>Current semester</dt><dd>{student.currentSemester}</dd></div>
              <div><dt>Academic standing</dt><dd><span className={`badge ${statusBadgeClass(student.academicStanding)}`}>{student.academicStanding}</span></dd></div>
              <div><dt>GPA</dt><dd>{student.gpa ?? '—'}</dd></div>
              <div><dt>Completed credit hours</dt><dd>{student.completedHours ?? '—'}</dd></div>
              <div><dt>Schedule status</dt><dd>{student.workflowStatus ? <span className={`badge ${statusBadgeClass(student.workflowStatus)}`}>{student.workflowStatus}</span> : '—'}</dd></div>
              {student.studentType === 'advising' && (
                <>
                  <div><dt>Advising reason</dt><dd>{student.advisingReason || '—'}</dd></div>
                  <div><dt>Advisor</dt><dd>{student.advisor ? `${student.advisor.fullName} (${student.advisor.email})` : 'Not assigned'}</dd></div>
                </>
              )}
              <div><dt>Account created</dt><dd>{formatDate(student.createdAt)}</dd></div>
            </dl>
          </div>

          {/* Req 59: coordinators and admins see an advising student's allowance and bachelor eligibility */}
          {student.studentType === 'advising' && <AdvisingOverviewCard studentId={student._id} />}

          {/* Req 62: the advising draft, with the student's preferences right below it */}
          {showAdvisingDraft && (
            <>
              <AdvisingDraftCard studentId={student._id} onCreated={handleDraftCreated} />
              <StudentPreferencesCard studentId={student._id} />
            </>
          )}

          {/* Req 31: coordinators and admins (read-only) see the student's schedule */}
          <StudentScheduleCard studentId={student._id} />

          {/* Req 123: this student's schedule processing and reopening history */}
          {student.studentType === 'advising' && <ScheduleHistoryCard studentCode={student.studentId} />}

          {user.role === 'admin' && (
            <div className="card">
              <h2>Account access</h2>
              <p className="muted">
                {student.isActive
                  ? 'Deactivating signs the student out everywhere and stops them logging in.'
                  : 'Activating lets the student log in again with their existing password.'}
              </p>
              {!confirming ? (
                <Button variant={student.isActive ? 'danger' : 'primary'} onClick={() => setConfirming(true)}>
                  {student.isActive ? 'Deactivate account' : 'Activate account'}
                </Button>
              ) : (
                <div className="row">
                  <span>
                    {student.isActive ? 'Deactivate' : 'Activate'} {student.fullName}'s account?
                  </span>
                  <Button variant={student.isActive ? 'danger' : 'primary'} loading={saving} onClick={toggleActive}>
                    Yes, {student.isActive ? 'deactivate' : 'activate'}
                  </Button>
                  <Button variant="secondary" onClick={() => setConfirming(false)}>Cancel</Button>
                </div>
              )}
            </div>
          )}
        </>
      )}
    </>
  );
}