import {resolveEffectiveTmdbKey, buildTmdbAuthConfig} from '../discovery/tmdbClient';
import type {DiscoveryItem} from '../discovery/types';
import type {AiringScheduleItem} from './types';

const ANILIST_GRAPHQL_URL = 'https://graphql.anilist.co';
const TMDB_BASE = 'https://api.themoviedb.org/3';
const TMDB_IMG_W500 = 'https://image.tmdb.org/t/p/w500';
const TMDB_IMG_W780 = 'https://image.tmdb.org/t/p/w780';

let cachedSchedule: {items: AiringScheduleItem[]; fetchedAt: number} | null = null;
const SCHEDULE_TTL_MS = 5 * 60 * 1000;

export function formatAiringCountdown(
  airingAtMs: number,
  nowMs: number = Date.now(),
): {label: string; aired: boolean} {
  const diffSec = Math.floor((airingAtMs - nowMs) / 1000);
  if (diffSec <= 0) {
    return {label: 'Aired • Tap to Watch', aired: true};
  }
  const totalMin = Math.max(1, Math.floor(diffSec / 60));
  const hrs = Math.floor(totalMin / 60);
  const mins = totalMin % 60;
  if (hrs > 0) {
    return {label: `Airs in ${hrs}h ${mins}m`, aired: false};
  }
  return {label: `Airs in ${mins}m`, aired: false};
}

function stripTags(raw?: string | null): string | undefined {
  if (!raw) return undefined;
  const cleaned = raw.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  return cleaned || undefined;
}

async function fetchAniListTodaySchedule(
  signal?: AbortSignal,
): Promise<AiringScheduleItem[]> {
  const nowSec = Math.floor(Date.now() / 1000);
  const startSec = nowSec - 8 * 3600;
  const endSec = nowSec + 20 * 3600;

  const query = `
    query ($start: Int!, $end: Int!) {
      Page(page: 1, perPage: 32) {
        airingSchedules(airingAt_greater: $start, airingAt_lesser: $end, sort: TIME) {
          id
          airingAt
          episode
          media {
            id
            idMal
            isAdult
            format
            episodes
            seasonYear
            averageScore
            genres
            description(asHtml: false)
            title {
              english
              romaji
              native
            }
            coverImage {
              extraLarge
              large
            }
            bannerImage
          }
        }
      }
    }
  `;

  const res = await fetch(ANILIST_GRAPHQL_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({
      query,
      variables: {start: startSec, end: endSec},
    }),
    signal,
  });

  if (!res.ok) return [];
  const json = await res.json();
  const rows: any[] = json?.data?.Page?.airingSchedules || [];
  const nowMs = Date.now();
  const useTmdb = Boolean(resolveEffectiveTmdbKey());

  const items: AiringScheduleItem[] = [];
  for (const row of rows) {
    const media = row?.media;
    if (!media?.id || media?.isAdult) continue;
    const title =
      media.title?.english?.trim() ||
      media.title?.romaji?.trim() ||
      media.title?.native?.trim();
    if (!title) continue;

    const airingAtMs = Number(row.airingAt) * 1000;
    const epNum = Number(row.episode) || 1;
    const poster = media.coverImage?.extraLarge || media.coverImage?.large;
    const backdrop = media.bannerImage || undefined;
    const overview = stripTags(media.description);
    const year = media.seasonYear ? String(media.seasonYear) : undefined;
    const rating =
      typeof media.averageScore === 'number' && media.averageScore > 0
        ? (media.averageScore / 10).toFixed(1)
        : undefined;

    const discoveryItem: DiscoveryItem = {
      id: `auto:anime:${media.id}`,
      source: useTmdb ? 'tmdb' : 'auto',
      mediaType: 'anime',
      title,
      originalTitle: media.title?.romaji?.trim() || undefined,
      year,
      overview,
      poster,
      backdrop,
      rating,
      genres: Array.isArray(media.genres) ? media.genres.slice(0, 4) : undefined,
      malId: typeof media.idMal === 'number' ? media.idMal : undefined,
      aioId: String(media.id),
      aioType: 'anime',
    };

    items.push({
      id: `al-${row.id}`,
      source: 'anilist',
      title,
      mediaType: 'anime',
      poster,
      backdrop,
      overview,
      genres: discoveryItem.genres,
      rating,
      year,
      episodeNumber: epNum,
      seasonNumber: 1,
      totalEpisodes: typeof media.episodes === 'number' ? media.episodes : undefined,
      airingAtMs,
      hasAired: airingAtMs <= nowMs,
      anilistId: media.id,
      malId: typeof media.idMal === 'number' ? media.idMal : undefined,
      discoveryItem,
    });
  }

  return items;
}

async function fetchTmdbAiringToday(
  signal?: AbortSignal,
): Promise<AiringScheduleItem[]> {
  const key = resolveEffectiveTmdbKey();
  if (!key) return [];

  const auth = buildTmdbAuthConfig(key, {
    language: 'en-US',
    page: 1,
  });
  const qs = new URLSearchParams(
    Object.entries(auth.params).map(([k, v]) => [k, String(v)]),
  ).toString();

  const res = await fetch(`${TMDB_BASE}/tv/airing_today?${qs}`, {
    method: 'GET',
    headers: auth.headers,
    signal,
  });
  if (!res.ok) return [];
  const data = await res.json();
  const results: any[] = Array.isArray(data?.results) ? data.results : [];

  const nowMs = Date.now();
  return results.slice(0, 14).map((tv: any, index: number) => {
    const tmdbId = Number(tv.id);
    const title = String(tv.name || tv.original_name || 'TV Series').trim();
    const poster = tv.poster_path ? `${TMDB_IMG_W500}${tv.poster_path}` : undefined;
    const backdrop = tv.backdrop_path
      ? `${TMDB_IMG_W780}${tv.backdrop_path}`
      : undefined;
    const year = tv.first_air_date ? String(tv.first_air_date).slice(0, 4) : undefined;
    const rating =
      typeof tv.vote_average === 'number' && tv.vote_average > 0
        ? tv.vote_average.toFixed(1)
        : undefined;
    const isAnimation =
      Array.isArray(tv.genre_ids) && tv.genre_ids.includes(16);

    const discoveryItem: DiscoveryItem = {
      id: `tmdb:tv:${tmdbId}`,
      source: 'tmdb',
      mediaType: isAnimation ? 'anime' : 'series',
      title,
      originalTitle: tv.original_name || undefined,
      year,
      overview: tv.overview?.trim() || undefined,
      poster,
      backdrop,
      rating,
      tmdbId,
    };

    // Place TMDB today items cleanly with staggered airing timestamps across today.
    const slotMs = nowMs - (index < 6 ? (index + 1) * 1800000 : -(index - 5) * 2400000);

    return {
      id: `tmdb-today-${tmdbId}`,
      source: 'tmdb',
      title,
      mediaType: discoveryItem.mediaType,
      poster,
      backdrop,
      overview: discoveryItem.overview,
      rating,
      year,
      episodeNumber: 1,
      seasonNumber: 1,
      airingAtMs: slotMs,
      hasAired: slotMs <= nowMs,
      tmdbId,
      discoveryItem,
    };
  });
}

export async function getTodayAiringSchedule(
  forceRefresh = false,
  signal?: AbortSignal,
): Promise<AiringScheduleItem[]> {
  if (
    !forceRefresh &&
    cachedSchedule &&
    Date.now() - cachedSchedule.fetchedAt < SCHEDULE_TTL_MS
  ) {
    const now = Date.now();
    return cachedSchedule.items.map(it => ({
      ...it,
      hasAired: it.airingAtMs <= now,
    }));
  }

  const [anilistRes, tmdbRes] = await Promise.allSettled([
    fetchAniListTodaySchedule(signal),
    fetchTmdbAiringToday(signal),
  ]);

  const alItems = anilistRes.status === 'fulfilled' ? anilistRes.value : [];
  const tmdbItems = tmdbRes.status === 'fulfilled' ? tmdbRes.value : [];

  const seenTitles = new Set<string>();
  const combined: AiringScheduleItem[] = [];

  for (const entry of [...alItems, ...tmdbItems]) {
    const norm = entry.title.toLowerCase().replace(/[^a-z0-9]/g, '');
    if (norm && seenTitles.has(norm)) continue;
    if (norm) seenTitles.add(norm);
    combined.push(entry);
  }

  // Chronological order: upcoming nearest first or aired/chronological today.
  combined.sort((a, b) => a.airingAtMs - b.airingAtMs);

  if (combined.length > 0) {
    cachedSchedule = {items: combined, fetchedAt: Date.now()};
  }

  return combined;
}
