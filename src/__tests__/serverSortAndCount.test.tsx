/**
 * Spec discovery-core R14/R16 (walk 2026-12-29): the count read "100 relays"
 * when 2,430 matched, and the sort buttons only reordered the first 100 the
 * API happened to return. The site must ask the API to sort all matches and
 * say how many matched.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { RelayList } from '../components/RelayList';

vi.mock('../lib/nostr', () => ({
  useAuth: () => ({ state: { pubkey: null }, hasRelay: () => false, addRelay: vi.fn(), removeRelay: vi.fn() }),
}));

const relay = (i: number) => ({
  url: `wss://r${i}.example`, name: `Relay ${i}`, description: '', pubkey: '', software: '', version: '',
  supported_nips: [1], health: 'online', latency_ms: 40 + i, last_checked: new Date().toISOString(),
  payment_required: false, auth_required: false,
});

function stubFetch(count: number, total: number) {
  const fn = vi.fn(async () => new Response(
    JSON.stringify({ relays: Array.from({ length: count }, (_, i) => relay(i)), total }), { status: 200 }));
  vi.stubGlobal('fetch', fn);
  return fn;
}
const lastQuery = (fn: ReturnType<typeof stubFetch>) =>
  new URL(String((fn.mock.calls.at(-1) as unknown[])[0]), 'https://x').searchParams;

afterEach(() => vi.unstubAllGlobals());

describe('count above the list', () => {
  it('says how many matched, not how many are on screen', async () => {
    stubFetch(3, 2430);
    render(<RelayList filters={{ health: 'online' }} />);
    expect(await screen.findByText('Showing 3 of 2,430 relays')).toBeInTheDocument();
  });

  it('says just the number when everything is on screen', async () => {
    stubFetch(2, 2);
    render(<RelayList filters={{}} />);
    expect(await screen.findByText('2 relays')).toBeInTheDocument();
  });
});

describe('sorting is done by the API over all matches', () => {
  it('asks for fastest first by default, alongside the filters', async () => {
    const fn = stubFetch(2, 2);
    render(<RelayList filters={{ health: 'online' }} />);
    await screen.findByText('2 relays');
    const q = lastQuery(fn);
    expect(q.get('sort')).toBe('latency');
    expect(q.get('order')).toBe('asc');
    expect(q.get('health')).toBe('online');
  });

  it('asks for most reliable first, then flips, when Uptime is clicked', async () => {
    const fn = stubFetch(2, 2);
    render(<RelayList filters={{}} />);
    await screen.findByText('2 relays');
    await userEvent.click(screen.getByRole('button', { name: /^Uptime/ }));
    await waitFor(() => expect(lastQuery(fn).get('sort')).toBe('uptime'));
    expect(lastQuery(fn).get('order')).toBe('desc');
    await screen.findByText('2 relays');
    await userEvent.click(screen.getByRole('button', { name: /^Uptime/ }));
    await waitFor(() => expect(lastQuery(fn).get('order')).toBe('asc'));
  });

  it('asks for A to Z when Name is clicked', async () => {
    const fn = stubFetch(2, 2);
    render(<RelayList filters={{}} />);
    await screen.findByText('2 relays');
    await userEvent.click(screen.getByRole('button', { name: /^Name/ }));
    await waitFor(() => expect(lastQuery(fn).get('sort')).toBe('name'));
    expect(lastQuery(fn).get('order')).toBe('asc');
  });

  it('keeps the order the API gave, without re-sorting in the browser', async () => {
    const fn = vi.fn(async () => new Response(JSON.stringify({
      relays: [relay(9), relay(1), relay(5)], total: 3 }), { status: 200 }));
    vi.stubGlobal('fetch', fn);
    render(<RelayList filters={{}} />);
    await screen.findByText('3 relays');
    const urls = [...document.querySelectorAll('.relay-card .relay-url')].map(e => e.textContent);
    expect(urls).toEqual(['wss://r9.example', 'wss://r1.example', 'wss://r5.example']);
  });

  it('offers no Health sort, which the API cannot apply to all matches', async () => {
    stubFetch(1, 1);
    render(<RelayList filters={{}} />);
    await screen.findByText('1 relay');
    expect(screen.queryByRole('button', { name: /^Health/ })).toBeNull();
  });
});
