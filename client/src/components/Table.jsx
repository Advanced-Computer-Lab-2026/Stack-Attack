// Table.jsx — shared table for students, courses, requests
// Owner: Whole team (shared)
//
//   <Table
//     columns={[
//       { key: 'studentId', header: 'ID' },
//       { key: 'fullName', header: 'Name' },
//       { key: 'status', header: 'Status', render: (row) => <span className="badge">{row.workflowStatus}</span> },
//       { key: 'createdAt', header: 'Submitted', nowrap: true, render: ... },   // nowrap: never break the value
//     ]}
//     rows={students}
//     loading={loading}
//     emptyMessage="No students match these filters"
//     onRowClick={(row) => navigate(`/students/${row._id}`)}
//   />
//
// When there are no rows, the column headings stay with one centred line under them (emptyMessage).
//
// Never scrolls sideways (the PM asked for no horizontal scrolling). If the columns don't
// fit the space, the table first tightens its spacing ('fit-tight'), then also lets every
// cell wrap with slightly smaller text ('fit-compact'); only if that is still too wide is each
// row shown as a block of label/value pairs ('fit-stacked'), so every value stays visible. It goes back to a normal table when there is room again.

// A column is right-aligned when every filled cell in it is a number
// (e.g. 700, "1,500 EGP", "+800", "18 h"). Text columns stay left-aligned.
const NUMBER_LIKE = /^[+\-\u2212]?\s*[\d.,]+\s*(%|EGP|h|hrs?|credits?)?$/i;

function numericColumns(columns, rows) {
  const result = new Set();
  if (rows.length === 0) return result;
  columns.forEach((c) => {
    let seen = 0;
    const allNumbers = rows.every((row) => {
      const value = c.render ? c.render(row) : row[c.key];
      if (value === null || value === undefined || value === '' || value === '—') return true;
      if (typeof value === 'number') {
        seen += 1;
        return true;
      }
      if (typeof value === 'string' && NUMBER_LIKE.test(value.trim())) {
        seen += 1;
        return true;
      }
      return false;
    });
    if (allNumbers && seen > 0) result.add(c.key);
  });
  return result;
}

import { useLayoutEffect, useRef, useState } from 'react';

const MODES = ['normal', 'tight', 'compact', 'stacked'];

// Picks the roomiest mode whose table fits the box, and re-checks when the box is resized
function useFitMode(wrapRef, deps) {
  const [mode, setMode] = useState('normal');
  const modeRef = useRef('normal');
  modeRef.current = mode;
  const fits = useRef({}); // the width each mode needed, measured when it was shown
  const resetting = useRef(false); // the DOM still shows the old mode: don't measure it yet

  const measure = () => {
    const wrap = wrapRef.current;
    const table = wrap?.firstElementChild;
    if (!wrap || !table || resetting.current) return;
    const current = modeRef.current;
    const room = wrap.clientWidth;
    if (current !== 'stacked') fits.current[current] = table.scrollWidth;
    let next = current;
    // a roomier mode that we already know fits
    for (const m of MODES) {
      if (m === current) break;
      if (fits.current[m] !== undefined && fits.current[m] <= room + 1) {
        next = m;
        break;
      }
    }
    if (next === current && current !== 'stacked' && table.scrollWidth > room + 1) next = MODES[MODES.indexOf(current) + 1];
    if (next !== current) setMode(next);
  };

  // new rows or columns: forget the old widths and start again from a normal table
  useLayoutEffect(() => {
    fits.current = {};
    if (modeRef.current !== 'normal') {
      resetting.current = true;
      setMode('normal');
    }
  }, deps); // eslint-disable-line react-hooks/exhaustive-deps

  // after every render: a mode change re-renders, and the new mode is checked in turn
  useLayoutEffect(() => {
    if (resetting.current && modeRef.current === 'normal') resetting.current = false;
    measure();
  });

  useLayoutEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap || typeof ResizeObserver === 'undefined') return undefined;
    const observer = new ResizeObserver(() => measure());
    observer.observe(wrap);
    return () => observer.disconnect();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return mode;
}

// The label shown next to a value when rows are stacked
const labelOf = (c) => c.label ?? (typeof c.header === 'string' ? c.header : '');

export default function Table({
  columns,
  rows = [],
  loading = false,
  emptyMessage = 'Nothing to show yet',
  onRowClick,
  rowKey = '_id',
}) {
  const numeric = numericColumns(columns, rows);
  // nowrap: true on a column keeps short values (dates, amounts, IDs) on one line
  const wrapRef = useRef(null);
  const mode = useFitMode(wrapRef, [rows, columns.length, loading]);
  const cellClass = (c) => [numeric.has(c.key) && 'num', c.nowrap && 'nowrap', c.className].filter(Boolean).join(' ') || undefined;

  return (
    <div ref={wrapRef} className={`table-wrap fit-${mode}`}>
      <table className="table">
        <thead>
          <tr>
            {columns.map((c) => (
              <th key={c.key} className={cellClass(c)}>{c.header}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {loading && (
            <tr>
              <td colSpan={columns.length} className="table-empty">Loading…</td>
            </tr>
          )}
          {!loading && rows.length === 0 && (
            <tr className="table-empty-row">
              <td colSpan={columns.length} className="table-empty">
                {emptyMessage}
              </td>
            </tr>
          )}
          {!loading &&
            rows.map((row, i) => (
              <tr
                key={row[rowKey] ?? i}
                className={onRowClick ? 'clickable' : undefined}
                onClick={onRowClick ? () => onRowClick(row) : undefined}
              >
                {columns.map((c) => (
                  <td key={c.key} className={cellClass(c)} data-label={labelOf(c) || undefined}>
                    {c.render ? c.render(row) : row[c.key] ?? '—'}
                  </td>
                ))}
              </tr>
            ))}
        </tbody>
      </table>
    </div>
  );
}
