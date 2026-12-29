/**
 * Spec discovery-core R35 (walk 2026-12-29, 1400 px): the compare checkbox,
 * absolutely placed in the card's top-right corner, sat on the latency
 * ("18m" visible). jsdom does no layout, so the CSS half is a source check,
 * like css-tokens.test.ts; the live check measures the two boxes.
 */
import { describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { render, screen } from '@testing-library/react';
import { RelayCard } from '../components/RelayCard';

vi.mock('../lib/nostr', () => ({
  useAuth: () => ({ state: { pubkey: null }, hasRelay: () => false, addRelay: vi.fn(), removeRelay: vi.fn() }),
}));

const relay = {
  url: 'wss://relay.example', name: 'Example', description: '', pubkey: '', software: '', version: '',
  supported_nips: [1], health: 'online' as const, latency_ms: 18, last_checked: new Date().toISOString(),
  payment_required: false, auth_required: false,
};

describe('compare checkbox', () => {
  it('the card header leaves room for it', () => {
    const css = readFileSync(join(process.cwd(), 'src/App.css'), 'utf8');
    const rule = css.match(/\.relay-checkbox\s*~\s*\.relay-header\s*\{([^}]*)\}/);
    expect(rule, 'a rule that pads the header when a checkbox precedes it').not.toBeNull();
    expect(rule![1]).toMatch(/padding-right:\s*(2rem|[3-9]\dpx)/);
  });

  it('has a name a screen reader can say', () => {
    render(<RelayCard relay={relay} onSelect={() => {}} />);
    expect(screen.getByRole('checkbox', { name: 'Compare Example' })).toBeInTheDocument();
  });
});
