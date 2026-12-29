import { useEffect, useRef, useState } from 'react';
import type { Relay } from '../lib/types';
import { useAuth } from '../lib/nostr';
import { RelayActionRecovery } from './RelayActionRecovery';
import { checkedAgo } from '../lib/checkedAgo';
import { latencyExplained } from '../lib/probeLocation';

interface RelayCardProps {
  relay: Relay;
  selected?: boolean;
  onSelect?: (relay: Relay, selected: boolean) => void;
  selectionDisabled?: boolean;
  /** Opens the relay's detail panel (spec R25/R26). */
  onOpenDetails?: (relay: Relay) => void;
}

export function RelayCard({ relay, selected, onSelect, selectionDisabled, onOpenDetails }: RelayCardProps) {
  // A click anywhere on the card body opens the details, except on its own
  // controls (compare checkbox, Add/Remove, recovery buttons, links).
  const handleCardClick = (e: React.MouseEvent) => {
    if (!onOpenDetails) return;
    if ((e.target as HTMLElement).closest('button, a, input, label, select, textarea')) return;
    onOpenDetails(relay);
  };
  const auth = useAuth();
  // Which relay-list action last failed, so Retry knows what to re-run.
  const [pendingKind, setPendingKind] = useState<'add' | 'remove' | null>(null);
  const [signerError, setSignerError] = useState<unknown>(null);
  const [isRetrying, setIsRetrying] = useState(false);
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'failed'>('idle');

  // R24: copy the address for use in any Nostr app.
  const copyTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (copyTimer.current) clearTimeout(copyTimer.current); }, []);
  const handleCopy = async () => {
    // A new try replaces the last one's message and its timer.
    if (copyTimer.current) clearTimeout(copyTimer.current);
    copyTimer.current = null;
    setCopyState('idle');
    try {
      if (!navigator.clipboard) throw new Error('no clipboard');
      await navigator.clipboard.writeText(relay.url);
      setCopyState('copied');
      // "Copied" fades after two seconds; a failure stays until the next try.
      copyTimer.current = setTimeout(() => setCopyState('idle'), 2000);
    } catch {
      setCopyState('failed');
    }
  };


  const handleCheckboxChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const checked = e.target.checked;
    onSelect?.(relay, checked);
  };

  const checked = checkedAgo(relay.last_checked);

  const healthColor = () => {
    switch (relay.health) {
      case 'online': return 'var(--cloistr-success)';
      case 'degraded': return 'var(--cloistr-warning)';
      case 'offline': return 'var(--cloistr-error)';
      default: return 'var(--cloistr-text-muted)';
    }
  };

  /**
   * Run a relay-list signing action.
   *
   * On success, clears any prior error state. On failure, records the error and
   * the action kind so the recovery screen can offer Retry. Never calls logout,
   * never clears session — a signing failure is a signer-reachability problem,
   * not a credentials problem.
   */
  const runAction = async (kind: 'add' | 'remove') => {
    try {
      if (kind === 'add') {
        await auth.addRelay(relay.url);
      } else {
        await auth.removeRelay(relay.url);
      }
      setSignerError(null);
      setPendingKind(null);
    } catch (err) {
      // withSignerRetry inside addRelay/removeRelay already exhausted
      // retries for retryable failures, so what arrives here is either
      // a terminal error (denial), a timeout, or a persistent connection
      // failure. Show the recovery screen — never log out.
      setPendingKind(kind);
      setSignerError(err);
    }
  };

  const handleAddRelay = () => runAction('add');
  const handleRemoveRelay = () => runAction('remove');

  const handleRetry = async () => {
    if (!pendingKind) return;
    setIsRetrying(true);
    await runAction(pendingKind);
    setIsRetrying(false);
  };

  const handleGoBack = () => {
    setSignerError(null);
    setPendingKind(null);
  };

  return (
    <div className={`relay-card ${selected ? 'relay-card-selected' : ''}`} onClick={handleCardClick}>
      {onSelect && (
        <label className="relay-checkbox">
          <input
            type="checkbox"
            checked={selected}
            onChange={handleCheckboxChange}
            disabled={selectionDisabled && !selected}
            aria-label={`Compare ${relay.name || relay.url}`}
          />
          <span className="checkbox-mark" />
        </label>
      )}
      <div className="relay-header">
        <div className="relay-title">
          <span className="health-dot" style={{ backgroundColor: healthColor() }} />
          <h3>
            {onOpenDetails ? (
              <button type="button" className="relay-name-btn" onClick={() => onOpenDetails(relay)}>
                {relay.name || relay.url}
              </button>
            ) : (relay.name || relay.url)}
          </h3>
        </div>
        <div className="relay-latency" title={latencyExplained()}>
          {relay.latency_ms}ms
        </div>
      </div>

      <div className="relay-url-row">
        <p className="relay-url">{relay.url}</p>
        <button
          type="button"
          className="btn-copy"
          onClick={handleCopy}
          aria-label={`Copy address ${relay.url}`}
        >
          {copyState === 'copied' ? 'Copied' : 'Copy'}
        </button>
      </div>
      {/* Always present, so screen readers announce what changes in it:
          the button's aria-label hides its own "Copied" text. */}
      <div role="status" className="copy-status">
        {copyState === 'copied' && <span className="sr-only">Address copied</span>}
        {copyState === 'failed' && (
          <p className="copy-failed">
            Couldn't copy. Select the address above and copy it yourself.
          </p>
        )}
      </div>

      {relay.description && (
        <p className="relay-description">{relay.description}</p>
      )}

      <div className="relay-tags">
        {relay.topics?.length && relay.topics.map(topic => (
          <span key={topic} className="tag tag-topic">{topic}</span>
        ))}
        {relay.atmosphere && (
          <span className="tag tag-atmosphere">{relay.atmosphere}</span>
        )}
      </div>

      <div className="relay-nips">
        <span className="nips-label">NIPs:</span>
        {relay.supported_nips?.length ? (
          <>
            {relay.supported_nips.slice(0, 10).map(nip => (
              <span key={nip} className="nip-badge">{nip}</span>
            ))}
            {relay.supported_nips.length > 10 && (
              <span className="nip-more">+{relay.supported_nips.length - 10} more</span>
            )}
          </>
        ) : (
          <span className="nip-badge">—</span>
        )}
      </div>

      {/* Footer: show SignerRecovery when a signing call failed, normal
          action buttons otherwise. Never redirect to a sign-in screen. */}
      <div className="relay-footer">
        {signerError ? (
          <RelayActionRecovery
            error={signerError}
            onRetry={handleRetry}
            onGoBack={handleGoBack}
            retrying={isRetrying}
          />
        ) : (
          <>
            <div className="relay-meta">
              {relay.uptime_percent !== undefined && (
                <span>{relay.uptime_percent.toFixed(1)}% uptime</span>
              )}
              <span className="payment-badge">{relay.payment_required ? 'paid' : 'free'}</span>
              {checked && (
                <span className="relay-checked" title={relay.last_checked}>
                  {checked}
                </span>
              )}
            </div>

            {auth.state.pubkey && (
              auth.hasRelay(relay.url) ? (
                <button className="btn btn-remove" onClick={handleRemoveRelay}>
                  Remove
                </button>
              ) : (
                <button className="btn btn-add" onClick={handleAddRelay}>
                  Add to My Relays
                </button>
              )
            )}
          </>
        )}
      </div>
    </div>
  );
}
