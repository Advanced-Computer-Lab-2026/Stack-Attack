// FinancialRecordsPage.jsx — extra-hours financial records, for Coordinators and Administrators
// Owner: Member 7 — Requests, payments & graduation review
//
// Req 98:  every record: student, request, amount, settlement option, reference, date, status
// Req 99:  search by student ID, request ID, transaction reference or deferred-charge reference
// Req 100: filter by date, settlement option and status
// Req 101: click a record to open its details
// Req 102: refund a paid charge to the wallet, or cancel an outstanding deferred charge
// Req 127: export exactly the records on screen (same search and filters) as a CSV file

import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import Button from '../components/Button';
import FormInput from '../components/FormInput';
import Table from '../components/Table';
import { getErrorMessage } from '../services/api';
import {
  listFinancialRecords,
  getFinancialRecord,
  reverseFinancialRecord,
  downloadFinancialRecordsCsv,
} from '../services/paymentApi';
import { capitalize, termLabel } from '../constants';

const NO_FILTERS = { search: '', status: '', settlementOption: '', from: '', to: '' };
const STATUS_BADGE = {
  Paid: 'badge-success',
  Outstanding: 'badge-warning',
  Pending: 'badge-primary',
  Refunded: 'badge-accent',
  Cancelled: '',
  Failed: 'badge-danger',
};
const statusBadge = (status) => <span className={`badge ${STATUS_BADGE[status] ?? ''}`}>{status}</span>;
const money = (amount) => `${Number(amount ?? 0).toLocaleString()} EGP`;
const formatDate = (value) => (value ? new Date(value).toLocaleDateString() : '—');
const formatDateTime = (value) => (value ? new Date(value).toLocaleString() : '—');
const shortId = (id) => (id ? String(id).slice(-6).toUpperCase() : '—');
const reference = (r) => r.transactionReference || r.deferredChargeReference || '—';
const sectionHeading = { margin: '1.25rem 0 0.5rem' };
const onlyFilled = (filters) => Object.fromEntries(Object.entries(filters).filter(([, v]) => v.trim()));

// Req 102: refund or cancel, with a required note and a confirmation step
function ReversalPanel({ record, onReversed }) {
  const [note, setNote] = useState('');
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const isRefund = record.reversal.kind === 'refund';

  const reverse = async () => {
    setBusy(true);
    setError('');
    try {
      onReversed(await reverseFinancialRecord(record._id, note.trim()));
    } catch (err) {
      setError(getErrorMessage(err));
      setConfirming(false);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <h3 style={sectionHeading}>{isRefund ? 'Refund' : 'Cancel deferred charge'}</h3>
      <p className="muted small" style={{ marginTop: 0 }}>
        {isRefund
          ? `${money(record.amount)} goes back to the student's wallet. A charge can only be refunded once.`
          : 'The charge is removed from the next installment. Nothing is credited to the wallet.'}{' '}
        Either way the {record.request?.requestedHours} extra hours are revoked and the extra courses leave the schedule.
      </p>
      {error && <div className="alert alert-error">{error}</div>}
      <FormInput
        label="Reason (required)"
        as="textarea"
        value={note}
        rows={2}
        maxLength={1000}
        onChange={(e) => setNote(e.target.value)}
        hint="Kept in the record's history. The student and advisor see it in their notification."
      />
      {!confirming ? (
        <Button variant="danger" disabled={!note.trim()} onClick={() => setConfirming(true)}>
          {isRefund ? 'Refund to wallet' : 'Cancel deferred charge'}
        </Button>
      ) : (
        <div className="row">
          <span>
            {isRefund ? `Refund ${money(record.amount)} to` : 'Cancel the deferred charge of'} {record.student?.fullName}?
          </span>
          <Button variant="danger" loading={busy} onClick={reverse}>
            Yes, {isRefund ? 'refund' : 'cancel it'}
          </Button>
          <Button variant="secondary" onClick={() => setConfirming(false)}>No, keep it</Button>
        </div>
      )}
    </>
  );
}

// Req 101: one record in full
function RecordDetails({ id, onClose, onReversed }) {
  const [record, setRecord] = useState(null);
  const [error, setError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setRecord(null);
    setError('');
    getFinancialRecord(id)
      .then((data) => !cancelled && setRecord(data))
      .catch((err) => !cancelled && setError(getErrorMessage(err)));
    return () => {
      cancelled = true;
    };
  }, [id, reloadKey]);

  if (error) {
    return (
      <div className="card">
        <div className="alert alert-error">{error}</div>
        <Button variant="secondary" size="sm" onClick={onClose}>Close</Button>
      </div>
    );
  }
  if (!record) {
    return (
      <div className="card loading-block">
        <span className="spinner" aria-label="Loading" />
      </div>
    );
  }

  const { student, request } = record;

  return (
    <div className="card" aria-live="polite">
      <div className="card-header">
        <h2>
          {money(record.amount)} <span className="muted">· {student?.fullName ?? 'Student'}</span>
        </h2>
        <Button variant="secondary" size="sm" onClick={onClose}>Close</Button>
      </div>

      <dl className="details">
        <div><dt>Status</dt><dd>{statusBadge(record.status)}</dd></div>
        <div><dt>Date</dt><dd>{formatDateTime(record.date)}</dd></div>
        <div><dt>Settlement option</dt><dd>{record.settlementOption}</dd></div>
        <div><dt>Method</dt><dd>{record.method ? capitalize(record.method) : 'Deferred'}</dd></div>
        <div><dt>Transaction reference</dt><dd>{record.transactionReference ?? '—'}</dd></div>
        <div><dt>Deferred-charge reference</dt><dd>{record.deferredChargeReference ?? '—'}</dd></div>
        {record.installment && <div><dt>Installment</dt><dd>{record.installment}</dd></div>}
        <div><dt>Created</dt><dd>{formatDateTime(record.createdAt)}</dd></div>
      </dl>

      {record.reversedBy && (
        <div className="alert alert-info" style={{ marginTop: '1rem' }}>
          {record.status === 'Refunded' ? 'Refunded' : 'Cancelled'} by {record.reversedBy.fullName} on{' '}
          {formatDateTime(record.refundedAt || record.cancelledAt)}. Reason: {record.reversalNote || '—'}
        </div>
      )}

      <h3 style={sectionHeading}>Student</h3>
      <dl className="details">
        <div><dt>Student ID</dt><dd>{student?.studentId ?? '—'}</dd></div>
        <div><dt>Email</dt><dd>{student?.email ?? '—'}</dd></div>
        <div><dt>Major and semester</dt><dd>{student ? `${student.major} · semester ${student.currentSemester}` : '—'}</dd></div>
        <div><dt>Wallet balance</dt><dd>{money(student?.walletBalance)}</dd></div>
      </dl>

      {request && (
        <>
          <h3 style={sectionHeading}>Extra-hours request {shortId(request._id)}</h3>
          <dl className="details">
            <div><dt>Term</dt><dd>{termLabel(request.term) || '—'}</dd></div>
            <div><dt>Requested by</dt><dd>{request.advisor?.fullName ?? '—'}</dd></div>
            <div><dt>Reason</dt><dd>{request.reason}</dd></div>
            <div><dt>Extra hours</dt><dd>{request.requestedHours}</dd></div>
            <div><dt>Total cost</dt><dd>{money(request.totalCost)}</dd></div>
            <div><dt>Settlement status</dt><dd>{request.settlementStatus ?? '—'}</dd></div>
            <div><dt>Hours active</dt><dd>{request.hoursApplied ? 'Yes' : 'No'}</dd></div>
            <div><dt>Student's schedule</dt><dd>{record.scheduleStatus ?? 'No schedule'}</dd></div>
          </dl>
          <Table
            columns={[
              { key: 'code', header: 'Course', render: (c) => (c.course ? `${c.course.code} ${c.course.name}` : '—') },
              { key: 'creditHours', header: 'Hours' },
              { key: 'isRepeat', header: 'Type', render: (c) => (c.isRepeat ? 'Repeated' : 'New') },
              { key: 'pricePerHour', header: 'Price per hour', render: (c) => money(c.pricePerHour) },
              { key: 'subtotal', header: 'Subtotal', render: (c) => money(c.subtotal) },
            ]}
            rows={request.courses}
            emptyMessage="No courses"
          />

          <h3 style={sectionHeading}>History</h3>
          <ul className="list">
            {[...request.history].reverse().map((h, i) => (
              <li key={`${h.at}-${i}`} className="list-item">
                <span>
                  <strong>{h.status}</strong> <span className="muted small">{formatDateTime(h.at)}{h.by ? ` · ${h.by.fullName}` : ''}</span>
                  {h.note && <span style={{ display: 'block' }}>{h.note}</span>}
                </span>
              </li>
            ))}
          </ul>
        </>
      )}

      {record.attempts.length > 1 && (
        <>
          <h3 style={sectionHeading}>Every payment record for this request</h3>
          <Table
            columns={[
              { key: 'date', header: 'Date', render: (r) => formatDateTime(r.date) },
              { key: 'method', header: 'Method', render: (r) => (r.method ? capitalize(r.method) : 'Deferred') },
              { key: 'reference', header: 'Reference', render: reference },
              { key: 'status', header: 'Status', render: (r) => statusBadge(r.status) },
            ]}
            rows={record.attempts}
          />
        </>
      )}

      {record.reversal.allowed ? (
        <ReversalPanel
          key={record._id}
          record={record}
          onReversed={(result) => {
            onReversed(result);
            setReloadKey((k) => k + 1);
          }}
        />
      ) : (
        record.reversal.reason && <p className="muted small" style={{ marginTop: '1rem' }}>Refund or cancel: {record.reversal.reason}.</p>
      )}
    </div>
  );
}

export default function FinancialRecordsPage() {
  const [filters, setFilters] = useState(NO_FILTERS);
  const [options, setOptions] = useState(null);
  const [records, setRecords] = useState([]);
  const [totalAmount, setTotalAmount] = useState(0);
  const [selectedId, setSelectedId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [reloadKey, setReloadKey] = useState(0);

  // Req 98-100: the list, at the start and whenever the search or a filter changes
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    // wait a moment after the last key press before asking the server
    const timer = setTimeout(() => {
      listFinancialRecords(onlyFilled(filters))
        .then((data) => {
          if (cancelled) return;
          setRecords(data.items);
          setTotalAmount(data.totalAmount);
          setOptions(data.filters);
          setError('');
        })
        .catch((err) => !cancelled && setError(getErrorMessage(err)))
        .finally(() => !cancelled && setLoading(false));
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [filters, reloadKey]);

  const handleChange = (e) => setFilters((f) => ({ ...f, [e.target.name]: e.target.value }));
  const hasFilters = Object.values(filters).some(Boolean);

  // Req 127
  const exportCsv = async () => {
    setExporting(true);
    try {
      await downloadFinancialRecordsCsv(onlyFilled(filters));
      setError('');
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setExporting(false);
    }
  };

  const columns = [
    { key: 'date', header: 'Date', render: (r) => formatDate(r.date) },
    { key: 'studentId', header: 'Student ID', render: (r) => r.student?.studentId ?? '—' },
    { key: 'student', header: 'Student', render: (r) => r.student?.fullName ?? '—' },
    { key: 'request', header: 'Request', render: (r) => (r.request ? `${shortId(r.request._id)} · ${r.request.requestedHours} h` : '—') },
    { key: 'amount', header: 'Amount', render: (r) => money(r.amount) },
    { key: 'settlementOption', header: 'Settlement' },
    { key: 'reference', header: 'Reference', render: reference },
    { key: 'status', header: 'Status', render: (r) => statusBadge(r.status) },
  ];

  return (
    <>
      <div className="page-header">
        <div>
          <h1>Financial records</h1>
          <p className="subtitle">Every extra-hours payment, deferred charge, refund and cancellation. Click a record to open it.</p>
        </div>
        <div className="row">
          <Link to="/home" className="btn btn-secondary">Back to home</Link>
          <Button onClick={exportCsv} loading={exporting} disabled={loading || records.length === 0}>Export CSV</Button>
        </div>
      </div>

      {error && <div className="alert alert-error">{error}</div>}
      {success && <div className="alert alert-success">{success}</div>}

      <div className="card">
        <div className="toolbar">
          {/* Req 99 */}
          <FormInput
            label="Search"
            name="search"
            className="grow"
            value={filters.search}
            onChange={handleChange}
            maxLength={100}
            placeholder="Student ID, request ID or reference"
            hint="Part of it is enough, e.g. 55-20, WAL-3F or DEF-"
          />
          {/* Req 100 */}
          <FormInput
            label="Status"
            as="select"
            name="status"
            value={filters.status}
            onChange={handleChange}
            placeholder="All statuses"
            options={(options?.statuses ?? []).map((s) => ({ value: s }))}
          />
          <FormInput
            label="Settlement"
            as="select"
            name="settlementOption"
            value={filters.settlementOption}
            onChange={handleChange}
            placeholder="All options"
            options={(options?.settlementOptions ?? []).map((s) => ({ value: s }))}
          />
          <FormInput label="From" type="date" name="from" value={filters.from} onChange={handleChange} max={filters.to || undefined} />
          <FormInput label="To" type="date" name="to" value={filters.to} onChange={handleChange} min={filters.from || undefined} />
        </div>
        <div className="row">
          <span className="muted small">
            {records.length} record{records.length === 1 ? '' : 's'} · {money(totalAmount)}
          </span>
          {hasFilters && (
            <Button variant="secondary" size="sm" onClick={() => setFilters(NO_FILTERS)}>
              Clear search and filters
            </Button>
          )}
        </div>

        <Table
          columns={columns}
          rows={records}
          loading={loading}
          emptyMessage={hasFilters ? 'No financial records match this search' : 'No extra-hours payments or deferrals yet'}
          onRowClick={(r) => {
            setSuccess('');
            setSelectedId(r._id);
          }}
        />
      </div>

      {selectedId && (
        <RecordDetails
          id={selectedId}
          onClose={() => setSelectedId(null)}
          onReversed={(result) => {
            setSuccess(result.message);
            setReloadKey((k) => k + 1);
          }}
        />
      )}
    </>
  );
}
