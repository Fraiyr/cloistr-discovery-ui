import { useEffect, useRef, useState } from 'react';
import type { RelayFilters } from '../lib/types';
import { useNarrow } from '../lib/useNarrow';

interface FilterBarProps {
  filters: RelayFilters;
  onFilterChange: (filters: RelayFilters) => void;
}

// Common filter options
const HEALTH_OPTIONS = ['online', 'degraded', 'offline'] as const;
// No moderation or content-policy filter: nothing supplies that data since
// the move to Kind 30072, so those filters could only ever return nothing
// (spec discovery-core R18). Bring them back with a data source.
// NIP-11 only says whether payment is required, so the API can answer only these.
const PAYMENT_OPTIONS = ['free', 'paid'] as const;

// Ask the API only once typing pauses (spec discovery-core R17).
export const SEARCH_DEBOUNCE_MS = 300;

// R23: chips say what a person gets; the NIP number is in the tooltip only.
export const POPULAR_NIPS = [
  { nip: 50, label: 'Can search', title: 'You can search the posts it stores (NIP-50)' },
  { nip: 42, label: 'Supports sign-in', title: 'Your app can sign in to this relay; some relays only allow signed-in apps (NIP-42)' },
  { nip: 77, label: 'Fast sync', title: 'Apps can catch up quickly by syncing only what changed (NIP-77)' },
  { nip: 59, label: 'Private messages', title: 'Carries sealed private messages (NIP-59 gift wrap)' },
  { nip: 57, label: 'Zaps', title: 'Carries Lightning tips, called zaps (NIP-57)' },
];

export function FilterBar({ filters, onFilterChange }: FilterBarProps) {
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [searchText, setSearchText] = useState(filters.search ?? '');
  // The timer reads the newest filters, so a chip clicked while typing is kept.
  const filtersRef = useRef(filters);
  filtersRef.current = filters;
  // R32: on a phone the feature chips and advanced filters fold behind a
  // Filters button so the first relay card is on the first screen. Search
  // and health stay visible.
  const narrow = useNarrow();
  const [showFolded, setShowFolded] = useState(false);
  const foldedActive = (filters.nips ? filters.nips.split(',').filter(Boolean).length : 0)
    + (filters.payment ? 1 : 0);
  const folded = narrow && !showFolded;

  const updateFilter = (key: keyof RelayFilters, value: string | undefined) => {
    const newFilters = { ...filtersRef.current };
    if (value === undefined || value === '') {
      delete newFilters[key];
    } else {
      (newFilters as Record<string, unknown>)[key] = value;
    }
    onFilterChange(newFilters);
  };

  useEffect(() => {
    if (searchText === (filtersRef.current.search ?? '')) return;
    const timer = setTimeout(() => updateFilter('search', searchText || undefined), SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchText]);

  const toggleNip = (nip: number) => {
    const current = filters.nips?.split(',').filter(Boolean) || [];
    const nipStr = String(nip);
    const index = current.indexOf(nipStr);

    if (index >= 0) {
      current.splice(index, 1);
    } else {
      current.push(nipStr);
    }

    updateFilter('nips', current.join(',') || undefined);
  };

  const isNipActive = (nip: number) => {
    const nips = filters.nips?.split(',') || [];
    return nips.includes(String(nip));
  };

  const clearFilters = () => {
    onFilterChange({});
    setSearchText('');
  };

  const hasActiveFilters = () => {
    return Object.keys(filters).length > 0;
  };

  return (
    <div className="filter-bar">
      {/* Search box */}
      <div className="search-box">
        <input
          type="text"
          placeholder="Search relays..."
          value={searchText}
          onChange={(e) => setSearchText(e.target.value)}
        />
        {hasActiveFilters() && (
          <button className="clear-btn" onClick={clearFilters}>
            Clear all
          </button>
        )}
      </div>

      {/* Health filter chips */}
      <div className="filter-section">
        <span className="filter-label">Health:</span>
        <div className="filter-chips">
          {HEALTH_OPTIONS.map(option => (
            <button
              key={option}
              className={`chip ${filters.health === option ? 'active' : ''}`}
              onClick={() => updateFilter('health', filters.health === option ? undefined : option)}
            >
              <span className={`health-indicator health-${option}`} />
              {option}
            </button>
          ))}
        </div>
      </div>

      {narrow && (
        <button
          type="button"
          className="filters-fold-toggle"
          aria-expanded={showFolded}
          onClick={() => setShowFolded(v => !v)}
        >
          {showFolded ? 'Hide filters' : 'Filters'}{foldedActive > 0 ? ` (${foldedActive})` : ''}
        </button>
      )}

      {!folded && (
        <>
          {/* NIP chips */}
          <div className="filter-section">
            <span className="filter-label">Features:</span>
            <div className="filter-chips">
              {POPULAR_NIPS.map(({ nip, label, title }) => (
                <button
                  key={nip}
                  className={`chip ${isNipActive(nip) ? 'active' : ''}`}
                  onClick={() => toggleNip(nip)}
                  title={title}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {/* Advanced filters toggle */}
          <button
            className="advanced-toggle"
            onClick={() => setShowAdvanced(!showAdvanced)}
          >
            {showAdvanced ? 'Hide' : 'Show'} advanced filters
          </button>

          {/* Advanced filters */}
          {showAdvanced && (
            <div className="advanced-filters">
              <div className="filter-row">
                <label>
                  Payment:
                  <select
                    value={filters.payment || ''}
                    onChange={(e) => updateFilter('payment', e.target.value || undefined)}
                  >
                    <option value="">Any</option>
                    {PAYMENT_OPTIONS.map(option => (
                      <option key={option} value={option}>{option}</option>
                    ))}
                  </select>
                </label>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
