// cairoDates.js — day boundaries in Cairo time
//
// A coordinator who filters "from 2026-11-10" means the Cairo calendar day, not the UTC day.
// A request sent at 00:30 Cairo time on 10 Nov is still 9 Nov in UTC, so a UTC filter would miss it.

const CAIRO = 'Africa/Cairo';
const YMD = /^(\d{4})-(\d{2})-(\d{2})$/;

// How far Cairo is ahead of UTC at a given instant (handles Egypt's summer time)
function cairoOffsetMs(date) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', {
      timeZone: CAIRO, hourCycle: 'h23',
      year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit',
    }).formatToParts(date).map((p) => [p.type, p.value])
  );
  const asUtc = Date.UTC(+parts.year, +parts.month - 1, +parts.day, +parts.hour, +parts.minute, +parts.second);
  return asUtc - Math.floor(date.getTime() / 1000) * 1000;
}

// First instant of a Cairo calendar day, e.g. '2026-11-10'
export function cairoDayStart(ymd) {
  const [, y, m, d] = YMD.exec(ymd);
  const wall = Date.UTC(+y, +m - 1, +d); // midnight "as if" it were UTC
  const first = wall - cairoOffsetMs(new Date(wall));
  return new Date(wall - cairoOffsetMs(new Date(first))); // second pass settles days with a clock change
}

// Last millisecond of a Cairo calendar day
export function cairoDayEnd(ymd) {
  const [, y, m, d] = YMD.exec(ymd);
  const next = new Date(Date.UTC(+y, +m - 1, +d + 1)).toISOString().slice(0, 10);
  return new Date(cairoDayStart(next).getTime() - 1);
}

// 'YYYY-MM-DD' -> Cairo day boundary; any other ISO string -> that exact instant; garbage -> null
export function parseDateBoundary(value, boundary) {
  if (typeof value !== 'string') return null;
  const m = YMD.exec(value);
  if (m) {
    const probe = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
    if (probe.toISOString().slice(0, 10) !== value) return null; // e.g. 2026-02-31
    return boundary === 'end' ? cairoDayEnd(value) : cairoDayStart(value);
  }
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}