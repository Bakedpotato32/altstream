import {MemoryTtlCache} from './cache';
import type {
  DiscoveryCast,
  DiscoveryCatalogRow,
  DiscoveryEpisode,
  DiscoveryItem,
  DiscoverySeason,
  DiscoveryTestResult,
  DiscoveryTrailer,
} from './types';

const CINEMETA_BASE = 'https://v3-cinemeta.strem.io';
const ANILIST_GRAPHQL_URL = 'https://graphql.anilist.co';
const JIKAN_BASE = 'https://api.jikan.moe/v4';
const METAHUB_LOGO_URL = (imdbId: string) =>
  `https://images.metahub.space/logo/medium/${encodeURIComponent(imdbId)}/img`;
const METAHUB_POSTER_URL = (imdbId: string) =>
  `https://images.metahub.space/poster/medium/${encodeURIComponent(imdbId)}/img`;

const homeCache = new MemoryTtlCache<DiscoveryCatalogRow[]>(10);
const categoryCache = new MemoryTtlCache<DiscoveryItem[]>(30);
const searchCache = new MemoryTtlCache<DiscoveryItem[]>(50);
const detailCache = new MemoryTtlCache<DiscoveryItem>(120);
const animeEpisodesCache = new MemoryTtlCache<DiscoveryEpisode[]>(100);

const HOME_TTL_MS = 10 * 60 * 1000;
const CATEGORY_TTL_MS = 8 * 60 * 1000;
const SEARCH_TTL_MS = 5 * 60 * 1000;
const DETAIL_TTL_MS = 15 * 60 * 1000;

async function fetchJsonWithTimeout<T = any>(
  url: string,
  init: RequestInit = {},
  timeoutMs = 9500,
): Promise<T> {
  const controller = new AbortController();
  const outerSignal = init.signal;
  const onOuterAbort = () => controller.abort();
  if (outerSignal) {
    if (outerSignal.aborted) {
      controller.abort();
    } else {
      outerSignal.addEventListener('abort', onOuterAbort, {once: true});
    }
  }
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {...init, signal: controller.signal});
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    return (await res.json()) as T;
  } finally {
    clearTimeout(timer);
    outerSignal?.removeEventListener('abort', onOuterAbort);
  }
}

async function anilistQuery<T = any>(
  query: string,
  variables: Record<string, unknown> = {},
  signal?: AbortSignal,
): Promise<T> {
  const json = await fetchJsonWithTimeout<{data?: T; errors?: Array<{message?: string}>}>(
    ANILIST_GRAPHQL_URL,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({query, variables}),
      signal,
    },
    9500,
  );
  if (Array.isArray(json?.errors) && json.errors.length > 0) {
    throw new Error(json.errors[0]?.message || 'AniList GraphQL error');
  }
  if (!json?.data) {
    throw new Error('Empty AniList response');
  }
  return json.data;
}

function stripHtmlTags(raw?: string | null): string | undefined {
  if (!raw) return undefined;
  const cleaned = raw.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  return cleaned || undefined;
}

function parseYear(raw?: string | number | null): string | undefined {
  if (raw === null || raw === undefined) return undefined;
  const str = String(raw).trim();
  const match = str.match(/\b(19|20)\d{2}\b/);
  return match ? match[0] : undefined;
}

function extractImdbId(meta: any): string | undefined {
  const candidates = [meta?.imdb_id, meta?.id];
  for (const val of candidates) {
    if (typeof val === 'string' && /^tt\d{5,}$/i.test(val.trim())) {
      return val.trim();
    }
  }
  return undefined;
}

function mapCinemetaPreviewItem(meta: any, kind: 'movie' | 'series'): DiscoveryItem | null {
  const title = String(meta?.name || '').trim();
  const rawId = String(meta?.id || '').trim();
  if (!title || !rawId) return null;

  const imdbId = extractImdbId(meta);
  const year = parseYear(meta?.releaseInfo || meta?.year);
  const genres: string[] = Array.isArray(meta?.genres)
    ? meta.genres.map((g: any) => String(g).trim()).filter(Boolean)
    : [];
  const isAnime =
    genres.some(g => g.toLowerCase() === 'animation') &&
    String(meta?.country || '').toLowerCase().includes('japan');

  const mediaType = isAnime ? 'anime' : kind;
  const logoUrl =
    (typeof meta?.logo === 'string' && meta.logo.trim()) ||
    (imdbId ? METAHUB_LOGO_URL(imdbId) : undefined);

  return {
    id: `auto:${kind}:${rawId}`,
    source: 'auto',
    mediaType,
    title,
    year,
    overview: stripHtmlTags(meta?.description),
    poster:
      (typeof meta?.poster === 'string' && meta.poster.trim()) ||
      (imdbId ? METAHUB_POSTER_URL(imdbId) : undefined),
    backdrop:
      (typeof meta?.background === 'string' && meta.background.trim()) ||
      (typeof meta?.poster === 'string' && meta.poster.trim()) ||
      undefined,
    logo: logoUrl,
    logoUrl,
    rating:
      meta?.imdbRating !== undefined &&
      meta?.imdbRating !== null &&
      String(meta.imdbRating).trim() !== ''
        ? String(meta.imdbRating).trim()
        : undefined,
    genres: genres.slice(0, 5),
    runtime: typeof meta?.runtime === 'string' ? meta.runtime.trim() : undefined,
    imdbId,
    aioId: rawId,
    aioType: kind,
  };
}

function mapAniListMediaItem(media: any): DiscoveryItem | null {
  if (!media?.id || media?.isAdult) return null;
  const title =
    media.title?.english?.trim() ||
    media.title?.romaji?.trim() ||
    media.title?.native?.trim();
  if (!title) return null;

  const genres: string[] = Array.isArray(media.genres)
    ? media.genres.map((g: any) => String(g).trim()).filter(Boolean)
    : [];
  const poster =
    media.coverImage?.extraLarge || media.coverImage?.large || undefined;
  const backdrop = media.bannerImage || poster;

  const altTitles = [media.title?.romaji?.trim(), media.title?.native?.trim()]
    .filter((t): t is string => Boolean(t) && t !== title);

  let trailers: DiscoveryTrailer[] | undefined;
  if (
    media.trailer?.site?.toLowerCase() === 'youtube' &&
    typeof media.trailer?.id === 'string' &&
    media.trailer.id.trim()
  ) {
    const key = media.trailer.id.trim();
    trailers = [
      {
        id: key,
        name: 'Official Trailer',
        site: 'YouTube',
        key,
        type: 'Trailer',
        url: `https://www.youtube.com/watch?v=${key}`,
      },
    ];
  }

  return {
    id: `auto:anime:${media.id}`,
    source: 'auto',
    mediaType: 'anime',
    title,
    originalTitle: media.title?.romaji?.trim() || undefined,
    alternateTitles: altTitles.length > 0 ? altTitles : undefined,
    year: media.seasonYear ? String(media.seasonYear) : undefined,
    overview: stripHtmlTags(media.description),
    poster,
    backdrop,
    rating:
      typeof media.averageScore === 'number' && media.averageScore > 0
        ? (media.averageScore / 10).toFixed(1)
        : undefined,
    genres: genres.slice(0, 5),
    runtime:
      typeof media.duration === 'number' && media.duration > 0
        ? `${media.duration} min`
        : undefined,
    malId: typeof media.idMal === 'number' ? media.idMal : undefined,
    aioId: String(media.id),
    aioType: 'anime',
    trailers,
  };
}

const ANILIST_LIST_FIELDS = `
  id
  idMal
  isAdult
  episodes
  duration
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
  trailer {
    id
    site
  }
`;

async function fetchCinemetaCatalog(
  type: 'movie' | 'series',
  catalogId: 'top' | 'year',
  extraPath = '',
  signal?: AbortSignal,
): Promise<DiscoveryItem[]> {
  const pathSuffix = extraPath ? `/${extraPath}` : '';
  const url = `${CINEMETA_BASE}/catalog/${type}/${catalogId}${pathSuffix}.json`;
  const data = await fetchJsonWithTimeout<{metas?: any[]}>(url, {signal});
  const metas = Array.isArray(data?.metas) ? data.metas : [];
  return metas
    .map(m => mapCinemetaPreviewItem(m, type))
    .filter((item): item is DiscoveryItem => Boolean(item));
}

function getCurrentAnimeSeason(): {season: string; year: number} {
  const now = new Date();
  const month = now.getMonth() + 1;
  const year = now.getFullYear();
  if (month <= 3) return {season: 'WINTER', year};
  if (month <= 6) return {season: 'SPRING', year};
  if (month <= 9) return {season: 'SUMMER', year};
  return {season: 'FALL', year};
}

async function fetchAniListCatalog(
  sort: 'TRENDING_DESC' | 'POPULARITY_DESC' | 'SCORE_DESC',
  options: {season?: string; seasonYear?: number; genre?: string; search?: string} = {},
  perPage = 18,
  signal?: AbortSignal,
): Promise<DiscoveryItem[]> {
  const query = `
    query ($page: Int, $perPage: Int, $sort: [MediaSort], $season: MediaSeason, $seasonYear: Int, $genre: String, $search: String) {
      Page(page: $page, perPage: $perPage) {
        media(type: ANIME, isAdult: false, sort: $sort, season: $season, seasonYear: $seasonYear, genre: $genre, search: $search) {
          ${ANILIST_LIST_FIELDS}
        }
      }
    }
  `;
  const data = await anilistQuery<{Page?: {media?: any[]}}>(
    query,
    {
      page: 1,
      perPage,
      sort: [sort],
      season: options.season,
      seasonYear: options.seasonYear,
      genre: options.genre,
      search: options.search,
    },
    signal,
  );
  const mediaList = Array.isArray(data?.Page?.media) ? data.Page!.media! : [];
  return mediaList
    .map(mapAniListMediaItem)
    .filter((item): item is DiscoveryItem => Boolean(item));
}

export async function getAutoHomeCatalogs(
  signal?: AbortSignal,
): Promise<DiscoveryCatalogRow[]> {
  const cached = homeCache.get('auto:home');
  if (cached) return cached;

  const {season, year} = getCurrentAnimeSeason();
  const jobs = await Promise.allSettled([
    fetchCinemetaCatalog('movie', 'top', '', signal),
    fetchCinemetaCatalog('series', 'top', '', signal),
    fetchAniListCatalog('TRENDING_DESC', {}, 18, signal),
    fetchAniListCatalog('POPULARITY_DESC', {season, seasonYear: year}, 18, signal),
    fetchAniListCatalog('SCORE_DESC', {}, 18, signal),
    fetchCinemetaCatalog('movie', 'year', '', signal),
  ]);

  const titles = [
    {id: 'auto-trending-movies', title: 'Trending Movies', mediaType: 'movie' as const},
    {id: 'auto-popular-series', title: 'Popular TV Series', mediaType: 'series' as const},
    {id: 'auto-trending-anime', title: 'Trending Anime', mediaType: 'anime' as const},
    {id: 'auto-seasonal-anime', title: 'Popular This Season', mediaType: 'anime' as const},
    {id: 'auto-top-anime', title: 'Top Rated Anime', mediaType: 'anime' as const},
    {id: 'auto-new-movies', title: 'New & Notable Movies', mediaType: 'movie' as const},
  ];

  const rows: DiscoveryCatalogRow[] = [];
  jobs.forEach((res, idx) => {
    if (res.status === 'fulfilled' && res.value.length > 0) {
      rows.push({
        id: titles[idx].id,
        title: titles[idx].title,
        mediaType: titles[idx].mediaType,
        items: res.value.slice(0, 20),
      });
    }
  });

  if (rows.length === 0) {
    throw new Error('Unable to reach built-in catalogs right now.');
  }

  homeCache.set('auto:home', rows, HOME_TTL_MS);
  return rows;
}

export async function getAutoQuickCategory(
  category: string,
  signal?: AbortSignal,
): Promise<DiscoveryItem[]> {
  const normalized = category.trim() || 'Trending';
  const cacheKey = `auto:cat:${normalized.toLowerCase()}`;
  const cached = categoryCache.get(cacheKey);
  if (cached) return cached;

  let combined: DiscoveryItem[] = [];

  if (normalized.toLowerCase() === 'trending') {
    const [movies, series, anime] = await Promise.allSettled([
      fetchCinemetaCatalog('movie', 'top', '', signal),
      fetchCinemetaCatalog('series', 'top', '', signal),
      fetchAniListCatalog('TRENDING_DESC', {}, 12, signal),
    ]);
    const m = movies.status === 'fulfilled' ? movies.value.slice(0, 10) : [];
    const s = series.status === 'fulfilled' ? series.value.slice(0, 8) : [];
    const a = anime.status === 'fulfilled' ? anime.value.slice(0, 8) : [];
    const maxLen = Math.max(m.length, s.length, a.length);
    for (let i = 0; i < maxLen; i++) {
      if (m[i]) combined.push(m[i]);
      if (s[i]) combined.push(s[i]);
      if (a[i]) combined.push(a[i]);
    }
  } else if (normalized.toLowerCase() === 'anime') {
    combined = await fetchAniListCatalog('TRENDING_DESC', {}, 24, signal);
  } else {
    const genreParam = `genre=${encodeURIComponent(normalized)}`;
    const [movies, series, anime] = await Promise.allSettled([
      fetchCinemetaCatalog('movie', 'top', genreParam, signal),
      fetchCinemetaCatalog('series', 'top', genreParam, signal),
      fetchAniListCatalog('POPULARITY_DESC', {genre: normalized}, 8, signal),
    ]);
    const m = movies.status === 'fulfilled' ? movies.value.slice(0, 10) : [];
    const s = series.status === 'fulfilled' ? series.value.slice(0, 8) : [];
    const a = anime.status === 'fulfilled' ? anime.value.slice(0, 6) : [];
    combined = [...m, ...s, ...a];
  }

  if (combined.length > 0) {
    categoryCache.set(cacheKey, combined, CATEGORY_TTL_MS);
  }
  return combined;
}

export async function searchAutoCatalogs(
  query: string,
  signal?: AbortSignal,
): Promise<DiscoveryItem[]> {
  const clean = query.trim();
  if (!clean) return [];
  const cacheKey = `auto:search:${clean.toLowerCase()}`;
  const cached = searchCache.get(cacheKey);
  if (cached) return cached;

  const encoded = encodeURIComponent(clean);
  const [movieRes, seriesRes, animeRes] = await Promise.allSettled([
    fetchCinemetaCatalog('movie', 'top', `search=${encoded}`, signal),
    fetchCinemetaCatalog('series', 'top', `search=${encoded}`, signal),
    fetchAniListCatalog('POPULARITY_DESC', {search: clean}, 12, signal),
  ]);

  const movies = movieRes.status === 'fulfilled' ? movieRes.value : [];
  const series = seriesRes.status === 'fulfilled' ? seriesRes.value : [];
  const anime = animeRes.status === 'fulfilled' ? animeRes.value : [];

  const merged: DiscoveryItem[] = [];
  const seen = new Set<string>();
  const pushUnique = (list: DiscoveryItem[]) => {
    for (const item of list) {
      const dedupeKey = `${item.mediaType}:${item.title.toLowerCase()}:${item.year || ''}`;
      if (seen.has(dedupeKey)) continue;
      seen.add(dedupeKey);
      merged.push(item);
    }
  };

  // Interleave top matches across movies, series, and anime
  const interleaved: DiscoveryItem[] = [];
  const maxLen = Math.max(movies.length, series.length, anime.length);
  for (let i = 0; i < maxLen; i++) {
    if (movies[i]) interleaved.push(movies[i]);
    if (series[i]) interleaved.push(series[i]);
    if (anime[i]) interleaved.push(anime[i]);
  }
  pushUnique(interleaved);

  const sliced = merged.slice(0, 30);
  if (sliced.length > 0) {
    searchCache.set(cacheKey, sliced, SEARCH_TTL_MS);
  }
  return sliced;
}

function buildCinemetaSeasonsAndVideos(meta: any): {
  seasons?: DiscoverySeason[];
  videosBySeason?: Record<number, DiscoveryEpisode[]>;
} {
  const videos: any[] = Array.isArray(meta?.videos) ? meta.videos : [];
  if (videos.length === 0) return {};

  const bySeason: Record<number, DiscoveryEpisode[]> = {};
  for (const v of videos) {
    const seasonNum =
      typeof v?.season === 'number' && Number.isFinite(v.season) ? v.season : 1;
    const epNum =
      typeof v?.episode === 'number' && Number.isFinite(v.episode)
        ? v.episode
        : typeof v?.number === 'number'
          ? v.number
          : (bySeason[seasonNum]?.length || 0) + 1;

    if (!bySeason[seasonNum]) {
      bySeason[seasonNum] = [];
    }
    bySeason[seasonNum].push({
      seasonNumber: seasonNum,
      episodeNumber: epNum,
      name: String(v?.name || v?.title || `Episode ${epNum}`).trim(),
      overview: stripHtmlTags(v?.overview || v?.description),
      stillUrl:
        typeof v?.thumbnail === 'string' && v.thumbnail.trim()
          ? v.thumbnail.trim()
          : undefined,
      airDate: v?.released ? String(v.released).slice(0, 10) : undefined,
      runtime: typeof v?.runtime === 'string' ? v.runtime.trim() : undefined,
    });
  }

  for (const key of Object.keys(bySeason)) {
    bySeason[Number(key)].sort((a, b) => a.episodeNumber - b.episodeNumber);
  }

  const seasons: DiscoverySeason[] = Object.keys(bySeason)
    .map(Number)
    .sort((a, b) => {
      if (a === 0 && b !== 0) return 1;
      if (b === 0 && a !== 0) return -1;
      return a - b;
    })
    .map(sNum => ({
      seasonNumber: sNum,
      name: sNum === 0 ? 'Specials' : `Season ${sNum}`,
      episodeCount: bySeason[sNum].length,
      poster: typeof meta?.poster === 'string' ? meta.poster : undefined,
    }));

  return {seasons, videosBySeason: bySeason};
}

function mapCinemetaTrailers(meta: any): DiscoveryTrailer[] | undefined {
  const rawList: any[] = Array.isArray(meta?.trailers)
    ? meta.trailers
    : Array.isArray(meta?.trailerStreams)
      ? meta.trailerStreams
      : [];
  const trailers: DiscoveryTrailer[] = [];
  for (const t of rawList) {
    const key = String(t?.source || t?.ytId || '').trim();
    if (!key) continue;
    trailers.push({
      id: key,
      name: String(t?.type || t?.title || 'Trailer').trim(),
      site: 'YouTube',
      key,
      type: String(t?.type || 'Trailer'),
      url: `https://www.youtube.com/watch?v=${key}`,
    });
  }
  return trailers.length > 0 ? trailers : undefined;
}

async function getCinemetaDetails(
  item: DiscoveryItem,
  signal?: AbortSignal,
): Promise<DiscoveryItem> {
  const cinemetaType: 'movie' | 'series' =
    item.mediaType === 'movie' ? 'movie' : 'series';
  const idPart = item.imdbId || item.aioId || item.id.split(':').pop() || '';
  if (!idPart) return item;

  const url = `${CINEMETA_BASE}/meta/${cinemetaType}/${encodeURIComponent(idPart)}.json`;
  const data = await fetchJsonWithTimeout<{meta?: any}>(url, {signal});
  const meta = data?.meta;
  if (!meta) return item;

  const imdbId = extractImdbId(meta) || item.imdbId;
  const {seasons, videosBySeason} =
    cinemetaType === 'series' ? buildCinemetaSeasonsAndVideos(meta) : {};

  const cast: DiscoveryCast[] | undefined = Array.isArray(meta.cast)
    ? meta.cast
        .slice(0, 14)
        .map((c: any) => String(c || '').trim())
        .filter(Boolean)
        .map((name: string, index: number) => ({
          id: `cast-${index}-${name}`,
          name,
        }))
    : undefined;

  const logoUrl =
    (typeof meta.logo === 'string' && meta.logo.trim()) ||
    item.logoUrl ||
    (imdbId ? METAHUB_LOGO_URL(imdbId) : undefined);

  return {
    ...item,
    title: String(meta.name || item.title).trim(),
    year: parseYear(meta.releaseInfo || meta.year) || item.year,
    overview: stripHtmlTags(meta.description) || item.overview,
    certification:
      typeof meta.certification === 'string'
        ? meta.certification.trim()
        : item.certification,
    status: typeof meta.status === 'string' ? meta.status.trim() : item.status,
    director: Array.isArray(meta.director)
      ? meta.director[0]
      : typeof meta.director === 'string'
        ? meta.director
        : item.director,
    poster:
      (typeof meta.poster === 'string' && meta.poster.trim()) || item.poster,
    backdrop:
      (typeof meta.background === 'string' && meta.background.trim()) ||
      item.backdrop ||
      item.poster,
    logo: logoUrl,
    logoUrl,
    rating:
      meta.imdbRating !== undefined &&
      meta.imdbRating !== null &&
      String(meta.imdbRating).trim() !== ''
        ? String(meta.imdbRating).trim()
        : item.rating,
    genres: Array.isArray(meta.genres)
      ? meta.genres.map((g: any) => String(g).trim()).filter(Boolean).slice(0, 5)
      : item.genres,
    runtime: typeof meta.runtime === 'string' ? meta.runtime.trim() : item.runtime,
    imdbId,
    seasons: seasons?.length ? seasons : item.seasons,
    aioVideosBySeason: videosBySeason || item.aioVideosBySeason,
    cast: cast?.length ? cast : item.cast,
    trailers: mapCinemetaTrailers(meta) || item.trailers,
  };
}

async function fetchJikanAnimeEpisodes(
  malId: number,
  fallbackBackdrop?: string,
  runtime?: string,
  signal?: AbortSignal,
): Promise<DiscoveryEpisode[]> {
  const cacheKey = `jikan:eps:${malId}`;
  const cached = animeEpisodesCache.get(cacheKey);
  if (cached) return cached;

  const [epsRes, vidsRes] = await Promise.allSettled([
    fetchJsonWithTimeout<{data?: any[]}>(
      `${JIKAN_BASE}/anime/${malId}/episodes?page=1`,
      {signal},
      8000,
    ),
    fetchJsonWithTimeout<{data?: any[]}>(
      `${JIKAN_BASE}/anime/${malId}/videos/episodes`,
      {signal},
      8000,
    ),
  ]);

  const epRows: any[] =
    epsRes.status === 'fulfilled' && Array.isArray(epsRes.value?.data)
      ? epsRes.value.data
      : [];
  const vidRows: any[] =
    vidsRes.status === 'fulfilled' && Array.isArray(vidsRes.value?.data)
      ? vidsRes.value.data
      : [];

  const thumbByNum = new Map<number, string>();
  for (const v of vidRows) {
    const n = Number(v?.mal_id);
    const thumb = v?.images?.jpg?.image_url;
    if (Number.isFinite(n) && n > 0 && typeof thumb === 'string' && thumb) {
      thumbByNum.set(n, thumb);
    }
  }

  const episodes: DiscoveryEpisode[] = epRows.map((ep: any, idx: number) => {
    const num = Number(ep?.mal_id) || idx + 1;
    return {
      seasonNumber: 1,
      episodeNumber: num,
      name: String(ep?.title || ep?.title_romanji || `Episode ${num}`).trim(),
      overview: stripHtmlTags(ep?.synopsis),
      stillUrl: thumbByNum.get(num) || fallbackBackdrop,
      airDate: ep?.aired ? String(ep.aired).slice(0, 10) : undefined,
      runtime,
      rating:
        typeof ep?.score === 'number' && ep.score > 0
          ? (ep.score * 2).toFixed(1)
          : undefined,
    };
  });

  if (episodes.length > 0) {
    animeEpisodesCache.set(cacheKey, episodes, DETAIL_TTL_MS);
  }
  return episodes;
}

async function getAniListJikanDetails(
  item: DiscoveryItem,
  signal?: AbortSignal,
): Promise<DiscoveryItem> {
  const idPart = Number(item.aioId || item.id.split(':').pop());
  const byId = Number.isFinite(idPart) && idPart > 0;

  const query = `
    query ($id: Int, $search: String) {
      Media(id: $id, search: $search, type: ANIME, isAdult: false) {
        ${ANILIST_LIST_FIELDS}
        status
        nextAiringEpisode {
          episode
        }
        characters(sort: ROLE, perPage: 10) {
          nodes {
            id
            name { full }
            image { medium }
          }
        }
        recommendations(sort: RATING_DESC, perPage: 10) {
          nodes {
            mediaRecommendation {
              ${ANILIST_LIST_FIELDS}
            }
          }
        }
      }
    }
  `;

  const data = await anilistQuery<{Media?: any}>(
    query,
    byId ? {id: idPart} : {search: item.title},
    signal,
  );
  const media = data?.Media;
  if (!media?.id) return item;

  const baseMapped = mapAniListMediaItem(media) || item;
  const malId =
    (typeof media.idMal === 'number' ? media.idMal : undefined) || item.malId;
  const fallbackStill = baseMapped.backdrop || baseMapped.poster;
  const runtimeStr =
    typeof media.duration === 'number' && media.duration > 0
      ? `${media.duration} min`
      : baseMapped.runtime;

  let episodes: DiscoveryEpisode[] = [];
  if (malId) {
    try {
      episodes = await fetchJikanAnimeEpisodes(
        malId,
        fallbackStill,
        runtimeStr,
        signal,
      );
    } catch {}
  }

  // Fallback episode synthesis if Jikan is temporarily unavailable or rate-limited
  if (episodes.length === 0) {
    const airedCount = media.nextAiringEpisode?.episode
      ? Math.max(1, media.nextAiringEpisode.episode - 1)
      : typeof media.episodes === 'number' && media.episodes > 0
        ? Math.min(media.episodes, 100)
        : 12;
    episodes = Array.from({length: airedCount}, (_, idx) => ({
      seasonNumber: 1,
      episodeNumber: idx + 1,
      name: `Episode ${idx + 1}`,
      stillUrl: fallbackStill,
      runtime: runtimeStr,
    }));
  }

  const cast: DiscoveryCast[] | undefined = Array.isArray(media.characters?.nodes)
    ? media.characters.nodes
        .filter((n: any) => n?.name?.full)
        .map((n: any) => ({
          id: String(n.id || n.name.full),
          name: String(n.name.full).trim(),
          profileUrl: n.image?.medium || undefined,
        }))
    : undefined;

  const similar: DiscoveryItem[] | undefined = Array.isArray(
    media.recommendations?.nodes,
  )
    ? media.recommendations.nodes
        .map((n: any) =>
          n?.mediaRecommendation
            ? mapAniListMediaItem(n.mediaRecommendation)
            : null,
        )
        .filter((x: DiscoveryItem | null): x is DiscoveryItem => Boolean(x))
        .slice(0, 10)
    : undefined;

  const seasons: DiscoverySeason[] = [
    {
      seasonNumber: 1,
      name: 'Season 1',
      episodeCount: episodes.length,
      poster: baseMapped.poster,
    },
  ];

  return {
    ...item,
    ...baseMapped,
    id: item.id,
    source: 'auto',
    malId,
    status: typeof media.status === 'string' ? media.status : item.status,
    seasons,
    aioVideosBySeason: {1: episodes},
    cast: cast?.length ? cast : item.cast,
    similar: similar?.length ? similar : item.similar,
  };
}

export async function getAutoDetails(
  item: DiscoveryItem,
  signal?: AbortSignal,
): Promise<DiscoveryItem> {
  const cacheKey = `auto:detail:${item.id}`;
  const cached = detailCache.get(cacheKey);
  if (cached) return cached;

  let enriched: DiscoveryItem = item;
  if (item.mediaType === 'anime' && !item.imdbId) {
    enriched = await getAniListJikanDetails(item, signal);
  } else if (item.imdbId || item.aioType === 'movie' || item.aioType === 'series') {
    enriched = await getCinemetaDetails(item, signal);
  } else if (item.mediaType === 'anime') {
    enriched = await getAniListJikanDetails(item, signal);
  } else {
    enriched = await getCinemetaDetails(item, signal);
  }

  detailCache.set(cacheKey, enriched, DETAIL_TTL_MS);
  return enriched;
}

export async function getAutoSeasonEpisodes(
  item: DiscoveryItem,
  seasonNumber: number,
  signal?: AbortSignal,
): Promise<DiscoveryEpisode[]> {
  if (item.aioVideosBySeason?.[seasonNumber]) {
    return item.aioVideosBySeason[seasonNumber];
  }
  const enriched = await getAutoDetails(item, signal);
  return enriched.aioVideosBySeason?.[seasonNumber] ?? [];
}

export async function testAutoConnection(): Promise<DiscoveryTestResult> {
  const [cinemetaRes, anilistRes] = await Promise.allSettled([
    fetchCinemetaCatalog('movie', 'top'),
    anilistQuery<{Page?: {media?: any[]}}>(
      `query { Page(page: 1, perPage: 3) { media(type: ANIME) { id } } }`,
    ),
  ]);

  const cCount = cinemetaRes.status === 'fulfilled' ? cinemetaRes.value.length : 0;
  const aCount =
    anilistRes.status === 'fulfilled'
      ? anilistRes.value?.Page?.media?.length || 0
      : 0;

  if (cCount > 0 && aCount > 0) {
    return {
      ok: true,
      message: `Zero-Setup Auto connected (Cinemeta ${cCount} items + AniList/Jikan live).`,
    };
  }
  if (cCount > 0 || aCount > 0) {
    return {
      ok: true,
      message: `Partial connection ready (${cCount > 0 ? 'Cinemeta OK' : 'AniList OK'}).`,
    };
  }
  return {
    ok: false,
    message: 'Could not reach Cinemeta or AniList. Check your network connection.',
  };
}

export function clearAutoDiscoveryCache(): void {
  homeCache.clear();
  categoryCache.clear();
  searchCache.clear();
  detailCache.clear();
  animeEpisodesCache.clear();
}
