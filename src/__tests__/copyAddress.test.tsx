/**
 * Spec discovery-core R24 (walk 2026-12-29): a card gave no way to copy the
 * relay's address for use in a Nostr app.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';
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

afterEach(() => { vi.restoreAllMocks(); vi.useRealTimers(); });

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

  // Review (cloistr-pr): the aria-label hid "Copied" from screen readers.
  it('announces the copy in an always-present status region', async () => {
    const user = userEvent.setup();
    vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue();
    render(<RelayCard relay={relay} />);
    const status = screen.getByRole('status');
    expect(status).toBeEmptyDOMElement();
    await user.click(screen.getByRole('button', { name: /copy address/i }));
    expect(await screen.findByRole('status')).toHaveTextContent('Address copied');
  });

  // Review: the failure message vanished after two seconds.
  it('keeps the failure message until the next try', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    vi.spyOn(navigator.clipboard, 'writeText').mockRejectedValueOnce(new Error('NotAllowedError')).mockResolvedValue();
    render(<RelayCard relay={relay} />);
    await user.click(screen.getByRole('button', { name: /copy address/i }));
    expect(await screen.findByText(/couldn't copy/i)).toBeInTheDocument();
    await act(async () => { vi.advanceTimersByTime(5000); });
    expect(screen.getByText(/couldn't copy/i)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /copy address/i }));
    expect(await screen.findByText('Copied')).toBeInTheDocument();
    expect(screen.queryByText(/couldn't copy/i)).toBeNull();
  });

  // Review: an old timer cut a second click's "Copied" short.
  it('gives a second click its own full two seconds of "Copied"', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue();
    render(<RelayCard relay={relay} />);
    const button = screen.getByRole('button', { name: /copy address/i });
    await user.click(button);
    await act(async () => { vi.advanceTimersByTime(1500); });
    await user.click(button);
    await act(async () => { vi.advanceTimersByTime(1000); }); // 2.5 s after the first click
    expect(button).toHaveTextContent('Copied');
    await act(async () => { vi.advanceTimersByTime(1500); });
    expect(button).toHaveTextContent('Copy');
  });
});
