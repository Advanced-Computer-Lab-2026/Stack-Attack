// Table.jsx — shared table for students, courses, requests
// Owner: Whole team (shared)
//
//   <Table
//     columns={[
//       { key: 'studentId', header: 'ID' },
//       { key: 'fullName', header: 'Name' },
//       { key: 'status', header: 'Status', render: (row) => <span className="badge">{row.workflowStatus}</span> },
//     ]}
//     rows={students}
//     loading={loading}
//     emptyMessage="No students match these filters"
//     onRowClick={(row) => navigate(`/students/${row._id}`)}
//   />

// A column is right-aligned when every filled cell in it is a number
// (e.g. 700, "1,500 EGP", "18 h"). Text columns stay left-aligned.
const NUMBER_LIKE = /^[+\-\u2212]?\s*[\d.,]+\s*(%|EGP|h|hrs?|credits?)?$/i;

function numericColumns(columns, rows) {
  const result = new Set();
  if (rows.length === 0) return result;
  columns.forEach((c) => {
    let seen = 0;
    const allNumbers = rows.every((row) => {
      const value = c.render ? c.render(row) : row[c.key];
      if (value === null || value === undefined || value === '' || value === '—') return true;
      if (typeof value === 'number' || (typeof value === 'string' && NUMBER_LIKE.test(value.trim()))) {
        seen += 1;
        return true;
      }
      return false;
    });
    if (allNumbers && seen > 0) result.add(c.key);
  });
  return result;
}

// Clickable rows also open with Enter or Space, so the keyboard can use them too
const rowKeyHandler = (onRowClick, row) => (e) => {
  if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault();
    onRowClick(row);
  }
};

export default function Table({ columns, rows = [], loading = false, emptyMessage = 'Nothing to show yet', onRowClick, rowKey = '_id' }) {
  const numeric = numericColumns(columns, rows);
  return (
    <div className="table-wrap">
      <table className="table">
        <thead>
          <tr>
            {columns.map((c) => (
              <th key={c.key} scope="col" className={numeric.has(c.key) ? 'num' : undefined}>{c.header}</th>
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
            <tr>
              <td colSpan={columns.length} className="table-empty">{emptyMessage}</td>
            </tr>
          )}
          {!loading &&
            rows.map((row, i) => (
              <tr
                key={row[rowKey] ?? i}
                className={onRowClick ? 'clickable' : undefined}
                onClick={onRowClick ? () => onRowClick(row) : undefined}
                onKeyDown={onRowClick ? rowKeyHandler(onRowClick, row) : undefined}
                tabIndex={onRowClick ? 0 : undefined}
              >
                {columns.map((c) => (
                  <td key={c.key} className={numeric.has(c.key) ? 'num' : undefined}>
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
