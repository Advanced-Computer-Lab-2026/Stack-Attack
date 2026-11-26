// MyGraduationPlanPage.jsx — an advising student's accepted graduation plan
// Owner: Member 7 — Requests, payments & graduation review
//
// Req 114: the plan becomes visible to the student only after the Coordinator accepts it.
// Opened from the Exit exam page and from the "plan accepted" notification (the navbar is full).

import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import Table from '../components/Table';
import { getErrorMessage } from '../services/api';
import { getMyPlan } from '../services/graduationApi';
import BackLink from '../components/BackLink';

const formatDate = (value) => (value ? new Date(value).toLocaleDateString() : '—');

export default function MyGraduationPlanPage() {
  const [plan, setPlan] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    getMyPlan()
      .then((d) => setPlan(d.plan))
      .catch((err) => setError(getErrorMessage(err)))
      .finally(() => setLoading(false));
  }, []);

  return (
    <>
      <BackLink to="/home">Back to home</BackLink>
      <div className="page-header">
        <div>
          <h1>My graduation plan</h1>
          <p className="subtitle">The terms your advisor planned for every course you still need. It appears here once the coordinator accepts it.</p>
        </div>
        <div className="actions">
          <Link to="/exit-exams" className="btn btn-secondary">Exit exam</Link>
        </div>
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      {loading && (
        <div className="card loading-block">
          <span className="spinner" aria-label="Loading" />
        </div>
      )}

      {!loading && !error && !plan && (
        <>
          <div className="card">
            <div className="card-header">
              <h2>Plan details</h2>
              <span className="badge">Not accepted yet</span>
            </div>
            <dl className="details">
              <div><dt>Advisor</dt><dd>—</dd></div>
              <div><dt>Accepted on</dt><dd>—</dd></div>
              <div><dt>Terms</dt><dd>—</dd></div>
              <div><dt>Total credit hours</dt><dd>—</dd></div>
            </dl>
          </div>
          <div className="card">
            <div className="card-header">
              <h2>Terms</h2>
            </div>
            <Table
              columns={[
                { key: 'term', header: 'Term' },
                { key: 'code', header: 'Code' },
                { key: 'name', header: 'Course' },
                { key: 'creditHours', header: 'Credit hours' },
              ]}
              rows={[]}
              emptyMessage="No terms planned yet"
            />
          </div>
        </>
      )}

      {plan && (
        <>
          <div className="card">
            <dl className="details">
              <div><dt>Advisor</dt><dd>{plan.advisor?.fullName ?? '—'}</dd></div>
              <div><dt>Accepted on</dt><dd>{formatDate(plan.acceptedAt)}</dd></div>
              <div><dt>Terms</dt><dd>{plan.terms.length}</dd></div>
              <div><dt>Total credit hours</dt><dd>{plan.totalHours}</dd></div>
            </dl>
            {plan.responseNote && (
              <p>
                <span className="muted">Coordinator note:</span> {plan.responseNote}
              </p>
            )}
            {plan.exitExamCourse && (
              <div className="alert alert-info">
                {plan.exitExamCourse.code} {plan.exitExamCourse.name} is covered by an approved exit exam, so it is not in any term.
              </div>
            )}
          </div>

          {plan.terms.map((term) => (
            <div className="card" key={`${term.season} ${term.academicYear}`}>
              <div className="card-header">
                <h2>
                  {term.season} {term.academicYear}
                </h2>
                <span className="badge badge-primary">{term.totalHours} credit hours</span>
              </div>
              <Table
                columns={[
                  { key: 'code', header: 'Code' },
                  { key: 'name', header: 'Course' },
                  { key: 'creditHours', header: 'Credit hours' },
                ]}
                rows={term.courses}
                emptyMessage="No courses in this term"
              />
            </div>
          ))}
        </>
      )}
    </>
  );
}
