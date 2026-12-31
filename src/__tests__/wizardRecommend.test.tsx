/**
 * Spec discovery-core R21 (walk 2026-12-29): General / Balanced / Free picked
 * the fastest of 50 arbitrary relays and offered an app's relay, a bunker
 * relay and a write-only broadcast relay. The wizard now asks the server's
 * /relays/recommend, which ranks every relay and drops the unusable ones,
 * and labels a relay that asks the app to sign in.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { RecommendationWizard } from '../components/RecommendationWizard';

vi.mock('../lib/nostr', () => ({
  useAuth: () => ({ state: { pubkey: null }, hasRelay: () => false, addRelay: vi.fn(), removeRelay: vi.fn() }),
}));

const relay = (name: string, latency_ms: number, auth_required = false) => ({
  url: `wss://${name}.example`, name, description: '', pubkey: '', software: '', version: '',
  supported_nips: [1], health: 'online', latency_ms, last_checked: '', payment_required: false, auth_required,
});

function stubFetch(body: unknown) {
  const fn = vi.fn(async () => new Response(JSON.stringify(body), { status: 200 }));
  vi.stubGlobal('fetch', fn);
  return fn;
}
const asked = (fn: ReturnType<typeof stubFetch>) => new URL(String((fn.mock.calls[0] as unknown[])[0]), 'https://x');

async function choose(...labels: string[]) {
  render(<RecommendationWizard isOpen onClose={() => {}} />);
  for (const l of labels.slice(0, -1)) {
    await userEvent.click(screen.getByText(l));
    await userEvent.click(screen.getByRole('button', { name: 'Next' }));
  }
  await userEvent.click(screen.getByText(labels[labels.length - 1]));
  await userEvent.click(screen.getByRole('button', { name: 'Get Recommendations' }));
}

afterEach(() => vi.unstubAllGlobals());

describe('Find Relays wizard', () => {
  it('asks the server for recommendations and keeps its order within the chosen speed', async () => {
    const fn = stubFetch({ total: 3, recommendations: [
      { relay: relay('steady', 300), score: 90, reasons: [] },
      { relay: relay('slow', 900), score: 80, reasons: [] },
      { relay: relay('quick', 40), score: 70, reasons: [] },
    ] });
    await choose('General Use', 'Balanced', 'Free Only');
    expect(await screen.findByText('steady')).toBeInTheDocument();
    expect(asked(fn).pathname).toBe('/api/v1/relays/recommend');
    const names = [...document.querySelectorAll('.wizard-relay strong')].map(e => e.textContent);
    expect(names).toEqual(['steady', 'quick']); // server order; 900 ms is over Balanced's 500
  });

  it('labels a relay that asks the app to sign in, and still offers it', async () => {
    stubFetch({ total: 1, recommendations: [
      { relay: relay('ours', 50, true), score: 90, reasons: [], asks_sign_in: true },
    ] });
    await choose('General Use', 'Any Speed', 'Free Only');
    expect(await screen.findByText('ours')).toBeInTheDocument();
    expect(screen.getByText('asks your app to sign in')).toBeInTheDocument();
  });

  it('asks for search support for developers', async () => {
    const fn = stubFetch({ total: 0, recommendations: [] });
    await choose('Developer', 'Any Speed', 'Free Only');
    await screen.findByText(/no relays|didn't find|no matching/i).catch(() => {});
    expect(asked(fn).searchParams.get('nips')).toBe('50');
  });

  it('asks the whole directory for paid relays, most reliable first', async () => {
    const fn = stubFetch({ total: 1, relays: [relay('paidone', 80)] });
    await choose('General Use', 'Any Speed', 'Prefer Paid');
    expect(await screen.findByText('paidone')).toBeInTheDocument();
    const u = asked(fn);
    expect(u.pathname).toBe('/api/v1/relays');
    expect(u.searchParams.get('payment')).toBe('paid');
    expect(u.searchParams.get('sort')).toBe('uptime');
  });

  // Live walk 2026-12-31: the wizard was a plain box, not announced as a
  // dialog, and signed out it said "Login to add" where the header says
  // "Sign In".
  it('is a modal dialog named by its heading, with a named close button', () => {
    stubFetch({ total: 0, recommendations: [] });
    render(<RecommendationWizard isOpen onClose={() => {}} />);
    const dlg = screen.getByRole('dialog', { name: 'Find Your Relays' });
    expect(dlg).toHaveAttribute('aria-modal', 'true');
    expect(screen.getByRole('button', { name: 'Close' })).toBeInTheDocument();
  });

  it('signed out, says "Sign in to add"', async () => {
    stubFetch({ total: 1, recommendations: [{ relay: relay('one', 50), score: 90, reasons: [] }] });
    await choose('General Use', 'Any Speed', 'Free Only');
    expect(await screen.findByText('Sign in to add')).toBeInTheDocument();
    expect(screen.queryByText('Login to add')).toBeNull();
  });
});
