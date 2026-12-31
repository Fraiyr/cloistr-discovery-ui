import { useState } from 'react';
import { api, plainError } from '../lib/api';
import { useAuth } from '../lib/nostr';
import type { Relay, RelayFilters } from '../lib/types';

/** A wizard result: the relay, plus whether it asks the app to sign in. */
type Pick = Relay & { asksSignIn?: boolean };
import { RelayActionRecovery } from './RelayActionRecovery';

type UseCase = 'general' | 'developer' | 'creator';
type Performance = 'fastest' | 'balanced' | 'any';
type Payment = 'free' | 'any' | 'paid';

interface Props {
  isOpen: boolean;
  onClose: () => void;
}

export function RecommendationWizard({ isOpen, onClose }: Props) {
  const auth = useAuth();
  const [step, setStep] = useState(1);
  const [useCase, setUseCase] = useState<UseCase | null>(null);
  const [performance, setPerformance] = useState<Performance | null>(null);
  const [payment, setPayment] = useState<Payment | null>(null);
  const [results, setResults] = useState<Pick[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [addingRelay, setAddingRelay] = useState<string | null>(null);
  // When signing fails, record the error and the relay URL so the recovery
  // screen can offer Retry. Never log out on a signing failure.
  const [signerError, setSignerError] = useState<unknown>(null);
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const [isRetrying, setIsRetrying] = useState(false);

  const reset = () => {
    setStep(1);
    setUseCase(null);
    setPerformance(null);
    setPayment(null);
    setResults([]);
    setError(null);
  };

  const handleClose = () => {
    reset();
    onClose();
  };

  const handleBackdropClick = (e: React.MouseEvent) => {
    if (e.target === e.currentTarget) {
      handleClose();
    }
  };

  const canProceed = () => {
    if (step === 1) return useCase !== null;
    if (step === 2) return performance !== null;
    if (step === 3) return payment !== null;
    return false;
  };

  const fetchRecommendations = async () => {
    setLoading(true);
    setError(null);

    try {
      // Most limits on latency are applied here, on the server's ranking.
      const maxLatency = performance === 'fastest' ? 200 : performance === 'balanced' ? 500 : Infinity;
      const nips = useCase === 'developer' ? '50' : undefined; // search (NIP-50)
      let picks: Pick[];

      if (payment === 'paid') {
        // The recommendations never include paid relays (a newcomer cannot
        // use one without paying first). Someone who asks for paid relays
        // gets the most reliable online ones, asked of the whole directory.
        // `sort` is sent as-is; the server orders all matches (R7).
        const paidQuery: RelayFilters & { sort: 'uptime' } = { health: 'online', payment: 'paid', nips, limit: 50, sort: 'uptime' };
        const response = await api.getRelays(paidQuery);
        picks = (response.relays || []).filter(r => r.latency_ms > 0 && r.latency_ms < maxLatency);
      } else {
        // R21: drawn from every relay the server ranks, not 50 arbitrary ones.
        const response = await api.getRecommendations({ nips, limit: 50 });
        picks = (response.recommendations || [])
          .map(r => ({ ...r.relay, asksSignIn: r.asks_sign_in || r.relay.auth_required }))
          .filter(r => r.latency_ms > 0 && r.latency_ms < maxLatency);
      }

      setResults(picks.slice(0, 5));
      setStep(4);
    } catch (err) {
      setError(plainError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleNext = () => {
    if (step < 3) {
      setStep(step + 1);
    } else if (step === 3) {
      fetchRecommendations();
    }
  };

  const handleBack = () => {
    if (step > 1) {
      setStep(step - 1);
    }
  };

  const handleAddRelay = async (url: string) => {
    if (!auth.state.pubkey) return;

    setAddingRelay(url);
    try {
      await auth.addRelay(url);
      setSignerError(null);
      setFailedUrl(null);
    } catch (err) {
      // withSignerRetry inside addRelay exhausted retries for retryable
      // failures. Show SignerRecovery — never log out.
      setFailedUrl(url);
      setSignerError(err);
    } finally {
      setAddingRelay(null);
    }
  };

  const handleRetry = async () => {
    if (!failedUrl) return;
    setIsRetrying(true);
    await handleAddRelay(failedUrl);
    setIsRetrying(false);
  };

  const handleRecoveryGoBack = () => {
    setSignerError(null);
    setFailedUrl(null);
  };

  const useCaseOptions = [
    { value: 'general' as UseCase, label: 'General Use', desc: 'Social, browsing, chatting' },
    { value: 'developer' as UseCase, label: 'Developer', desc: 'Need search support (NIP-50)' },
    { value: 'creator' as UseCase, label: 'Content Creator', desc: 'Posting content, need reliability' },
  ];

  const performanceOptions = [
    { value: 'fastest' as Performance, label: 'Fastest', desc: 'Under 200ms latency' },
    { value: 'balanced' as Performance, label: 'Balanced', desc: 'Under 500ms latency' },
    { value: 'any' as Performance, label: 'Any Speed', desc: 'No preference' },
  ];

  const paymentOptions = [
    { value: 'free' as Payment, label: 'Free Only', desc: 'No payment required' },
    { value: 'any' as Payment, label: 'Any', desc: 'No preference' },
    { value: 'paid' as Payment, label: 'Prefer Paid', desc: 'Often higher quality' },
  ];

  if (!isOpen) return null;

  return (
    <div className="wizard-overlay" onClick={handleBackdropClick}>
      <div className="wizard-modal" role="dialog" aria-modal="true" aria-labelledby="wizard-title">
        <div className="wizard-header">
          <h2 id="wizard-title">Find Your Relays</h2>
          <button className="wizard-close" onClick={handleClose} aria-label="Close">&times;</button>
        </div>

        {step < 4 && (
          <div className="wizard-progress">
            {[1, 2, 3].map((n) => (
              <div
                key={n}
                className={`wizard-dot ${n === step ? 'active' : ''} ${n < step ? 'completed' : ''}`}
              />
            ))}
          </div>
        )}

        <div className="wizard-content">
          {step === 1 && (
            <>
              <p className="wizard-question">What will you primarily use Nostr for?</p>
              <div className="wizard-options">
                {useCaseOptions.map((option) => (
                  <button
                    key={option.value}
                    className={`wizard-option ${useCase === option.value ? 'selected' : ''}`}
                    onClick={() => setUseCase(option.value)}
                  >
                    <span className="option-label">{option.label}</span>
                    <span className="option-desc">{option.desc}</span>
                  </button>
                ))}
              </div>
            </>
          )}

          {step === 2 && (
            <>
              <p className="wizard-question">What performance level do you need?</p>
              <div className="wizard-options">
                {performanceOptions.map((option) => (
                  <button
                    key={option.value}
                    className={`wizard-option ${performance === option.value ? 'selected' : ''}`}
                    onClick={() => setPerformance(option.value)}
                  >
                    <span className="option-label">{option.label}</span>
                    <span className="option-desc">{option.desc}</span>
                  </button>
                ))}
              </div>
            </>
          )}

          {step === 3 && (
            <>
              <p className="wizard-question">Are you willing to pay for relay access?</p>
              <div className="wizard-options">
                {paymentOptions.map((option) => (
                  <button
                    key={option.value}
                    className={`wizard-option ${payment === option.value ? 'selected' : ''}`}
                    onClick={() => setPayment(option.value)}
                  >
                    <span className="option-label">{option.label}</span>
                    <span className="option-desc">{option.desc}</span>
                  </button>
                ))}
              </div>
            </>
          )}

          {step === 4 && (
            results.length > 0 ? (
              <>
                <p className="wizard-question">Recommended relays for you:</p>
                <div className="wizard-results">
                  {results.map((relay) => (
                    <div key={relay.url} className="wizard-relay">
                      <div className="wizard-relay-info">
                        <div className="wizard-relay-header">
                          <span className={`health-dot health-${relay.health}`} />
                          <strong>{relay.name || relay.url}</strong>
                        </div>
                        <span className="wizard-relay-url">{relay.url}</span>
                        {relay.description && (
                          <p className="wizard-relay-desc">{relay.description}</p>
                        )}
                        <div className="wizard-relay-meta">
                          <span>{relay.latency_ms}ms latency</span>
                          {relay.payment_required ? (
                            <span className="tag">Paid</span>
                          ) : (
                            <span className="tag">Free</span>
                          )}
                          {relay.asksSignIn && (
                            <span className="tag" title="The relay asks your Nostr app to prove who you are before reading or posting. Most apps do this for you.">
                              asks your app to sign in
                            </span>
                          )}
                          {relay.supported_nips?.includes(50) && (
                            <span className="tag">Search</span>
                          )}
                        </div>
                      </div>
                      <div className="wizard-relay-action">
                        {signerError && failedUrl === relay.url ? (
                          /* Signing failed for this relay. Offer recovery rather
                             than a login prompt — the session is still valid. */
                          <RelayActionRecovery
                            error={signerError}
                            onRetry={handleRetry}
                            onGoBack={handleRecoveryGoBack}
                            retrying={isRetrying}
                          />
                        ) : auth.state.pubkey ? (
                          auth.hasRelay(relay.url) ? (
                            <span className="wizard-added">Added</span>
                          ) : (
                            <button
                              className="btn btn-add"
                              onClick={() => handleAddRelay(relay.url)}
                              disabled={addingRelay === relay.url}
                            >
                              {addingRelay === relay.url ? 'Adding...' : 'Add'}
                            </button>
                          )
                        ) : (
                          <span className="wizard-login-hint">Sign in to add</span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </>
            ) : (
              <div className="wizard-no-results">
                <p>No relays found matching your criteria.</p>
                <p>Try adjusting your preferences.</p>
              </div>
            )
          )}

          {error && (
            <div className="wizard-error">{error}</div>
          )}
        </div>

        <div className="wizard-nav">
          {step > 1 && step < 4 && (
            <button className="btn btn-back" onClick={handleBack}>
              Back
            </button>
          )}
          {step === 4 && (
            <button className="btn btn-back" onClick={reset}>
              Start Over
            </button>
          )}
          <div className="wizard-nav-spacer" />
          {step < 4 && (
            <button
              className="btn btn-next"
              onClick={handleNext}
              disabled={!canProceed() || loading}
            >
              {loading ? 'Loading...' : step === 3 ? 'Get Recommendations' : 'Next'}
            </button>
          )}
          {step === 4 && (
            <button className="btn btn-done" onClick={handleClose}>
              Done
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
