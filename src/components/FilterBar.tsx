import { useState } from 'react';
import type { RelayFilters } from '../lib/types';
import { useNarrow } from '../lib/useNarrow';

interface FilterBarProps {
  filters: RelayFilters;
  onFilterChange: (filters: RelayFilters) => void;
}

// Common filter options
const HEALTH_OPTIONS = ['online', 'degraded', 'offline'] as const;
const MODERATION_OPTIONS = ['unmoderated', 'light', 'active', 'strict'] as const;
const CONTENT_POLICY_OPTIONS = ['anything', 'sfw', 'nsfw-allowed', 'nsfw-only'] as const;
// NIP-11 only says whether payment is required, so the API can answer only these.
const PAYMENT_OPTIONS = ['free', 'paid'] as const;

// Popular NIPs
const POPULAR_NIPS = [
  { nip: 50, label: 'Search' },
  { nip: 42, label: 'Auth' },
  { nip: 77, label: 'Negentropy' },
  { nip: 59, label: 'Gift Wrap' },
  { nip: 57, label: 'Zaps' },
];

export function FilterBar({ filters, onFilterChange }: FilterBarProps) {
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [searchText, setSearchText] = useState('');
  // R32: on a phone the feature chips and advanced filters fold behind a
  // Filters button so the first relay card is on the first screen. Search
  // and health stay visible.
  const narrow = useNarrow();
  const [showFolded, setShowFolded] = useState(false);
  const foldedActive = (filters.nips ? filters.nips.split(',').filter(Boolean).length : 0)
    + (filters.payment ? 1 : 0) + (filters.moderation ? 1 : 0) + (filters.content_policy ? 1 : 0);
  const folded = narrow && !showFolded;

  const updateFilter = (key: keyof RelayFilters, value: string | undefined) => {
    const newFilters = { ...filters };
    if (value === undefined || value === '') {
      delete newFilters[key];
    } else {
      (newFilters as Record<string, unknown>)[key] = value;
    }
    onFilterChange(newFilters);
  };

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
          onChange={(e) => {
            setSearchText(e.target.value);
            updateFilter('search', e.target.value || undefined);
          }}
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
              {POPULAR_NIPS.map(({ nip, label }) => (
                <button
                  key={nip}
                  className={`chip ${isNipActive(nip) ? 'active' : ''}`}
                  onClick={() => toggleNip(nip)}
                >
                  NIP-{nip} ({label})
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
                  Moderation:
                  <select
                    value={filters.moderation || ''}
                    onChange={(e) => updateFilter('moderation', e.target.value || undefined)}
                  >
                    <option value="">Any</option>
                    {MODERATION_OPTIONS.map(option => (
                      <option key={option} value={option}>{option}</option>
                    ))}
                  </select>
                </label>

                <label>
                  Content Policy:
                  <select
                    value={filters.content_policy || ''}
                    onChange={(e) => updateFilter('content_policy', e.target.value || undefined)}
                  >
                    <option value="">Any</option>
                    {CONTENT_POLICY_OPTIONS.map(option => (
                      <option key={option} value={option}>{option}</option>
                    ))}
                  </select>
                </label>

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
