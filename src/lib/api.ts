import type { Relay, RelayFilters, RelayListResponse, RelayHistory, OperatorRelays, RecommendationResponse } from './types';

/** The orders the server can apply to all matches (GET /relays sort/order). */
export interface RelaySort {
  by: 'latency' | 'uptime' | 'name';
  order: 'asc' | 'desc';
}

/**
 * Why a request to the directory failed, in words a visitor can act on.
 * 'unreachable': the browser got no answer at all (offline, DNS, blocked).
 * 'server': the directory answered with an error status.
 */
export class DirectoryError extends Error {
  readonly kind: 'unreachable' | 'server';
  readonly status?: number;

  constructor(kind: 'unreachable' | 'server', status?: number) {
    super(kind === 'unreachable'
      ? "Couldn't reach the relay directory. Check your connection, then try again."
      : "The relay directory isn't answering right now. Try again in a minute.");
    this.name = 'DirectoryError';
    this.kind = kind;
    this.status = status;
  }
}

/** Plain words for any failure while loading relays. */
export function plainError(err: unknown): string {
  return err instanceof DirectoryError ? err.message : new DirectoryError('server').message;
}

async function get(url: string): Promise<Response> {
  let response: Response;
  try {
    response = await fetch(url);
  } catch {
    throw new DirectoryError('unreachable');
  }
  return response;
}

// Use relative path since UI and API are on the same domain via path-based routing
const API_BASE = import.meta.env.VITE_API_URL || '/api/v1';

export class DiscoveryAPI {
  private baseUrl: string;

  constructor(baseUrl: string = API_BASE) {
    this.baseUrl = baseUrl;
  }

  /**
   * One page of matching relays. `sort` asks the server to order ALL matches
   * before paging (spec R7/R16); the browser no longer sorts.
   */
  async getRelays(filters?: RelayFilters, sort?: RelaySort): Promise<RelayListResponse> {
    const params = new URLSearchParams();

    if (filters) {
      Object.entries(filters).forEach(([key, value]) => {
        if (value !== undefined && value !== '') {
          params.append(key, String(value));
        }
      });
    }

    if (sort) {
      params.set('sort', sort.by);
      params.set('order', sort.order);
    }

    const url = `${this.baseUrl}/relays${params.toString() ? '?' + params.toString() : ''}`;
    const response = await get(url);

    if (!response.ok) {
      throw new DirectoryError('server', response.status);
    }

    return response.json();
  }

  /** Uptime over 24 h / 7 d / 30 d for one relay (spec R25). */
  async getRelayHistory(url: string): Promise<RelayHistory> {
    const response = await get(`${this.baseUrl}/relay/history/?url=${encodeURIComponent(url)}`);
    if (!response.ok) {
      throw new DirectoryError('server', response.status);
    }
    return response.json();
  }

  /** Every relay whose NIP-11 names this operator pubkey (spec R26). */
  async getOperatorRelays(pubkey: string): Promise<OperatorRelays> {
    const response = await get(`${this.baseUrl}/operators/${encodeURIComponent(pubkey)}/relays`);
    if (!response.ok) {
      throw new DirectoryError('server', response.status);
    }
    return response.json();
  }

  /** Ranked relays a newcomer can use (GET /relays/recommend). */
  async getRecommendations(params: { nips?: string; limit?: number }): Promise<RecommendationResponse> {
    const q = new URLSearchParams();
    if (params.nips) q.set('nips', params.nips);
    if (params.limit) q.set('limit', String(params.limit));
    const response = await get(`${this.baseUrl}/relays/recommend${q.toString() ? '?' + q.toString() : ''}`);
    if (!response.ok) {
      throw new DirectoryError('server', response.status);
    }
    return response.json();
  }

  async getRelay(url: string): Promise<Relay | null> {
    const encoded = encodeURIComponent(url);
    const response = await get(`${this.baseUrl}/relay/${encoded}`);

    if (response.status === 404) {
      return null;
    }

    if (!response.ok) {
      throw new DirectoryError('server', response.status);
    }

    return response.json();
  }

  async getHealth(): Promise<{ status: string }> {
    const response = await fetch(`${this.baseUrl.replace('/api/v1', '')}/health`);
    return response.json();
  }
}

// Default instance
export const api = new DiscoveryAPI();
