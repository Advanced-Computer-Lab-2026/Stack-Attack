// MySchedulePage.jsx — a student's timetable, courses and printable copy
// Owner: Member 5 — Schedules & Swaps
//
// Req 31: weekly timetable for the current term (days off shown)
// Req 32: registered courses and total credit hours
// Req 33: click a course (in the list or the timetable) to see its slots
// Req 49: print the schedule (uses the browser's print / Save as PDF)
// Req 40-42: advising students open their slot-change requests from here
// Req 116: connect Google Calendar and sync the processed schedule (CalendarSyncCard)
// Sprint 3 extra feature: "Find another class" opens the Lecture Finder

import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import Button from '../components/Button';
import Table from '../components/Table';
import Timetable, { TimetableLegend } from '../components/Timetable';
import Icon from '../components/Icons';
import CalendarSyncCard from '../components/CalendarSyncCard';
import { getErrorMessage } from '../services/api';
import { getMySchedule, getMyCourses, getMyCourse, getPrintSchedule } from '../services/scheduleApi';
import { termLabel, capitalize } from '../constants';
import BackLink from '../components/BackLink';

export default function MySchedulePage() {
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [schedule, setSchedule] = useState(null);
  const [courses, setCourses] = useState({ items: [], totalCreditHours: 0 });
  const [selected, setSelected] = useState(null); // { course, slots }
  const [detailError, setDetailError] = useState('');
  const [detailNote, setDetailNote] = useState(''); // information, not an error (blue box)
  const [printing, setPrinting] = useState(false);
  const [printData, setPrintData] = useState(null);

  useEffect(() => {
    let cancelled = false;
    Promise.all([getMySchedule(), getMyCourses()])
      .then(([s, c]) => {
        if (cancelled) return;
        setSchedule(s);
        setCourses(c);
      })
      .catch((err) => !cancelled && setError(getErrorMessage(err)))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, []);

  const openCourse = async (courseId) => {
    setDetailError('');
    setDetailNote('');
    try {
      setSelected(await getMyCourse(courseId));
    } catch (err) {
      setDetailError(getErrorMessage(err));
    }
  };

  // clicking a class in the timetable opens that course
  const onSlot = (slot) => {
    const course = courses.items.find((c) => c.code === slot.courseCode);
    if (course) openCourse(course.courseId);
  };

  const print = async () => {
    setPrinting(true);
    try {
      setPrintData(await getPrintSchedule());
      setTimeout(() => window.print(), 50); // let the printable header render first
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setPrinting(false);
    }
  };

  if (loading) {
    return (
      <div className="loading-block">
        <span className="spinner" aria-label="Loading" />
      </div>
    );
  }

  if (error && !schedule) {
    return (
      <>
        <BackLink to="/home">Back to home</BackLink>
        <div className="page-header">
          <div>
            <h1>My schedule</h1>
          </div>
        </div>
        {/* no schedule yet: the empty week, not a sentence */}
        <div className="card">
          <div className="card-header">
            <h2>This week</h2>
            <span className="badge">Not assigned yet</span>
          </div>
          <Timetable calendar={{}} highlightToday={false} />
        </div>
        <CalendarSyncCard />
      </>
    );
  }

  return (
    <>
      <BackLink to="/home">Back to home</BackLink>
      <div className="page-header">
        <div>
          <h1>My schedule</h1>
          <p className="subtitle">
            {termLabel(schedule.term)}
            {schedule.groupNumber ? ` · Group ${schedule.groupNumber}` : ''} · {courses.totalCreditHours} credit hours
          </p>
        </div>
        <div className="actions">
          {/* Req 40-42: advising students ask to change a slot before the schedule is processed */}
          {user.studentType === 'advising' && (
            <Link to="/my-slot-changes" className="btn btn-secondary">Slot change requests</Link>
          )}
          <Link to="/my-schedule/other-times" className="btn btn-secondary">Find another class</Link>
          <Button onClick={print} loading={printing}>
            <Icon name="print" /> Print schedule
          </Button>
        </div>
      </div>

      {printData && (
        <div className="print-only card">
          <h2>{printData.student.fullName}</h2>
          <p>
            {printData.student.studentId} · {printData.student.major} · Semester {printData.student.currentSemester} ·{' '}
            {termLabel(printData.term)}
            {printData.groupNumber ? ` · Group ${printData.groupNumber}` : ''}
          </p>
        </div>
      )}

      {error && <div className="alert alert-error">{error}</div>}

      <div className="card">
        <div className="card-header">
          <h2>This week</h2>
          <TimetableLegend />
        </div>
        <Timetable calendar={schedule.calendar} onSelect={onSlot} />
        {schedule.daysOff?.length > 0 && (
          <p className="muted small">
            Days off: {schedule.daysOff.join(', ')}
          </p>
        )}
      </div>

      <div className="split">
        <div className="card">
          <div className="card-header">
            <h2>My courses</h2>
            <span className="badge badge-primary">{courses.totalCreditHours} credit hours</span>
          </div>
          <Table
            columns={[
              { key: 'code', header: 'Code' },
              {
                key: 'name',
                header: 'Course',
                render: (c) => (
                  <>
                    {c.name}
                    {c.slotsAssigned === false && <div className="muted small">Slots not assigned yet</div>}
                  </>
                ),
              },
              { key: 'creditHours', header: 'Credit hours' },
            ]}
            rows={courses.items}
            rowKey="courseId"
            emptyMessage="No registered courses"
            onRowClick={(row) => {
              if (row.slotsAssigned === false) {
                setSelected(null);
                setDetailError('');
                setDetailNote(`${row.code} is in your schedule, but your advisor has not assigned its lecture, tutorial and lab groups yet.`);
                return;
              }
              openCourse(row.courseId);
            }}
          />
          <p className="muted small no-print">Click a course to see its lecture, tutorial and lab times.</p>
        </div>

        <div className="card no-print" aria-live="polite">
          <h2>Course details</h2>
          {detailError && <div className="alert alert-error">{detailError}</div>}
          {detailNote && <div className="alert alert-info">{detailNote}</div>}
          {!selected ? (
            <p className="muted">Pick a course from the list or the timetable.</p>
          ) : (
            <>
              <h3>
                {selected.course.code} · {selected.course.name}
              </h3>
              <p className="muted small">
                {selected.course.creditHours} credit hours · {capitalize(selected.course.courseType || '')}
              </p>
              <ul className="list">
                {selected.slots.map((s) => (
                  <li key={s._id} className="list-item">
                    <span className={`badge ${s.type === 'lecture' ? 'badge-primary' : s.type === 'lab' ? 'badge-success' : 'badge-accent'}`}>{s.type}</span>
                    <div className="grow">
                      {s.day}, {s.startTime}–{s.endTime}
                      <div className="muted small">
                        Room {s.room} · Group {s.groupNumber}
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      </div>

      <CalendarSyncCard />
    </>
  );
}
