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

const formatDateTime = (value) => (value ? new Date(value).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' }) : '—');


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
          <dl className="details details-2">
            <div>
              <dt>Status</dt>
              <dd>
                <span className={`badge ${statusBadgeClass(draft.status)}`}>{draft.status}</span>
              </dd>
            </div>
            <div>
              <dt>Built by</dt>
              <dd>{draft.advisor?.fullName ?? '—'}</dd>
            </div>
            <div>
              <dt>Created</dt>
              <dd>{formatDateTime(draft.createdAt)}</dd>
            </div>
            <div>
              <dt>Last saved</dt>
              <dd>{formatDateTime(draft.updatedAt)}</dd>
            </div>
            {/* Req 82: when and why a processed schedule was reopened */}
            {draft.reopenedAt && (
              <div className="full">
                <dt>Reopened</dt>
                <dd>
                  {formatDateTime(draft.reopenedAt)}
                  {draft.reopenReason && <span className="muted">{draft.reopenReason}</span>}
                </dd>
              </div>
            )}
          </dl>
        )}

        {/* Req 73: the credit-hour numbers, always in view while building */}
        {!loading && draft && hours && (
          <div className="card-section">
            <h3>Credit hours · {draft.courseCount} course{draft.courseCount === 1 ? '' : 's'}</h3>
            <dl className="details details-2">
              <div>
                <dt>Selected</dt>
                <dd>{hours.selected}</dd>
              </div>
              <div>
                <dt>Allowed</dt>
                <dd>
                  {hours.allowed}
                  {hours.probation && <span className="muted">Probation · standard {hours.standard}</span>}
                </dd>
              </div>
              <div>
                <dt>Extra</dt>
                <dd>{hours.extra}</dd>
              </div>
              <div>
                <dt>Remaining</dt>
                <dd>
                  {hours.over ? (
                    <span className="badge badge-warning">Over by {hours.selected - hours.total}</span>
                  ) : (
                    hours.remaining
                  )}
                </dd>
              </div>
            </dl>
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