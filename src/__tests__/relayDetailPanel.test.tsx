/**
 * Spec discovery-core R25/R26 (walk 2026-12-29): the site never showed a
 * relay's uptime history or who runs it. Clicking a card opens a panel with
 * uptime over 24 h / 7 d / 30 d and the operator's other relays.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { RelayList } from '../components/RelayList';

vi.mock('../lib/nostr', () => ({
  useAuth: () => ({ state: { pubkey: null }, hasRelay: () => false, addRelay: vi.fn(), removeRelay: vi.fn() }),
}));

const OP = 'e'.repeat(64);
const relay = (name: string, pubkey = '') => ({
  url: `wss://${name}.example`, name, description: '', pubkey, software: 'strfry', version: '1.0', supported_nips: [1],
  health: 'online', latency_ms: 40, last_checked: '', payment_required: false, auth_required: false,
});
const json = (body: unknown, status = 200) => Promise.resolve(new Response(JSON.stringify(body), { status }));

function stubApi(opts: { history?: () => Promise<Response>; operator?: () => Promise<Response>; list: unknown[] }) {
  vi.stubGlobal('fetch', vi.fn((input: RequestInfo | URL) => {
    const u = String(input);
    if (u.includes('/relay/history/')) return opts.history ? opts.history() : json({ url: '', uptime_24h: 100, uptime_7d: 99.5, uptime_30d: 98.25 });
    if (u.includes('/operators/')) return opts.operator ? opts.operator() : json({ pubkey: OP, relays: [relay('main', OP), relay('second', OP)] });
    return json({ relays: opts.list, total: opts.list.length });
  }));
}

afterEach(() => vi.unstubAllGlobals());

async function openDetails(name: string) {
  await userEvent.click(await screen.findByRole('button', { name }));
  return screen.findByRole('dialog', { name: `Details for ${name}` });
}

describe('relay detail panel', () => {
  it('opens from the card and shows uptime over 24 h, 7 d and 30 d', async () => {
    stubApi({ list: [relay('main', OP)] });
    render(<RelayList filters={{}} />);
    const dialog = await openDetails('main');
    expect(await within(dialog).findByText('100.0%')).toBeInTheDocument();
    expect(within(dialog).getByText('99.5%')).toBeInTheDocument();
    expect(within(dialog).getByText('98.3%')).toBeInTheDocument();
  });

  it('says "not enough checks yet" for a window with no history, never 0%', async () => {
    stubApi({ list: [relay('main', OP)], history: () => json({ url: '', uptime_24h: 100 }) });
    render(<RelayList filters={{}} />);
    const dialog = await openDetails('main');
    expect(await within(dialog).findAllByText('not enough checks yet')).toHaveLength(2);
    expect(within(dialog).queryByText(/^0(\.0)?%$|NaN/)).toBeNull();
  });

  it("lists the operator's other relays, not the one being viewed", async () => {
    stubApi({ list: [relay('main', OP)] });
    render(<RelayList filters={{}} />);
    const dialog = await openDetails('main');
    expect(await within(dialog).findByText('second')).toBeInTheDocument();
    expect(within(dialog).queryByText('wss://main.example', { selector: 'li .relay-url' })).toBeNull();
  });

  it('says plainly when the relay names no operator', async () => {
    stubApi({ list: [relay('anon')] });
    render(<RelayList filters={{}} />);
    const dialog = await openDetails('anon');
    expect(within(dialog).getByText("This relay doesn't say who runs it.")).toBeInTheDocument();
  });

  it('keeps the operator section when the uptime request fails, and says so in plain words', async () => {
    stubApi({ list: [relay('main', OP)], history: () => json({}, 503) });
    render(<RelayList filters={{}} />);
    const dialog = await openDetails('main');
    expect(await within(dialog).findByText(/isn.t answering right now/i)).toBeInTheDocument();
    expect(await within(dialog).findByText('second')).toBeInTheDocument();
    expect(within(dialog).queryByText(/503/)).toBeNull();
  });

  it('closes with Escape', async () => {
    stubApi({ list: [relay('main', OP)] });
    render(<RelayList filters={{}} />);
    await openDetails('main');
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('does not open from the compare checkbox', async () => {
    stubApi({ list: [relay('main', OP)] });
    render(<RelayList filters={{}} selectedRelays={[]} onSelectRelay={() => {}} maxSelection={4} />);
    await screen.findByRole('button', { name: 'main' });
    await userEvent.click(document.querySelector('.relay-checkbox') as HTMLElement);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  // Review (cloistr-pr): a relay names its own operator, so it is a claim.
  it("words the operator as the relay's own claim", async () => {
    stubApi({ list: [relay('main', OP)] });
    render(<RelayList filters={{}} />);
    const dialog = await openDetails('main');
    expect(within(dialog).getByText(/this relay says it is run by/i)).toBeInTheDocument();
    expect(await within(dialog).findByText(/other relays that say they are run by that key/i)).toBeInTheDocument();
  });

  // Review: focus was pulled back to Close on every re-render, and never
  // returned to the card on close.
  it('leaves focus where the visitor put it while open, and returns it to the opener on close', async () => {
    stubApi({ list: [relay('main', OP)] });
    render(<RelayList filters={{}} />);
    const opener = await screen.findByRole('button', { name: 'main' });
    await userEvent.click(opener);
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByRole('button', { name: 'Close details' })).toHaveFocus();
    // Sections finish loading (re-renders) after the visitor moves on.
    (dialog as HTMLElement).tabIndex = -1;
    (dialog as HTMLElement).focus();
    await within(dialog).findByText('second');
    expect(dialog).toHaveFocus();
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(opener).toHaveFocus();
  });
});
