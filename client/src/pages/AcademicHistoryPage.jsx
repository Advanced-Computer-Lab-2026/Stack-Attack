// AcademicHistoryPage.jsx — courses done, current and remaining, plus transcripts
// Owner: Member 7 — Requests, Payments & Graduation
//
// Req 54: completed / current / remaining courses with totals
// Req 55: transcript for one attended academic year, split by term
// Req 56: download the displayed transcript as a PDF file (lib/transcriptPdf.js)
// Req 61: advisors and coordinators also see the student's mandatory courses
//
// An advising student sees their own record (/academic-history).
// Advisors and coordinators open /advising/students/:studentId/history.

import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import Button from '../components/Button';
import Table from '../components/Table';
import Icon from '../components/Icons';
import { getErrorMessage } from '../services/api';
import { getHistory, getTranscript, getMandatoryCourses } from '../services/academicApi';
import { downloadTranscriptPdf } from '../lib/transcriptPdf';
import { statusBadgeClass } from '../constants';
import BackLink from '../components/BackLink';

const courseColumns = [
  { key: 'code', header: 'Code' },
  { key: 'name', header: 'Course' },
  { key: 'creditHours', header: 'Credit hours' },
];

export default function AcademicHistoryPage() {
  const { studentId = 'me' } = useParams();
  const isStaffView = studentId !== 'me';

  const [tab, setTab] = useState('history');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [history, setHistory] = useState(null);
  const [years, setYears] = useState([]);
  const [year, setYear] = useState('');
  const [transcript, setTranscript] = useState(null);
  const [transcriptError, setTranscriptError] = useState('');
  const [mandatory, setMandatory] = useState(null);
  const [mandatoryError, setMandatoryError] = useState('');
  const [downloading, setDownloading] = useState(false);

  useEffect(() => {
    if (!isStaffView) return undefined;
    let cancelled = false;
    getMandatoryCourses(studentId)
      .then((data) => !cancelled && setMandatory(data.items))
      .catch((err) => !cancelled && setMandatoryError(getErrorMessage(err)));
    return () => {
      cancelled = true;
    };
  }, [studentId, isStaffView]);

  useEffect(() => {
    let cancelled = false;
    Promise.all([getHistory(studentId), getTranscript(studentId)])
      .then(([h, t]) => {
        if (cancelled) return;
        setHistory(h);
        setYears(t.years);
        setYear(t.years[t.years.length - 1] || '');
      })
      .catch((err) => !cancelled && setError(getErrorMessage(err)))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [studentId]);

  useEffect(() => {
    if (!year) return undefined;
    let cancelled = false;
    setTranscriptError('');
    getTranscript(studentId, year)
      .then((t) => !cancelled && setTranscript(t))
      .catch((err) => !cancelled && setTranscriptError(getErrorMessage(err)));
    return () => {
      cancelled = true;
    };
  }, [studentId, year]);

  // Req 56: builds the PDF of the transcript on screen and downloads it
  const downloadPdf = async () => {
    setDownloading(true);
    setTranscriptError('');
    try {
      await downloadTranscriptPdf(history.student, transcript);
    } catch (err) {
      setTranscriptError(`Could not create the PDF: ${err.message}`);
    } finally {
      setDownloading(false);
    }
  };

  const back = isStaffView ? `/advising/students/${studentId}` : '/home';

  if (loading) {
    return (
      <div className="loading-block">
        <span className="spinner" aria-label="Loading" />
      </div>
    );
  }

  const student = history?.student;
  const totals = history?.totals;

  return (
    <>
      <BackLink to={back}>{isStaffView ? 'Back to student' : 'Back to home'}</BackLink>
      <div className="page-header">
        <div>
          <h1>Academic history</h1>
          {student && (
            <p className="subtitle">
              {student.fullName} · {student.studentId} · {student.major} · Semester {student.currentSemester}
            </p>
          )}
        </div>
        <div className="actions">
          {tab === 'transcript' && transcript && (
            <Button onClick={downloadPdf} loading={downloading}>
              <Icon name="download" /> Download PDF
            </Button>
          )}
        </div>
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      {history && (
        <>
          <div className="stat-grid no-print">
            <div className="stat">
              <div className="stat-label">GPA</div>
              <div className="stat-value">{student.gpa ?? '—'}</div>
              <div className="stat-hint">{student.academicStanding}</div>
            </div>
            <div className="stat lime">
              <div className="stat-label">Completed</div>
              <div className="stat-value">{totals.completedCourses}</div>
              <div className="stat-hint">{student.completedHours ?? 0} credit hours</div>
            </div>
            <div className="stat violet">
              <div className="stat-label">This term</div>
              <div className="stat-value">{totals.currentCourses}</div>
              <div className="stat-hint">{totals.currentHours} credit hours</div>
            </div>
            <div className="stat red">
              <div className="stat-label">Remaining</div>
              <div className="stat-value">{totals.remainingCourses}</div>
              <div className="stat-hint">{totals.remainingHours} credit hours</div>
            </div>
          </div>

          <div className="row no-print">
            <div className="tabs" role="tablist">
              <button type="button" role="tab" aria-selected={tab === 'history'} className={`tab${tab === 'history' ? ' active' : ''}`} onClick={() => setTab('history')}>
                Courses
              </button>
              <button type="button" role="tab" aria-selected={tab === 'transcript'} className={`tab${tab === 'transcript' ? ' active' : ''}`} onClick={() => setTab('transcript')}>
                Transcript
              </button>
              {isStaffView && (
                <button type="button" role="tab" aria-selected={tab === 'mandatory'} className={`tab${tab === 'mandatory' ? ' active' : ''}`} onClick={() => setTab('mandatory')}>
                  Mandatory courses
                  {mandatory && <span className="count">{mandatory.length}</span>}
                </button>
              )}
            </div>
          </div>
          <br className="no-print" />

          {tab === 'mandatory' ? (
            <div className="card">
              <h2>Mandatory courses</h2>
              <p className="muted">Courses this student failed or did not attend and has not passed since. They must be included in the next schedule.</p>
              {mandatoryError && <div className="alert alert-error">{mandatoryError}</div>}
              <Table
                loading={!mandatory && !mandatoryError}
                columns={[
                  ...courseColumns,
                  { key: 'reason', header: 'Reason', render: (r) => <span className="badge badge-danger">{r.reason}</span> },
                  { key: 'lastAttempt', header: 'Last attempt', render: (r) => `${r.lastAttempt.term} ${r.lastAttempt.academicYear}${r.lastAttempt.grade ? ` (${r.lastAttempt.grade})` : ''}` },
                  { key: 'attempts', header: 'Attempts' },
                  { key: 'offeringSeason', header: 'Offered in' },
                  { key: 'currentlyRegistered', header: 'This term', render: (r) => (r.currentlyRegistered ? <span className="badge badge-primary">Registered</span> : '—') },
                ]}
                rows={mandatory || []}
                rowKey="code"
                emptyMessage="No mandatory courses"
              />
            </div>
          ) : tab === 'history' ? (
            <>
              <div className="card">
                <div className="card-header">
                  <h2>Current courses</h2>
                </div>
                <Table columns={courseColumns} rows={history.current} rowKey="code" emptyMessage="No courses this term" />
              </div>
              <div className="card">
                <div className="card-header">
                  <h2>Completed courses</h2>
                </div>
                <Table
                  columns={[
                    ...courseColumns,
                    { key: 'when', header: 'Taken', render: (r) => `${r.term} ${r.academicYear}` },
                    { key: 'grade', header: 'Grade' },
                  ]}
                  rows={history.completed}
                  rowKey="code"
                  emptyMessage="No completed courses yet"
                />
              </div>
              <div className="card">
                <div className="card-header">
                  <h2>Remaining courses</h2>
                </div>
                <Table
                  columns={[
                    ...courseColumns,
                    { key: 'recommendedSemester', header: 'Semester' },
                    { key: 'prerequisites', header: 'Prerequisites', render: (r) => r.prerequisites.join(', ') || '—' },
                    { key: 'failedBefore', header: 'Note', render: (r) => (r.failedBefore ? <span className="badge badge-danger">Failed before</span> : '—') },
                  ]}
                  rows={history.remaining}
                  rowKey="code"
                  emptyMessage="Nothing left. Ready to graduate!"
                />
              </div>
            </>
          ) : (
            <div className="card">
              <div className="card-header no-print">
                <h2>Transcript</h2>
                {years.length > 0 && (
                  <label className="row small">
                    Academic year
                    <select className="input" value={year} onChange={(e) => setYear(e.target.value)}>
                      {years.map((y) => (
                        <option key={y} value={y}>
                          {y}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
              </div>
              {years.length === 0 && <p className="muted">There are no graded results yet.</p>}
              {transcriptError && <div className="alert alert-error">{transcriptError}</div>}
              {transcript && (
                <>
                  <div className="print-only">
                    <h2>Transcript {transcript.academicYear}</h2>
                    <p>
                      {student.fullName} · {student.studentId} · {student.major}
                    </p>
                  </div>
                  {transcript.terms.map((t) => (
                    <div key={t.term} className="stack">
                      <h3>{t.term}</h3>
                      <Table
                        columns={[
                          ...courseColumns,
                          { key: 'grade', header: 'Grade' },
                          { key: 'status', header: 'Result', render: (r) => <span className={`badge ${statusBadgeClass(r.status)}`}>{r.status}</span> },
                        ]}
                        rows={t.courses}
                        rowKey="code"
                      />
                      <p className="muted small">
                        {t.passedHours} of {t.attemptedHours} credit hours passed
                      </p>
                    </div>
                  ))}
                  <p>
                    <strong>
                      Year total: {transcript.totals.passedHours} of {transcript.totals.attemptedHours} credit hours passed
                    </strong>
                  </p>
                </>
              )}
            </div>
          )}
        </>
      )}
    </>
  );
}
