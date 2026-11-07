// StudentPreferencesCard.jsx — a student's submitted scheduling preferences, for advisors
// Owner: Member 6 — Advising Builder
//
//   <StudentPreferencesCard studentId={id} />      (id = the student's _id)
//
// Req 58: shows the latest submitted preferences in priority order, with their last
// update time. A student who submitted nothing is fine: they can still be given a schedule.
// Req 62: shown under the advising draft while the advisor creates and builds it.

import { useEffect, useState } from 'react';
import PreferenceList from './PreferenceList';
import { getErrorMessage } from '../services/api';
import { getStudentPreferences } from '../services/advisingApi';

const formatDateTime = (value) => (value ? new Date(value).toLocaleString() : '—');

export default function StudentPreferencesCard({ studentId }) {
  const [prefs, setPrefs] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    getStudentPreferences(studentId)
      .then((data) => {
        if (!cancelled) {
          setPrefs(data);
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

  return (
    <div className="card">
      <div className="card-header">
        <h2>Scheduling preferences</h2>
        {prefs?.submitted && <span className="muted">Updated {formatDateTime(prefs.updatedAt)}</span>}
      </div>

      {loading && <span className="spinner" aria-label="Loading" />}
      {error && <div className="alert alert-error">{error}</div>}

      {prefs && !prefs.submitted && <p className="muted">None submitted for {prefs.term.name}.</p>}

      {prefs?.submitted && (
        <>
          <PreferenceList items={prefs.items} />
          {prefs.note && (
            <p>
              <span className="muted">Note:</span> {prefs.note}
            </p>
          )}
          <p className="muted">Optional wishes, most important first. They never override the schedule rules.</p>
        </>
      )}
    </div>
  );
}