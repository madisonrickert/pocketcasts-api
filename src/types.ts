import { z } from 'zod';

// --- Playing Status ---

const PLAYING_STATUS_MAP = { 0: 'unplayed', 2: 'playing', 3: 'played' } as const;
type PlayingStatusValue = keyof typeof PLAYING_STATUS_MAP;

export const PlayingStatusSchema = z
  .number()
  .refine((n): n is PlayingStatusValue => n in PLAYING_STATUS_MAP, {
    message: 'Invalid playing status',
  })
  .transform((n) => PLAYING_STATUS_MAP[n as PlayingStatusValue]);

export type PlayingStatus = 'unplayed' | 'playing' | 'played';

export const PLAYING_STATUS_TO_API: Record<PlayingStatus, number> = {
  unplayed: 0,
  playing: 2,
  played: 3,
};

// --- Podcast ---

export const PodcastSchema = z
  .object({
    uuid: z.string(),
    title: z.string(),
    author: z.string(),
    description: z.string().default(''),
    url: z.string(),
    thumbnail_url: z.string().optional(),
    language: z.string().optional(),
    categories: z.array(z.string()).optional(),
    media_type: z.string().optional(),
    sort_order: z.number().optional(),
  })
  .passthrough()
  .transform(({ thumbnail_url, media_type, sort_order, ...rest }) => ({
    ...rest,
    thumbnailUrl: thumbnail_url,
    mediaType: media_type,
    sortOrder: sort_order,
  }));

export type Podcast = z.output<typeof PodcastSchema>;

// --- Episode ---

export const EpisodeSchema = z
  .object({
    uuid: z.string(),
    title: z.string(),
    url: z.string().default(''),
    podcast_uuid: z.string(),
    podcast_title: z.string().optional(),
    duration: z.number().default(0),
    published_at: z.string().default(''),
    file_type: z.string().optional(),
    size: z.number().optional(),
    playing_status: PlayingStatusSchema,
    played_up_to: z.number().default(0),
    starred: z.union([z.boolean(), z.number().transform((n) => n === 1)]).default(false),
    is_deleted: z.union([z.boolean(), z.number().transform((n) => n === 1)]).default(false),
    is_video: z.union([z.boolean(), z.number().transform((n) => n === 1)]).default(false),
  })
  .passthrough()
  .transform(({ podcast_uuid, podcast_title, published_at, file_type, playing_status, played_up_to, is_deleted, is_video, ...rest }) => ({
    ...rest,
    podcastUuid: podcast_uuid,
    podcastTitle: podcast_title,
    publishedAt: published_at,
    fileType: file_type,
    playingStatus: playing_status,
    playedUpTo: played_up_to,
    isDeleted: is_deleted,
    isVideo: is_video,
  }));

export type Episode = z.output<typeof EpisodeSchema>;

// --- Search Result ---

export const SearchResultSchema = z
  .object({
    uuid: z.string(),
    title: z.string(),
    author: z.string().default(''),
    description: z.string().optional(),
    thumbnail_url: z.string().optional(),
  })
  .passthrough()
  .transform(({ thumbnail_url, ...rest }) => ({
    ...rest,
    thumbnailUrl: thumbnail_url,
  }));

export type SearchResult = z.output<typeof SearchResultSchema>;

// --- Listening Stats ---

export const ListeningStatsSchema = z
  .object({
    time_silence_removal: z.number().default(0),
    time_listened: z.number().default(0),
    time_skipping: z.number().default(0),
    time_intro_skipping: z.number().default(0),
    time_variable_speed: z.number().default(0),
    total_podcasts: z.number().default(0),
    total_episodes: z.number().default(0),
    started_at: z.string().default(''),
  })
  .passthrough()
  .transform((s) => ({
    ...s,
    timeSilenceRemoval: s.time_silence_removal,
    timeListened: s.time_listened,
    timeSkipping: s.time_skipping,
    timeIntroSkipping: s.time_intro_skipping,
    timeVariableSpeed: s.time_variable_speed,
    totalPodcasts: s.total_podcasts,
    totalEpisodes: s.total_episodes,
    startedAt: s.started_at,
  }));

export type ListeningStats = z.output<typeof ListeningStatsSchema>;

// --- Category ---

export const CategorySchema = z
  .object({
    name: z.string(),
    id: z.number(),
  })
  .passthrough();

export type Category = z.output<typeof CategorySchema>;

// --- Login Response ---

export const LoginResponseSchema = z.object({
  token: z.string(),
  uuid: z.string(),
});
