/**
 * Spec discovery-core R22 (walk 2026-12-29): no card said when the relay was
 * last checked, so a stale "online" looked as current as a fresh one.
 */
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { RelayCard } from '../components/RelayCard';
import { checkedAgo } from '../lib/checkedAgo';

vi.mock('../lib/nostr', () => ({
  useAuth: () => ({ state: { pubkey: null }, hasRelay: () => false, addRelay: vi.fn(), removeRelay: vi.fn() }),
}));

const relay = (last_checked: string) => ({
  url: 'wss://relay.example', name: 'Example', description: '', pubkey: '', software: '', version: '',
  supported_nips: [1], health: 'online' as const, latency_ms: 40, last_checked,
  payment_required: false, auth_required: false,
});

describe('card says when the relay was last checked', () => {
  it('shows minutes for a recent check', () => {
    render(<RelayCard relay={relay(new Date(Date.now() - 12 * 60_000).toISOString())} />);
    expect(screen.getByText('checked 12 min ago')).toBeInTheDocument();
  });

  it('shows nothing rather than a wrong age when the time is missing', () => {
    render(<RelayCard relay={relay('')} />);
    expect(screen.queryByText(/checked/)).toBeNull();
  });
});

describe('checkedAgo', () => {
  const now = Date.parse('2026-12-29T12:00:00Z');
  it.each([
    ['2026-12-29T11:59:30Z', 'checked just now'],
    ['2026-12-29T11:15:00Z', 'checked 45 min ago'],
    ['2026-12-29T08:30:00Z', 'checked 3 h ago'],
    ['2026-12-25T12:00:00Z', 'checked 4 days ago'],
    ['2026-12-29T12:05:00Z', 'checked just now'],
    ['not a date', ''],
  ])('%s -> %s', (at, want) => expect(checkedAgo(at, now)).toBe(want));
});
