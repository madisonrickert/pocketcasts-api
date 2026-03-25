import { describe, it, expect, vi } from 'vitest';
import {
  PocketCastsError,
  PocketCastsAuthError,
  PocketCastsAPIError,
} from '../src/errors.js';
import { PocketCasts } from '../src/client.js';
import loginSuccess from './fixtures/login-success.json';
import loginFailure from './fixtures/login-failure.json';
import {
  PodcastSchema,
  EpisodeSchema,
  SearchResultSchema,
  ListeningStatsSchema,
  PlayingStatusSchema,
  type Podcast,
  type Episode,
  type PlayingStatus,
} from '../src/types.js';

describe('PocketCastsError', () => {
  it('is an instance of Error', () => {
    const err = new PocketCastsError('test');
    expect(err).toBeInstanceOf(Error);
    expect(err.message).toBe('test');
    expect(err.name).toBe('PocketCastsError');
  });
});

describe('PocketCastsAuthError', () => {
  it('extends PocketCastsError', () => {
    const err = new PocketCastsAuthError('bad creds');
    expect(err).toBeInstanceOf(PocketCastsError);
    expect(err.name).toBe('PocketCastsAuthError');
  });
});

describe('PocketCastsAPIError', () => {
  it('extends PocketCastsError and includes statusCode', () => {
    const err = new PocketCastsAPIError('not found', 404);
    expect(err).toBeInstanceOf(PocketCastsError);
    expect(err.name).toBe('PocketCastsAPIError');
    expect(err.statusCode).toBe(404);
    expect(err.message).toBe('not found');
  });
});

describe('PlayingStatusSchema', () => {
  it('maps numeric API values to string enum', () => {
    expect(PlayingStatusSchema.parse(0)).toBe('unplayed');
    expect(PlayingStatusSchema.parse(2)).toBe('playing');
    expect(PlayingStatusSchema.parse(3)).toBe('played');
  });

  it('rejects unknown values', () => {
    expect(() => PlayingStatusSchema.parse(1)).toThrow();
    expect(() => PlayingStatusSchema.parse(99)).toThrow();
  });
});

describe('PodcastSchema', () => {
  it('parses a valid podcast response', () => {
    const raw = {
      uuid: 'abc-123',
      title: 'Test Podcast',
      author: 'Author',
      description: 'A test podcast',
      url: 'https://example.com/feed',
    };
    const result = PodcastSchema.parse(raw);
    expect(result.uuid).toBe('abc-123');
    expect(result.title).toBe('Test Podcast');
  });

  it('preserves unknown fields via passthrough', () => {
    const raw = {
      uuid: 'abc-123',
      title: 'Test',
      author: 'Author',
      description: 'Desc',
      url: 'https://example.com',
      some_new_field: 'surprise',
    };
    const result = PodcastSchema.parse(raw);
    expect((result as any).some_new_field).toBe('surprise');
  });
});

describe('EpisodeSchema', () => {
  it('parses a valid episode and transforms playing_status', () => {
    const raw = {
      uuid: 'ep-1',
      title: 'Episode 1',
      url: 'https://example.com/ep1.mp3',
      podcast_uuid: 'pod-1',
      duration: 3600,
      published_at: '2025-01-15T10:00:00Z',
      playing_status: 2,
      played_up_to: 1200,
      starred: false,
      is_deleted: false,
      is_video: false,
    };
    const result = EpisodeSchema.parse(raw);
    expect(result.podcastUuid).toBe('pod-1');
    expect(result.playingStatus).toBe('playing');
    expect(result.playedUpTo).toBe(1200);
    expect(result.publishedAt).toBe('2025-01-15T10:00:00Z');
  });
});

function mockFetch(response: object, status = 200) {
  return vi.fn().mockResolvedValue({
    ok: status >= 200 && status < 300,
    status,
    json: () => Promise.resolve(response),
    text: () => Promise.resolve(JSON.stringify(response)),
  });
}

describe('PocketCasts client', () => {
  describe('login', () => {
    it('stores token on successful login', async () => {
      const fetch = mockFetch(loginSuccess);
      const client = new PocketCasts({ fetch });
      await client.login('test@example.com', 'password123');

      expect(fetch).toHaveBeenCalledTimes(1);
      const [url, options] = fetch.mock.calls[0];
      expect(url).toBe('https://api.pocketcasts.com/user/login');
      expect(JSON.parse(options.body)).toEqual({
        email: 'test@example.com',
        password: 'password123',
        scope: 'webplayer',
      });
    });

    it('throws PocketCastsAuthError on 401', async () => {
      const fetch = mockFetch(loginFailure, 401);
      const client = new PocketCasts({ fetch });
      await expect(client.login('bad@example.com', 'wrong')).rejects.toThrow(
        PocketCastsAuthError
      );
    });
  });

  describe('postAuth', () => {
    it('includes bearer token in requests', async () => {
      const fetch = vi.fn()
        .mockResolvedValueOnce({
          ok: true,
          status: 200,
          json: () => Promise.resolve(loginSuccess),
          text: () => Promise.resolve(JSON.stringify(loginSuccess)),
        })
        .mockResolvedValueOnce({
          ok: true,
          status: 200,
          json: () => Promise.resolve({ podcasts: [] }),
          text: () => Promise.resolve(JSON.stringify({ podcasts: [] })),
        });

      const client = new PocketCasts({ fetch });
      await client.login('test@example.com', 'pass');
      await client.getSubscriptions();

      const [, options] = fetch.mock.calls[1];
      expect(options.headers['Authorization']).toBe('Bearer fake-token-abc123');
    });

    it('throws PocketCastsAPIError on non-2xx response', async () => {
      const fetch = vi.fn()
        .mockResolvedValueOnce({
          ok: true,
          status: 200,
          json: () => Promise.resolve(loginSuccess),
          text: () => Promise.resolve(JSON.stringify(loginSuccess)),
        })
        .mockResolvedValueOnce({
          ok: false,
          status: 500,
          json: () => Promise.resolve({ errorMessage: 'Server error' }),
          text: () => Promise.resolve('Server error'),
        });

      const client = new PocketCasts({ fetch });
      await client.login('test@example.com', 'pass');
      await expect(client.getSubscriptions()).rejects.toThrow(PocketCastsAPIError);
    });

    it('throws PocketCastsAuthError if not logged in', async () => {
      const client = new PocketCasts({ fetch: mockFetch({}) });
      await expect(client.getSubscriptions()).rejects.toThrow(PocketCastsAuthError);
    });
  });
});
