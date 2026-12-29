/**
 * Spec discovery-core R18 (walk 2026-12-29): the moderation and content-policy
 * filters returned 0 relays for every value, because nothing supplies that data
 * since the move to Kind 30072, and Compare showed "unknown" for both on every
 * relay. A control that can only return nothing is removed, as the topic chips
 * were.
 */
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { FilterBar } from '../components/FilterBar';
import { CompareView } from '../components/CompareView';

vi.mock('../lib/nostr', () => ({
  useAuth: () => ({ state: { pubkey: null }, hasRelay: () => false, addRelay: vi.fn(), removeRelay: vi.fn() }),
}));

const relay = (url: string) => ({
  url, name: url, description: '', pubkey: '', software: 'strfry', version: '1', supported_nips: [1],
  health: 'online' as const, latency_ms: 40, last_checked: new Date().toISOString(),
  payment_required: false, auth_required: false,
});

describe('no filter that can only return nothing', () => {
  it('advanced filters offer payment, not moderation or content policy', async () => {
    render(<FilterBar filters={{}} onFilterChange={() => {}} />);
    await userEvent.click(screen.getByRole('button', { name: /advanced filters/i }));
    expect(screen.getByText(/payment/i)).toBeInTheDocument();
    expect(screen.queryByText(/moderation/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/content policy/i)).not.toBeInTheDocument();
  });

  it('Compare has no moderation or content rows full of "unknown"', () => {
    render(<CompareView relays={[relay('wss://a.example'), relay('wss://b.example')]} isOpen onClose={() => {}} />);
    expect(screen.queryByText(/^moderation$/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/^content$/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/^unknown$/i)).not.toBeInTheDocument();
  });
});
