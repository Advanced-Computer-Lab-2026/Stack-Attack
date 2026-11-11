// ExtraHoursHistory.jsx — the status and decision history of one extra-hours request
// Owner: Member 3 — Extra hours & payments
//
//   <ExtraHoursHistory history={request.history} />
//
// Req 95: shown to the advising student, the Advisor and the Coordinator. Lists the
// Coordinator decision and every settlement step (Awaiting Payment Choice, Paid,
// Deferred to Next Installment, Failed, Cancelled, Refunded), oldest first.

const formatDateTime = (value) => (value ? new Date(value).toLocaleString() : '—');
const ROLE = { student: 'Student', advisor: 'Advisor', coordinator: 'Coordinator', admin: 'Administrator' };

export default function ExtraHoursHistory({ history }) {
  if (!history?.length) return <p className="muted">No history yet.</p>;
  return (
    <ol style={{ margin: 0, paddingLeft: '1.25rem', display: 'grid', gap: '0.35rem' }}>
      {history.map((h, i) => (
        <li key={`${i}-${h.at}`}>
          <strong>{h.status}</strong>
          <span className="muted">
            {' '}
            · {formatDateTime(h.at)}
            {h.by && ` · ${h.by.fullName} (${ROLE[h.by.role] ?? h.by.role})`}
          </span>
          {h.note && <div className="muted">{h.note}</div>}
        </li>
      ))}
    </ol>
  );
}
