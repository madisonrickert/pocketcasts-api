import { PocketCastsAuthError, PocketCastsAPIError } from './errors.js';
import {
  LoginResponseSchema,
  PodcastSchema,
  EpisodeSchema,
  SearchResultSchema,
  ListeningStatsSchema,
  type Podcast,
  type Episode,
  type SearchResult,
  type ListeningStats,
  type PlayingStatus,
} from './types.js';
import { z } from 'zod';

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
      throw new PocketCastsAuthError(`Login failed (${res.status}): ${text}`);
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
        res.status,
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
        res.status,
      );
    }

    return (await res.json()) as T;
  }

  async getSubscriptions(): Promise<{ podcasts: Podcast[] }> {
    const data = await this.postAuth<{ podcasts: unknown[] }>(
      '/user/podcast/list',
    );
    return { podcasts: z.array(PodcastSchema).parse(data.podcasts) };
  }

  async getNewReleases(): Promise<{ episodes: Episode[] }> {
    const data = await this.postAuth<{ episodes: unknown[] }>(
      '/user/new_releases',
    );
    return { episodes: z.array(EpisodeSchema).parse(data.episodes) };
  }

  async getInProgress(): Promise<{ episodes: Episode[] }> {
    const data = await this.postAuth<{ episodes: unknown[] }>(
      '/user/in_progress',
    );
    return { episodes: z.array(EpisodeSchema).parse(data.episodes) };
  }

  async getStarred(): Promise<{ episodes: Episode[] }> {
    const data = await this.postAuth<{ episodes: unknown[] }>('/user/starred');
    return { episodes: z.array(EpisodeSchema).parse(data.episodes) };
  }

  async getHistory(): Promise<{ episodes: Episode[] }> {
    const data = await this.postAuth<{ episodes: unknown[] }>('/user/history');
    return { episodes: z.array(EpisodeSchema).parse(data.episodes) };
  }

  async getStats(): Promise<ListeningStats> {
    const data = await this.postAuth<unknown>('/user/stats/summary');
    return ListeningStatsSchema.parse(data);
  }

  async getPodcast(uuid: string): Promise<Podcast> {
    const data = await this.postAuth<unknown>('/podcasts/podcast', { uuid });
    return PodcastSchema.parse(data);
  }

  async getEpisode(uuid: string): Promise<Episode> {
    const data = await this.postAuth<unknown>('/episodes/episode', { uuid });
    return EpisodeSchema.parse(data);
  }

  async getEpisodeNotes(uuid: string): Promise<string> {
    const data = await this.postAuth<{ show_notes: string }>(
      '/episodes/show_notes',
      { uuid },
    );
    return data.show_notes;
  }

  async search(term: string): Promise<{ podcasts: SearchResult[] }> {
    const data = await this.postAuth<{ podcasts: unknown[] }>(
      '/discover/search',
      { term },
    );
    return { podcasts: z.array(SearchResultSchema).parse(data.podcasts) };
  }

  async getTrending(): Promise<{ podcasts: SearchResult[] }> {
    const data = await this.getPublic<{ podcasts: unknown[] }>(
      '/trending.json',
    );
    return { podcasts: z.array(SearchResultSchema).parse(data.podcasts) };
  }

  async getPopular(): Promise<{ podcasts: SearchResult[] }> {
    const data = await this.getPublic<{ podcasts: unknown[] }>('/popular.json');
    return { podcasts: z.array(SearchResultSchema).parse(data.podcasts) };
  }

  async getFeatured(): Promise<{ podcasts: SearchResult[] }> {
    const data = await this.getPublic<{ podcasts: unknown[] }>(
      '/featured.json',
    );
    return { podcasts: z.array(SearchResultSchema).parse(data.podcasts) };
  }

  async subscribe(podcastUuid: string): Promise<void> {
    await this.postAuth('/user/podcast/subscribe', { uuid: podcastUuid });
  }

  async unsubscribe(podcastUuid: string): Promise<void> {
    await this.postAuth('/user/podcast/unsubscribe', { uuid: podcastUuid });
  }

  // Episode mutations use /sync/update_episode.
  // The endpoint expects: uuid, podcast, and either status (1-4) or position/duration.
  // Status values: 1=unplayed, 2=playing, 3=played, 4=? (validation says 1..4)

  async starEpisode(podcastUuid: string, episodeUuid: string): Promise<void> {
    // /sync/update_episode requires status or position alongside star
    await this.postAuth('/sync/update_episode', {
      uuid: episodeUuid,
      podcast: podcastUuid,
      star: 1,
      status: 1, // required by validation, 1=unplayed (preserves current state)
    });
  }

  async unstarEpisode(podcastUuid: string, episodeUuid: string): Promise<void> {
    await this.postAuth('/sync/update_episode', {
      uuid: episodeUuid,
      podcast: podcastUuid,
      star: 0,
      status: 1,
    });
  }

  async updatePlayingStatus(
    podcastUuid: string,
    episodeUuid: string,
    status: PlayingStatus,
  ): Promise<void> {
    // The sync endpoint uses 1-based status: 1=unplayed, 2=playing, 3=played
    const SYNC_STATUS_MAP: Record<PlayingStatus, number> = {
      unplayed: 1,
      playing: 2,
      played: 3,
    };
    await this.postAuth('/sync/update_episode', {
      uuid: episodeUuid,
      podcast: podcastUuid,
      status: SYNC_STATUS_MAP[status],
    });
  }

  async updatePlaybackPosition(
    podcastUuid: string,
    episodeUuid: string,
    position: number,
    duration: number,
  ): Promise<void> {
    await this.postAuth('/sync/update_episode', {
      uuid: episodeUuid,
      podcast: podcastUuid,
      position,
      duration,
    });
  }
}
