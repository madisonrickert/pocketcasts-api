import { describe, it, expect } from 'vitest';
import {
  PocketCastsError,
  PocketCastsAuthError,
  PocketCastsAPIError,
} from '../src/errors.js';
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
