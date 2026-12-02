import axios from 'axios';
import Constants from 'expo-constants';
import {settingsStorage} from '../storage/SettingsStorage';
import {MemoryTtlCache} from './cache';
import type {
  DiscoveryCatalogRow,
  DiscoveryItem,
  DiscoveryMediaType,
  DiscoverySeason,
  DiscoveryTestResult,
} from './types';

const TMDB_BASE = 'https://api.themoviedb.org/3';
const TMDB_IMG_W500 = 'https://image.tmdb.org/t/p/w500';
const TMDB_IMG_W780 = 'https://image.tmdb.org/t/p/w780';
const TMDB_IMG_ORIGINAL = 'https://image.tmdb.org/t/p/original';

const catalogCache = new MemoryTtlCache<DiscoveryCatalogRow[]>(20);
const searchCache = new MemoryTtlCache<DiscoveryItem[]>(60);
const detailCache = new MemoryTtlCache<DiscoveryItem>(100);

const HOME_TTL_MS = 10 * 60 * 1000;
const SEARCH_TTL_MS = 5 * 60 * 1000;
const DETAIL_TTL_MS = 15 * 60 * 1000;

const GENRE_MAP: Record<number, string> = {
  12: 'Adventure',
  14: 'Fantasy',
  16: 'Animation',
  18: 'Drama',
  27: 'Horror',
  28: 'Action',
  35: 'Comedy',
  36: 'History',
  37: 'Western',
  53: 'Thriller',
  80: 'Crime',
  99: 'Documentary',
  878: 'Sci-Fi',
  9648: 'Mystery',
  10402: 'Music',
  10749: 'Romance',
  10751: 'Family',
  10752: 'War',
  10759: 'Action & Adventure',
  10762: 'Kids',
  10765: 'Sci-Fi & Fantasy',
  10768: 'War & Politics',
};

export function resolveEffectiveTmdbKey(overrideKey?: string): string {
  const custom = (overrideKey !== undefined ? overrideKey : settingsStorage.getTmdbApiKey()).trim();
  if (custom) return custom;
  return String(Constants.expoConfig?.extra?.tmdbApiKey || '').trim();
}

function buildAuthConfig(rawKey: string, params: Record<string, string | number | boolean> = {}) {
  const isBearer = rawKey.includes('.') || rawKey.startsWith('eyJ') || rawKey.length >= 48;
  return isBearer
    ? {
        headers: {Authorization: `Bearer ${rawKey}`},
        params,
      }
    : {
        headers: undefined,
        params: {api_key: rawKey, ...params},
      };
}

async function tmdbGet<T = any>(
  path: string,
  params: Record<string, string | number | boolean> = {},
  signal?: AbortSignal,
  keyOverride?: string,
): Promise<T> {
  const key = resolveEffectiveTmdbKey(keyOverride);
  if (!key) {
    throw new Error('Add a TMDB API v3 key or v4 Read Access Token in Discovery Settings.');
  }
  const auth = buildAuthConfig(key, {language: 'en-US', ...params});
  const res = await axios.get<T>(`${TMDB_BASE}${path}`, {
    params: auth.params,
    headers: auth.headers,
    signal,
    timeout: 10000,
  });
  return res.data;
}

function imgUrl(path: string | null | undefined, size: 'w500' | 'w780' | 'original' = 'w500'): string | undefined {
  if (!path) return undefined;
  if (path.startsWith('http')) return path;
  const base =
    size === 'original' ? TMDB_IMG_ORIGINAL : size === 'w780' ? TMDB_IMG_W780 : TMDB_IMG_W500;
  return `${base}${path}`;
}

function resolveMediaType(
  rawType: 'movie' | 'tv',
  genreIds?: number[],
  originalLanguage?: string,
  originCountries?: string[],
): DiscoveryMediaType {
  const isAnimation = genreIds?.includes(16);
  const isJapanese =
    originalLanguage === 'ja' || Boolean(originCountries?.includes('JP'));
  if (isAnimation && isJapanese) {
    return 'anime';
  }
  return rawType === 'tv' ? 'series' : 'movie';
}

function mapTmdbListItem(raw: any, forcedType?: 'movie' | 'tv'): DiscoveryItem | null {
  const rawType: 'movie' | 'tv' | null =
    forcedType ?? (raw.media_type === 'tv' || raw.media_type === 'movie' ? raw.media_type : null);
  if (!rawType) return null;

  const title = (rawType === 'tv' ? raw.name || raw.original_name : raw.title || raw.original_title)?.trim();
  if (!title) return null;

  const originalTitle = (
    rawType === 'tv' ? raw.original_name : raw.original_title
  )?.trim();
  const dateStr: string | undefined = rawType === 'tv' ? raw.first_air_date : raw.release_date;
  const year = dateStr && dateStr.length >= 4 ? dateStr.slice(0, 4) : undefined;
  const genreIds: number[] = Array.isArray(raw.genre_ids) ? raw.genre_ids : [];
  const genres = genreIds.map(id => GENRE_MAP[id]).filter(Boolean);
  const ratingValue = typeof raw.vote_average === 'number' && raw.vote_average > 0
    ? raw.vote_average.toFixed(1)
    : undefined;

  return {
    id: `tmdb:${rawType}:${raw.id}`,
    source: 'tmdb',
    mediaType: resolveMediaType(rawType, genreIds, raw.original_language, raw.origin_country),
    title,
    originalTitle: originalTitle && originalTitle !== title ? originalTitle : undefined,
    year,
    overview: raw.overview?.trim() || undefined,
    poster: imgUrl(raw.poster_path, 'w500'),
    backdrop: imgUrl(raw.backdrop_path, 'w780') || imgUrl(raw.poster_path, 'w780'),
    rating: ratingValue,
    genres: genres.length ? genres : undefined,
    tmdbId: Number(raw.id),
  };
}

export async function testTmdbConnection(keyOverride?: string): Promise<DiscoveryTestResult> {
  const effectiveKey = resolveEffectiveTmdbKey(keyOverride);
  if (!effectiveKey) {
    return {ok: false, message: 'No TMDB API key or Read Token configured.'};
  }
  try {
    const data = await tmdbGet<any>('/trending/all/day', {page: 1}, undefined, effectiveKey);
    const count = Array.isArray(data?.results) ? data.results.length : 0;
    return {
      ok: true,
      message: `Connected to TMDB (${count} trending items loaded).`,
    };
  } catch (err: any) {
    const status = err?.response?.status;
    const msg =
      status === 401
        ? 'Invalid TMDB API key or Read Access Token (401).'
        : err?.message || 'Failed to connect to TMDB.';
    return {ok: false, message: msg};
  }
}

export async function getTmdbHomeCatalogs(signal?: AbortSignal): Promise<DiscoveryCatalogRow[]> {
  const key = resolveEffectiveTmdbKey();
  const cacheKey = `tmdb:home:${key.slice(-8)}`;
  const cached = catalogCache.get(cacheKey);
  if (cached) return cached;

  const [trendingRes, popularMoviesRes, popularTvRes, topRatedRes, animeTvRes] =
    await Promise.all([
      tmdbGet<any>('/trending/all/day', {page: 1}, signal),
      tmdbGet<any>('/movie/popular', {page: 1}, signal),
      tmdbGet<any>('/tv/popular', {page: 1}, signal),
      tmdbGet<any>('/movie/top_rated', {page: 1}, signal),
      tmdbGet<any>(
        '/discover/tv',
        {
          with_genres: 16,
          with_original_language: 'ja',
          sort_by: 'popularity.desc',
          page: 1,
        },
        signal,
      ),
    ]);

  const toItems = (arr: any[], forcedType?: 'movie' | 'tv'): DiscoveryItem[] =>
    (arr ?? [])
      .map(entry => mapTmdbListItem(entry, forcedType))
      .filter((item): item is DiscoveryItem => Boolean(item));

  const rows: DiscoveryCatalogRow[] = [
    {
      id: 'tmdb-trending',
      title: 'Trending Now',
      items: toItems(trendingRes?.results),
    },
    {
      id: 'tmdb-popular-movies',
      title: 'Popular Movies',
      mediaType: 'movie',
      items: toItems(popularMoviesRes?.results, 'movie'),
    },
    {
      id: 'tmdb-popular-tv',
      title: 'Popular Series',
      mediaType: 'series',
      items: toItems(popularTvRes?.results, 'tv'),
    },
    {
      id: 'tmdb-top-rated',
      title: 'Top Rated Movies',
      mediaType: 'movie',
      items: toItems(topRatedRes?.results, 'movie'),
    },
    {
      id: 'tmdb-anime',
      title: 'Popular Anime',
      mediaType: 'anime',
      items: toItems(animeTvRes?.results, 'tv').map(it => ({...it, mediaType: 'anime'})),
    },
  ].filter(row => row.items.length > 0);

  catalogCache.set(cacheKey, rows, HOME_TTL_MS);
  return rows;
}

export async function searchTmdb(query: string, signal?: AbortSignal): Promise<DiscoveryItem[]> {
  const clean = query.trim();
  if (clean.length < 2) return [];
  const key = resolveEffectiveTmdbKey();
  const cacheKey = `tmdb:search:${key.slice(-8)}:${clean.toLowerCase()}`;
  const cached = searchCache.get(cacheKey);
  if (cached) return cached;

  const data = await tmdbGet<any>('/search/multi', {query: clean, include_adult: false, page: 1}, signal);
  const items = (data?.results ?? [])
    .map((entry: any) => mapTmdbListItem(entry))
    .filter((item: DiscoveryItem | null): item is DiscoveryItem => Boolean(item));

  searchCache.set(cacheKey, items, SEARCH_TTL_MS);
  return items;
}

export async function getTmdbDetails(
  item: DiscoveryItem,
  signal?: AbortSignal,
): Promise<DiscoveryItem> {
  const tmdbType: 'movie' | 'tv' = item.mediaType === 'movie' ? 'movie' : 'tv';
  const idPart = item.tmdbId || Number(item.id.split(':').pop());
  if (!Number.isFinite(idPart) || !idPart) return item;

  const cacheKey = `tmdb:detail:${tmdbType}:${idPart}`;
  const cached = detailCache.get(cacheKey);
  if (cached) return cached;

  const data = await tmdbGet<any>(
    `/${tmdbType}/${idPart}`,
    {
      append_to_response: 'external_ids,alternative_titles,images',
      include_image_language: 'en,null',
    },
    signal,
  );

  const genres: string[] = Array.isArray(data.genres)
    ? data.genres.map((g: any) => g.name).filter(Boolean)
    : item.genres ?? [];
  const altList: string[] = Array.isArray(
    tmdbType === 'tv' ? data.alternative_titles?.results : data.alternative_titles?.titles,
  )
    ? (tmdbType === 'tv' ? data.alternative_titles.results : data.alternative_titles.titles)
        .map((t: any) => t?.title?.trim())
        .filter(Boolean)
        .slice(0, 6)
    : [];

  const logoPath = data.images?.logos?.[0]?.file_path;
  const runtimeMin =
    tmdbType === 'movie'
      ? data.runtime
      : Array.isArray(data.episode_run_time)
        ? data.episode_run_time[0]
        : undefined;

  const seasons: DiscoverySeason[] | undefined =
    tmdbType === 'tv' && Array.isArray(data.seasons)
      ? data.seasons
          .filter((s: any) => s.season_number >= 0)
          .map((s: any) => ({
            seasonNumber: s.season_number,
            name: s.name || `Season ${s.season_number}`,
            episodeCount: s.episode_count || 0,
            poster: imgUrl(s.poster_path, 'w500'),
          }))
      : undefined;

  const rawDate: string | undefined = tmdbType === 'tv' ? data.first_air_date : data.release_date;
  const year = rawDate && rawDate.length >= 4 ? rawDate.slice(0, 4) : item.year;
  const rating =
    typeof data.vote_average === 'number' && data.vote_average > 0
      ? data.vote_average.toFixed(1)
      : item.rating;

  const originalTitle = (
    tmdbType === 'tv' ? data.original_name : data.original_title
  )?.trim();

  const enriched: DiscoveryItem = {
    ...item,
    title: (tmdbType === 'tv' ? data.name : data.title)?.trim() || item.title,
    originalTitle:
      originalTitle && originalTitle !== item.title ? originalTitle : item.originalTitle,
    alternateTitles: altList.length ? altList : item.alternateTitles,
    year,
    overview: data.overview?.trim() || item.overview,
    poster: imgUrl(data.poster_path, 'w500') || item.poster,
    backdrop: imgUrl(data.backdrop_path, 'original') || item.backdrop || item.poster,
    logo: imgUrl(logoPath, 'w500'),
    rating,
    genres: genres.length ? genres : item.genres,
    runtime: runtimeMin ? `${runtimeMin} min` : item.runtime,
    imdbId: data.external_ids?.imdb_id || item.imdbId,
    tmdbId: idPart,
    seasons,
  };

  detailCache.set(cacheKey, enriched, DETAIL_TTL_MS);
  return enriched;
}

export function clearTmdbDiscoveryCache(): void {
  catalogCache.clear();
  searchCache.clear();
  detailCache.clear();
}
