// Timetable.jsx — a week grid: days down the side, the five GUC slots across
// Owner: Whole team (shared)
//
//   <Timetable calendar={{ Saturday: [{ courseCode, courseName, type, startTime, endTime, room }], ... }}
//              onSelect={(slot) => ...} />   // onSelect is optional: makes each class clickable
// A slot may carry className (an extra style) and note (a short line under it), as on Find another class.

import { DAYS, SLOT_TIMES, todayName } from '../constants';

function slotIndex(startTime) {
  const exact = SLOT_TIMES.findIndex((s) => s.startTime === startTime);
  if (exact !== -1) return exact;
  // not one of the five standard times: put it in the slot it starts in
  const later = SLOT_TIMES.findIndex((s) => s.startTime > startTime);
  return later === -1 ? SLOT_TIMES.length - 1 : Math.max(0, later - 1);
}

export default function Timetable({ calendar = {}, onSelect, highlightToday = true }) {
  const today = todayName();

  return (
    <div className="timetable-wrap">
      <div className="timetable" role="table" aria-label="Weekly timetable">
        <div className="tt-head" role="columnheader" />
        {SLOT_TIMES.map((t) => (
          <div key={t.slot} className="tt-head" role="columnheader">
            Slot {t.slot}
            <br />
            {t.startTime}–{t.endTime}
          </div>
        ))}

        {DAYS.map((day) => {
          const classes = calendar[day] || [];
          return [
            <div key={day} className={`tt-day${highlightToday && day === today ? ' today' : ''}`} role="rowheader">
              {day}
            </div>,
            ...SLOT_TIMES.map((t, i) => {
              const here = classes.filter((c) => slotIndex(c.startTime) === i);
              if (here.length === 0) return <div key={day + i} className="tt-cell" role="cell" />;
              return (
                <div key={day + i} className="stack-cell" role="cell">
                  {here.map((c, j) => {
                    const content = (
                      <>
                        <strong>{c.courseCode}</strong>
                        {c.type} · {c.room}
                        {c.groupNumber ? ` · G${c.groupNumber}` : ''}
                        {c.note && <span className="tt-note">{c.note}</span>}
                      </>
                    );
                    return onSelect ? (
                      <button key={j} type="button" className={`tt-slot ${c.type}${c.className ? ` ${c.className}` : ''}`} onClick={() => onSelect(c)} title={c.courseName}>
                        {content}
                      </button>
                    ) : (
                      <div key={j} className={`tt-slot ${c.type}${c.className ? ` ${c.className}` : ''}`} title={c.courseName}>
                        {content}
                      </div>
                    );
                  })}
                </div>
              );
            }),
          ];
        })}
      </div>
    </div>
  );
}

export function TimetableLegend() {
  return (
    <div className="legend">
      <span className="lecture">Lecture</span>
      <span className="tutorial">Tutorial</span>
      <span className="lab">Lab</span>
    </div>
  );
}
