// OtherCoursesCard.jsx — "Eligible non-mandatory courses" of an advising schedule
// Owner: Member 6 — Advising Builder
//
//   <OtherCoursesCard studentId={id} reloadKey={n} onChanged={(draft) => ...} />
//
// Req 70: the courses the student is eligible for this term
// Req 71: add one (only after the mandatory courses are saved, and within the hours)
// Req 72: remove a non-mandatory course
// reloadKey: change it to reload the card (e.g. after the mandatory courses are saved)

import { useEffect, useState } from 'react';
import Button from './Button';
import { getErrorMessage } from '../services/api';
import { getOtherCourses, addOtherCourse, removeOtherCourse } from '../services/advisingApi';

// Layout: space above each section heading so it doesn't touch the table above it,
// tables scroll sideways on narrow screens instead of spilling out of the card,
// and the Add / Remove buttons stay on one line at the right.
const sectionHeading = { margin: '1.5rem 0 0.75rem' };
const tableWrap = { overflowX: 'auto' };
const actionCell = { width: '1%', whiteSpace: 'nowrap', textAlign: 'right' };

export default function OtherCoursesCard({ studentId, reloadKey, onChanged }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState(null); // the course being added or removed
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError('');
    getOtherCourses(studentId)
      .then((result) => !cancelled && setData(result))
      .catch((err) => !cancelled && setError(getErrorMessage(err)))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [studentId, reloadKey]);

  async function run(courseId, action) {
    setBusyId(courseId);
    setError('');
    try {
      const result = await action(studentId, courseId);
      setData(result);
      onChanged?.(result.draft, result.hours);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusyId(null);
    }
  }

  if (loading && !data) {
    return (
      <div className="card">
        <h2>Eligible non-mandatory courses</h2>
        <span className="spinner" aria-label="Loading" />
      </div>
    );
  }

  if (!data) {
    return (
      <div className="card">
        <h2>Eligible non-mandatory courses</h2>
        {error && <div className="alert alert-error">{error}</div>}
      </div>
    );
  }

  const { added, eligible, hours, editable, mandatoryDone } = data;
  const canAdd = editable && mandatoryDone;

  return (
    <div className="card">
      <div className="card-header">
        <h2>Eligible non-mandatory courses</h2>
        <span>
          <span className="muted">Credit hours: </span>
          <strong>{hours.selected}</strong>
          <span className="muted"> of {hours.total} allowed{hours.extra > 0 ? ` (incl. ${hours.extra} extra)` : ''}</span>
        </span>
      </div>

      {error && <div className="alert alert-error">{error}</div>}
      {!mandatoryDone && <div className="alert alert-info">Save the mandatory courses first.</div>}

      <h3 style={sectionHeading}>Added</h3>
      {added.length === 0 ? (
        <p className="muted">None yet.</p>
      ) : (
        <div style={tableWrap}>
        <table className="table">
          <thead>
            <tr>
              <th>Course</th>
              <th>Hours</th>
              <th aria-label="Actions" />
            </tr>
          </thead>
          <tbody>
            {added.map((c) => (
              <tr key={String(c.courseId)}>
                <td>
                  <strong>{c.code}</strong> {c.name}
                </td>
                <td>{c.creditHours}</td>
                <td style={actionCell}>
                  {editable && (
                    <Button
                      variant="secondary"
                      loading={busyId === String(c.courseId)}
                      disabled={busyId !== null}
                      onClick={() => run(String(c.courseId), removeOtherCourse)}
                    >
                      Remove
                    </Button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        </div>
      )}

      <h3 style={sectionHeading}>Available to add</h3>
      {eligible.length === 0 ? (
        <p className="muted">No other eligible courses this term.</p>
      ) : (
        <div style={tableWrap}>
        <table className="table">
          <thead>
            <tr>
              <th>Course</th>
              <th>Hours</th>
              <th>Type</th>
              <th>Semester</th>
              <th aria-label="Actions" />
            </tr>
          </thead>
          <tbody>
            {eligible.map((c) => {
              const tooMany = c.creditHours > hours.remaining;
              return (
                <tr key={String(c.courseId)} title={tooMany ? 'Not enough hours left' : ''}>
                  <td>
                    <strong>{c.code}</strong> {c.name}
                  </td>
                  <td>{c.creditHours}</td>
                  <td>{c.courseType}</td>
                  <td>{c.recommendedSemester ?? '—'}</td>
                  <td style={actionCell}>
                    {canAdd && (
                      <Button
                        loading={busyId === String(c.courseId)}
                        disabled={busyId !== null || tooMany}
                        onClick={() => run(String(c.courseId), addOtherCourse)}
                      >
                        Add
                      </Button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        </div>
      )}
    </div>
  );
}