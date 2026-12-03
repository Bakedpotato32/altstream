import axios from 'axios';
import Constants from 'expo-constants';
import {settingsStorage} from '../storage/SettingsStorage';
import {MemoryTtlCache} from './cache';
import {formatDiscoveryError} from './httpError';
import type {
  DiscoveryCast,
  DiscoveryCatalogRow,
  DiscoveryEpisode,
  DiscoveryItem,
  DiscoveryMediaType,
  DiscoverySeason,
  DiscoveryTestResult,
  DiscoveryTrailer,
} from './types';

const TMDB_BASE = 'https://api.themoviedb.org/3';
const TMDB_IMG_W500 = 'https://image.tmdb.org/t/p/w500';
const TMDB_IMG_W780 = 'https://image.tmdb.org/t/p/w780';
const TMDB_IMG_ORIGINAL = 'https://image.tmdb.org/t/p/original';

const catalogCache = new MemoryTtlCache<DiscoveryCatalogRow[]>(20);
const searchCache = new MemoryTtlCache<DiscoveryItem[]>(60);
const detailCache = new MemoryTtlCache<DiscoveryItem>(100);
const seasonCache = new MemoryTtlCache<DiscoveryEpisode[]>(160);
const externalFindCache = new MemoryTtlCache<{tmdbId: number; tmdbType: 'movie' | 'tv'} | null>(120);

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
  const custom = (
    overrideKey !== undefined ? overrideKey : settingsStorage.getTmdbApiKey()
  ).trim();
  if (custom) return custom;
  return String(Constants.expoConfig?.extra?.tmdbApiKey || '').trim();
}

export function buildTmdbAuthConfig(
  rawKey: string,
  params: Record<string, string | number | boolean> = {},
): {
  headers?: Record<string, string>;
  params: Record<string, string | number | boolean>;
} {
  const trimmed = rawKey.trim();
  const isBearer = trimmed.includes('.') || trimmed.length > 60;
  if (isBearer) {
    return {
      headers: {Authorization: `Bearer ${trimmed}`},
      params,
    };
  }
  return {
    params: {api_key: trimmed, ...params},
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
    throw new Error(
      'Add a TMDB API v3 key or v4 Read Access Token in Discovery Settings.',
    );
  }
  const auth = buildTmdbAuthConfig(key, {language: 'en-US', ...params});
  try {
    const res = await axios.get<T>(`${TMDB_BASE}${path}`, {
      params: auth.params,
      ...(auth.headers ? {headers: auth.headers} : {}),
      signal,
      timeout: 10000,
    });
    return res.data;
  } catch (err: any) {
    if (err?.name === 'CanceledError' || err?.code === 'ERR_CANCELED') {
      throw err;
    }
    const wrapped: any = new Error(formatDiscoveryError(err, 'TMDB'));
    wrapped.response = err?.response;
    wrapped.code = err?.code;
    throw wrapped;
  }
}

function imgUrl(
  path: string | null | undefined,
  size: 'w500' | 'w780' | 'original' = 'w500',
): string | undefined {
  if (!path) return undefined;
  if (path.startsWith('http')) return path;
  const base =
    size === 'original'
      ? TMDB_IMG_ORIGINAL
      : size === 'w780'
        ? TMDB_IMG_W780
        : TMDB_IMG_W500;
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

function mapTmdbListItem(
  raw: any,
  forcedType?: 'movie' | 'tv',
): DiscoveryItem | null {
  const rawType: 'movie' | 'tv' | null =
    forcedType ??
    (raw.media_type === 'tv' || raw.media_type === 'movie'
      ? raw.media_type
      : null);
  if (!rawType) return null;

  const title = (
    rawType === 'tv'
      ? raw.name || raw.original_name
      : raw.title || raw.original_title
  )?.trim();
  if (!title) return null;

  const originalTitle = (
    rawType === 'tv' ? raw.original_name : raw.original_title
  )?.trim();
  const dateStr: string | undefined =
    rawType === 'tv' ? raw.first_air_date : raw.release_date;
  const year = dateStr && dateStr.length >= 4 ? dateStr.slice(0, 4) : undefined;
  const genreIds: number[] = Array.isArray(raw.genre_ids) ? raw.genre_ids : [];
  const genres = genreIds.map(id => GENRE_MAP[id]).filter(Boolean);
  const ratingValue =
    typeof raw.vote_average === 'number' && raw.vote_average > 0
      ? raw.vote_average.toFixed(1)
      : undefined;

  return {
    id: `tmdb:${rawType}:${raw.id}`,
    source: 'tmdb',
    mediaType: resolveMediaType(
      rawType,
      genreIds,
      raw.original_language,
      raw.origin_country,
    ),
    title,
    originalTitle:
      originalTitle && originalTitle !== title ? originalTitle : undefined,
    year,
    overview: raw.overview?.trim() || undefined,
    poster: imgUrl(raw.poster_path, 'w500'),
    backdrop:
      imgUrl(raw.backdrop_path, 'w780') || imgUrl(raw.poster_path, 'w780'),
    rating: ratingValue,
    genres: genres.length ? genres : undefined,
    tmdbId: Number(raw.id),
  };
}

export async function testTmdbConnection(
  keyOverride?: string,
): Promise<DiscoveryTestResult> {
  const effectiveKey = resolveEffectiveTmdbKey(keyOverride);
  if (!effectiveKey) {
    return {ok: false, message: 'No TMDB API key or Read Token configured.'};
  }
  const authModeLabel =
    effectiveKey.includes('.') || effectiveKey.length > 60
      ? 'v4 Bearer'
      : 'v3 api_key';
  try {
    const data = await tmdbGet<any>(
      '/trending/all/day',
      {page: 1},
      undefined,
      effectiveKey,
    );
    const count = Array.isArray(data?.results) ? data.results.length : 0;
    return {
      ok: true,
      message: `Connected to TMDB (${authModeLabel}, ${count} trending titles loaded).`,
    };
  } catch (err: any) {
    return {ok: false, message: err?.message || 'Failed to connect to TMDB.'};
  }
}

function pickBestTmdbLogoUrl(images: any): string | undefined {
  const logos: any[] = Array.isArray(images?.logos) ? images.logos : [];
  if (logos.length === 0) return undefined;

  const scoreLogo = (logo: any) => {
    const lang = logo?.iso_639_1;
    const langScore = lang === 'en' ? 300 : lang == null ? 150 : 0;
    const pathLower = String(logo?.file_path || '').toLowerCase();
    const pngBonus = pathLower.endsWith('.png') ? 100 : pathLower.endsWith('.svg') ? -50 : 20;
    const voteScore = typeof logo?.vote_average === 'number' ? logo.vote_average * 10 : 0;
    return langScore + pngBonus + voteScore;
  };

  const best = [...logos]
    .filter(l => typeof l?.file_path === 'string' && l.file_path.trim().length > 0)
    .sort((a, b) => scoreLogo(b) - scoreLogo(a))[0];

  if (!best?.file_path) return undefined;
  const cleanPath = String(best.file_path).replace(/\.svg$/i, '.png');
  return imgUrl(cleanPath, 'w500');
}

export async function getTmdbHomeCatalogs(
  signal?: AbortSignal,
): Promise<DiscoveryCatalogRow[]> {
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

  const trendingItems = toItems(trendingRes?.results);
  // Pre-fetch clean transparent PNG title logos for Hero showcase cards
  const heroLogoResults = await Promise.allSettled(
    trendingItems.slice(0, 6).map(async item => {
      if (!item.tmdbId) return undefined;
      const tmdbType = item.mediaType === 'movie' ? 'movie' : 'tv';
      const imgs = await tmdbGet<any>(
        `/${tmdbType}/${item.tmdbId}/images`,
        {include_image_language: 'en,null'},
        signal,
      );
      return pickBestTmdbLogoUrl(imgs);
    }),
  );
  heroLogoResults.forEach((res, idx) => {
    if (res.status === 'fulfilled' && res.value && trendingItems[idx]) {
      trendingItems[idx] = {
        ...trendingItems[idx],
        logo: res.value,
        logoUrl: res.value,
      };
    }
  });

  const candidateRows: DiscoveryCatalogRow[] = [
    {
      id: 'tmdb-trending',
      title: 'Trending Now',
      items: trendingItems,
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
      items: toItems(animeTvRes?.results, 'tv').map(it => ({
        ...it,
        mediaType: 'anime' as const,
      })),
    },
  ];
  const rows: DiscoveryCatalogRow[] = candidateRows.filter(
    row => row.items.length > 0,
  );

  catalogCache.set(cacheKey, rows, HOME_TTL_MS);
  return rows;
}

export async function searchTmdb(
  query: string,
  signal?: AbortSignal,
): Promise<DiscoveryItem[]> {
  const clean = query.trim();
  if (clean.length < 2) return [];
  const key = resolveEffectiveTmdbKey();
  const cacheKey = `tmdb:search:${key.slice(-8)}:${clean.toLowerCase()}`;
  const cached = searchCache.get(cacheKey);
  if (cached) return cached;

  const data = await tmdbGet<any>(
    '/search/multi',
    {query: clean, include_adult: false, page: 1},
    signal,
  );
  const items = (data?.results ?? [])
    .map((entry: any) => mapTmdbListItem(entry))
    .filter((item: DiscoveryItem | null): item is DiscoveryItem =>
      Boolean(item),
    );

  searchCache.set(cacheKey, items, SEARCH_TTL_MS);
  return items;
}

function extractCertification(
  data: any,
  tmdbType: 'movie' | 'tv',
): string | undefined {
  if (tmdbType === 'movie') {
    const entries: any[] = data?.release_dates?.results ?? [];
    const preferred =
      entries.find(e => e.iso_3166_1 === 'US') ??
      entries.find(e => e.iso_3166_1 === 'GB') ??
      entries[0];
    const match = preferred?.release_dates?.find((r: any) =>
      String(r?.certification || '').trim(),
    );
    return match?.certification?.trim() || undefined;
  }
  const entries: any[] = data?.content_ratings?.results ?? [];
  const preferred =
    entries.find(e => e.iso_3166_1 === 'US') ??
    entries.find(e => e.iso_3166_1 === 'GB') ??
    entries[0];
  return preferred?.rating?.trim() || undefined;
}

function extractCast(data: any): DiscoveryCast[] | undefined {
  const rawCast: any[] = data?.credits?.cast ?? [];
  if (!Array.isArray(rawCast) || rawCast.length === 0) return undefined;
  const mapped: DiscoveryCast[] = [];
  for (const c of rawCast.slice(0, 16)) {
    const name = String(c?.name || '').trim();
    if (!name) continue;
    mapped.push({
      id: String(c.id ?? name),
      name,
      character: c?.character?.trim() || undefined,
      profileUrl: imgUrl(c?.profile_path, 'w500'),
    });
  }
  return mapped.length > 0 ? mapped : undefined;
}

function extractTrailers(data: any): DiscoveryTrailer[] | undefined {
  const rawVideos: any[] = data?.videos?.results ?? [];
  if (!Array.isArray(rawVideos) || rawVideos.length === 0) return undefined;

  const weight = (v: any) => {
    const type = String(v?.type || '').toLowerCase();
    const base =
      type === 'trailer' ? 30 : type === 'teaser' ? 20 : type === 'clip' ? 10 : 0;
    return base + (v?.official ? 5 : 0);
  };

  const yt = rawVideos
    .filter(v => v?.site === 'YouTube' && v?.key)
    .sort((a, b) => weight(b) - weight(a))
    .slice(0, 5)
    .map(v => ({
      id: String(v.id ?? v.key),
      name: String(v.name || v.type || 'Trailer').trim(),
      site: 'YouTube',
      key: String(v.key).trim(),
      type: v.type || 'Trailer',
      url: `https://www.youtube.com/watch?v=${String(v.key).trim()}`,
    }));

  return yt.length > 0 ? yt : undefined;
}

export async function getTmdbDetails(
  item: DiscoveryItem,
  signal?: AbortSignal,
): Promise<DiscoveryItem> {
  const tmdbType: 'movie' | 'tv' = item.mediaType === 'movie' ? 'movie' : 'tv';
  let idPart = item.tmdbId || Number(item.id.split(':').pop());
  if ((!Number.isFinite(idPart) || !idPart) && resolveEffectiveTmdbKey()) {
    try {
      const candidates = await searchTmdb(item.title, signal);
      const preferred =
        candidates.find(c =>
          tmdbType === 'movie' ? c.mediaType === 'movie' : c.mediaType !== 'movie',
        ) ?? candidates[0];
      if (preferred?.tmdbId) {
        idPart = preferred.tmdbId;
      }
    } catch {}
  }
  if (!Number.isFinite(idPart) || !idPart) return item;

  const cacheKey = `tmdb:detail:${tmdbType}:${idPart}`;
  const cached = detailCache.get(cacheKey);
  if (cached) return cached;

  const append =
    tmdbType === 'movie'
      ? 'external_ids,alternative_titles,credits,videos,recommendations,images,release_dates'
      : 'external_ids,alternative_titles,credits,videos,recommendations,images,content_ratings';

  const data = await tmdbGet<any>(
    `/${tmdbType}/${idPart}`,
    {
      append_to_response: append,
      include_image_language: 'en,null',
    },
    signal,
  );

  const genres: string[] = Array.isArray(data.genres)
    ? data.genres.map((g: any) => g.name).filter(Boolean)
    : item.genres ?? [];
  const altList: string[] = Array.isArray(
    tmdbType === 'tv'
      ? data.alternative_titles?.results
      : data.alternative_titles?.titles,
  )
    ? (tmdbType === 'tv'
        ? data.alternative_titles.results
        : data.alternative_titles.titles
      )
        .map((t: any) => t?.title?.trim())
        .filter(Boolean)
        .slice(0, 6)
    : [];

  const resolvedLogoUrl = pickBestTmdbLogoUrl(data.images);
  const runtimeMin =
    tmdbType === 'movie'
      ? data.runtime
      : Array.isArray(data.episode_run_time)
        ? data.episode_run_time[0]
        : data.last_episode_to_air?.runtime;

  const seasons: DiscoverySeason[] | undefined =
    tmdbType === 'tv' && Array.isArray(data.seasons)
      ? data.seasons
          .filter((s: any) => s.season_number >= 0)
          .sort((a: any, b: any) => {
            if (a.season_number === 0 && b.season_number !== 0) return 1;
            if (b.season_number === 0 && a.season_number !== 0) return -1;
            return a.season_number - b.season_number;
          })
          .map((s: any) => ({
            seasonNumber: s.season_number,
            name: s.name || (s.season_number === 0 ? 'Specials' : `Season ${s.season_number}`),
            episodeCount: s.episode_count || 0,
            poster: imgUrl(s.poster_path, 'w500'),
            overview: s.overview?.trim() || undefined,
            airDate: s.air_date || undefined,
          }))
      : undefined;

  const rawDate: string | undefined =
    tmdbType === 'tv' ? data.first_air_date : data.release_date;
  const year =
    rawDate && rawDate.length >= 4 ? rawDate.slice(0, 4) : item.year;
  const rating =
    typeof data.vote_average === 'number' && data.vote_average > 0
      ? data.vote_average.toFixed(1)
      : item.rating;

  const originalTitle = (
    tmdbType === 'tv' ? data.original_name : data.original_title
  )?.trim();

  const director =
    tmdbType === 'movie'
      ? data.credits?.crew?.find((c: any) => c?.job === 'Director')?.name?.trim()
      : data.created_by?.[0]?.name?.trim();

  const similar = Array.isArray(data.recommendations?.results)
    ? data.recommendations.results
        .map((r: any) => mapTmdbListItem(r, tmdbType))
        .filter((x: DiscoveryItem | null): x is DiscoveryItem => Boolean(x))
        .slice(0, 12)
    : undefined;

  const enriched: DiscoveryItem = {
    ...item,
    title: (tmdbType === 'tv' ? data.name : data.title)?.trim() || item.title,
    originalTitle:
      originalTitle && originalTitle !== item.title
        ? originalTitle
        : item.originalTitle,
    alternateTitles: altList.length ? altList : item.alternateTitles,
    year,
    overview: data.overview?.trim() || item.overview,
    tagline: data.tagline?.trim() || undefined,
    certification: extractCertification(data, tmdbType),
    status: data.status?.trim() || undefined,
    director,
    poster: imgUrl(data.poster_path, 'w500') || item.poster,
    backdrop:
      imgUrl(data.backdrop_path, 'original') || item.backdrop || item.poster,
    logo: resolvedLogoUrl,
    logoUrl: resolvedLogoUrl,
    rating,
    genres: genres.length ? genres : item.genres,
    runtime: runtimeMin ? `${runtimeMin} min` : item.runtime,
    imdbId: data.external_ids?.imdb_id || item.imdbId,
    tmdbId: idPart,
    seasons,
    cast: extractCast(data),
    trailers: extractTrailers(data),
    similar: similar?.length ? similar : undefined,
  };

  detailCache.set(cacheKey, enriched, DETAIL_TTL_MS);
  return enriched;
}

export async function fetchSeasonEpisodes(
  tvId: number,
  seasonNumber: number,
  signal?: AbortSignal,
): Promise<DiscoveryEpisode[]> {
  if (!Number.isFinite(tvId) || tvId <= 0) return [];
  const cacheKey = `tmdb:season:${tvId}:${seasonNumber}`;
  const cached = seasonCache.get(cacheKey);
  if (cached) return cached;

  const data = await tmdbGet<any>(
    `/tv/${tvId}/season/${seasonNumber}`,
    {},
    signal,
  );
  const rawEpisodes: any[] = Array.isArray(data?.episodes) ? data.episodes : [];
  const mapped: DiscoveryEpisode[] = rawEpisodes
    .map(ep => ({
      episodeNumber: Number(ep.episode_number || 0),
      seasonNumber: Number(ep.season_number ?? seasonNumber),
      name: ep.name?.trim() || `Episode ${ep.episode_number ?? ''}`.trim(),
      overview: ep.overview?.trim() || undefined,
      stillUrl: imgUrl(ep.still_path, 'w500'),
      airDate: ep.air_date || undefined,
      runtime:
        typeof ep.runtime === 'number' && ep.runtime > 0
          ? `${ep.runtime} min`
          : undefined,
      rating:
        typeof ep.vote_average === 'number' && ep.vote_average > 0
          ? ep.vote_average.toFixed(1)
          : undefined,
    }))
    .sort((a, b) => a.episodeNumber - b.episodeNumber);

  seasonCache.set(cacheKey, mapped, DETAIL_TTL_MS);
  return mapped;
}

export async function findTmdbMatchForItem(
  item: Pick<DiscoveryItem, 'imdbId' | 'title' | 'year' | 'mediaType' | 'tmdbId'>,
  signal?: AbortSignal,
): Promise<{tmdbId: number; tmdbType: 'movie' | 'tv'} | null> {
  if (item.tmdbId && Number.isFinite(item.tmdbId)) {
    return {
      tmdbId: item.tmdbId,
      tmdbType: item.mediaType === 'movie' ? 'movie' : 'tv',
    };
  }
  const key = resolveEffectiveTmdbKey();
  if (!key) return null;

  const preferredType: 'movie' | 'tv' =
    item.mediaType === 'movie' ? 'movie' : 'tv';
  const cacheKey = `find:${preferredType}:${item.imdbId || ''}:${item.title.toLowerCase()}:${item.year || ''}`;
  const cached = externalFindCache.get(cacheKey);
  if (cached !== undefined) return cached;

  let found: {tmdbId: number; tmdbType: 'movie' | 'tv'} | null = null;

  if (item.imdbId && /^tt\d+$/i.test(item.imdbId.trim())) {
    try {
      const res = await tmdbGet<any>(
        `/find/${encodeURIComponent(item.imdbId.trim())}`,
        {external_source: 'imdb_id'},
        signal,
      );
      if (preferredType === 'movie' && res?.movie_results?.[0]?.id) {
        found = {tmdbId: Number(res.movie_results[0].id), tmdbType: 'movie'};
      } else if (preferredType === 'tv' && res?.tv_results?.[0]?.id) {
        found = {tmdbId: Number(res.tv_results[0].id), tmdbType: 'tv'};
      } else if (res?.movie_results?.[0]?.id) {
        found = {tmdbId: Number(res.movie_results[0].id), tmdbType: 'movie'};
      } else if (res?.tv_results?.[0]?.id) {
        found = {tmdbId: Number(res.tv_results[0].id), tmdbType: 'tv'};
      }
    } catch {
      // Fall back cleanly to title search
    }
  }

  if (!found && item.title.trim()) {
    try {
      const data = await tmdbGet<any>(
        `/search/${preferredType}`,
        {
          query: item.title.trim(),
          include_adult: false,
          ...(item.year ? {year: item.year} : {}),
          page: 1,
        },
        signal,
      );
      const first = data?.results?.[0];
      if (first?.id) {
        found = {tmdbId: Number(first.id), tmdbType: preferredType};
      }
    } catch {
      // Ignore hybrid fallback failure
    }
  }

  externalFindCache.set(cacheKey, found, DETAIL_TTL_MS);
  return found;
}

const TMDB_GENRE_FILTERS: Record<string, {path: string; params: Record<string, string | number | boolean>; type?: 'movie' | 'tv'}> = {
  Trending: {path: '/trending/all/day', params: {page: 1}},
  Action: {path: '/discover/movie', params: {with_genres: 28, sort_by: 'popularity.desc', page: 1}, type: 'movie'},
  Anime: {path: '/discover/tv', params: {with_genres: 16, with_original_language: 'ja', sort_by: 'popularity.desc', page: 1}, type: 'tv'},
  'Sci-Fi': {path: '/discover/movie', params: {with_genres: 878, sort_by: 'popularity.desc', page: 1}, type: 'movie'},
  Thriller: {path: '/discover/movie', params: {with_genres: 53, sort_by: 'popularity.desc', page: 1}, type: 'movie'},
  Comedy: {path: '/discover/movie', params: {with_genres: 35, sort_by: 'popularity.desc', page: 1}, type: 'movie'},
  Romance: {path: '/discover/movie', params: {with_genres: 10749, sort_by: 'popularity.desc', page: 1}, type: 'movie'},
  Horror: {path: '/discover/movie', params: {with_genres: 27, sort_by: 'popularity.desc', page: 1}, type: 'movie'},
};

export async function getTmdbQuickCategory(
  category: string,
  signal?: AbortSignal,
): Promise<DiscoveryItem[]> {
  const key = resolveEffectiveTmdbKey();
  if (!key) return [];
  const spec = TMDB_GENRE_FILTERS[category] ?? TMDB_GENRE_FILTERS.Trending;
  const cacheKey = `tmdb:quick:${key.slice(-8)}:${category}`;
  const cached = searchCache.get(cacheKey);
  if (cached) return cached;

  const data = await tmdbGet<any>(spec.path, spec.params, signal);
  const items = (data?.results ?? [])
    .map((entry: any) => mapTmdbListItem(entry, spec.type))
    .filter((item: DiscoveryItem | null): item is DiscoveryItem => Boolean(item))
    .map((item: DiscoveryItem) =>
      category === 'Anime' ? {...item, mediaType: 'anime' as const} : item,
    );

  searchCache.set(cacheKey, items, HOME_TTL_MS);
  return items;
}

export function clearTmdbDiscoveryCache(): void {
  catalogCache.clear();
  searchCache.clear();
  detailCache.clear();
  seasonCache.clear();
  externalFindCache.clear();
}
