/**
 * Spec discovery-core R30 (walk 2026-12-29): signed in, the only way to see
 * your own relay list was per-card Add/Remove on the current page. My relays
 * shows the whole list in one place with Remove, and tells loading, empty and
 * could-not-read apart.
 */
import { describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MyRelays } from '../components/MyRelays';
import { AuthContext } from '../lib/nostr';
import type { UserRelay } from '../lib/types';

function withAuth(relayList: UserRelay[], relayListStatus?: 'loading' | 'loaded' | 'failed', removeRelay = vi.fn(async () => {})) {
  const value = {
    state: { pubkey: 'a'.repeat(64), method: 'nip07' as const, relayList, relayListStatus },
    login: vi.fn(), loginNip46: vi.fn(), logout: vi.fn(), addRelay: vi.fn(), removeRelay,
    hasRelay: (u: string) => relayList.some(r => r.url === u), isLoading: false, hasNip07: () => true,
  };
  render(<AuthContext.Provider value={value}><MyRelays /></AuthContext.Provider>);
  return removeRelay;
}

describe('My relays', () => {
  it('lists every relay in the list, with how it is used', () => {
    withAuth([
      { url: 'wss://not-on-this-page.example', read: true, write: true },
      { url: 'wss://inbox.example', read: true, write: false },
    ]);
    expect(screen.getByText('wss://not-on-this-page.example')).toBeInTheDocument();
    expect(screen.getByText('read and write')).toBeInTheDocument();
    expect(screen.getByText('read only')).toBeInTheDocument();
  });

  it('removes a relay with its Remove button', async () => {
    const remove = withAuth([{ url: 'wss://a.example', read: true, write: true }]);
    await userEvent.click(screen.getByRole('button', { name: 'Remove wss://a.example' }));
    await waitFor(() => expect(remove).toHaveBeenCalledWith('wss://a.example'));
  });

  it('says it is loading rather than empty while the list loads', () => {
    withAuth([], 'loading');
    expect(screen.getByText(/loading your relay list/i)).toBeInTheDocument();
    expect(screen.queryByText(/empty/i)).toBeNull();
  });

  it('says the list could not be read, in plain words, rather than empty', () => {
    withAuth([], 'failed');
    expect(screen.getByRole('alert')).toHaveTextContent(/couldn't read your relay list/i);
    expect(screen.queryByText(/empty/i)).toBeNull();
  });

  it('says plainly when the list is empty', () => {
    withAuth([], 'loaded');
    expect(screen.getByText(/your relay list is empty/i)).toBeInTheDocument();
  });
});
