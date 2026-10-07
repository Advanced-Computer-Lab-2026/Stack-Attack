// StudentPreferencesCard.jsx — a student's submitted scheduling preferences, for advisors
// Owner: Member 6 — Advising Builder
//
//   <StudentPreferencesCard studentId={id} />      (id = the student's _id)
//
// Req 58: shows the latest submitted preferences in priority order, with their last
// update time. A student who submitted nothing is fine: they can still be given a schedule.
// Sprint 2: the draft-schedule page can show this same card while the advisor builds a draft.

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
      <h2>Scheduling preferences</h2>
      {loading && <span className="spinner" aria-label="Loading" />}
      {error && <div className="alert alert-error">{error}</div>}

      {prefs && !prefs.submitted && (
        <div className="alert alert-info">
          This student has not submitted preferences for {prefs.term.name}. A schedule can still be created for them.
        </div>
      )}

      {prefs?.submitted && (
        <>
          <p className="muted">
            {prefs.term.name} — most important first — last updated {formatDateTime(prefs.updatedAt)}
          </p>
          <PreferenceList items={prefs.items} />
          {prefs.note && (
            <p>
              <span className="muted">Note from the student:</span> {prefs.note}
            </p>
          )}
          <p className="muted">
            Preferences are wishes only. They may be followed when possible, but they never override mandatory
            courses, prerequisites, capacity, timetable clashes or credit-hour limits.
          </p>
        </>
      )}
    </div>
  );
}