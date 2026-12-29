import { useState } from 'react';
import { useAuth } from '../lib/nostr';
import { RelayActionRecovery } from './RelayActionRecovery';

/**
 * Spec R30: the signed-in visitor's own relay list (NIP-65, kind 10002) in
 * one place, with Remove, whether or not those relays are on the current
 * page of the directory.
 */
export function MyRelays() {
  const auth = useAuth();
  const { relayList, relayListStatus = 'loaded' } = auth.state;
  const [removing, setRemoving] = useState<string | null>(null);
  const [failed, setFailed] = useState<{ url: string; error: unknown } | null>(null);

  const remove = async (url: string) => {
    setRemoving(url);
    try {
      await auth.removeRelay(url);
      setFailed(null);
    } catch (error) {
      setFailed({ url, error });
    } finally {
      setRemoving(null);
    }
  };

  if (relayListStatus === 'loading') {
    return (
      <div className="loading my-relays">
        <div className="spinner" />
        <span>Loading your relay list...</span>
      </div>
    );
  }
  if (relayListStatus === 'failed') {
    return (
      <div className="error-message could-not-reach my-relays" role="alert">
        <p>Couldn't read your relay list from any relay. Nothing was changed. Try again in a minute.</p>
      </div>
    );
  }
  if (relayList.length === 0) {
    return (
      <div className="no-results my-relays">
        Your relay list is empty. Use Add on any relay in the list to start one.
      </div>
    );
  }

  return (
    <ul className="my-relays my-relays-list">
      {relayList.map(r => (
        <li key={r.url} className="my-relay">
          <div className="my-relay-info">
            <span className="relay-url">{r.url}</span>
            <span className="my-relay-use">
              {r.read && r.write ? 'read and write' : r.read ? 'read only' : 'write only'}
            </span>
          </div>
          {failed?.url === r.url ? (
            <RelayActionRecovery
              error={failed.error}
              onRetry={() => remove(r.url)}
              onGoBack={() => setFailed(null)}
              retrying={removing === r.url}
            />
          ) : (
            <button
              className="btn btn-remove"
              onClick={() => remove(r.url)}
              disabled={removing === r.url}
              aria-label={`Remove ${r.url}`}
            >
              {removing === r.url ? 'Removing...' : 'Remove'}
            </button>
          )}
        </li>
      ))}
    </ul>
  );
}
