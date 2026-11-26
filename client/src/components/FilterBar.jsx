// FilterBar.jsx — one search box and ONE filter picker for every list page
// Owner: Member 1 — Scrum & Integration (shared)
//
// Instead of showing every filter at once, a filter icon (right of the search box) opens a list
// of WHAT to filter by; picking one shows the list of its values. Each filter in use becomes a
// chip ("Status: Pending ×") with "Clear all", and the icon shows how many are on. A filter in use
// stays in the list with its value, so it can be changed there. The result count sits on the right
// (on the icon's line when there is no search box).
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

import { useEffect, useId, useRef, useState } from 'react';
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
  const [open, setOpen] = useState(false); // the filter menu
  const [picked, setPicked] = useState(''); // the filter whose values are listed (its key)
  const menuRef = useRef(null);

  const usable = filters.filter((f) => f.type === 'date' || f.options?.length);
  const active = filters.filter((f) => values[f.key] !== undefined && values[f.key] !== '');
  const field = filters.find((f) => f.key === picked);

  const countText =
    count === undefined
      ? ''
      : loading
        ? 'Loading…'
        : `${count} ${count === 1 ? noun : nounPlural ?? `${noun}s`}${countSuffix ? ` · ${countSuffix}` : ''}`;

  const close = () => {
    setOpen(false);
    setPicked('');
  };

  // close the menu on a click outside it or on Escape
  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => !menuRef.current?.contains(e.target) && close();
    const onKey = (e) => e.key === 'Escape' && close();
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const apply = (value) => {
    if (value === '') return;
    onChange(field.key, value);
    close();
  };

  return (
    <div className="filter-bar-wrap">
      <div className={search ? 'filter-bar' : 'filter-bar filter-bar-no-search'}>
        {!search && countText && <span className="filter-count-text">{countText}</span>}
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
          <div className="filter-menu-wrap" ref={menuRef}>
            <button
              type="button"
              className={`filter-icon-btn${open ? ' open' : ''}`}
              aria-label={active.length ? `Filters (${active.length} on)` : 'Filter'}
              title="Filter"
              aria-haspopup="true"
              aria-expanded={open}
              onClick={() => (open ? close() : setOpen(true))}
            >
              <Icon name="filter" size={20} />
              {active.length > 0 && <span className="filter-icon-count">{active.length}</span>}
            </button>

            {open && (
              <div className="filter-pop" role="menu">
                {!field ? (
                  <>
                    <div className="filter-pop-title">Filter by</div>
                    {/* a filter already in use shows its value, so it can be changed from here too */}
                    {usable.map((f) => (
                      <button key={f.key} type="button" role="menuitem" className="filter-pop-item" onClick={() => setPicked(f.key)}>
                        <span>
                          {f.label}
                          {active.includes(f) && <small className="filter-pop-current">{valueLabel(f, values[f.key])}</small>}
                        </span>
                        <Icon name="chevron" size={16} />
                      </button>
                    ))}
                  </>
                ) : (
                  <>
                    <button type="button" className="filter-pop-back" onClick={() => setPicked('')}>
                      <Icon name="back" size={16} /> {field.label}
                    </button>
                    {field.type === 'date' ? (
                      <input
                        className="input"
                        type="date"
                        aria-label={field.label}
                        autoFocus
                        min={field.min}
                        max={field.max}
                        onChange={(e) => apply(e.target.value)}
                      />
                    ) : (
                      <div className="filter-pop-values">
                        {field.options.map((o) => (
                          <button key={o.value} type="button" role="menuitem" className="filter-pop-item" onClick={() => apply(o.value)}>
                            {o.label ?? o.value}
                          </button>
                        ))}
                      </div>
                    )}
                  </>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {(active.length > 0 || (search && countText)) && (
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
        {search && countText && <span className="filter-count-text">{countText}</span>}
      </div>
      )}
    </div>
  );
}
