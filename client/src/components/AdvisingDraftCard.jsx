// AdvisingDraftCard.jsx — the student's advising draft for the current term
// Owner: Member 6 — Advising Builder
//
// Req 62: an advisor or coordinator creates the draft here. The student's preferences
// are shown right below it on the same page (StudentPreferencesCard), as wishes only.

import { useEffect, useState } from 'react';
import Button from './Button';
import { getErrorMessage } from '../services/api';
import { getAdvisingDraft, createAdvisingDraft } from '../services/advisingApi';

const formatDateTime = (value) => (value ? new Date(value).toLocaleString() : '—');

// onCreated(student) lets the page refresh its "Schedule status" badge
export default function AdvisingDraftCard({ studentId, onCreated }) {
  const [term, setTerm] = useState(null);
  const [draft, setDraft] = useState(null);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError('');
    getAdvisingDraft(studentId)
      .then((data) => {
        if (cancelled) return;
        setTerm(data.term);
        setDraft(data.draft);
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
      onCreated?.(data.student);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setCreating(false);
    }
  }

  return (
    <div className="card">
      <h2>Advising draft{term ? ` — ${term.name}` : ''}</h2>

      {error && <div className="alert alert-error">{error}</div>}

      {loading && <span className="spinner" aria-label="Loading" />}

      {!loading && !draft && !error && (
        <>
          <p className="muted">No advising draft has been created for this term yet.</p>
          <Button onClick={handleCreate} disabled={creating}>
            {creating ? 'Creating…' : 'Create advising draft'}
          </Button>
        </>
      )}

      {!loading && draft && (
        <>
          <div className="row">
            <span className="muted">Status:</span>
            <span className="badge badge-primary">{draft.status}</span>
          </div>
          <div className="row">
            <span className="muted">Built by:</span>
            <span>{draft.advisor?.fullName ?? '—'}</span>
          </div>
          <div className="row">
            <span className="muted">Courses chosen:</span>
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
          <p className="muted">The student's preferences are below. They are wishes only and never block the draft.</p>
        </>
      )}
    </div>
  );
}