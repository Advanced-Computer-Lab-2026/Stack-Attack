// SlotAssignmentCard.jsx — the lecture, tutorial and lab groups of each course in an advising draft
// Owner: Member 2 (back end), card by Member 1
//
//   <SlotAssignmentCard studentId={id} reloadKey={n} onChanged={() => ...} />
//
// Req 75: pick a course in the draft to see its groups with the seats left, which group the
//         student holds, which groups are full and which would clash with the rest of the schedule
// Req 76: assign a group (all its weekly sessions are assigned together)
// Req 77: change to another group of the same type
// Req 78: remove an assigned group; its seats go back
// Only while the draft is still 'Draft'. reloadKey: change it when the draft's courses change.
// onChanged: called after every assign / change / remove, so the validation card checks again.

import { useEffect, useState } from 'react';
import Button from './Button';
import { getErrorMessage } from '../services/api';
import { getMandatorySelection, getOtherCourses } from '../services/advisingApi';
import { getCourseSlots, assignSlots, changeSlot, removeSlot } from '../services/slotApi';
import { capitalize } from '../constants';

const TYPES = ['lecture', 'tutorial', 'lab'];
const TYPE_BADGE = { lecture: 'badge-primary', tutorial: 'badge-accent', lab: 'badge-success' };
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

// "Sunday 10:00–11:30 · C7.205"
const sessionText = (s) => `${s.day} ${s.startTime}–${s.endTime}${s.room ? ` · ${s.room}` : ''}`;

export default function SlotAssignmentCard({ studentId, reloadKey, onChanged }) {
  const [courses, setCourses] = useState(null); // [{ courseId, code, name }]
  const [courseId, setCourseId] = useState(null);
  const [view, setView] = useState(null); // Req 75 response for the chosen course
  const [loadingView, setLoadingView] = useState(false);
  const [busy, setBusy] = useState(null); // the slot id being worked on
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // The courses in the draft: the chosen mandatory ones (Req 63) and the others (Req 71)
  useEffect(() => {
    let cancelled = false;
    Promise.all([getMandatorySelection(studentId), getOtherCourses(studentId)])
      .then(([mandatory, other]) => {
        if (cancelled) return;
        const list = [
          ...mandatory.items.filter((i) => i.selected).map((i) => ({ courseId: String(i.courseId), code: i.code, name: i.name })),
          ...other.added.map((c) => ({ courseId: String(c.courseId), code: c.code, name: c.name })),
        ];
        setCourses(list);
        setCourseId((current) => (list.some((c) => c.courseId === current) ? current : list[0]?.courseId ?? null));
      })
      .catch((err) => !cancelled && setError(getErrorMessage(err)));
    return () => {
      cancelled = true;
    };
  }, [studentId, reloadKey]);

  // Req 75: the groups of the chosen course
  const loadView = (id = courseId) => {
    if (!id) return Promise.resolve();
    setLoadingView(true);
    return getCourseSlots(studentId, id)
      .then(setView)
      .catch((err) => {
        setView(null);
        setError(getErrorMessage(err));
      })
      .finally(() => setLoadingView(false));
  };

  useEffect(() => {
    setView(null);
    setError('');
    setSuccess('');
    loadView(courseId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [courseId, studentId, reloadKey]);

  // Every write reloads the groups from the server, so the seats shown are always the real ones
  const run = async (slotId, action, message) => {
    setBusy(slotId);
    setError('');
    setSuccess('');
    try {
      await action();
      setSuccess(message);
      onChanged?.();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      await loadView();
      setBusy(null);
    }
  };

  const editable = view?.draft?.editable;

  const groupActions = (type, group, held) => {
    if (!editable) return null;
    const slotId = String(group.slots[0]._id);
    const label = `${capitalize(type)} group ${group.groupNumber}`;
    if (group.assignedToStudent) {
      return (
        <Button variant="secondary" size="sm" loading={busy === slotId} disabled={busy !== null}
          onClick={() => run(slotId, () => removeSlot(studentId, courseId, slotId), `${label} removed. Its seats went back.`)}>
          Remove
        </Button>
      );
    }
    const blocked = group.isFull || group.clashesWithSchedule;
    if (held) {
      const oldId = String(held.slots[0]._id);
      return (
        <Button variant="secondary" size="sm" loading={busy === slotId} disabled={busy !== null || blocked}
          onClick={() => run(slotId, () => changeSlot(studentId, courseId, oldId, slotId), `Changed to ${label.toLowerCase()}.`)}>
          Change to this group
        </Button>
      );
    }
    return (
      <Button size="sm" loading={busy === slotId} disabled={busy !== null || blocked}
        onClick={() => run(slotId, () => assignSlots(studentId, courseId, [slotId]), `${label} assigned.`)}>
        Assign
      </Button>
    );
  };

  return (
    <div className="card">
      <div className="card-header">
        <h2>Slots</h2>
        {view && !editable && <span className="badge">Read only — the schedule is “{view.draft.status}”</span>}
      </div>
      <p className="muted small" style={{ marginTop: 0 }}>
        Choose a course, then assign one group of each type. All weekly sessions of a group are assigned together.
      </p>

      {error && <div className="alert alert-error">{error}</div>}
      {success && <div className="alert alert-success">{success}</div>}

      {!courses ? (
        <span className="spinner" aria-label="Loading" />
      ) : courses.length === 0 ? (
        <p className="muted">Add courses to the draft first, then assign their slots here.</p>
      ) : (
        <>
          <div className="tabs" role="tablist" style={{ flexWrap: 'wrap' }}>
            {courses.map((c) => (
              <button key={c.courseId} type="button" role="tab" aria-selected={courseId === c.courseId}
                className={`tab${courseId === c.courseId ? ' active' : ''}`} onClick={() => setCourseId(c.courseId)}>
                {c.code}
              </button>
            ))}
          </div>

          {loadingView && !view && (
            <div className="loading-block">
              <span className="spinner" aria-label="Loading" />
            </div>
          )}

          {view && (
            <div aria-live="polite">
              <h3 style={{ margin: '1rem 0 0.5rem' }}>
                {view.course.code} · {view.course.name}
              </h3>

              {/* how many groups of each type are still missing (the same count Req 79 checks) */}
              <div className="row" style={{ flexWrap: 'wrap', gap: '0.5rem' }}>
                {TYPES.filter((t) => view.progress[t]).map((t) => {
                  const p = view.progress[t];
                  return (
                    <span key={t} className={`badge ${p.complete ? 'badge-success' : 'badge-warning'}`}>
                      {capitalize(t)} {p.assigned}/{p.required}
                    </span>
                  );
                })}
              </div>

              {TYPES.filter((t) => view.groupsByType[t]?.length).map((type) => {
                const groups = view.groupsByType[type];
                const held = groups.find((g) => g.assignedToStudent);
                return (
                  <div key={type}>
                    <h4 style={{ margin: '1.25rem 0 0.5rem' }}>{capitalize(type)} groups</h4>
                    <ul className="list">
                      {groups.map((g) => (
                        <li key={g.groupNumber} className="list-item">
                          <span className={`badge ${TYPE_BADGE[type]}`}>Group {g.groupNumber}</span>
                          <div className="grow">
                            {g.slots.map((s) => (
                              <div key={s._id}>{sessionText(s)}</div>
                            ))}
                            <div className="muted small">
                              {g.isFull ? 'Full' : `${plural(g.remainingCapacity, 'seat')} left`}
                              {g.clashesWithSchedule && !g.assignedToStudent && ' · Clashes with the student’s schedule'}
                            </div>
                          </div>
                          {g.assignedToStudent && <span className="badge badge-success">Assigned</span>}
                          {g.isFull && !g.assignedToStudent && <span className="badge badge-danger">Full</span>}
                          {groupActions(type, g, held)}
                        </li>
                      ))}
                    </ul>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}
    </div>
  );
}
