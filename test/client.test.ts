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
  PlayingStatusSchema,
} from '../src/types.js';
import subscriptionsFixture from './fixtures/subscriptions.json';
import episodesFixture from './fixtures/episodes.json';
import statsFixture from './fixtures/stats.json';
import searchFixture from './fixtures/search.json';
import showNotesFixture from './fixtures/show-notes.json';
import trendingFixture from './fixtures/trending.json';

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

  it('accepts value 1 as unplayed', () => {
    expect(PlayingStatusSchema.parse(1)).toBe('unplayed');
  });

  it('accepts string values from the API', () => {
    expect(PlayingStatusSchema.parse('unplayed')).toBe('unplayed');
    expect(PlayingStatusSchema.parse('playing')).toBe('playing');
    expect(PlayingStatusSchema.parse('played')).toBe('played');
  });

  it('defaults unknown numeric values to unplayed', () => {
    expect(PlayingStatusSchema.parse(99)).toBe('unplayed');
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
        PocketCastsAuthError,
      );
    });
  });

  describe('postAuth', () => {
    it('includes bearer token in requests', async () => {
      const fetch = vi
        .fn()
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
      const fetch = vi
        .fn()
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
      await expect(client.getSubscriptions()).rejects.toThrow(
        PocketCastsAPIError,
      );
    });

    it('throws PocketCastsAuthError if not logged in', async () => {
      const client = new PocketCasts({ fetch: mockFetch({}) });
      await expect(client.getSubscriptions()).rejects.toThrow(
        PocketCastsAuthError,
      );
    });
  });
});

function authenticatedClient(responseFixture: object, status = 200) {
  const fetch = vi
    .fn()
    .mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: () => Promise.resolve(loginSuccess),
      text: () => Promise.resolve(JSON.stringify(loginSuccess)),
    })
    .mockResolvedValueOnce({
      ok: status >= 200 && status < 300,
      status,
      json: () => Promise.resolve(responseFixture),
      text: () => Promise.resolve(JSON.stringify(responseFixture)),
    });
  return { fetch, client: new PocketCasts({ fetch }) };
}

describe('read operations', () => {
  it('getSubscriptions returns parsed podcasts', async () => {
    const { client, fetch } = authenticatedClient(subscriptionsFixture);
    await client.login('a@b.com', 'p');
    const result = await client.getSubscriptions();
    expect(result.podcasts).toHaveLength(1);
    expect(result.podcasts[0].uuid).toBe('pod-1');
    expect(fetch.mock.calls[1][0]).toContain('/user/podcast/list');
  });

  it('getNewReleases returns parsed episodes', async () => {
    const { client } = authenticatedClient(episodesFixture);
    await client.login('a@b.com', 'p');
    const result = await client.getNewReleases();
    expect(result.episodes).toHaveLength(1);
    expect(result.episodes[0].podcastUuid).toBe('pod-1');
    expect(result.episodes[0].playingStatus).toBe('playing');
  });

  it('getInProgress returns parsed episodes', async () => {
    const { client } = authenticatedClient(episodesFixture);
    await client.login('a@b.com', 'p');
    const result = await client.getInProgress();
    expect(result.episodes).toHaveLength(1);
  });

  it('getStarred returns parsed episodes', async () => {
    const { client } = authenticatedClient(episodesFixture);
    await client.login('a@b.com', 'p');
    const result = await client.getStarred();
    expect(result.episodes).toHaveLength(1);
  });

  it('getHistory returns parsed episodes', async () => {
    const { client } = authenticatedClient(episodesFixture);
    await client.login('a@b.com', 'p');
    const result = await client.getHistory();
    expect(result.episodes).toHaveLength(1);
  });

  it('getStats returns parsed stats', async () => {
    const { client } = authenticatedClient(statsFixture);
    await client.login('a@b.com', 'p');
    const result = await client.getStats();
    expect(result.timeListened).toBe(50000);
    expect(result.totalPodcasts).toBe(15);
  });

  it('search returns parsed results', async () => {
    const { client, fetch } = authenticatedClient(searchFixture);
    await client.login('a@b.com', 'p');
    const result = await client.search('science');
    expect(result.podcasts).toHaveLength(1);
    expect(result.podcasts[0].title).toBe('Science Weekly');
    const body = JSON.parse(fetch.mock.calls[1][1].body);
    expect(body.term).toBe('science');
  });

  it('getEpisodeNotes returns show notes string', async () => {
    const { client, fetch } = authenticatedClient(showNotesFixture);
    await client.login('a@b.com', 'p');
    const result = await client.getEpisodeNotes('ep-1');
    expect(result).toContain('show notes for episode 1');
    const body = JSON.parse(fetch.mock.calls[1][1].body);
    expect(body.uuid).toBe('ep-1');
  });

  it('getPodcast returns a parsed podcast', async () => {
    const { client, fetch } = authenticatedClient(
      subscriptionsFixture.podcasts[0],
    );
    await client.login('a@b.com', 'p');
    const result = await client.getPodcast('pod-1');
    expect(result.uuid).toBe('pod-1');
    const body = JSON.parse(fetch.mock.calls[1][1].body);
    expect(body.uuid).toBe('pod-1');
  });

  it('getEpisode returns a parsed episode', async () => {
    const { client, fetch } = authenticatedClient(episodesFixture.episodes[0]);
    await client.login('a@b.com', 'p');
    const result = await client.getEpisode('ep-1');
    expect(result.uuid).toBe('ep-1');
    expect(result.playingStatus).toBe('playing');
    const body = JSON.parse(fetch.mock.calls[1][1].body);
    expect(body.uuid).toBe('ep-1');
  });
});

function authenticatedClientMulti(
  responses: Array<{ body: object; status?: number }>,
) {
  const fetch = vi.fn();
  // First call is always login
  fetch.mockResolvedValueOnce({
    ok: true,
    status: 200,
    json: () => Promise.resolve(loginSuccess),
    text: () => Promise.resolve(JSON.stringify(loginSuccess)),
  });
  for (const r of responses) {
    const status = r.status ?? 200;
    fetch.mockResolvedValueOnce({
      ok: status >= 200 && status < 300,
      status,
      json: () => Promise.resolve(r.body),
      text: () => Promise.resolve(JSON.stringify(r.body)),
    });
  }
  return { fetch, client: new PocketCasts({ fetch }) };
}

describe('write operations', () => {
  it('subscribe sends correct request', async () => {
    const { client, fetch } = authenticatedClientMulti([{ body: {} }]);
    await client.login('a@b.com', 'p');
    await client.subscribe('pod-1');
    const [url, opts] = fetch.mock.calls[1];
    expect(url).toContain('/user/podcast/subscribe');
    expect(JSON.parse(opts.body).uuid).toBe('pod-1');
  });

  it('unsubscribe sends correct request', async () => {
    const { client, fetch } = authenticatedClientMulti([{ body: {} }]);
    await client.login('a@b.com', 'p');
    await client.unsubscribe('pod-1');
    const [url, opts] = fetch.mock.calls[1];
    expect(url).toContain('/user/podcast/unsubscribe');
    expect(JSON.parse(opts.body).uuid).toBe('pod-1');
  });

  it('starEpisode sends star=1 via sync endpoint', async () => {
    const { client, fetch } = authenticatedClientMulti([{ body: {} }]);
    await client.login('a@b.com', 'p');
    await client.starEpisode('pod-1', 'ep-1');
    const [url] = fetch.mock.calls[1];
    const body = JSON.parse(fetch.mock.calls[1][1].body);
    expect(url).toContain('/sync/update_episode');
    expect(body).toEqual({
      uuid: 'ep-1',
      podcast: 'pod-1',
      star: 1,
      status: 1,
    });
  });

  it('unstarEpisode sends star=0 via sync endpoint', async () => {
    const { client, fetch } = authenticatedClientMulti([{ body: {} }]);
    await client.login('a@b.com', 'p');
    await client.unstarEpisode('pod-1', 'ep-1');
    const body = JSON.parse(fetch.mock.calls[1][1].body);
    expect(body).toEqual({
      uuid: 'ep-1',
      podcast: 'pod-1',
      star: 0,
      status: 1,
    });
  });

  it('updatePlayingStatus maps string to 1-based status', async () => {
    const { client, fetch } = authenticatedClientMulti([{ body: {} }]);
    await client.login('a@b.com', 'p');
    await client.updatePlayingStatus('pod-1', 'ep-1', 'played');
    const body = JSON.parse(fetch.mock.calls[1][1].body);
    expect(body.status).toBe(3);
    expect(body.uuid).toBe('ep-1');
    expect(body.podcast).toBe('pod-1');
  });

  it('updatePlaybackPosition sends position and duration', async () => {
    const { client, fetch } = authenticatedClientMulti([{ body: {} }]);
    await client.login('a@b.com', 'p');
    await client.updatePlaybackPosition('pod-1', 'ep-1', 1234, 3600);
    const body = JSON.parse(fetch.mock.calls[1][1].body);
    expect(body.position).toBe(1234);
    expect(body.duration).toBe(3600);
    expect(body.uuid).toBe('ep-1');
    expect(body.podcast).toBe('pod-1');
  });
});

describe('discovery operations', () => {
  it('getTrending fetches from lists.pocketcasts.com without auth', async () => {
    const fetch = mockFetch(trendingFixture);
    const client = new PocketCasts({ fetch });
    const result = await client.getTrending();
    expect(result.podcasts).toHaveLength(1);
    expect(result.podcasts[0].title).toBe('Trending Show');
    expect(fetch.mock.calls[0][0]).toContain(
      'lists.pocketcasts.com/trending.json',
    );
  });

  it('getPopular fetches popular.json', async () => {
    const fetch = mockFetch(trendingFixture);
    const client = new PocketCasts({ fetch });
    await client.getPopular();
    expect(fetch.mock.calls[0][0]).toContain('/popular.json');
  });

  it('getFeatured fetches featured.json', async () => {
    const fetch = mockFetch(trendingFixture);
    const client = new PocketCasts({ fetch });
    await client.getFeatured();
    expect(fetch.mock.calls[0][0]).toContain('/featured.json');
  });
});
