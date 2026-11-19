// FilterBar.jsx — one search box and ONE filter picker for every list page
// Owner: Member 1 — Scrum & Integration (shared)
//
// Instead of showing every filter at once, the user picks WHAT to filter by, then the value.
// Each filter in use becomes a chip ("Status: Pending ×"), with "Clear all" and the result count.
//
//   <FilterBar
//     search={{ value: filters.search, onChange: (v) => set('search', v), placeholder: 'Student ID or name' }}
//     filters={[
//       { key: 'status', label: 'Status', options: [{ value: 'Pending', label: 'Pending' }] },
//       { key: 'from', label: 'Submitted from', type: 'date' },
//     ]}
//     values={filters}                       // { status: 'Pending', from: '', ... }
//     onChange={(key, value) => set(key, value)}
//     onClear={() => ...}                    // clears the filters (not the search)
//     count={rows.length} noun="request" loading={loading}
//     countSuffix="6,000 EGP"                // optional text after the count
//     nounPlural="entries"                    // when the plural is not just noun + 's'
//   />
//
// A filter with no options yet (e.g. the advisor list is still loading) is left out of the picker.

import { useId, useState } from 'react';
import Icon from './Icons';

const formatDay = (value) =>
  new Date(`${value}T00:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

// The text shown on a chip for the chosen value
function valueLabel(field, value) {
  if (field.type === 'date') return formatDay(value);
  const option = field.options?.find((o) => String(o.value) === String(value));
  return option ? option.label ?? option.value : value;
}

export default function FilterBar({ search, filters = [], values, onChange, onClear, count, noun = 'result', nounPlural, countSuffix, loading = false }) {
  const id = useId();
  const [picked, setPicked] = useState(''); // the filter being chosen (its key)

  const usable = filters.filter((f) => f.type === 'date' || f.options?.length);
  const active = filters.filter((f) => values[f.key] !== undefined && values[f.key] !== '');
  const available = usable.filter((f) => !active.includes(f));
  const field = filters.find((f) => f.key === picked);

  const apply = (value) => {
    if (value === '') return;
    onChange(field.key, value);
    setPicked('');
  };

  return (
    <div className="filter-bar-wrap">
      <div className="filter-bar">
        {search && (
          <div className="field filter-search">
            <label htmlFor={`${id}-search`}>Search</label>
            <div className="search-input">
              <Icon name="search" />
              <input
                id={`${id}-search`}
                className="input"
                type="search"
                value={search.value}
                maxLength={search.maxLength ?? 100}
                placeholder={search.placeholder}
                onChange={(e) => search.onChange(e.target.value)}
              />
            </div>
          </div>
        )}

        {usable.length > 0 && (
          <div className="field filter-type">
            <label htmlFor={`${id}-type`}>Filter by</label>
            <select
              id={`${id}-type`}
              className="input"
              value={picked}
              disabled={available.length === 0}
              onChange={(e) => setPicked(e.target.value)}
            >
              <option value="">{available.length ? 'Choose a filter' : 'All filters in use'}</option>
              {available.map((f) => (
                <option key={f.key} value={f.key}>
                  {f.label}
                </option>
              ))}
            </select>
          </div>
        )}

        {field && (
          <div className="field filter-value">
            <label htmlFor={`${id}-value`}>{field.label}</label>
            {field.type === 'date' ? (
              <input
                id={`${id}-value`}
                className="input"
                type="date"
                autoFocus
                min={field.min}
                max={field.max}
                onChange={(e) => apply(e.target.value)}
              />
            ) : (
              <select id={`${id}-value`} className="input" value="" autoFocus onChange={(e) => apply(e.target.value)}>
                <option value="">Choose…</option>
                {field.options.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label ?? o.value}
                  </option>
                ))}
              </select>
            )}
          </div>
        )}
      </div>

      <div className="filter-summary" aria-live="polite">
        {active.length > 0 && (
          <ul className="filter-chips" aria-label="Filters in use">
            {active.map((f) => (
              <li key={f.key} className="chip">
                <span>
                  {f.label}: <strong>{valueLabel(f, values[f.key])}</strong>
                </span>
                <button type="button" aria-label={`Remove the ${f.label} filter`} onClick={() => onChange(f.key, '')}>
                  ×
                </button>
              </li>
            ))}
            <li>
              <button type="button" className="link-button" onClick={onClear}>
                Clear all
              </button>
            </li>
          </ul>
        )}
        {count !== undefined && (
          <span className="filter-count-text">
            {loading ? 'Loading…' : `${count} ${count === 1 ? noun : nounPlural ?? `${noun}s`}${countSuffix ? ` · ${countSuffix}` : ''}`}
          </span>
        )}
      </div>
    </div>
  );
}
