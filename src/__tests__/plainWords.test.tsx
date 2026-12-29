/**
 * Spec discovery-core R23 (walk 2026-12-29, and cloistr-tooling's walk): the
 * chips read "NIP-77 (Negentropy)" and "NIP-59 (Gift Wrap)", and nothing said
 * where latency is measured from. Chips say what a person gets, with the NIP
 * number only in the tooltip; the latency location comes from /config.js.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { FilterBar } from '../components/FilterBar';
import { RelayCard } from '../components/RelayCard';
import { latencyExplained } from '../lib/probeLocation';

vi.mock('../lib/nostr', () => ({
  useAuth: () => ({ state: { pubkey: null }, hasRelay: () => false, addRelay: vi.fn(), removeRelay: vi.fn() }),
}));

afterEach(() => { delete (window as unknown as Record<string, unknown>).__CLOISTR_CONFIG__; });

describe('feature chips', () => {
  it('say what a person gets, with the NIP number only in the tooltip', () => {
    render(<FilterBar filters={{}} onFilterChange={() => {}} />);
    for (const [label, nip] of [['Can search', 50], ['Supports sign-in', 42], ['Fast sync', 77],
      ['Private messages', 59], ['Zaps', 57]] as const) {
      const chip = screen.getByRole('button', { name: label });
      expect(chip.getAttribute('title')).toContain(`NIP-${nip}`);
    }
    expect(screen.queryByText(/NIP-\d+/)).toBeNull();
  });
});

describe('where latency is measured from', () => {
  it('uses the configured location', () => {
    (window as unknown as Record<string, unknown>).__CLOISTR_CONFIG__ = { probeLocation: 'our server on the US East Coast' };
    expect(latencyExplained()).toBe('Latency is how fast a relay answered, measured from our server on the US East Coast.');
  });

  it('says only "our server" when the setting is empty', () => {
    (window as unknown as Record<string, unknown>).__CLOISTR_CONFIG__ = { probeLocation: '' };
    expect(latencyExplained()).toBe('Latency is how fast a relay answered, measured from our server.');
  });

  it('is explained on the card latency', () => {
    (window as unknown as Record<string, unknown>).__CLOISTR_CONFIG__ = { probeLocation: 'our server on the US East Coast' };
    render(<RelayCard relay={{ url: 'wss://r.example', name: 'R', description: '', pubkey: '', software: '', version: '',
      supported_nips: [1], health: 'online', latency_ms: 40, last_checked: '', payment_required: false, auth_required: false }} />);
    expect(screen.getByText('40ms').getAttribute('title')).toContain('US East Coast');
  });
});
