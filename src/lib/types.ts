// Relay types matching the discovery API response

export interface Relay {
  url: string;
  name: string;
  description: string;
  pubkey: string;
  software: string;
  version: string;
  supported_nips: number[] | null;

  // Health & performance
  health: 'online' | 'degraded' | 'offline';
  latency_ms: number;
  last_checked: string;

  // Access (from API)
  payment_required: boolean;
  auth_required: boolean;

  // Optional fields (may be added to backend later)
  contact?: string;
  uptime_percent?: number;
  // `topics` and `atmosphere` are DERIVED server-side from annotation counts:
  // topics is ranked highest-count-first, atmosphere is the single highest.
  // The *_counts fields carry the full distribution, so a chip can be weighted
  // or labelled (`bitcoin (12)`) without another request — and so a 12-vs-11
  // split is distinguishable from unanimity, which the scalar alone hides.
  topics?: string[];
  topic_counts?: Record<string, number>;
  atmosphere?: string;
  atmosphere_counts?: Record<string, number>;
  moderation?: 'unmoderated' | 'light' | 'active' | 'strict';
  content_policy?: 'anything' | 'sfw' | 'nsfw-allowed' | 'nsfw-only';
  languages?: string[];
  community?: string;
  payment?: 'free' | 'paid' | 'hybrid';
  admission?: 'open' | 'approval' | 'invite' | 'closed';
  location?: string;
  country_code?: string;  // ISO 2-letter code (e.g., "US", "DE")
  first_seen?: string;
  last_seen?: string;
}

export interface RelayFilters {
  health?: 'online' | 'degraded' | 'offline';
  nips?: string;  // comma-separated
  search?: string; // full-text search
  atmosphere?: string;
  moderation?: string;
  content_policy?: string;
  language?: string;
  community?: string;
  payment?: string;
  admission?: string;
  location?: string;
  limit?: number;
  offset?: number;
}

export interface RelayListResponse {
  relays: Relay[];
  total: number;
}

// User's relay list (NIP-65)
export interface UserRelayList {
  pubkey: string;
  relays: UserRelay[];
}

export interface UserRelay {
  url: string;
  read: boolean;
  write: boolean;
}

// Auth state
export interface AuthState {
  pubkey: string | null;
  method: 'nip07' | 'nip46' | null;
  relayList: UserRelay[];
  /**
   * Whether relayList is the signed-in key's real list yet. An empty list
   * while 'loading' or after 'failed' does not mean the user has no relays.
   * Absent: treat as 'loaded' (older callers and test doubles).
   */
  relayListStatus?: 'loading' | 'loaded' | 'failed';
}

// GET /relay/history/?url= (spec R25). A window with no checks has no value.
export interface RelayHistory {
  url: string;
  uptime_24h?: number;
  uptime_7d?: number;
  uptime_30d?: number;
  check_count_24h?: number;
  check_count_7d?: number;
  check_count_30d?: number;
}

// GET /operators/{pubkey}/relays (spec R26).
export interface OperatorRelays {
  pubkey: string;
  relays: Relay[];
}

// GET /relays/recommend (spec R10/R21): relays a newcomer can use, ranked
// by 7-day uptime then latency. Paid, restricted and app-only relays are
// already dropped by the server.
export interface RecommendedRelay {
  relay: Relay;
  score: number;
  reasons: string[];
  /** The relay requires NIP-42 auth: shown as "asks your app to sign in". */
  asks_sign_in?: boolean;
  uptime_7d?: number;
}

export interface RecommendationResponse {
  recommendations: RecommendedRelay[];
  total: number;
}
