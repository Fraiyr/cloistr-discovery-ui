import { useEffect, useRef, useState } from 'react';
import type { Relay, RelayHistory } from '../lib/types';
import { api, plainError } from '../lib/api';

interface Props {
  relay: Relay;
  onClose: () => void;
}

type Load<T> = { state: 'loading' } | { state: 'ok'; value: T } | { state: 'failed'; message: string };

const isPubkey = (pk: string | undefined): pk is string => !!pk && /^[0-9a-f]{64}$/i.test(pk);

/**
 * Spec R25/R26: one relay in detail. Uptime over 24 h / 7 d / 30 d from
 * /relay/history, and who runs it with their other relays from
 * /operators/{pubkey}/relays. Each section loads and fails on its own.
 */
export function RelayDetail({ relay, onClose }: Props) {
  const [history, setHistory] = useState<Load<RelayHistory>>({ state: 'loading' });
  const [others, setOthers] = useState<Load<Relay[]>>({ state: 'loading' });
  const closeRef = useRef<HTMLButtonElement>(null);
  const operator = isPubkey(relay.pubkey) ? relay.pubkey : null;

  useEffect(() => {
    let cancelled = false;
    setHistory({ state: 'loading' });
    api.getRelayHistory(relay.url).then(
      value => { if (!cancelled) setHistory({ state: 'ok', value }); },
      err => { if (!cancelled) setHistory({ state: 'failed', message: plainError(err) }); },
    );
    if (operator) {
      setOthers({ state: 'loading' });
      api.getOperatorRelays(operator).then(
        value => { if (!cancelled) setOthers({ state: 'ok', value: (value.relays || []).filter(r => r.url !== relay.url) }); },
        err => { if (!cancelled) setOthers({ state: 'failed', message: plainError(err) }); },
      );
    }
    return () => { cancelled = true; };
  }, [relay.url, operator]);

  // Focus moves in once, when the panel opens, and goes back to whatever
  // opened it when it closes. Re-renders (a new onClose each time) must not
  // pull focus back to Close, so the latest onClose is read from a ref.
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onCloseRef.current(); };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      if (opener && opener.isConnected) opener.focus();
    };
  }, []);

  const title = relay.name || relay.url;
  const windows: Array<[string, number | undefined]> = history.state === 'ok'
    ? [['Last 24 hours', history.value.uptime_24h], ['Last 7 days', history.value.uptime_7d], ['Last 30 days', history.value.uptime_30d]]
    : [];

  return (
    <div className="compare-overlay" onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="compare-modal relay-detail" role="dialog" aria-modal="true" aria-label={`Details for ${title}`}>
        <div className="compare-header">
          <h2>{title}</h2>
          <button ref={closeRef} className="compare-close" onClick={onClose} aria-label="Close details">&times;</button>
        </div>
        <div className="relay-detail-content">
          <p className="relay-url">{relay.url}</p>
          {relay.description && <p className="relay-description">{relay.description}</p>}
          <p className="relay-detail-facts">
            {relay.payment_required ? 'Paid' : 'Free'}
            {relay.auth_required ? ' · asks your app to sign in' : ''}
            {relay.software ? ` · runs ${relay.software}${relay.version ? ` ${relay.version}` : ''}` : ''}
          </p>

          <section>
            <h3>How often it was up</h3>
            {history.state === 'loading' && <p className="loading-inline">Loading uptime...</p>}
            {history.state === 'failed' && <p className="error-message" role="alert">{history.message}</p>}
            {history.state === 'ok' && (
              <dl className="relay-detail-uptime">
                {windows.map(([label, value]) => (
                  <div key={label}>
                    <dt>{label}</dt>
                    <dd>{typeof value === 'number' && Number.isFinite(value) ? `${value.toFixed(1)}%` : 'not enough checks yet'}</dd>
                  </div>
                ))}
              </dl>
            )}
          </section>

          <section>
            <h3>Who runs it</h3>
            {!operator && <p>This relay doesn't say who runs it.</p>}
            {operator && (
              <>
                <p className="relay-detail-operator">
                  This relay says it is run by the key <code>{operator.slice(0, 12)}…{operator.slice(-6)}</code>.
                </p>
                {others.state === 'loading' && <p className="loading-inline">Loading their other relays...</p>}
                {others.state === 'failed' && <p className="error-message" role="alert">{others.message}</p>}
                {others.state === 'ok' && (others.value.length === 0
                  ? <p>No other relay in this directory says it is run by that key.</p>
                  : (
                    <>
                      <p>Other relays that say they are run by that key:</p>
                      <ul className="relay-detail-others">
                        {others.value.map(r => (
                          <li key={r.url}>
                            {r.name ? <strong>{r.name}</strong> : null} <span className="relay-url">{r.url}</span>
                          </li>
                        ))}
                      </ul>
                    </>
                  ))}
              </>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
