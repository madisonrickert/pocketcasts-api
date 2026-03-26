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
// The real API returns camelCase fields (podcastUuid, playingStatus, etc.)
// We accept both camelCase and snake_case for flexibility.

const boolOrNum = z.union([z.boolean(), z.number().transform((n) => n === 1)]).default(false);
const stringOrNum = z.union([z.number(), z.string().transform((s) => parseInt(s, 10) || 0)]).optional();

export const EpisodeSchema = z
  .object({
    uuid: z.string(),
    title: z.string(),
    url: z.string().default(''),
    // Accept both camelCase (real API) and snake_case
    podcastUuid: z.string().optional(),
    podcast_uuid: z.string().optional(),
    podcastTitle: z.string().optional(),
    podcast_title: z.string().optional(),
    duration: z.number().default(0),
    publishedAt: z.string().optional(),
    published_at: z.string().optional(),
    fileType: z.string().optional(),
    file_type: z.string().optional(),
    size: stringOrNum,
    playingStatus: PlayingStatusSchema.optional(),
    playing_status: PlayingStatusSchema.optional(),
    playedUpTo: z.number().optional(),
    played_up_to: z.number().optional(),
    starred: boolOrNum,
    isDeleted: boolOrNum,
    is_deleted: boolOrNum,
    isVideo: boolOrNum,
    is_video: boolOrNum,
  })
  .passthrough()
  .transform((e) => ({
    ...e,
    podcastUuid: e.podcastUuid ?? e.podcast_uuid ?? '',
    podcastTitle: e.podcastTitle ?? e.podcast_title,
    publishedAt: e.publishedAt ?? e.published_at ?? '',
    fileType: e.fileType ?? e.file_type,
    playingStatus: e.playingStatus ?? e.playing_status ?? ('unplayed' as const),
    playedUpTo: e.playedUpTo ?? e.played_up_to ?? 0,
    isDeleted: e.isDeleted || e.is_deleted || false,
    isVideo: e.isVideo || e.is_video || false,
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
// Real API returns camelCase. Accept both for flexibility.

export const ListeningStatsSchema = z
  .object({
    // camelCase (real API)
    timeSilenceRemoval: z.number().optional(),
    timeListened: z.number().optional(),
    timeSkipping: z.number().optional(),
    timeIntroSkipping: z.number().optional(),
    timeVariableSpeed: z.number().optional(),
    totalPodcasts: z.number().optional(),
    totalEpisodes: z.number().optional(),
    timesStartedAt: z.string().optional(),
    startedAt: z.string().optional(),
    // snake_case fallback
    time_silence_removal: z.number().optional(),
    time_listened: z.number().optional(),
    time_skipping: z.number().optional(),
    time_intro_skipping: z.number().optional(),
    time_variable_speed: z.number().optional(),
    total_podcasts: z.number().optional(),
    total_episodes: z.number().optional(),
    started_at: z.string().optional(),
  })
  .passthrough()
  .transform((s) => ({
    ...s,
    timeSilenceRemoval: s.timeSilenceRemoval ?? s.time_silence_removal ?? 0,
    timeListened: s.timeListened ?? s.time_listened ?? 0,
    timeSkipping: s.timeSkipping ?? s.time_skipping ?? 0,
    timeIntroSkipping: s.timeIntroSkipping ?? s.time_intro_skipping ?? 0,
    timeVariableSpeed: s.timeVariableSpeed ?? s.time_variable_speed ?? 0,
    totalPodcasts: s.totalPodcasts ?? s.total_podcasts ?? 0,
    totalEpisodes: s.totalEpisodes ?? s.total_episodes ?? 0,
    startedAt: s.timesStartedAt ?? s.startedAt ?? s.started_at ?? '',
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
