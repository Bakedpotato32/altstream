import type {SkipInterval} from '../providers/types';

export type SmartSkipType = 'op' | 'ed' | 'recap' | 'intro' | 'outro';

export interface NormalizedSkipInterval {
  type: SmartSkipType;
  startTime: number;
  endTime: number;
  title?: string;
  source?: 'aniskip' | 'introdb' | 'theintrodb' | 'provider';
}

export interface SmartSkipLookupParams {
  title?: string;
  episodeTitle?: string;
  seasonTitle?: string;
  mediaType?: string;
  provider?: string;
  genres?: string[];
  malId?: number;
  imdbId?: string;
  tmdbId?: number;
  seasonNumber?: number;
  episodeNumber?: number;
  durationSec?: number;
  signal?: AbortSignal;
}

export interface AutoSkipPreferences {
  intro: boolean;
  recap: boolean;
  ending: boolean;
}

const REQUEST_TIMEOUT_MS = 5500;
const ANISKIP_BASE_URL = 'https://api.aniskip.com/v2/skip-times';
const JIKAN_SEARCH_URL = 'https://api.jikan.moe/v4/anime';
const INTRODB_BASE_URL = 'https://api.introdb.app/intro';
const THEINTRODB_BASE_URL = 'https://api.theintrodb.org/v1/media';

const jikanMalIdCache = new Map<string, number | null>();
const aniskipCache = new Map<string, NormalizedSkipInterval[]>();
const tvSkipCache = new Map<string, NormalizedSkipInterval[]>();
const inFlightRequests = new Map<string, Promise<NormalizedSkipInterval[]>>();

export interface TitleMetadataHint {
  malId?: number;
  tmdbId?: number;
  imdbId?: string;
  mediaType?: string;
  genres?: string[];
}

const titleMetadataHints = new Map<string, TitleMetadataHint>();

export function registerTitleMetadataHint(
  keys: Array<string | undefined>,
  hint: TitleMetadataHint,
): void {
  const cleanHint: TitleMetadataHint = {
    malId:
      typeof hint.malId === 'number' && Number.isFinite(hint.malId) && hint.malId > 0
        ? hint.malId
        : undefined,
    tmdbId:
      typeof hint.tmdbId === 'number' && Number.isFinite(hint.tmdbId) && hint.tmdbId > 0
        ? hint.tmdbId
        : undefined,
    imdbId: hint.imdbId?.trim() || undefined,
    mediaType: hint.mediaType?.trim() || undefined,
    genres: Array.isArray(hint.genres) && hint.genres.length > 0 ? hint.genres : undefined,
  };
  for (const rawKey of keys) {
    const key = rawKey?.trim().toLowerCase();
    if (!key) continue;
    const prev = titleMetadataHints.get(key);
    titleMetadataHints.set(key, {
      malId: cleanHint.malId ?? prev?.malId,
      tmdbId: cleanHint.tmdbId ?? prev?.tmdbId,
      imdbId: cleanHint.imdbId ?? prev?.imdbId,
      mediaType: cleanHint.mediaType ?? prev?.mediaType,
      genres: cleanHint.genres ?? prev?.genres,
    });
  }
}

export function getTitleMetadataHint(
  keys: Array<string | undefined>,
): TitleMetadataHint | undefined {
  for (const rawKey of keys) {
    const key = rawKey?.trim().toLowerCase();
    if (!key) continue;
    const hit = titleMetadataHints.get(key);
    if (hit) return hit;
  }
  return undefined;
}

const ANIME_PROVIDER_HINTS = [
  'anime',
  'aniwatch',
  'hianime',
  'animepahe',
  'anikai',
  'gogo',
  'zoro',
  'kaido',
  'tokyo',
  'animetsu',
  'allanime',
];

function normalizeTitleForCompare(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/\((19|20)\d{2}\)/g, ' ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function cleanQueryTitle(raw: string): string {
  return raw
    .replace(/\s*\((?:dub|sub|tv|uncensored|(?:19|20)\d{2})\)\s*/gi, ' ')
    .replace(/\s*[-:]\s*(?:season|part)\s*\d+.*$/i, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function tokenOverlapScore(a: string, b: string): number {
  const normA = normalizeTitleForCompare(a);
  const normB = normalizeTitleForCompare(b);
  if (!normA || !normB) return 0;
  if (normA === normB) return 1;
  if (normA.includes(normB) || normB.includes(normA)) return 0.9;

  const setA = new Set(normA.split(' ').filter(Boolean));
  const setB = new Set(normB.split(' ').filter(Boolean));
  let hits = 0;
  for (const token of setA) {
    if (setB.has(token)) hits += 1;
  }
  return hits / Math.max(setA.size, setB.size, 1);
}

async function fetchJsonWithTimeout<T = any>(
  url: string,
  externalSignal?: AbortSignal,
): Promise<T | null> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  const onExternalAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) {
      clearTimeout(timeout);
      return null;
    }
    externalSignal.addEventListener('abort', onExternalAbort, {once: true});
  }

  try {
    const response = await fetch(url, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
      },
      signal: controller.signal,
    });
    if (!response.ok) return null;
    return (await response.json()) as T;
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
    externalSignal?.removeEventListener('abort', onExternalAbort);
  }
}

export function getSkipActionLabel(type: SmartSkipType): string {
  switch (type) {
    case 'op':
      return 'Skip Opening';
    case 'intro':
      return 'Skip Intro';
    case 'recap':
      return 'Skip Recap';
    case 'ed':
    case 'outro':
      return 'Skip Ending';
    default:
      return 'Skip Intro';
  }
}

export function getSkippedToastLabel(type: SmartSkipType): string {
  switch (type) {
    case 'op':
      return 'Skipped Opening';
    case 'intro':
      return 'Skipped Intro';
    case 'recap':
      return 'Skipped Recap';
    case 'ed':
    case 'outro':
      return 'Skipped Ending';
    default:
      return 'Skipped Intro';
  }
}

export function isEndingSkipType(type: SmartSkipType): boolean {
  return type === 'ed' || type === 'outro';
}

export function isAutoSkipEnabledForType(
  type: SmartSkipType,
  prefs: AutoSkipPreferences,
): boolean {
  if (type === 'recap') return prefs.recap;
  if (isEndingSkipType(type)) return prefs.ending;
  return prefs.intro;
}

export function inferSkipTypeFromTitle(title?: string): SmartSkipType {
  const lower = (title || '').toLowerCase();
  if (lower.includes('recap')) return 'recap';
  if (lower.includes('outro') || lower.includes('credit')) return 'outro';
  if (lower === 'ed' || lower.includes('ending')) return 'ed';
  if (lower === 'op' || lower.includes('opening')) return 'op';
  return 'intro';
}

export function normalizeAnySkipInterval(
  raw: NormalizedSkipInterval | SkipInterval | any,
): NormalizedSkipInterval | null {
  if (!raw || typeof raw !== 'object') return null;

  const startTime =
    typeof raw.startTime === 'number'
      ? raw.startTime
      : typeof raw.from === 'number'
        ? raw.from
        : NaN;
  const endTime =
    typeof raw.endTime === 'number'
      ? raw.endTime
      : typeof raw.to === 'number'
        ? raw.to
        : NaN;

  if (
    !Number.isFinite(startTime) ||
    !Number.isFinite(endTime) ||
    startTime < 0 ||
    endTime <= startTime + 1
  ) {
    return null;
  }

  const rawType = typeof raw.type === 'string' ? raw.type.toLowerCase() : '';
  let type: SmartSkipType;
  if (
    rawType === 'op' ||
    rawType === 'ed' ||
    rawType === 'recap' ||
    rawType === 'intro' ||
    rawType === 'outro'
  ) {
    type = rawType;
  } else if (rawType.includes('op')) {
    type = 'op';
  } else if (rawType.includes('ed')) {
    type = 'ed';
  } else if (rawType.includes('recap')) {
    type = 'recap';
  } else if (rawType.includes('outro')) {
    type = 'outro';
  } else {
    type = inferSkipTypeFromTitle(raw.title);
  }

  return {
    type,
    startTime,
    endTime,
    title: typeof raw.title === 'string' ? raw.title : undefined,
    source: raw.source || 'provider',
  };
}

export function toProviderSkipInterval(
  interval: NormalizedSkipInterval,
): SkipInterval {
  return {
    title: interval.title || getSkipActionLabel(interval.type).replace(/^Skip\s+/i, ''),
    from: interval.startTime,
    to: interval.endTime,
  };
}

export function mergeNormalizedSkipIntervals(
  lists: Array<Array<NormalizedSkipInterval | SkipInterval> | undefined>,
): NormalizedSkipInterval[] {
  const merged: NormalizedSkipInterval[] = [];
  for (const list of lists) {
    if (!Array.isArray(list)) continue;
    for (const candidate of list) {
      const normalized = normalizeAnySkipInterval(candidate);
      if (!normalized) continue;
      const duplicate = merged.some(
        existing =>
          existing.type === normalized.type &&
          Math.abs(existing.startTime - normalized.startTime) < 2 &&
          Math.abs(existing.endTime - normalized.endTime) < 2,
      );
      if (!duplicate) {
        merged.push(normalized);
      }
    }
  }
  return merged.sort((a, b) => a.startTime - b.startTime);
}

export function parseEpisodeAndSeasonHint(input: {
  episodeTitle?: string;
  seasonTitle?: string;
  seasonNumber?: number;
  episodeNumber?: number;
}): {seasonNumber?: number; episodeNumber?: number} {
  let seasonNumber =
    typeof input.seasonNumber === 'number' && input.seasonNumber > 0
      ? Math.floor(input.seasonNumber)
      : undefined;
  let episodeNumber =
    typeof input.episodeNumber === 'number' && input.episodeNumber > 0
      ? Math.floor(input.episodeNumber)
      : undefined;

  const epStr = (input.episodeTitle || '').trim();
  const seasonStr = (input.seasonTitle || '').trim();

  if (!seasonNumber || !episodeNumber) {
    const sxe =
      epStr.match(/S(\d{1,2})\s*[-._ ]?\s*E(?:p(?:isode)?)?\s*(\d{1,4})/i) ||
      epStr.match(/(\d{1,2})\s*x\s*(\d{1,4})/i);
    if (sxe) {
      seasonNumber = seasonNumber ?? Number(sxe[1]);
      episodeNumber = episodeNumber ?? Number(sxe[2]);
    }
  }

  if (!seasonNumber && seasonStr) {
    const seasonMatch =
      seasonStr.match(/(?:season|s|book|part)\s*(\d{1,2})/i) ||
      seasonStr.match(/\b(\d{1,2})\b/);
    if (seasonMatch) {
      seasonNumber = Number(seasonMatch[1]);
    }
  }

  if (!episodeNumber && epStr) {
    const epMatch =
      epStr.match(/(?:episode|ep\.?|e)\s*#?\s*(\d{1,4})\b/i) ||
      epStr.match(/^(\d{1,4})\b(?:\s*[-.:]|\s*$)/);
    if (epMatch) {
      episodeNumber = Number(epMatch[1]);
    }
  }

  if (episodeNumber && !seasonNumber) {
    seasonNumber = 1;
  }

  return {
    seasonNumber:
      seasonNumber && Number.isFinite(seasonNumber) && seasonNumber > 0
        ? seasonNumber
        : undefined,
    episodeNumber:
      episodeNumber && Number.isFinite(episodeNumber) && episodeNumber > 0
        ? episodeNumber
        : undefined,
  };
}

function isLikelyAnime(params: SmartSkipLookupParams): boolean {
  if (params.malId && params.malId > 0) return true;
  if (params.mediaType?.toLowerCase() === 'anime') return true;
  const genreMatch = (params.genres || []).some(g =>
    /anime|animation/i.test(g),
  );
  if (genreMatch) return true;
  const prov = (params.provider || '').toLowerCase();
  if (ANIME_PROVIDER_HINTS.some(hint => prov.includes(hint))) return true;
  return false;
}

async function resolveMalIdFromJikan(
  title: string,
  requireStrictMatch: boolean,
  signal?: AbortSignal,
): Promise<number | null> {
  const cleaned = cleanQueryTitle(title);
  if (!cleaned) return null;
  const cacheKey = normalizeTitleForCompare(cleaned);
  if (jikanMalIdCache.has(cacheKey)) {
    return jikanMalIdCache.get(cacheKey) ?? null;
  }

  const url = `${JIKAN_SEARCH_URL}?q=${encodeURIComponent(cleaned)}&limit=3`;
  const data = await fetchJsonWithTimeout<{data?: any[]}>(url, signal);
  const items = Array.isArray(data?.data) ? data.data : [];

  let bestId: number | null = null;
  let bestScore = 0;

  for (const item of items) {
    const malId = Number(item?.mal_id);
    if (!Number.isFinite(malId) || malId <= 0) continue;

    const candidates = [
      item?.title,
      item?.title_english,
      item?.title_japanese,
      ...(Array.isArray(item?.title_synonyms) ? item.title_synonyms : []),
    ]
      .filter((v): v is string => typeof v === 'string' && v.trim().length > 0);

    const score = candidates.reduce(
      (max, cand) => Math.max(max, tokenOverlapScore(cleaned, cand)),
      0,
    );

    if (score > bestScore) {
      bestScore = score;
      bestId = malId;
    }
  }

  const minThreshold = requireStrictMatch ? 0.85 : 0.45;
  const resolved = bestScore >= minThreshold ? bestId : null;
  jikanMalIdCache.set(cacheKey, resolved);
  return resolved;
}

async function fetchAniSkipIntervals(
  malId: number,
  episodeNumber: number,
  durationSec?: number,
  signal?: AbortSignal,
): Promise<NormalizedSkipInterval[]> {
  const roundedDur =
    typeof durationSec === 'number' && durationSec > 30
      ? Math.round(durationSec)
      : 0;
  const cacheKey = `${malId}:${episodeNumber}:${roundedDur > 0 ? Math.round(roundedDur / 30) : 0}`;
  const cached = aniskipCache.get(cacheKey);
  if (cached) return cached;

  const query =
    `types[]=op&types[]=ed&types[]=recap` +
    (roundedDur > 0 ? `&episodeLength=${roundedDur}` : '');
  const url = `${ANISKIP_BASE_URL}/${malId}/${episodeNumber}?${query}`;
  const data = await fetchJsonWithTimeout<{
    found?: boolean;
    results?: Array<{
      skipType?: string;
      interval?: {startTime?: number; endTime?: number};
    }>;
  }>(url, signal);

  if (!data?.found || !Array.isArray(data.results)) {
    aniskipCache.set(cacheKey, []);
    return [];
  }

  const parsed: NormalizedSkipInterval[] = [];
  for (const entry of data.results) {
    const startTime = Number(entry?.interval?.startTime);
    const endTime = Number(entry?.interval?.endTime);
    if (
      !Number.isFinite(startTime) ||
      !Number.isFinite(endTime) ||
      startTime < 0 ||
      endTime <= startTime + 1
    ) {
      continue;
    }

    const rawType = String(entry?.skipType || '').toLowerCase();
    let type: SmartSkipType = 'op';
    if (rawType.includes('ed')) type = 'ed';
    else if (rawType.includes('recap')) type = 'recap';
    else if (rawType.includes('op')) type = 'op';

    parsed.push({
      type,
      startTime,
      endTime,
      title: getSkipActionLabel(type).replace(/^Skip\s+/i, ''),
      source: 'aniskip',
    });
  }

  parsed.sort((a, b) => a.startTime - b.startTime);
  aniskipCache.set(cacheKey, parsed);
  return parsed;
}

function parseTimestampPair(
  raw: any,
  defaultType: SmartSkipType,
  source: 'introdb' | 'theintrodb',
): NormalizedSkipInterval | null {
  if (!raw || typeof raw !== 'object') return null;

  let startTime: number = NaN;
  let endTime: number = NaN;

  if (typeof raw.start_ms === 'number' && typeof raw.end_ms === 'number') {
    startTime = raw.start_ms / 1000;
    endTime = raw.end_ms / 1000;
  } else if (typeof raw.start_sec === 'number' && typeof raw.end_sec === 'number') {
    startTime = raw.start_sec;
    endTime = raw.end_sec;
  } else if (typeof raw.startTime === 'number' && typeof raw.endTime === 'number') {
    startTime = raw.startTime;
    endTime = raw.endTime;
  } else if (typeof raw.start === 'number' && typeof raw.end === 'number') {
    startTime = raw.start;
    endTime = raw.end;
  }

  if (
    !Number.isFinite(startTime) ||
    !Number.isFinite(endTime) ||
    startTime < 0 ||
    endTime <= startTime + 1
  ) {
    return null;
  }

  const rawKind = String(raw.type || raw.category || defaultType).toLowerCase();
  const type: SmartSkipType = rawKind.includes('recap')
    ? 'recap'
    : rawKind.includes('outro') || rawKind.includes('credit') || rawKind === 'ed'
      ? 'outro'
      : 'intro';

  return {
    type,
    startTime,
    endTime,
    title: getSkipActionLabel(type).replace(/^Skip\s+/i, ''),
    source,
  };
}

function parseTvSkipResponse(
  payload: any,
  source: 'introdb' | 'theintrodb',
): NormalizedSkipInterval[] {
  if (!payload || typeof payload !== 'object') return [];
  const results: NormalizedSkipInterval[] = [];

  const pushCandidate = (candidate: any, typeHint: SmartSkipType) => {
    if (Array.isArray(candidate)) {
      for (const item of candidate) pushCandidate(item, typeHint);
      return;
    }
    const parsed = parseTimestampPair(candidate, typeHint, source);
    if (parsed) results.push(parsed);
  };

  if (Array.isArray(payload)) {
    pushCandidate(payload, 'intro');
  } else if (Array.isArray(payload.segments)) {
    pushCandidate(payload.segments, 'intro');
  } else if (Array.isArray(payload.results)) {
    pushCandidate(payload.results, 'intro');
  } else {
    pushCandidate(payload, 'intro');
    pushCandidate(payload.intro, 'intro');
    pushCandidate(payload.recap, 'recap');
    pushCandidate(payload.outro ?? payload.credits, 'outro');
  }

  return mergeNormalizedSkipIntervals([results]);
}

async function fetchTvIntroDbIntervals(
  imdbId: string | undefined,
  tmdbId: number | undefined,
  seasonNumber: number,
  episodeNumber: number,
  signal?: AbortSignal,
): Promise<NormalizedSkipInterval[]> {
  const cleanImdb = imdbId?.trim();
  const cacheKey = `${cleanImdb || ''}:${tmdbId || ''}:${seasonNumber}:${episodeNumber}`;
  const cached = tvSkipCache.get(cacheKey);
  if (cached) return cached;

  const collected: NormalizedSkipInterval[] = [];

  if (cleanImdb && /^tt\d+$/i.test(cleanImdb)) {
    const introDbUrl = `${INTRODB_BASE_URL}?imdb_id=${encodeURIComponent(cleanImdb)}&season=${seasonNumber}&episode=${episodeNumber}`;
    const introDbJson = await fetchJsonWithTimeout(introDbUrl, signal);
    const parsed = parseTvSkipResponse(introDbJson, 'introdb');
    if (parsed.length > 0) {
      collected.push(...parsed);
    }
  }

  if (collected.length === 0 && (tmdbId || cleanImdb)) {
    const idParam = tmdbId
      ? `tmdb_id=${encodeURIComponent(String(tmdbId))}`
      : `imdb_id=${encodeURIComponent(cleanImdb!)}`;
    const theIntroUrl = `${THEINTRODB_BASE_URL}?${idParam}&season=${seasonNumber}&episode=${episodeNumber}`;
    const theIntroJson = await fetchJsonWithTimeout(theIntroUrl, signal);
    const parsed = parseTvSkipResponse(theIntroJson, 'theintrodb');
    if (parsed.length > 0) {
      collected.push(...parsed);
    }
  }

  const deduped = mergeNormalizedSkipIntervals([collected]);
  tvSkipCache.set(cacheKey, deduped);
  return deduped;
}

/**
 * Resolves AniSkip (with Jikan mal_id lookup) and IntroDB / TheIntroDB intervals
 * silently in the background with in-memory caching. Never throws or blocks playback.
 */
export async function resolveSmartSkipTimes(
  params: SmartSkipLookupParams,
): Promise<NormalizedSkipInterval[]> {
  const {seasonNumber, episodeNumber} = parseEpisodeAndSeasonHint({
    episodeTitle: params.episodeTitle,
    seasonTitle: params.seasonTitle,
    seasonNumber: params.seasonNumber,
    episodeNumber: params.episodeNumber,
  });

  const isMovie = params.mediaType?.toLowerCase() === 'movie';
  if (isMovie && !isLikelyAnime(params)) {
    return [];
  }

  const effectiveEpisode =
    episodeNumber ?? (isLikelyAnime(params) ? 1 : undefined);
  if (!effectiveEpisode) {
    return [];
  }

  const requestKey = JSON.stringify({
    t: normalizeTitleForCompare(params.title || ''),
    mal: params.malId || 0,
    imdb: params.imdbId || '',
    tmdb: params.tmdbId || 0,
    s: seasonNumber || 1,
    e: effectiveEpisode,
    d: params.durationSec ? Math.round(params.durationSec / 30) : 0,
  });

  const existingInFlight = inFlightRequests.get(requestKey);
  if (existingInFlight) {
    return existingInFlight;
  }

  const run = (async (): Promise<NormalizedSkipInterval[]> => {
    try {
      const animeLikely = isLikelyAnime(params);

      // 1. AniSkip (direct malId or cached Jikan lookup)
      let malId =
        params.malId && params.malId > 0 ? Math.floor(params.malId) : null;
      if (!malId && params.title) {
        // Strict Jikan matching when media is not explicitly flagged as anime
        // so unrelated live-action shows don't match an anime falsely.
        malId = await resolveMalIdFromJikan(
          params.title,
          !animeLikely,
          params.signal,
        );
      }

      if (malId) {
        const aniIntervals = await fetchAniSkipIntervals(
          malId,
          effectiveEpisode,
          params.durationSec,
          params.signal,
        );
        if (aniIntervals.length > 0) {
          return aniIntervals;
        }
      }

      // 2. IntroDB / TheIntroDB fallback for TV series when TMDB or IMDb ID exists
      if (!isMovie && (params.imdbId || params.tmdbId)) {
        const tvIntervals = await fetchTvIntroDbIntervals(
          params.imdbId,
          params.tmdbId,
          seasonNumber || 1,
          effectiveEpisode,
          params.signal,
        );
        if (tvIntervals.length > 0) {
          return tvIntervals;
        }
      }

      return [];
    } catch {
      return [];
    } finally {
      inFlightRequests.delete(requestKey);
    }
  })();

  inFlightRequests.set(requestKey, run);
  return run;
}
