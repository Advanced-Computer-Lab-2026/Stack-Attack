// SwapMarketPage.jsx — groups a normal student could swap into
// Owner: Member 5 — Schedules & Swaps
//
// Req 34: list every other group this term with exactly the same courses as
// mine, with its timetable, so I can compare. (Sending a swap request is Sprint 2.)

import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import Timetable, { TimetableLegend } from '../components/Timetable';
import { getErrorMessage } from '../services/api';
import { getSwapGroups, getMySchedule } from '../services/scheduleApi';

export default function SwapMarketPage() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [groups, setGroups] = useState([]);
  const [mine, setMine] = useState(null);
  const [open, setOpen] = useState(null); // groupNumber shown in full

  useEffect(() => {
    let cancelled = false;
    Promise.all([getSwapGroups(), getMySchedule()])
      .then(([g, s]) => {
        if (cancelled) return;
        setGroups(g.items);
        setMine(s);
        setOpen(g.items[0]?.groupNumber ?? null);
      })
      .catch((err) => !cancelled && setError(getErrorMessage(err)))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, []);

  const shown = groups.find((g) => g.groupNumber === open);

  return (
    <>
      <div className="page-header">
        <div>
          <h1>Group swaps</h1>
          <p className="subtitle">
            Groups with exactly the same courses as yours{mine?.groupNumber ? ` (you are in group ${mine.groupNumber})` : ''}.
          </p>
        </div>
        <div className="actions">
          <Link to="/my-schedule" className="btn btn-secondary">Back to my schedule</Link>
        </div>
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      {loading ? (
        <div className="loading-block">
          <span className="spinner" aria-label="Loading" />
        </div>
      ) : !error && groups.length === 0 ? (
        <div className="card empty">
          <h3>No other groups match yet</h3>
          <p>When the coordinator publishes another group with the same courses as yours, it will appear here.</p>
        </div>
      ) : (
        groups.length > 0 && (
          <>
            <div className="card">
              <div className="card-header">
                <h2>Eligible groups</h2>
                <span className="badge badge-primary">{groups.length} found</span>
              </div>
              <div className="tabs" role="tablist" aria-label="Eligible groups">
                {groups.map((g) => (
                  <button
                    key={g.groupNumber}
                    type="button"
                    role="tab"
                    aria-selected={open === g.groupNumber}
                    className={`tab${open === g.groupNumber ? ' active' : ''}`}
                    onClick={() => setOpen(g.groupNumber)}
                  >
                    Group {g.groupNumber}
                    <span className="count">{g.daysOff.length} days off</span>
                  </button>
                ))}
              </div>
            </div>

            {shown && (
              <div className="card">
                <div className="card-header">
                  <h2>Group {shown.groupNumber}</h2>
                  <TimetableLegend />
                </div>
                <Timetable calendar={shown.calendar} highlightToday={false} />
                <p className="muted small">Days off: {shown.daysOff.join(', ') || 'none'}</p>
              </div>
            )}

            {mine && (
              <div className="card">
                <h2>Your current group{mine.groupNumber ? ` (${mine.groupNumber})` : ''}</h2>
                <Timetable calendar={mine.calendar} highlightToday={false} />
              </div>
            )}
          </>
        )
      )}
    </>
  );
}
