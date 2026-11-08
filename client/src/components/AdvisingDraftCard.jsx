// AdvisingDraftCard.jsx — the student's advising schedule for the current term
// (titled "Advising schedule": it is a draft only while its status is 'Draft')
// Owner: Member 6 — Advising Builder
//
// Req 62: an advisor or coordinator creates the draft here. The student's preferences
// are shown right below it on the same page (StudentPreferencesCard), as wishes only.
// Req 63: once the draft exists, the mandatory-courses step is shown under it.
// Req 70-72: then the other courses (eligible list, add, remove).

import { useEffect, useState } from 'react';
import Button from './Button';
import MandatoryCoursesCard from './MandatoryCoursesCard';
import OtherCoursesCard from './OtherCoursesCard';
import { getErrorMessage } from '../services/api';
import { getAdvisingDraft, createAdvisingDraft } from '../services/advisingApi';

const formatDateTime = (value) => (value ? new Date(value).toLocaleString() : '—');

// Two columns (Schedule | Credit hours) that stack on narrow screens, with even row spacing
const columns = { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '1.5rem' };
const column = { display: 'flex', flexDirection: 'column', gap: '0.5rem' };
const heading = { margin: '0 0 0.25rem' };

// onCreated(student) lets the page refresh its "Schedule status" badge
export default function AdvisingDraftCard({ studentId, onCreated }) {
  const [term, setTerm] = useState(null);
  const [draft, setDraft] = useState(null);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState('');
  const [hours, setHours] = useState(null); // Req 73: selected / allowed / extra / remaining
  // Goes up each time the mandatory courses are saved, so the other-courses card reloads
  const [mandatoryVersion, setMandatoryVersion] = useState(0);

  // Both course cards report the updated draft and hours after each change
  const handleCoursesChanged = (updatedDraft, updatedHours) => {
    setDraft(updatedDraft);
    if (updatedHours) setHours(updatedHours);
  };
  const handleMandatorySaved = (updatedDraft, updatedHours) => {
    handleCoursesChanged(updatedDraft, updatedHours);
    setMandatoryVersion((v) => v + 1);
  };

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError('');
    getAdvisingDraft(studentId)
      .then((data) => {
        if (cancelled) return;
        setTerm(data.term);
        setDraft(data.draft);
        setHours(data.hours);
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

  async function handleCreate() {
    setCreating(true);
    setError('');
    try {
      const data = await createAdvisingDraft(studentId);
      setTerm(data.term);
      setDraft(data.draft);
      setHours(data.hours);
      onCreated?.(data.student);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setCreating(false);
    }
  }

  return (
    <>
      <div className="card">
        <h2>Advising schedule{term ? ` — ${term.name}` : ''}</h2>

        {error && <div className="alert alert-error">{error}</div>}
        {loading && <span className="spinner" aria-label="Loading" />}

        {!loading && !draft && !error && (
          <Button onClick={handleCreate} loading={creating} disabled={creating}>
            Create draft schedule
          </Button>
        )}

        {!loading && draft && (
          <div style={columns}>
            <div style={column}>
              <h3 style={heading}>Schedule</h3>
              <div className="row">
                <span className="muted">Status:</span>
                <span className="badge badge-primary">{draft.status}</span>
              </div>
              <div className="row">
                <span className="muted">Built by:</span>
                <span>{draft.advisor?.fullName ?? '—'}</span>
              </div>
              <div className="row">
                <span className="muted">Courses:</span>
                <span>{draft.courseCount}</span>
              </div>
              <div className="row">
                <span className="muted">Created:</span>
                <span>{formatDateTime(draft.createdAt)}</span>
              </div>
              <div className="row">
                <span className="muted">Last update:</span>
                <span>{formatDateTime(draft.updatedAt)}</span>
              </div>
            </div>

            {/* Req 73: the four credit-hour numbers, always in view while building */}
            {hours && (
              <div style={column}>
                <h3 style={heading}>Credit hours</h3>
                <div className="row">
                  <span className="muted">Selected:</span>
                  <span>{hours.selected}</span>
                </div>
                <div className="row">
                  <span className="muted">Allowed:</span>
                  <span>
                    {hours.allowed}
                    {hours.probation && <span className="muted"> (probation, standard {hours.standard})</span>}
                  </span>
                </div>
                <div className="row">
                  <span className="muted">Extra:</span>
                  <span>{hours.extra}</span>
                </div>
                <div className="row">
                  <span className="muted">Remaining:</span>
                  {hours.over ? (
                    <span className="badge badge-warning">Over by {hours.selected - hours.total}</span>
                  ) : (
                    <span>{hours.remaining}</span>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Req 63: step 1 of building the draft. Saving updates the course count above. */}
      {!loading && draft && <MandatoryCoursesCard studentId={studentId} onSaved={handleMandatorySaved} />}

      {/* Req 70-72: step 2, the other courses */}
      {!loading && draft && (
        <OtherCoursesCard studentId={studentId} reloadKey={mandatoryVersion} onChanged={handleCoursesChanged} />
      )}
    </>
  );
}