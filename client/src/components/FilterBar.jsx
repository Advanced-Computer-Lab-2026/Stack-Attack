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
//
// multiple: true lets one filter hold several values (its value is an array, e.g. ['CSEN 501', 'MATH 501']):
// each value gets its own chip, picking another value adds it, and × on a chip removes just that one.
//   { key: 'course', label: 'Course', multiple: true, options: [...] }

import { useEffect, useId, useRef, useState } from 'react';
import Icon from './Icons';

const formatDay = (value) =>
  new Date(`${value}T00:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

// true when this filter has a value (for a multiple filter: at least one)
const isSet = (field, value) => (field.multiple ? Array.isArray(value) && value.length > 0 : value !== undefined && value !== '');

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
  const active = filters.filter((f) => isSet(f, values[f.key]));
  // one chip per value: a multiple filter gives one chip for each value it holds
  const chips = active.flatMap((f) => (f.multiple ? values[f.key].map((v) => ({ field: f, value: v })) : [{ field: f, value: values[f.key] }]));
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
    if (field.multiple) {
      const current = values[field.key] || [];
      if (!current.includes(value)) onChange(field.key, [...current, value]);
    } else {
      onChange(field.key, value);
    }
    close();
  };

  // remove one chip: a multiple filter loses just that value, any other filter is cleared
  const removeChip = (f, value) =>
    onChange(f.key, f.multiple ? values[f.key].filter((v) => v !== value) : '');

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
              aria-label={chips.length ? `Filters (${chips.length} on)` : 'Filter'}
              title="Filter"
              aria-haspopup="true"
              aria-expanded={open}
              onClick={() => (open ? close() : setOpen(true))}
            >
              <Icon name="filter" size={20} />
              {chips.length > 0 && <span className="filter-icon-count">{chips.length}</span>}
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
                          {active.includes(f) && (
                            <small className="filter-pop-current">
                              {f.multiple ? values[f.key].map((v) => valueLabel(f, v)).join(', ') : valueLabel(f, values[f.key])}
                            </small>
                          )}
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
                        {/* a multiple filter does not offer the values it already holds */}
                        {field.options.filter((o) => !(field.multiple && (values[field.key] || []).includes(o.value))).map((o) => (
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
            {chips.map(({ field: f, value }) => (
              <li key={`${f.key}-${value}`} className="chip">
                <span>
                  {f.label}: <strong>{valueLabel(f, value)}</strong>
                </span>
                <button type="button" aria-label={`Remove the ${f.label} filter ${valueLabel(f, value)}`} onClick={() => removeChip(f, value)}>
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
