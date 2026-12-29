/**
 * Spec discovery-core R15 (walk 2026-12-29): there was no way past the first
 * 100 relays. "Show more" asks for the next page in the same filters and
 * order, adds it below, and goes away once everything is on screen.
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
const page = (from: number, n: number, total: number) => () => Promise.resolve(new Response(
  JSON.stringify({ relays: Array.from({ length: n }, (_, i) => relay(from + i)), total }), { status: 200 }));

function stubFetch(...answers: Array<() => Promise<Response>>) {
  const fn = vi.fn();
  answers.forEach(a => fn.mockImplementationOnce(a));
  vi.stubGlobal('fetch', fn);
  return fn;
}
const query = (fn: ReturnType<typeof stubFetch>, call: number) =>
  new URL(String(fn.mock.calls[call][0]), 'https://x').searchParams;
const cards = () => document.querySelectorAll('.relay-card').length;

afterEach(() => vi.unstubAllGlobals());

describe('Show more', () => {
  it('fetches the next page with the same filters and order and adds it below', async () => {
    const fn = stubFetch(page(0, 3, 5), page(3, 2, 5));
    render(<RelayList filters={{ health: 'online' }} />);
    expect(await screen.findByText('Showing 3 of 5 relays')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Show more' }));
    await waitFor(() => expect(cards()).toBe(5));
    const q = query(fn, 1);
    expect(q.get('offset')).toBe('3');
    expect(q.get('health')).toBe('online');
    expect(q.get('sort')).toBe('latency');
    expect(screen.getByText('5 relays')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Show more' })).toBeNull();
  });

  it('is not offered when everything is already on screen', async () => {
    stubFetch(page(0, 2, 2));
    render(<RelayList filters={{}} />);
    await screen.findByText('2 relays');
    expect(screen.queryByRole('button', { name: 'Show more' })).toBeNull();
  });

  it('keeps what is shown and offers Try again in plain words if the next page fails', async () => {
    stubFetch(page(0, 3, 5), () => Promise.reject(new TypeError('Failed to fetch')), page(3, 2, 5));
    render(<RelayList filters={{}} />);
    await screen.findByText('Showing 3 of 5 relays');
    await userEvent.click(screen.getByRole('button', { name: 'Show more' }));
    expect(await screen.findByText(/couldn.t reach the relay directory/i)).toBeInTheDocument();
    expect(cards()).toBe(3);
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(cards()).toBe(5));
  });
});

describe('Show more and a reload racing', () => {
  it('drops a page that was loading when the sort changed', async () => {
    let releaseOld: (r: Response) => void = () => {};
    const oldPage = new Promise<Response>(res => { releaseOld = res; });
    const nameList = () => Promise.resolve(new Response(JSON.stringify({
      relays: [relay(70), relay(71)], total: 5 }), { status: 200 }));
    stubFetch(page(0, 3, 5), () => oldPage, nameList);
    render(<RelayList filters={{}} />);
    await screen.findByText('Showing 3 of 5 relays');
    await userEvent.click(screen.getByRole('button', { name: 'Show more' }));
    await userEvent.click(screen.getByRole('button', { name: /^Name/ }));
    await screen.findByText('Showing 2 of 5 relays');
    releaseOld(new Response(JSON.stringify({ relays: [relay(3), relay(4)], total: 5 }), { status: 200 }));
    await new Promise(r => setTimeout(r, 50));
    const urls = [...document.querySelectorAll('.relay-card .relay-url')].map(e => e.textContent);
    expect(urls).toEqual(['wss://r70.example', 'wss://r71.example']);
    expect(screen.getByRole('button', { name: 'Show more' })).not.toBeDisabled();
  });
});
