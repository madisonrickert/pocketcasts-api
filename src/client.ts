import { PocketCastsAuthError, PocketCastsAPIError } from './errors.js';
import { LoginResponseSchema } from './types.js';

const API_BASE = 'https://api.pocketcasts.com';
const LISTS_BASE = 'https://lists.pocketcasts.com';

type FetchFn = typeof globalThis.fetch;

export interface PocketCastsOptions {
  fetch?: FetchFn;
}

export class PocketCasts {
  private token: string | null = null;
  private fetch: FetchFn;

  constructor(options: PocketCastsOptions = {}) {
    this.fetch = options.fetch ?? globalThis.fetch;
  }

  async login(email: string, password: string): Promise<void> {
    const res = await this.fetch(`${API_BASE}/user/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password, scope: 'webplayer' }),
    });

    if (!res.ok) {
      const text = await res.text();
      throw new PocketCastsAuthError(
        `Login failed (${res.status}): ${text}`
      );
    }

    const data = LoginResponseSchema.parse(await res.json());
    this.token = data.token;
  }

  private async postAuth<T>(path: string, body: object = {}): Promise<T> {
    if (!this.token) {
      throw new PocketCastsAuthError('Not logged in. Call login() first.');
    }

    const res = await this.fetch(`${API_BASE}${path}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${this.token}`,
      },
      body: JSON.stringify(body),
    });

    if (!res.ok) {
      const text = await res.text();
      throw new PocketCastsAPIError(
        `API error (${res.status}): ${text}`,
        res.status
      );
    }

    return (await res.json()) as T;
  }

  private async getPublic<T>(path: string): Promise<T> {
    const res = await this.fetch(`${LISTS_BASE}${path}`);

    if (!res.ok) {
      const text = await res.text();
      throw new PocketCastsAPIError(
        `API error (${res.status}): ${text}`,
        res.status
      );
    }

    return (await res.json()) as T;
  }

  // Placeholder — will be implemented in Task 5
  async getSubscriptions() {
    return this.postAuth<{ podcasts: unknown[] }>('/user/podcast/list');
  }
}
