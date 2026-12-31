// @vitest-environment jsdom
/**
 * The Discovery page stays open on discover.cloistr.xyz while, in a second
 * window on mail.cloistr.xyz, the person signs out or someone else signs in.
 * The two windows share a cookie jar and nothing else, and the other window
 * runs its own copy of @cloistr/ui, as in a browser (the method of
 * cloistr-ui's openTabs.test.tsx).
 *
 * The library signs the page out. The page keeps its own state, though: the
 * relay list, and what My relays shows about a Remove that failed. Those must
 * start new for the next person, and an answer for the previous person that
 * arrives late must not land on the next one's list.
 */
import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from 'vitest';
import { act, render, screen, cleanup } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { JSDOM, type CookieJar } from 'jsdom';
import type { Event, Filter } from 'nostr-tools';

vi.mock('qrcode', () => ({ default: { toCanvas: () => Promise.resolve() }, toCanvas: () => Promise.resolve() }));

// Each key has its own relay list on the relays, plus one relay both use.
vi.mock('../lib/relayQuery', () => ({
  queryNewest: async (_pool: unknown, _relays: string[], filter: Filter) => {
    const who = filter.authors?.[0]?.slice(0, 2);
    return {
      kind: 10002, created_at: 1, pubkey: filter.authors?.[0],
      tags: [['r', `wss://${who}-only.example`], ['r', 'wss://shared.example']],
    } as unknown as Event;
  },
}));
const published: Event[] = [];
vi.mock('../lib/relayPublish', async orig => ({
  ...(await orig<typeof import('../lib/relayPublish')>()),
  publishToRelays: vi.fn(async (_pool: unknown, relays: string[], event: Event) => {
    published.push(event);
    return { accepted: relays, refused: [] };
  }),
}));

import { SharedAuthProvider } from '@cloistr/ui/components';
import { beginSignIn, claimConnection } from '@cloistr/ui';
import { useNostrAuth } from '@cloistr/auth';
import { AuthContext, useAuthStore } from '../lib/nostr';
import { ForPerson } from '../lib/forPerson';
import { MyRelays } from '../components/MyRelays';

declare const jsdom: { reconfigure(o: { url: string }): void; cookieJar: CookieJar };

const SIGNER = 'https://signer.cloistr.xyz';
const X = 'cd'.repeat(32);
const Y = 'ab'.repeat(32);
const here = document;
let other: JSDOM;
let connect: () => Promise<void>;
let store: ReturnType<typeof useAuthStore>;
let signEvent: (e: object) => Promise<object>;

/** Run something in the other window, with its own copy of the library. */
async function elsewhere(run: (lib: typeof import('@cloistr/ui')) => unknown) {
  vi.resetModules();
  const lib = await import('@cloistr/ui');
  vi.stubGlobal('document', other.window.document);
  try {
    await run(lib);
  } finally {
    vi.stubGlobal('document', here);
  }
}
const signOutElsewhere = () => elsewhere(lib => lib.endSignerSession(SIGNER));
const signInElsewhere = (pubkey: string) =>
  elsewhere(lib => void lib.saveSharedSession({ method: 'nip07', pubkey }, { signIn: lib.beginSignIn() }));

const soon = <T,>(check: () => T, timeout = 1500) => vi.waitFor(check, { timeout, interval: 10 });
const look = () => act(() => void window.dispatchEvent(new window.Event('focus')));

/** Sign in here, as a person does with the Header's button. */
async function signInHere(pubkey: string) {
  (window as unknown as { nostr: { getPublicKey: () => Promise<string> } }).nostr.getPublicKey = async () => pubkey;
  const attempt = beginSignIn();
  claimConnection(attempt, { method: 'nip07' });
  await act(() => connect());
  attempt.done();
}

function Page() {
  const auth = useNostrAuth();
  connect = () => auth.connectNip07();
  store = useAuthStore();
  const { state } = store;
  return (
    <AuthContext.Provider value={store}>
      <p data-testid="page">
        {state.pubkey ? `${state.pubkey.slice(0, 2)}: ${state.relayList.map(r => r.url).join(',')}` : 'signed out'}
      </p>
      <ForPerson><MyRelays /></ForPerson>
    </AuthContext.Provider>
  );
}
const shows = () => screen.getByTestId('page').textContent;
const LIST_Y = 'ab: wss://ab-only.example,wss://shared.example';
const LIST_X = 'cd: wss://cd-only.example,wss://shared.example';

beforeAll(() => jsdom.reconfigure({ url: 'https://discover.cloistr.xyz/' }));
beforeEach(async () => {
  other = new JSDOM('', { url: 'https://mail.cloistr.xyz/', cookieJar: jsdom.cookieJar });
  here.cookie.split(';').forEach(c => {
    const n = c.split('=')[0].trim();
    if (n) here.cookie = `${n}=; domain=.cloistr.xyz; path=/; max-age=0`;
  });
  localStorage.clear();
  sessionStorage.clear();
  published.length = 0;
  const w = window as unknown as Record<string, unknown>;
  w.__CLOISTR_CONFIG__ = { ...(w.__CLOISTR_CONFIG__ as object), signerUrl: SIGNER, baseDomain: 'cloistr.xyz', environment: 'production' };
  signEvent = async (e: object) => ({ ...e, id: 'i', sig: 's' });
  w.nostr = { getPublicKey: async () => Y, signEvent: (e: object) => signEvent(e) };
  delete w.cookieStore;
  vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    const u = String(url);
    if (u.endsWith('/api/v1/session')) return new Response(JSON.stringify({ authenticated: false }));
    return new Response('{}');
  }));

  render(<SharedAuthProvider autoConnect={false} signerUrl={SIGNER}><Page /></SharedAuthProvider>);
  await signInHere(Y);
  await soon(() => expect(shows()).toBe(LIST_Y));
  await new Promise(r => setTimeout(r, 5));
});
afterEach(() => {
  cleanup();
  other.window.close();
  vi.unstubAllGlobals();
});

describe('Discovery open in another tab', () => {
  it('control: looking at the page changes nothing', async () => {
    await look();
    await new Promise(r => setTimeout(r, 100));
    expect(shows()).toBe(LIST_Y);
  });

  it('the person signs out on another Cloistr app: the page signs out and their relays go', async () => {
    await signOutElsewhere();
    await look();
    await soon(() => expect(shows()).toBe('signed out'));
    expect(here.body.textContent).not.toContain('ab-only');
  });

  it("someone else signs in on another Cloistr app: the page signs out, the first person's relays are not shown", async () => {
    await signInElsewhere(X);
    await look();
    await soon(() => expect(shows()).toBe('signed out'));
    expect(here.body.textContent).not.toContain('ab-only');
  });
});

describe('the next person to sign in on the open page', () => {
  async function nextPersonSignsIn() {
    await signOutElsewhere();
    await look();
    await soon(() => expect(shows()).toBe('signed out'));
    signEvent = async (e: object) => ({ ...e, id: 'i', sig: 's' });
    await signInHere(X);
    await soon(() => expect(shows()).toBe(LIST_X));
  }

  it("does not get the first person's list back when the first person's Remove fails late", async () => {
    let refuse!: (e: Error) => void;
    signEvent = () => new Promise((_, reject) => { refuse = reject; });
    let removal!: Promise<void>;
    act(() => { removal = store.removeRelay('wss://ab-only.example'); });
    await soon(() => expect(refuse).toBeTypeOf('function'));

    await nextPersonSignsIn();
    await act(async () => {
      refuse(new Error('user rejected'));
      await removal.catch(() => {});
    });

    expect(shows()).toBe(LIST_X);
    expect(published).toHaveLength(0);
  });

  it("is not shown the first person's failed Remove, with its Retry", async () => {
    signEvent = async () => { throw new Error('user rejected'); };
    await userEvent.click(screen.getByRole('button', { name: 'Remove wss://shared.example' }));
    await soon(() => expect(screen.queryByRole('button', { name: 'Remove wss://shared.example' })).toBeNull());

    await nextPersonSignsIn();
    expect(screen.getByRole('button', { name: 'Remove wss://shared.example' })).toBeInTheDocument();
  });
});
