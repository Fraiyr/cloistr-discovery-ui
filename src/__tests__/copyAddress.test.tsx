/**
 * Spec discovery-core R24 (walk 2026-12-29): a card gave no way to copy the
 * relay's address for use in a Nostr app.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { RelayCard } from '../components/RelayCard';

vi.mock('../lib/nostr', () => ({
  useAuth: () => ({ state: { pubkey: null }, hasRelay: () => false, addRelay: vi.fn(), removeRelay: vi.fn() }),
}));

const relay = {
  url: 'wss://relay.example', name: 'Example', description: '', pubkey: '', software: '', version: '',
  supported_nips: [1], health: 'online' as const, latency_ms: 40, last_checked: '',
  payment_required: false, auth_required: false,
};

afterEach(() => vi.restoreAllMocks());

describe('Copy address', () => {
  it('copies the address and says Copied', async () => {
    const user = userEvent.setup();
    const write = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue();
    render(<RelayCard relay={relay} />);
    await user.click(screen.getByRole('button', { name: 'Copy address wss://relay.example' }));
    expect(write).toHaveBeenCalledWith('wss://relay.example');
    expect(await screen.findByText('Copied')).toBeInTheDocument();
  });

  it('says so in plain words when the browser refuses', async () => {
    const user = userEvent.setup();
    vi.spyOn(navigator.clipboard, 'writeText').mockRejectedValue(new Error('NotAllowedError'));
    render(<RelayCard relay={relay} />);
    await user.click(screen.getByRole('button', { name: /copy address/i }));
    expect(await screen.findByText(/couldn't copy/i)).toBeInTheDocument();
    expect(screen.queryByText(/NotAllowedError/)).toBeNull();
  });
});
