import { useEffect, useRef, useState } from 'react';

import { ENVIRONMENTS, SEVERITIES, SEVERITY_LABELS, STATUSES, STATUS_LABELS } from '../constants.js';

export const SEARCH_DEBOUNCE_MS = 300;

const SELECTS = [
  { name: 'status', label: 'Status', options: STATUSES, text: (v) => STATUS_LABELS[v] },
  { name: 'severity', label: 'Severity', options: SEVERITIES, text: (v) => `${SEVERITY_LABELS[v]} · ${v}` },
  { name: 'environment', label: 'Environment', options: ENVIRONMENTS, text: (v) => v },
];

/**
 * Controlled by `values` ({ status, severity, environment, q }, '' meaning "any").
 * Selects call onChange(name, value) immediately; the search box calls onChange('q', text) once
 * typing has paused for SEARCH_DEBOUNCE_MS. If `values.q` changes from outside (back/forward,
 * Clear filters) the box follows it.
 */
export default function Filters({ values, onChange }) {
  const [search, setSearch] = useState(values.q);
  const [syncedQ, setSyncedQ] = useState(values.q);

  // Adopt an outside change to q during render (React's "adjusting state when a prop changes").
  if (values.q !== syncedQ) {
    setSyncedQ(values.q);
    setSearch(values.q);
  }

  const onChangeRef = useRef(onChange);
  useEffect(() => {
    onChangeRef.current = onChange;
  });

  useEffect(() => {
    const next = search.trim();
    if (next === values.q) return undefined;
    const timer = setTimeout(() => onChangeRef.current('q', next), SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [search, values.q]);

  return (
    <div className="filters" role="search">
      <label className="field field--search">
        <span className="field__label">Search</span>
        <input
          type="search"
          className="input"
          placeholder="Search titles…"
          value={search}
          maxLength={100}
          onChange={(e) => setSearch(e.target.value)}
        />
      </label>

      {SELECTS.map(({ name, label, options, text }) => (
        <label key={name} className="field">
          <span className="field__label">{label}</span>
          <select
            className="input"
            value={values[name]}
            onChange={(e) => onChange(name, e.target.value)}
          >
            <option value="">All</option>
            {options.map((option) => (
              <option key={option} value={option}>
                {text(option)}
              </option>
            ))}
          </select>
        </label>
      ))}
    </div>
  );
}
