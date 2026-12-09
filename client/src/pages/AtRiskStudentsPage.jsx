// AtRiskStudentsPage.jsx — Sprint 3 extra feature: early-warning system (Member 3)
//
// Advisors: their own assigned students who were flagged as at risk.
// Coordinators: every case, plus two more tabs:
//   - Advisor caseload: open / high / not contacted / meeting requests / overdue follow-ups per Advisor
//   - Rules: switch each rule on or off, change its points and the Medium / High thresholds
// Clicking a case opens it (RiskCasePage). No AI: every point comes from a named rule.

import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import BackLink from '../components/BackLink';
import Button from '../components/Button';
import FilterBar from '../components/FilterBar';
import Table from '../components/Table';
import { formatDate } from '../constants';
import { useAuth } from '../context/AuthContext';
import { getErrorMessage } from '../services/api';
import {
  listRiskCases,
  getRiskFilters,
  getRiskCaseload,
  getRiskSettings,
  saveRiskSettings,
  recalculateRisk,
} from '../services/riskApi';

export const LEVEL_BADGE = { High: 'badge-danger', Medium: 'badge-warning', Low: 'badge-success' };
export const STATUS_BADGE = { Open: 'badge-info', Contacted: 'badge-primary', Acknowledged: 'badge-success', Closed: '' };

const NO_FILTERS = { search: '', level: '', status: 'Active', advisor: '', rule: '' };

function caseColumns(isCoordinator) {
  return [
    {
      key: 'level',
      header: 'Risk',
      render: (c) => (
        <>
          <span className={`badge ${LEVEL_BADGE[c.level] ?? ''}`}>{c.level}</span>{' '}
          <span className="muted">{c.score} pts</span>
        </>
      ),
    },
    { key: 'studentId', header: 'Student ID', render: (c) => <span style={{ whiteSpace: 'nowrap' }}>{c.student?.studentId ?? '—'}</span> },
    { key: 'student', header: 'Student', render: (c) => c.student?.fullName ?? '—' },
    ...(isCoordinator ? [{ key: 'advisor', header: 'Advisor', render: (c) => c.advisor?.fullName ?? 'Not assigned' }] : []),
    {
      key: 'reasons',
      header: 'Why',
      render: (c) => (
        <span className="muted">
          {c.reasons.length ? c.reasons.map((r) => r.text).join(' · ') : 'No longer above the threshold'}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (c) => (
        <>
          <span className={`badge ${STATUS_BADGE[c.status] ?? ''}`}>{c.status}</span>
          {c.meetingRequestedAt && c.status !== 'Closed' && <div className="muted small">Meeting requested</div>}
          {c.followUpOverdue && <div className="small" style={{ color: 'var(--color-danger)' }}>Follow-up due</div>}
          {c.outcome && <div className="muted small">{c.outcome}</div>}
        </>
      ),
    },
    { key: 'flaggedAt', header: 'Flagged', render: (c) => <span style={{ whiteSpace: 'nowrap' }}>{formatDate(c.flaggedAt)}</span> },
  ];
}

// ---------- tab 1: the cases ----------
function CasesTab({ isCoordinator }) {
  const navigate = useNavigate();
  const [filters, setFilters] = useState(NO_FILTERS);
  const [options, setOptions] = useState(null);
  const [cases, setCases] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    getRiskFilters()
      .then(setOptions)
      .catch((err) => setError(getErrorMessage(err)));
  }, []);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    const timer = setTimeout(() => {
      const params = Object.fromEntries(Object.entries(filters).filter(([, v]) => v));
      listRiskCases(params)
        .then((data) => {
          if (cancelled) return;
          setCases(data.items);
          setError('');
        })
        .catch((err) => !cancelled && setError(getErrorMessage(err)))
        .finally(() => !cancelled && setLoading(false));
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [filters]);

  const setFilter = (key, value) => setFilters((f) => ({ ...f, [key]: value }));
  const hasFilters = Object.entries(filters).some(([k, v]) => v && !(k === 'status' && v === 'Active'));

  return (
    <>
      {error && <div className="alert alert-error">{error}</div>}
      <div className="card">
        <FilterBar
          search={{ value: filters.search, onChange: (v) => setFilter('search', v), placeholder: 'Student ID or name' }}
          filters={[
            { key: 'level', label: 'Risk level', options: (options?.levels ?? []).map((l) => ({ value: l, label: l })) },
            {
              key: 'status',
              label: 'Case status',
              options: (options?.statuses ?? []).map((s) => ({ value: s, label: s === 'Active' ? 'Active (not closed)' : s })),
            },
            { key: 'rule', label: 'Reason', options: (options?.rules ?? []).map((r) => ({ value: r.key, label: r.label })) },
            ...(isCoordinator
              ? [{ key: 'advisor', label: 'Advisor', options: (options?.advisors ?? []).map((a) => ({ value: a._id, label: a.fullName })) }]
              : []),
          ]}
          values={filters}
          onChange={setFilter}
          onClear={() => setFilters((f) => ({ ...NO_FILTERS, search: f.search, status: '' }))}
          count={cases.length}
          noun="student"
          loading={loading}
        />
      </div>
      <div className="card">
        <Table
          columns={caseColumns(isCoordinator)}
          rows={cases}
          loading={loading}
          emptyMessage={hasFilters ? 'No cases match this search or these filters' : 'No students are at risk right now'}
          onRowClick={(c) => navigate(`/at-risk/${c._id}`)}
        />
      </div>
    </>
  );
}

// ---------- tab 2 (Coordinator): caseload per Advisor ----------
function CaseloadTab() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    getRiskCaseload()
      .then(setData)
      .catch((err) => setError(getErrorMessage(err)));
  }, []);
  const outcomes = Object.entries(data?.closedOutcomes ?? {});
  return (
    <>
      {error && <div className="alert alert-error">{error}</div>}
      <div className="card">
        <div className="card-header">
          <h2>Open cases per Advisor</h2>
        </div>
        <Table
          columns={[
            { key: 'advisor', header: 'Advisor', render: (r) => r.advisor?.fullName ?? 'No advisor assigned' },
            { key: 'open', header: 'Open cases' },
            { key: 'high', header: 'High risk' },
            { key: 'notContacted', header: 'Not contacted yet' },
            { key: 'meetingRequests', header: 'Meeting requests' },
            { key: 'overdueFollowUps', header: 'Follow-ups due' },
          ]}
          rows={(data?.items ?? []).map((r) => ({ ...r, _id: r.advisor?._id ?? 'none' }))}
          loading={!data && !error}
          emptyMessage="No open cases"
        />
      </div>
      <div className="card">
        <h2>Closed cases by outcome</h2>
        {outcomes.length === 0 ? (
          <p className="muted">No cases closed yet.</p>
        ) : (
          <dl className="details">
            {outcomes.map(([outcome, n]) => (
              <div key={outcome}>
                <dt>{outcome}</dt>
                <dd>{n}</dd>
              </div>
            ))}
          </dl>
        )}
      </div>
    </>
  );
}

// ---------- tab 3 (Coordinator): the rules ----------
function RulesTab() {
  const [settings, setSettings] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  useEffect(() => {
    getRiskSettings()
      .then(setSettings)
      .catch((err) => setError(getErrorMessage(err)));
  }, []);

  const setRule = (key, change) =>
    setSettings((s) => ({ ...s, rules: s.rules.map((r) => (r.key === key ? { ...r, ...change } : r)) }));
  const setThreshold = (key, value) => setSettings((s) => ({ ...s, thresholds: { ...s.thresholds, [key]: value } }));

  const save = async () => {
    setSaving(true);
    setError('');
    setSuccess('');
    try {
      const result = await saveRiskSettings({
        rules: settings.rules.map((r) => ({ key: r.key, enabled: r.enabled, points: Number(r.points) })),
        thresholds: { medium: Number(settings.thresholds.medium), high: Number(settings.thresholds.high) },
      });
      setSettings(result.settings);
      setSuccess(
        `Saved. Every advising student was scored again: ${result.summary.atRisk} at risk, ${result.summary.opened} new case(s).`
      );
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  if (!settings) return error ? <div className="alert alert-error">{error}</div> : <span className="spinner" aria-label="Loading" />;

  return (
    <div className="card">
      <div className="card-header">
        <h2>Rules and thresholds</h2>
        <Button loading={saving} onClick={save}>
          Save and re-check
        </Button>
      </div>
      {error && <div className="alert alert-error">{error}</div>}
      {success && <div className="alert alert-success">{success}</div>}
      <p className="muted" style={{ marginTop: 0 }}>
        Each rule that applies to a student adds its points. A total of at least <strong>{settings.thresholds.medium}</strong> opens a
        Medium-risk case; at least <strong>{settings.thresholds.high}</strong> makes it High.
      </p>
      <div style={{ overflowX: 'auto' }}>
        <table className="table">
          <thead>
            <tr>
              <th>On</th>
              <th>Rule</th>
              <th>Points</th>
            </tr>
          </thead>
          <tbody>
            {settings.rules.map((r) => (
              <tr key={r.key}>
                <td>
                  <input
                    type="checkbox"
                    checked={r.enabled}
                    aria-label={`Use the rule: ${r.label}`}
                    onChange={(e) => setRule(r.key, { enabled: e.target.checked })}
                  />
                </td>
                <td>
                  {r.label}
                  {Number(r.points) !== r.defaultPoints && <span className="muted"> (default {r.defaultPoints})</span>}
                </td>
                <td>
                  <input
                    className="input"
                    style={{ width: '5rem' }}
                    type="number"
                    min="0"
                    max="10"
                    value={r.points}
                    disabled={!r.enabled}
                    aria-label={`Points for: ${r.label}`}
                    onChange={(e) => setRule(r.key, { points: e.target.value })}
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="grid-2" style={{ marginTop: '1rem', maxWidth: '28rem' }}>
        <label className="field">
          <span>Medium risk from (points)</span>
          <input className="input" type="number" min="1" max="50" value={settings.thresholds.medium} onChange={(e) => setThreshold('medium', e.target.value)} />
        </label>
        <label className="field">
          <span>High risk from (points)</span>
          <input className="input" type="number" min="1" max="50" value={settings.thresholds.high} onChange={(e) => setThreshold('high', e.target.value)} />
        </label>
      </div>
    </div>
  );
}

export default function AtRiskStudentsPage() {
  const { user } = useAuth();
  const isCoordinator = user?.role === 'coordinator';
  const [tab, setTab] = useState('cases');
  const [checking, setChecking] = useState(false);
  const [message, setMessage] = useState('');
  const [reloadKey, setReloadKey] = useState(0);

  const recheck = async () => {
    setChecking(true);
    setMessage('');
    try {
      const { summary } = await recalculateRisk();
      setMessage(`Checked ${summary.evaluated} advising students: ${summary.atRisk} at risk, ${summary.opened} new case(s).`);
      setReloadKey((k) => k + 1);
    } catch (err) {
      setMessage(getErrorMessage(err));
    } finally {
      setChecking(false);
    }
  };

  const tabs = [
    ['cases', isCoordinator ? 'All cases' : 'My students'],
    ...(isCoordinator ? [['caseload', 'Advisor caseload'], ['rules', 'Rules']] : []),
  ];

  return (
    <>
      <BackLink to="/home">Back to home</BackLink>
      <div className="page-header">
        <div>
          <h1>At-risk students</h1>
          <p className="subtitle">
            {isCoordinator
              ? 'Advising students the early-warning rules flagged, and what their Advisors did about it.'
              : 'Your advising students who were flagged as at risk. Open one to see why and to contact them.'}
          </p>
        </div>
        {isCoordinator && (
          <div className="actions">
            <Button variant="secondary" loading={checking} onClick={recheck}>
              Re-check now
            </Button>
          </div>
        )}
      </div>
      {message && <div className="alert alert-info">{message}</div>}

      {tabs.length > 1 && (
        <div className="tabs" role="tablist">
          {tabs.map(([key, label]) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={tab === key}
              className={`tab${tab === key ? ' active' : ''}`}
              onClick={() => setTab(key)}
            >
              {label}
            </button>
          ))}
        </div>
      )}

      {tab === 'cases' && <CasesTab key={reloadKey} isCoordinator={isCoordinator} />}
      {tab === 'caseload' && <CaseloadTab key={reloadKey} />}
      {tab === 'rules' && <RulesTab />}
    </>
  );
}
