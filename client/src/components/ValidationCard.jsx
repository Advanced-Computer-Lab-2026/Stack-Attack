// ValidationCard.jsx — every validation issue in an advising schedule
// Owner: Member 6 — Advising Builder
//
//   <ValidationCard studentId={id} reloadKey={n} />
//
// Req 79: missing mandatory courses, missing required slots, prerequisites,
// unpublished offerings, timetable clashes, capacity and credit hours.
// Blocking issues stop Ready for Student Review (Req 80) and processing (Req 81).
// reloadKey: change it to check again (e.g. after a course is added or removed).

import { useEffect, useState } from 'react';
import Button from './Button';
import { getErrorMessage } from '../services/api';
import { getValidation } from '../services/advisingApi';

const actionCell = { width: '1%', whiteSpace: 'nowrap' };

export default function ValidationCard({ studentId, reloadKey }) {
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [manualCheck, setManualCheck] = useState(0); // the "Check again" button

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError('');
    getValidation(studentId)
      .then((data) => !cancelled && setResult(data))
      .catch((err) => !cancelled && setError(getErrorMessage(err)))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [studentId, reloadKey, manualCheck]);

  const issues = result?.issues ?? [];

  return (
    <div className="card">
      <div className="card-header">
        <h2>Validation</h2>
        <Button variant="secondary" loading={loading} disabled={loading} onClick={() => setManualCheck((n) => n + 1)}>
          Check again
        </Button>
      </div>

      {error && <div className="alert alert-error">{error}</div>}
      {loading && !result && <span className="spinner" aria-label="Loading" />}

      {result && issues.length === 0 && <div className="alert alert-success">No issues found.</div>}

      {result && issues.length > 0 && (
        <>
          <div className={`alert ${result.blocking > 0 ? 'alert-error' : 'alert-info'}`}>
            {result.blocking > 0
              ? `${result.blocking} blocking issue${result.blocking === 1 ? '' : 's'}.`
              : 'No blocking issues.'}
          </div>
          <div style={{ overflowX: 'auto' }}>
            <table className="table">
              <thead>
                <tr>
                  <th>Check</th>
                  <th>Issue</th>
                  <th aria-label="Severity" />
                </tr>
              </thead>
              <tbody>
                {issues.map((issue, i) => (
                  <tr key={`${i}-${issue.message}`}>
                    <td style={actionCell}>{issue.type}</td>
                    <td>{issue.message}</td>
                    <td style={actionCell}>
                      <span className={`badge ${issue.blocking ? 'badge-danger' : 'badge-warning'}`}>
                        {issue.blocking ? 'Blocking' : 'Warning'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}