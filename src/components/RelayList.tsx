import { useState, useEffect, useRef } from 'react';
import type { Relay, RelayFilters } from '../lib/types';
import { api, plainError } from '../lib/api';
import type { RelaySort } from '../lib/api';
import { RelayCard } from './RelayCard';
import { ForPerson } from '../lib/forPerson';
import { RelayDetail } from './RelayDetail';

interface RelayListProps {
  filters: RelayFilters;
  selectedRelays?: Relay[];
  onSelectRelay?: (relay: Relay, selected: boolean) => void;
  maxSelection?: number;
}

type SortField = RelaySort['by'];
type SortOrder = 'asc' | 'desc';

/** "Showing 100 of 2,430 relays" when there are more than on screen (R14). */
export function countText(shown: number, total: number): string {
  const n = (x: number) => x.toLocaleString('en-US');
  if (total > shown) return `Showing ${n(shown)} of ${n(total)} relays`;
  return `${n(shown)} ${shown === 1 ? 'relay' : 'relays'}`;
}

export function RelayList({ filters, selectedRelays, onSelectRelay, maxSelection }: RelayListProps) {
  const [relays, setRelays] = useState<Relay[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [sortField, setSortField] = useState<SortField>('latency');
  const [sortOrder, setSortOrder] = useState<SortOrder>('asc');
  const [loadingMore, setLoadingMore] = useState(false);
  const [moreError, setMoreError] = useState<string | null>(null);
  // Bumped whenever the list is reloaded (filters, sort, Try again), so a
  // Show more page that was in flight for the old list is dropped.
  const generation = useRef(0);
  // Bumped by Try again to ask once more with the same filters.
  const [attempt, setAttempt] = useState(0);
  const [detail, setDetail] = useState<Relay | null>(null);

  // Fetch relays when filters change
  useEffect(() => {
    let cancelled = false;

    async function fetchRelays() {
      generation.current += 1;
      setLoading(true);
      setError(null);
      setMoreError(null);
      setLoadingMore(false);

      try {
        const response = await api.getRelays(filters, { by: sortField, order: sortOrder });
        if (!cancelled) {
          const list = response.relays || [];
          setRelays(list);
          setTotal(Math.max(response.total ?? list.length, list.length));
        }
      } catch (err) {
        if (!cancelled) {
          setError(plainError(err));
          setRelays([]);
          setTotal(0);
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    fetchRelays();

    return () => {
      cancelled = true;
    };
  }, [filters, attempt, sortField, sortOrder]);

  // Show more (R15): the next page in the same filters and order, added below.
  const showMore = async () => {
    const gen = generation.current;
    setLoadingMore(true);
    setMoreError(null);
    try {
      const response = await api.getRelays(
        { ...filters, offset: relays.length }, { by: sortField, order: sortOrder });
      if (gen !== generation.current) return; // the list was reloaded meanwhile
      const page = response.relays || [];
      setRelays(prev => {
        const seen = new Set(prev.map(r => r.url));
        return [...prev, ...page.filter(r => !seen.has(r.url))];
      });
      setTotal(t => Math.max(response.total ?? t, relays.length + page.length));
    } catch (err) {
      if (gen === generation.current) setMoreError(plainError(err));
    } finally {
      if (gen === generation.current) setLoadingMore(false);
    }
  };

  // Each field's first click gives the useful end first: fastest, most
  // reliable, A to Z. The server's defaults match.
  const firstOrder: Record<SortField, SortOrder> = { latency: 'asc', uptime: 'desc', name: 'asc' };

  const toggleSort = (field: SortField) => {
    if (sortField === field) {
      setSortOrder(o => o === 'asc' ? 'desc' : 'asc');
    } else {
      setSortField(field);
      setSortOrder(firstOrder[field]);
    }
  };

  const SortButton = ({ field, label }: { field: SortField; label: string }) => {
    const isActive = sortField === field;
    const arrow = isActive ? (sortOrder === 'asc' ? ' ^' : ' v') : '';

    return (
      <button
        className={`sort-btn ${isActive ? 'active' : ''}`}
        onClick={() => toggleSort(field)}
      >
        {label}{arrow}
      </button>
    );
  };

  return (
    <div className="relay-list">
      <div className="relay-list-header">
        <div className="relay-count">
          {loading ? 'Loading...' : error ? '' : countText(relays.length, total)}
        </div>
        <div className="sort-controls">
          <span className="sort-label">Sort by:</span>
          <SortButton field="latency" label="Latency" />
          <SortButton field="uptime" label="Uptime" />
          <SortButton field="name" label="Name" />
        </div>
      </div>

      {error && !loading && (
        <div className="error-message could-not-reach" role="alert">
          <p>{error}</p>
          <button className="btn" onClick={() => setAttempt(n => n + 1)}>
            Try again
          </button>
        </div>
      )}

      {loading && (
        <div className="loading">
          <div className="spinner" />
          <span>Loading relays...</span>
        </div>
      )}

      {!loading && !error && (
        <>
          {relays.length === 0 && (
            <div className="no-results">
              No relays found matching your filters.
            </div>
          )}

          <ForPerson>
            <div className="relay-grid">
              {relays.map(relay => (
                <RelayCard
                  key={relay.url}
                  relay={relay}
                  selected={selectedRelays?.some(r => r.url === relay.url)}
                  onOpenDetails={setDetail}
                  onSelect={onSelectRelay}
                  selectionDisabled={
                    maxSelection !== undefined &&
                    (selectedRelays?.length ?? 0) >= maxSelection
                  }
                />
              ))}
            </div>
          </ForPerson>

          {relays.length < total && (
            <div className="show-more">
              {moreError && <p className="error-message" role="alert">{moreError}</p>}
              <button className="btn" onClick={showMore} disabled={loadingMore}>
                {loadingMore ? 'Loading more...' : moreError ? 'Try again' : 'Show more'}
              </button>
            </div>
          )}
        </>
      )}
      {detail && <RelayDetail relay={detail} onClose={() => setDetail(null)} />}
    </div>
  );
}
