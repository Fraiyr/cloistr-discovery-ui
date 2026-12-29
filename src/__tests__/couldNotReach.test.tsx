/**
 * Spec discovery-core R33/R34 (walk 2026-12-29): when the directory API was
 * unreachable or answered 503, the list said "0 relays" with "Failed to fetch"
 * or "API error: 503 Service Unavailable", so an outage looked like an empty
 * directory. It must say so in plain words and offer Try again.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { RelayList } from '../components/RelayList';

vi.mock('../lib/nostr', () => ({
  useAuth: () => ({ state: { pubkey: null }, hasRelay: () => false, addRelay: vi.fn(), removeRelay: vi.fn() }),
}));

const relay = {
  url: 'wss://relay.example', name: 'Example', description: '', pubkey: '', software: '', version: '',
  supported_nips: [1], health: 'online', latency_ms: 40, last_checked: new Date().toISOString(),
  payment_required: false, auth_required: false,
};

function stubFetch(...answers: Array<() => Promise<Response>>) {
  const fn = vi.fn();
  answers.forEach(a => fn.mockImplementationOnce(a));
  vi.stubGlobal('fetch', fn);
  return fn;
}

afterEach(() => vi.unstubAllGlobals());

describe('could not reach the directory', () => {
  it('says so in plain words when the network fails, with no relay count', async () => {
    stubFetch(() => Promise.reject(new TypeError('Failed to fetch')));
    render(<RelayList filters={{ health: 'online' }} />);
    expect(await screen.findByText(/couldn.t reach the relay directory/i)).toBeInTheDocument();
    expect(screen.queryByText(/failed to fetch/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/0 relays/)).not.toBeInTheDocument();
    expect(screen.queryByText(/no relays found/i)).not.toBeInTheDocument();
  });

  it('says so in plain words when the server answers 503, never the raw status', async () => {
    stubFetch(() => Promise.resolve(new Response('upstream unavailable', { status: 503, statusText: 'Service Unavailable' })));
    render(<RelayList filters={{ health: 'online' }} />);
    expect(await screen.findByText(/isn.t answering right now/i)).toBeInTheDocument();
    expect(screen.queryByText(/API error|503|Service Unavailable/)).not.toBeInTheDocument();
    expect(screen.queryByText(/0 relays/)).not.toBeInTheDocument();
  });

  it('Try again asks once more and shows the list when it answers', async () => {
    const fetchFn = stubFetch(
      () => Promise.reject(new TypeError('Failed to fetch')),
      () => Promise.resolve(new Response(JSON.stringify({ relays: [relay], total: 1 }), { status: 200 })),
    );
    render(<RelayList filters={{ health: 'online' }} />);
    await userEvent.click(await screen.findByRole('button', { name: /try again/i }));
    await waitFor(() => expect(screen.getByText('Example')).toBeInTheDocument());
    expect(fetchFn).toHaveBeenCalledTimes(2);
    expect(screen.queryByText(/couldn.t reach/i)).not.toBeInTheDocument();
  });

  it('keeps the empty state for a real empty answer', async () => {
    stubFetch(() => Promise.resolve(new Response(JSON.stringify({ relays: [], total: 0 }), { status: 200 })));
    render(<RelayList filters={{ search: 'zzzz' }} />);
    expect(await screen.findByText(/no relays found/i)).toBeInTheDocument();
    expect(screen.queryByText(/couldn.t reach/i)).not.toBeInTheDocument();
  });
});
