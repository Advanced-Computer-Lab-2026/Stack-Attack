// AdvisingDraftCard.jsx — the student's advising schedule for the current term
// (titled "Advising schedule": it is a draft only while its status is 'Draft')
// Owner: Member 6 — Advising Builder
//
// Req 62: an advisor or coordinator creates the draft here. The student's preferences
// are shown right below it on the same page (StudentPreferencesCard), as wishes only.
// Req 63: once the draft exists, the mandatory-courses step is shown under it.
// Req 70-72: then the other courses (eligible list, add, remove).
// Req 73: the selected / allowed / extra / remaining credit hours.
// Req 74: "Save draft" saves everything (including unsaved mandatory ticks), so the
//         incomplete schedule can be left and edited again later by anyone.
// Req 79: the validation issues, checked again after every course change.
// Req 75-78: the slots of each course (SlotAssignmentCard), after the courses are chosen.
// Req 80-81: Ready for Student Review, then Process (ReviewProcessCard), last.
// Req 82: a processed schedule can be reopened there; it is then edited like a draft.

import { useEffect, useState } from 'react';
import Button from './Button';
import MandatoryCoursesCard from './MandatoryCoursesCard';
import OtherCoursesCard from './OtherCoursesCard';
import SlotAssignmentCard from './SlotAssignmentCard';
import ValidationCard from './ValidationCard';
import ReviewProcessCard from './ReviewProcessCard';
import { getErrorMessage } from '../services/api';
import {
  getAdvisingDraft,
  createAdvisingDraft,
  saveMandatorySelection,
  saveAdvisingDraft,
} from '../services/advisingApi';
import { statusBadgeClass } from '../constants';

const formatDateTime = (value) => (value ? new Date(value).toLocaleString() : '—');

// Two columns (Schedule | Credit hours) that stack on narrow screens, with even row spacing
const columns = { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '1.5rem' };
const column = { display: 'flex', flexDirection: 'column', gap: '0.5rem' };
const heading = { margin: '0 0 0.25rem' };

// onCreated(student) lets the page refresh its "Schedule status" badge
// (called after creating the draft, Req 62, and after Req 80 and 81 change the status)
// onCoursesChanged: called after the draft's courses change (mandatory saved, course added or removed),
// so cards outside this one (bachelor project, removal requests) can reload their lists
export default function AdvisingDraftCard({ studentId, onCreated, onCoursesChanged }) {
  const [term, setTerm] = useState(null);
  const [draft, setDraft] = useState(null);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState('');
  const [hours, setHours] = useState(null); // Req 73: selected / allowed / extra / remaining
  // Goes up each time the mandatory courses are saved, so the other-courses card reloads
  const [mandatoryVersion, setMandatoryVersion] = useState(0);
  // Req 74: mandatory ticks not saved yet (null = nothing unsaved)
  const [pendingMandatory, setPendingMandatory] = useState(null);
  const [savingDraft, setSavingDraft] = useState(false);
  const [savedAt, setSavedAt] = useState(null); // shows "Draft saved" after the button is used
  // Req 79: goes up on any course change, so the validation card checks again
  const [coursesVersion, setCoursesVersion] = useState(0);
  // Req 75-78: goes up on any slot change, so the validation card checks again
  const [slotsVersion, setSlotsVersion] = useState(0);
  // Req 80-81: goes up when the status changes, so every card reloads (and becomes read-only)
  const [statusVersion, setStatusVersion] = useState(0);

  const handleStatusChanged = (result) => {
    setDraft(result.draft);
    setHours(result.hours);
    setSavedAt(null);
    setStatusVersion((v) => v + 1);
    onCreated?.(result.student);
  };

  // Both course cards report the updated draft and hours after each change
  const handleCoursesChanged = (updatedDraft, updatedHours) => {
    setDraft(updatedDraft);
    if (updatedHours) setHours(updatedHours);
    setSavedAt(null);
    setCoursesVersion((v) => v + 1);
  };
  // Tell the page whenever the courses changed (not on the first load)
  useEffect(() => {
    if (coursesVersion > 0) onCoursesChanged?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [coursesVersion]);

  const handleMandatorySaved = (updatedDraft, updatedHours) => {
    handleCoursesChanged(updatedDraft, updatedHours);
    setPendingMandatory(null);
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

  // Req 74: save the incomplete schedule as a draft
  async function handleSaveDraft() {
    setSavingDraft(true);
    setError('');
    try {
      // First the mandatory ticks that were not saved yet, so nothing is lost
      if (pendingMandatory) {
        await saveMandatorySelection(studentId, pendingMandatory);
        setPendingMandatory(null);
        setMandatoryVersion((v) => v + 1); // reloads both course cards with the saved ticks
      }
      const data = await saveAdvisingDraft(studentId);
      setDraft(data.draft);
      setHours(data.hours);
      setSavedAt(data.draft.updatedAt);
      setCoursesVersion((v) => v + 1);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSavingDraft(false);
    }
  }

  // Req 82: a reopened schedule is edited (and saved) just like a draft
  const isDraft = draft?.status === 'Draft' || draft?.status === 'Reopened';

  return (
    <>
      <div className="card">
        <div className="card-header">
          <h2>Advising schedule{term ? ` — ${term.name}` : ''}</h2>
          {isDraft && (
            <Button variant="secondary" onClick={handleSaveDraft} loading={savingDraft} disabled={savingDraft}>
              Save draft
            </Button>
          )}
        </div>

        {error && <div className="alert alert-error">{error}</div>}
        {savedAt && !pendingMandatory && (
          <div className="alert alert-success">Draft saved. You can continue editing it later.</div>
        )}
        {pendingMandatory && <div className="alert alert-info">Unsaved changes to the mandatory courses.</div>}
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
                <span className={`badge ${statusBadgeClass(draft.status)}`}>{draft.status}</span>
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
                <span className="muted">Last saved:</span>
                <span>{formatDateTime(draft.updatedAt)}</span>
              </div>
              {/* Req 82: when and why a processed schedule was reopened */}
              {draft.reopenedAt && (
                <div className="row">
                  <span className="muted">Reopened:</span>
                  <span>
                    {formatDateTime(draft.reopenedAt)}
                    {draft.reopenReason ? ` — ${draft.reopenReason}` : ''}
                  </span>
                </div>
              )}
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
      {!loading && draft && (
        <MandatoryCoursesCard
          studentId={studentId}
          reloadKey={`${mandatoryVersion}-${statusVersion}`}
          onSaved={handleMandatorySaved}
          onPendingChange={setPendingMandatory}
        />
      )}

      {/* Req 70-72: step 2, the other courses */}
      {!loading && draft && (
        <OtherCoursesCard
          studentId={studentId}
          reloadKey={`${mandatoryVersion}-${statusVersion}`}
          onChanged={handleCoursesChanged}
        />
      )}

      {/* Req 75-78: step 3, the lecture, tutorial and lab groups of each course */}
      {!loading && draft && (
        <SlotAssignmentCard
          studentId={studentId}
          reloadKey={`${coursesVersion}-${statusVersion}`}
          onChanged={() => setSlotsVersion((v) => v + 1)}
        />
      )}

      {/* Req 79: step 4, everything that is still wrong before review and processing */}
      {!loading && draft && (
        <ValidationCard studentId={studentId} reloadKey={`${coursesVersion}-${slotsVersion}-${statusVersion}`} />
      )}

      {/* Req 80-81: step 5, send it to the student for review, then make it final */}
      {!loading && draft && (
        <ReviewProcessCard
          studentId={studentId}
          reloadKey={`${coursesVersion}-${slotsVersion}`}
          onStatusChanged={handleStatusChanged}
        />
      )}
    </>
  );
}