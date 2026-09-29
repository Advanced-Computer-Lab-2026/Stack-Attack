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

export default function Table({ columns, rows = [], loading = false, emptyMessage = 'Nothing to show yet', onRowClick, rowKey = '_id' }) {
  return (
    <div className="table-wrap">
      <table className="table">
        <thead>
          <tr>
            {columns.map((c) => (
              <th key={c.key}>{c.header}</th>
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
              >
                {columns.map((c) => (
                  <td key={c.key}>{c.render ? c.render(row) : row[c.key] ?? '—'}</td>
                ))}
              </tr>
            ))}
        </tbody>
      </table>
    </div>
  );
}
