// AdvisingOverviewCard.jsx — an advising student's credit-hour allowance and bachelor-project eligibility
// Owner: Member 3 — Extra hours & payments
//
//   <AdvisingOverviewCard studentId={id} />      (id = the student's _id)
//
// Req 59: advisors, coordinators and admins see the advising reason, the
// system-calculated credit-hour allowance, the schedule status and whether the
// student may take the bachelor project. Everything is calculated by the server;
// nothing here can be edited.

import { useEffect, useState } from 'react';
import { getErrorMessage } from '../services/api';
import { getAdvisingOverview } from '../services/extraHoursApi';
import { statusBadgeClass } from '../constants';

const courseList = (courses) => courses.map((c) => c.code).join(', ');

// showBachelor={false}: the page already has the Bachelor project card (it shows eligibility once)
export default function AdvisingOverviewCard({ studentId, showBachelor = true }) {
  const [overview, setOverview] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    getAdvisingOverview(studentId)
      .then((data) => {
        if (!cancelled) {
          setOverview(data);
          setError('');
        }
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

  const hours = overview?.creditHours;
  const project = overview?.bachelorProject;

  return (
    <div className="card">
      <div className="card-header">
        <h2>Advising overview</h2>
        {overview?.term && <span className="muted">{overview.term.name}</span>}
      </div>

      {loading && <span className="spinner" aria-label="Loading" />}
      {error && <div className="alert alert-error">{error}</div>}

      {overview && (
        <>
          <dl className="details details-2">
            <div>
              <dt>Advising reason</dt>
              <dd>{overview.advisingReason || '—'}</dd>
            </div>
            <div>
              <dt>Schedule status</dt>
              <dd>
                <span className={`badge ${statusBadgeClass(overview.workflowStatus)}`}>{overview.workflowStatus}</span>
                {overview.blockingStep && <div className="muted">{overview.blockingStep}</div>}
              </dd>
            </div>
          </dl>

          {/* the credit-hour numbers as tiles (on the advising student page they stretch to fill the card) */}
          <div className="card-section hours-section">
            <h3>Credit hours</h3>
            <div className="hours-grid">
              <div className="hours-tile">
                <span>Standard allowance</span>
                <b>{hours.standard}</b>
                <small className="muted">semester {hours.semester}</small>
              </div>
              <div className="hours-tile">
                <span>Credit-hour allowance</span>
                <b>{hours.allowed}</b>
                {hours.probation && <small className="muted">25% less on probation, rounded up</small>}
              </div>
              <div className="hours-tile">
                <span>Approved extra hours</span>
                <b>{hours.extra}</b>
                {!hours.canRequestExtra && <small className="muted">Probation students cannot receive extra hours</small>}
              </div>
              <div className="hours-tile hours-total">
                <span>Total usable hours</span>
                <b>{hours.total}</b>
              </div>
            </div>
          </div>

          {showBachelor && (
          <div className="card-section">
          <h3>Bachelor project</h3>
          <dl className="details details-2">
            <div className="full">
              <dt>Eligibility</dt>
              <dd>
                <span className={`badge ${project.eligible ? 'badge-success' : 'badge-danger'}`}>
                  {project.eligible ? 'Eligible' : 'Not eligible'}
                </span>
                <span className="muted">{project.reason}</span>
              </dd>
            </div>
            <div>
              <dt>English courses (incl. RPW)</dt>
              <dd>{project.englishComplete ? 'Complete' : `Missing ${courseList(project.missingEnglish)}`}</dd>
            </div>
            <div>
              <dt>Failed semester 1-6 courses</dt>
              <dd>{project.failedCourses.length ? courseList(project.failedCourses) : 'None'}</dd>
            </div>
            <div className="wide">
              <dt>Other semester 1-6 courses left</dt>
              <dd>{project.notTakenCourses.length ? courseList(project.notTakenCourses) : 'None'}</dd>
            </div>
          </dl>
          </div>
          )}
        </>
      )}
    </div>
  );
}
