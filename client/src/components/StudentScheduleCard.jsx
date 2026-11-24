// StudentScheduleCard.jsx — one student's current weekly schedule, for staff
// Owner: Member 5 — Schedules & Swaps (added by Member 1 during integration)
//
//   <StudentScheduleCard studentId={id} />      (id = the student's _id)
//
// Req 31: Advisors, Coordinators and Administrators can view a student's schedule
// (read-only). Uses GET /api/schedules/student/:studentId and the shared Timetable.
// With no schedule this term, the card shows an empty week grid marked "Not assigned yet".

import { useEffect, useState } from 'react';
import Timetable, { TimetableLegend } from './Timetable';
import { getErrorMessage } from '../services/api';
import { getStudentSchedule } from '../services/scheduleApi';
import { termLabel } from '../constants';

export default function StudentScheduleCard({ studentId }) {
  const [schedule, setSchedule] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [none, setNone] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError('');
    setNone(false);
    getStudentSchedule(studentId)
      .then((data) => !cancelled && setSchedule(data))
      .catch((err) => {
        if (cancelled) return;
        if (err.response?.status === 404) setNone(true); // no schedule this term yet
        else setError(getErrorMessage(err));
      })
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [studentId]);

  return (
    <div className="card">
      <div className="card-header">
        <h2>Current schedule</h2>
        {schedule && <TimetableLegend />}
        {none && <span className="badge">Not assigned yet</span>}
      </div>

      {loading && <span className="spinner" aria-label="Loading" />}
      {!loading && error && <div className="alert alert-error">{error}</div>}
      {!loading && none && <Timetable calendar={{}} highlightToday={false} />}

      {!loading && schedule && (
        <>
          <p className="muted small">
            {termLabel(schedule.term)}
            {schedule.groupNumber ? ` · Group ${schedule.groupNumber}` : ''}
          </p>
          <Timetable calendar={schedule.calendar} highlightToday={false} />
          {schedule.daysOff?.length > 0 && <p className="muted small">Days off: {schedule.daysOff.join(', ')}</p>}
        </>
      )}
    </div>
  );
}
