// BachelorProjectCard.jsx — add the bachelor project to an advising draft
// Owner: Member 2 (back end), card by Member 1
//
//   <BachelorProjectCard studentId={id} onChanged={() => ...} />
//
// Req 60: an eligible student (Req 59) may take the bachelor project in Winter or Spring, with at
// most four courses: two core and two humanities. Courses chosen here become ONE extra-hours request
// ('Bachelor project') that the Coordinator approves (Req 87) and the student pays or defers
// (Req 90-92); only then do they join the schedule. Probation students cannot get extra hours.

import { useEffect, useState } from 'react';
import Button from './Button';
import FormInput from './FormInput';
import { getErrorMessage } from '../services/api';
import { getBachelorProject, saveBachelorProject, removeBachelorProject } from '../services/bachelorApi';
import { statusBadgeClass } from '../constants';

const egp = (amount) => `${Number(amount ?? 0).toLocaleString()} EGP`;

export default function BachelorProjectCard({ studentId, onChanged }) {
  const [data, setData] = useState(null);
  const [season, setSeason] = useState('');
  const [chosen, setChosen] = useState(new Set());
  const [busy, setBusy] = useState(null); // 'save' | 'season' | 'remove'
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const apply = (result) => {
    setData(result);
    setSeason(result.bachelorProject.season ?? result.term?.season ?? '');
    setChosen(new Set());
  };
  const load = () =>
    getBachelorProject(studentId)
      .then(apply)
      .catch((err) => setError(getErrorMessage(err)));

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [studentId]);

  const run = async (kind, action, message) => {
    setBusy(kind);
    setError('');
    setSuccess('');
    try {
      await action();
      setSuccess(message);
      await load();
      onChanged?.();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  if (!data) {
    return (
      <div className="card">
        <h2>Bachelor project</h2>
        {error ? <div className="alert alert-error">{error}</div> : <span className="spinner" aria-label="Loading" />}
      </div>
    );
  }

  const { eligibility, bachelorProject, limits, inSchedule, remaining } = data;
  const options = [...data.courses.core, ...data.courses.humanities];
  const picked = options.filter((c) => chosen.has(String(c.courseId)));
  const pickedCore = picked.filter((c) => c.category === 'core').length;
  const pickedHuma = picked.filter((c) => c.category === 'humanities').length;
  const overLimit = picked.length > remaining.courses || pickedCore > remaining.core || pickedHuma > remaining.humanities;
  const cost = picked.reduce((t, c) => t + c.creditHours * c.pricePerHour, 0);

  const toggle = (id) =>
    setChosen((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const courseList = (title, list, left) =>
    list.length > 0 && (
      <div>
        <h4 className="subsection-title">
          {title} <span className="muted small">({left} more allowed)</span>
        </h4>
        <ul className="list">
          {list.map((c) => (
            <li key={c.courseId} className="list-item">
              <label className="checkbox grow">
                <input type="checkbox" checked={chosen.has(String(c.courseId))} onChange={() => toggle(String(c.courseId))} />
                <span>
                  <strong>{c.code}</strong> {c.name}
                  <span className="muted small"> · {c.creditHours} h · {c.isRepeat ? 'repeat' : 'new'} · {egp(c.pricePerHour)}/h</span>
                </span>
              </label>
            </li>
          ))}
        </ul>
      </div>
    );

  return (
    <div className="card">
      <div className="card-header">
        <h2>Bachelor project</h2>
        {bachelorProject.included && <span className="badge badge-success">In the schedule · {bachelorProject.season}</span>}
      </div>

      {error && <div className="alert alert-error">{error}</div>}
      {success && <div className="alert alert-success">{success}</div>}

      <dl className="details">
        <div className="wide">
          <dt>Eligibility</dt>
          <dd>
            <span className={`badge ${eligibility.eligible ? 'badge-success' : 'badge-danger'}`}>
              {eligibility.eligible ? 'Eligible' : 'Not eligible'}
            </span>
            <span className="muted">{eligibility.reason}</span>
          </dd>
        </div>
        <div>
          <dt>Limit with the project</dt>
          <dd>
            {limits.maxCourses} courses
            <span className="muted">
              {limits.maxCore} core · {limits.maxHumanities} humanities
            </span>
          </dd>
        </div>
        <div>
          <dt>In the schedule now</dt>
          <dd>
            {inSchedule.total} course{inSchedule.total === 1 ? '' : 's'}
            <span className="muted">
              {inSchedule.core} core · {inSchedule.humanities} humanities
            </span>
          </dd>
        </div>
      </dl>

      {!data.canAddProject && data.blockedReason && eligibility.eligible && (
        <div className="alert alert-info" style={{ marginTop: 'var(--space-4)' }}>{data.blockedReason}</div>
      )}

      {data.canAddProject && (
        <>
          <h3 className="section-title">{bachelorProject.included ? 'Change the project' : 'Add the project'}</h3>
          <div className="grid-3">
            <FormInput
              label="Project season"
              as="select"
              name="season"
              value={season}
              onChange={(e) => setSeason(e.target.value)}
              options={data.seasons.map((s) => ({ value: s, label: s }))}
            />
          </div>

          {!data.canRequestCourses ? (
            <p className="muted small">{data.coursesBlockedReason}</p>
          ) : options.length === 0 ? (
            <p className="muted small">No extra courses can be added with the project this term.</p>
          ) : (
            <>
              <p className="muted small" style={{ marginBottom: 0 }}>
                Optional: courses to take with the project. They are sent to the Coordinator as one extra-hours request.
              </p>
              {courseList('Core', data.courses.core, remaining.core)}
              {courseList('Humanities', data.courses.humanities, remaining.humanities)}
              {picked.length > 0 && (
                <p>
                  {picked.length} course{picked.length === 1 ? '' : 's'} · {egp(cost)}
                  {overLimit && <span className="badge badge-warning" style={{ marginLeft: 8 }}>Over the limit</span>}
                </p>
              )}
            </>
          )}

          <div className="row">
            {!bachelorProject.included ? (
              <Button loading={busy === 'save'} disabled={busy !== null || !season || overLimit}
                onClick={() =>
                  run('save', () => saveBachelorProject(studentId, { season, courseIds: [...chosen] }),
                    picked.length ? 'Bachelor project added. The courses were sent to the Coordinator.' : 'Bachelor project added.')
                }>
                Add bachelor project
              </Button>
            ) : (
              <>
                <Button loading={busy === 'save'} disabled={busy !== null || !season || overLimit || (season === bachelorProject.season && picked.length === 0)}
                  onClick={() =>
                    run('save', () => saveBachelorProject(studentId, { season, courseIds: [...chosen] }),
                      picked.length ? 'Saved. The courses were sent to the Coordinator.' : `Project season set to ${season}.`)
                  }>
                  Save changes
                </Button>
                <Button variant="secondary" loading={busy === 'remove'} disabled={busy !== null}
                  onClick={() => run('remove', () => removeBachelorProject(studentId), 'Bachelor project removed from the schedule.')}>
                  Remove project
                </Button>
              </>
            )}
          </div>
        </>
      )}

      {data.requests.length > 0 && (
        <>
          <h3 className="section-title">Bachelor-project course requests</h3>
          <ul className="list">
            {data.requests.map((r) => (
              <li key={r._id} className="list-item">
                <span className={`badge ${statusBadgeClass(r.decision)}`}>{r.decision}</span>
                <div className="grow">
                  {r.courses.map((c) => c.code).join(', ')} · {r.requestedHours} h · {egp(r.totalCost)}
                  <div className="muted small">
                    {r.settlementStatus ? `Settlement: ${r.settlementStatus}` : 'Waiting for the Coordinator'}
                    {r.responseNote ? ` · ${r.responseNote}` : ''}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
