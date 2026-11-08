// MandatoryCoursesCard.jsx — choose the mandatory courses in an advising draft
// Owner: Member 6 — Advising Builder
//
//   <MandatoryCoursesCard studentId={id} reloadKey={n} onSaved={(draft, hours) => ...}
//                         onPendingChange={(courseIds | null) => ...} />
//
// Req 63: failed and unattended courses (Req 61) are mandatory unless a removal was
// approved. They are chosen BEFORE any other course and use up the credit hours first.
// Only courses with a published offering this term can be chosen.
// Req 74: onPendingChange reports ticks that are not saved yet, so "Save draft" can save them.
// reloadKey: change it to reload the card from the server.

import { useEffect, useState } from 'react';
import Button from './Button';
import { getErrorMessage } from '../services/api';
import { getMandatorySelection, saveMandatorySelection } from '../services/advisingApi';

const sameSet = (a, b) => a.size === b.size && [...a].every((x) => b.has(x));

export default function MandatoryCoursesCard({ studentId, reloadKey, onSaved, onPendingChange }) {
  const [data, setData] = useState(null);
  const [chosen, setChosen] = useState(new Set());
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // The server's answer becomes the page's state: checked boxes = courses already in the draft
  const apply = (result) => {
    setData(result);
    setChosen(new Set(result.items.filter((i) => i.selected).map((i) => String(i.courseId))));
  };

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError('');
    getMandatorySelection(studentId)
      .then((result) => !cancelled && apply(result))
      .catch((err) => !cancelled && setError(getErrorMessage(err)))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [studentId, reloadKey]);

  // Req 74: tell the schedule card whether some ticks are not saved yet
  useEffect(() => {
    if (!data) return;
    const saved = new Set(data.items.filter((i) => i.selected).map((i) => String(i.courseId)));
    onPendingChange?.(sameSet(chosen, saved) ? null : [...chosen]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chosen, data]);

  const toggle = (courseId) => {
    setSuccess('');
    setChosen((prev) => {
      const next = new Set(prev);
      if (next.has(courseId)) next.delete(courseId);
      else next.add(courseId);
      return next;
    });
  };

  async function handleSave() {
    setSaving(true);
    setError('');
    setSuccess('');
    try {
      const result = await saveMandatorySelection(studentId, [...chosen]);
      apply(result);
      setSuccess('Mandatory courses saved.');
      onSaved?.(result.draft, result.hours);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <div className="card">
        <h2>Mandatory courses</h2>
        <span className="spinner" aria-label="Loading" />
      </div>
    );
  }

  if (!data) {
    return (
      <div className="card">
        <h2>Mandatory courses</h2>
        {error && <div className="alert alert-error">{error}</div>}
      </div>
    );
  }

  const { items, hours, editable, draft } = data;
  const savedSet = new Set(items.filter((i) => i.selected).map((i) => String(i.courseId)));
  const changed = !sameSet(chosen, savedSet);

  // Hours of the boxes ticked right now (before saving), so the advisor sees the effect
  const chosenHours = items.filter((i) => chosen.has(String(i.courseId))).reduce((t, i) => t + i.creditHours, 0);
  const overAllowance = chosenHours > hours.total;

  return (
    <div className="card">
      <div className="card-header">
        <h2>Mandatory courses</h2>
        <span>
          <span className="muted">Credit hours: </span>
          <strong>{chosenHours}</strong>
          <span className="muted"> of {hours.total} allowed{hours.extra > 0 ? ` (incl. ${hours.extra} extra)` : ''}</span>
        </span>
      </div>

      {error && <div className="alert alert-error">{error}</div>}
      {success && <div className="alert alert-success">{success}</div>}
      {overAllowance && <div className="alert alert-error">Over the allowed hours.</div>}

      {items.length === 0 ? (
        <p className="muted">No mandatory courses.</p>
      ) : (
        <div style={{ overflowX: 'auto' }}>
        <table className="table">
          <thead>
            <tr>
              <th aria-label="Include" />
              <th>Course</th>
              <th>Hours</th>
              <th>Reason</th>
              <th>Last attempt</th>
            </tr>
          </thead>
          <tbody>
            {items.map((item) => {
              const id = String(item.courseId);
              return (
                <tr key={id} className={item.canSelect ? '' : 'muted'} title={item.notSelectableReason ?? ''}>
                  <td>
                    <input
                      type="checkbox"
                      aria-label={`Include ${item.code}`}
                      checked={chosen.has(id)}
                      disabled={!editable || !item.canSelect || saving}
                      onChange={() => toggle(id)}
                    />
                  </td>
                  <td>
                    <strong>{item.code}</strong> {item.name}
                  </td>
                  <td>{item.creditHours}</td>
                  <td>
                    {item.canSelect ? (
                      <span className={`badge ${item.reason === 'unattended' ? 'badge-warning' : 'badge-danger'}`}>
                        {item.reason === 'unattended' ? 'Unattended' : 'Failed'}
                      </span>
                    ) : (
                      item.notSelectableReason
                    )}
                  </td>
                  <td>
                    {item.lastAttempt.term} {item.lastAttempt.academicYear}
                    {item.attempts > 1 ? ` (×${item.attempts})` : ''}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        </div>
      )}

      {/* Space between the table and the button, so they don't touch */}
      <div style={{ marginTop: '1rem' }}>
        {editable && items.length > 0 && (
          <Button onClick={handleSave} loading={saving} disabled={saving || (!changed && draft.mandatoryReviewedAt)}>
            Save
          </Button>
        )}
        {editable && items.length === 0 && !draft.mandatoryReviewedAt && (
          <Button onClick={handleSave} loading={saving} disabled={saving}>
            Continue
          </Button>
        )}
      </div>
    </div>
  );
}