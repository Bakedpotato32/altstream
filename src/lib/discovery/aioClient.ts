import axios from 'axios';
import {settingsStorage} from '../storage/SettingsStorage';
import {MemoryTtlCache} from './cache';
import {formatDiscoveryError} from './httpError';
import {
  fetchSeasonEpisodes,
  findTmdbMatchForItem,
  getTmdbDetails,
  resolveEffectiveTmdbKey,
} from './tmdbClient';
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

interface StremioExtra {
  name: string;
  isRequired?: boolean;
  options?: string[];
}

interface StremioCatalogDescriptor {
  type: string;
  id: string;
  name?: string;
  extra?: StremioExtra[];
  extraRequired?: string[];
  extraSupported?: string[];
}

interface StremioManifest {
  id?: string;
  name?: string;
  version?: string;
  description?: string;
  catalogs?: StremioCatalogDescriptor[];
}

const manifestCache = new MemoryTtlCache<StremioManifest>(20);
const catalogCache = new MemoryTtlCache<DiscoveryCatalogRow[]>(20);
const searchCache = new MemoryTtlCache<DiscoveryItem[]>(60);
const detailCache = new MemoryTtlCache<DiscoveryItem>(100);
const aioSeasonCache = new MemoryTtlCache<DiscoveryEpisode[]>(160);

const HOME_TTL_MS = 10 * 60 * 1000;
const SEARCH_TTL_MS = 5 * 60 * 1000;
const DETAIL_TTL_MS = 15 * 60 * 1000;

export function normalizeAioManifestUrls(rawUrl?: string): {
  manifestUrl: string;
  baseUrl: string;
} {
  const trimmed = (
    rawUrl !== undefined ? rawUrl : settingsStorage.getAioMetadataManifestUrl()
  ).trim();
  if (!trimmed) {
    throw new Error(
      'Enter an AIOMetadata / Stremio manifest URL in Discovery Settings.',
    );
  }
  const clean = trimmed.replace(/\/+$/, '');
  const manifestUrl = clean.endsWith('/manifest.json')
    ? clean
    : `${clean}/manifest.json`;
  const baseUrl = manifestUrl.replace(/\/manifest\.json$/, '');
  return {manifestUrl, baseUrl};
}

function mapMediaType(type?: string, genres?: string[]): DiscoveryMediaType {
  const t = (type || '').toLowerCase();
  if (t.includes('anime')) return 'anime';
  if (genres?.some(g => g.toLowerCase() === 'anime')) return 'anime';
  if (t === 'series' || t === 'tv' || t === 'show') return 'series';
  return 'movie';
}

function formatYear(raw: any): string | undefined {
  const candidate = String(
    raw?.releaseInfo || raw?.year || raw?.released || '',
  ).trim();
  const match = candidate.match(/\b(19|20)\d{2}\b/);
  return match?.[0];
}

function parseAioVideos(
  rawVideos: any[],
): {
  seasons?: DiscoverySeason[];
  videosBySeason?: Record<number, DiscoveryEpisode[]>;
} {
  if (!Array.isArray(rawVideos) || rawVideos.length === 0) {
    return {};
  }

  const bySeason = new Map<number, DiscoveryEpisode[]>();
  rawVideos.forEach((v, idx) => {
    const seasonNumber = Number.isFinite(Number(v?.season))
      ? Number(v.season)
      : 1;
    const epRaw = v?.episode ?? v?.number;
    const episodeNumber = Number.isFinite(Number(epRaw))
      ? Number(epRaw)
      : idx + 1;
    const name =
      String(v?.name || v?.title || '').trim() || `Episode ${episodeNumber}`;
    const overview =
      String(v?.overview || v?.description || '').trim() || undefined;
    const stillUrl =
      String(v?.thumbnail || v?.still || v?.still_path || '').trim() ||
      undefined;
    const airDate = v?.released
      ? String(v.released).slice(0, 10)
      : v?.firstAired
        ? String(v.firstAired).slice(0, 10)
        : undefined;
    const runtime = v?.runtime ? String(v.runtime).trim() : undefined;
    const rating =
      typeof v?.rating === 'number' || typeof v?.rating === 'string'
        ? String(v.rating).trim() || undefined
        : undefined;

    const list = bySeason.get(seasonNumber) ?? [];
    list.push({
      episodeNumber,
      seasonNumber,
      name,
      overview,
      stillUrl,
      airDate,
      runtime,
      rating,
    });
    bySeason.set(seasonNumber, list);
  });

  const sortedSeasons = Array.from(bySeason.keys()).sort((a, b) => {
    if (a === 0 && b !== 0) return 1;
    if (b === 0 && a !== 0) return -1;
    return a - b;
  });

  const videosBySeason: Record<number, DiscoveryEpisode[]> = {};
  const seasons: DiscoverySeason[] = [];

  for (const sNum of sortedSeasons) {
    const eps = (bySeason.get(sNum) ?? []).sort(
      (a, b) => a.episodeNumber - b.episodeNumber,
    );
    videosBySeason[sNum] = eps;
    seasons.push({
      seasonNumber: sNum,
      name: sNum === 0 ? 'Specials' : `Season ${sNum}`,
      episodeCount: eps.length,
    });
  }

  return {seasons, videosBySeason};
}

function parseAioCast(raw: any): DiscoveryCast[] | undefined {
  const richCast = raw?.credits_cast || raw?.castDetails;
  if (Array.isArray(richCast) && richCast.length > 0) {
    const list = richCast
      .slice(0, 16)
      .map((c: any) => ({
        id: String(c?.id ?? c?.name ?? ''),
        name: String(c?.name || '').trim(),
        character: c?.character ? String(c.character).trim() : undefined,
        profileUrl:
          String(c?.profileUrl || c?.profile_path || c?.photo || '').trim() ||
          undefined,
      }))
      .filter((c: DiscoveryCast) => Boolean(c.name));
    if (list.length > 0) return list;
  }

  if (Array.isArray(raw?.cast) && raw.cast.length > 0) {
    const list: DiscoveryCast[] = [];
    for (const entry of raw.cast.slice(0, 16)) {
      if (typeof entry === 'string' && entry.trim()) {
        list.push({id: entry.trim(), name: entry.trim()});
      } else if (entry && typeof entry === 'object' && entry.name) {
        list.push({
          id: String(entry.id ?? entry.name),
          name: String(entry.name).trim(),
          character: entry.character
            ? String(entry.character).trim()
            : undefined,
          profileUrl: entry.photo || entry.profileUrl || undefined,
        });
      }
    }
    if (list.length > 0) return list;
  }

  return undefined;
}

function parseAioTrailers(raw: any): DiscoveryTrailer[] | undefined {
  const seen = new Set<string>();
  const out: DiscoveryTrailer[] = [];

  const pushTrailer = (key?: string, name?: string, type?: string) => {
    const cleanKey = (key || '').trim();
    if (!cleanKey || seen.has(cleanKey)) return;
    seen.add(cleanKey);
    out.push({
      id: cleanKey,
      name: (name || type || 'Trailer').trim(),
      site: 'YouTube',
      key: cleanKey,
      type: type || 'Trailer',
      url: `https://www.youtube.com/watch?v=${cleanKey}`,
    });
  };

  if (Array.isArray(raw?.trailerStreams)) {
    for (const tr of raw.trailerStreams) {
      pushTrailer(tr?.ytId, tr?.title, 'Trailer');
    }
  }
  if (Array.isArray(raw?.trailers)) {
    for (const tr of raw.trailers) {
      pushTrailer(tr?.source || tr?.ytId || tr?.key, tr?.title, tr?.type);
    }
  }

  return out.length > 0 ? out.slice(0, 5) : undefined;
}

function mapStremioMeta(
  raw: any,
  fallbackType = 'movie',
): DiscoveryItem | null {
  const id = String(raw?.id || raw?.imdb_id || '').trim();
  const title = String(raw?.name || raw?.title || '').trim();
  if (!id || !title) return null;

  const genres = Array.isArray(raw?.genres)
    ? raw.genres.map(String).filter(Boolean)
    : undefined;
  const aioType = String(raw?.type || fallbackType || 'movie');
  const imdbId =
    typeof raw?.imdb_id === 'string'
      ? raw.imdb_id
      : id.startsWith('tt')
        ? id
        : undefined;

  const tmdbMatch =
    Number(raw?.tmdb_id || raw?.moviedb_id) ||
    (id.startsWith('tmdb:') ? Number(id.split(':').pop()) : undefined);

  const malMatch =
    Number(raw?.mal_id || raw?.malId || raw?.ids?.mal) ||
    (id.startsWith('mal:') ? Number(id.split(':').pop()) : undefined);

  const {seasons, videosBySeason} = parseAioVideos(raw?.videos ?? []);

  const altTitles: string[] = Array.isArray(raw?.aliases)
    ? raw.aliases
        .map((x: any) => String(x || '').trim())
        .filter(Boolean)
        .slice(0, 6)
    : [];

  const directorRaw = Array.isArray(raw?.director)
    ? raw.director.filter(Boolean).join(', ')
    : raw?.director;

  return {
    id: `aio:${aioType}:${id}`,
    source: 'aiometadata',
    mediaType: mapMediaType(aioType, genres),
    title,
    originalTitle:
      raw?.originalName && raw.originalName !== title
        ? String(raw.originalName)
        : undefined,
    alternateTitles: altTitles.length ? altTitles : undefined,
    year: formatYear(raw),
    overview: (raw?.description || raw?.overview)?.trim() || undefined,
    tagline: raw?.tagline?.trim() || undefined,
    certification:
      String(raw?.ageRating || raw?.certification || '').trim() || undefined,
    status: raw?.status?.trim() || undefined,
    director: directorRaw ? String(directorRaw).trim() : undefined,
    poster: raw?.poster?.trim() || undefined,
    backdrop:
      raw?.background?.trim() || raw?.poster?.trim() || undefined,
    logo: raw?.logo?.trim() || undefined,
    logoUrl: raw?.logo?.trim() || undefined,
    rating: raw?.imdbRating ? String(raw.imdbRating).trim() : undefined,
    genres,
    runtime: raw?.runtime ? String(raw.runtime).trim() : undefined,
    imdbId,
    tmdbId: tmdbMatch && Number.isFinite(tmdbMatch) ? tmdbMatch : undefined,
    malId:
      malMatch && Number.isFinite(malMatch) && malMatch > 0
        ? malMatch
        : undefined,
    aioType,
    aioId: id,
    seasons,
    cast: parseAioCast(raw),
    trailers: parseAioTrailers(raw),
    aioVideosBySeason: videosBySeason,
  };
}

function isBrowseCatalog(catalog: StremioCatalogDescriptor): boolean {
  if (Array.isArray(catalog.extra)) {
    return !catalog.extra.some(e => e.isRequired);
  }
  return !(
    Array.isArray(catalog.extraRequired) && catalog.extraRequired.length > 0
  );
}

function supportsSearch(catalog: StremioCatalogDescriptor): boolean {
  if (Array.isArray(catalog.extra)) {
    return catalog.extra.some(e => e.name === 'search');
  }
  return (
    Array.isArray(catalog.extraSupported) &&
    catalog.extraSupported.includes('search')
  );
}

export async function fetchAioManifest(
  rawUrl?: string,
  signal?: AbortSignal,
): Promise<{manifest: StremioManifest; baseUrl: string}> {
  const {manifestUrl, baseUrl} = normalizeAioManifestUrls(rawUrl);
  const cached = manifestCache.get(manifestUrl);
  if (cached) {
    return {manifest: cached, baseUrl};
  }
  try {
    const res = await axios.get<StremioManifest>(manifestUrl, {
      signal,
      timeout: 10000,
    });
    const manifest = res.data;
    if (!manifest || !Array.isArray(manifest.catalogs)) {
      throw new Error('Manifest is missing a valid catalogs array.');
    }
    manifestCache.set(manifestUrl, manifest, HOME_TTL_MS);
    return {manifest, baseUrl};
  } catch (err: any) {
    if (err?.name === 'CanceledError' || err?.code === 'ERR_CANCELED') {
      throw err;
    }
    throw new Error(formatDiscoveryError(err, 'AIOMetadata'));
  }
}

export async function testAioConnection(
  rawUrl?: string,
): Promise<DiscoveryTestResult> {
  try {
    const {manifest, baseUrl} = await fetchAioManifest(rawUrl);
    const catalogs = manifest.catalogs ?? [];
    const firstBrowsable = catalogs.find(isBrowseCatalog) ?? catalogs[0];
    if (firstBrowsable) {
      await axios
        .get(
          `${baseUrl}/catalog/${encodeURIComponent(firstBrowsable.type)}/${encodeURIComponent(firstBrowsable.id)}.json`,
          {timeout: 9000},
        )
        .catch(() => null);
    }
    return {
      ok: true,
      message: `Connected to ${manifest.name || 'AIOMetadata'} (${catalogs.length} catalogs).`,
    };
  } catch (err: any) {
    return {
      ok: false,
      message:
        err?.message || formatDiscoveryError(err, 'AIOMetadata'),
    };
  }
}

export async function getAioHomeCatalogs(
  signal?: AbortSignal,
): Promise<DiscoveryCatalogRow[]> {
  const {manifest, baseUrl} = await fetchAioManifest(undefined, signal);
  const cacheKey = `aio:home:${baseUrl}`;
  const cached = catalogCache.get(cacheKey);
  if (cached) return cached;

  const browsable = (manifest.catalogs ?? []).filter(isBrowseCatalog).slice(0, 6);
  const results = await Promise.allSettled(
    browsable.map(async catalog => {
      const url = `${baseUrl}/catalog/${encodeURIComponent(catalog.type)}/${encodeURIComponent(catalog.id)}.json`;
      const res = await axios.get<{metas?: any[]}>(url, {signal, timeout: 10000});
      const items = (res.data?.metas ?? [])
        .map(m => mapStremioMeta(m, catalog.type))
        .filter((x): x is DiscoveryItem => Boolean(x));
      const typeLabel =
        catalog.type === 'series'
          ? 'Series'
          : catalog.type === 'anime'
            ? 'Anime'
            : 'Movies';
      const title = catalog.name ? `${catalog.name} · ${typeLabel}` : typeLabel;
      return {
        id: `aio-${catalog.type}-${catalog.id}`,
        title,
        mediaType: mapMediaType(catalog.type),
        items,
      } satisfies DiscoveryCatalogRow;
    }),
  );

  const rows = results
    .filter(
      (r): r is PromiseFulfilledResult<DiscoveryCatalogRow> =>
        r.status === 'fulfilled',
    )
    .map(r => r.value)
    .filter(row => row.items.length > 0);

  if (rows.length === 0 && browsable.length > 0) {
    const firstRejected = results.find(
      (r): r is PromiseRejectedResult => r.status === 'rejected',
    );
    if (firstRejected) {
      throw new Error(formatDiscoveryError(firstRejected.reason, 'AIOMetadata'));
    }
  }

  if (rows.length > 0) {
    catalogCache.set(cacheKey, rows, HOME_TTL_MS);
  }
  return rows;
}

export async function searchAioCatalogs(
  query: string,
  signal?: AbortSignal,
): Promise<DiscoveryItem[]> {
  const clean = query.trim();
  if (clean.length < 2) return [];
  const {manifest, baseUrl} = await fetchAioManifest(undefined, signal);
  const cacheKey = `aio:search:${baseUrl}:${clean.toLowerCase()}`;
  const cached = searchCache.get(cacheKey);
  if (cached) return cached;

  const catalogs = (manifest.catalogs ?? []).filter(supportsSearch);
  const targetCatalogs = (
    catalogs.length > 0 ? catalogs : (manifest.catalogs ?? [])
  ).slice(0, 4);

  const results = await Promise.allSettled(
    targetCatalogs.map(async catalog => {
      const url = `${baseUrl}/catalog/${encodeURIComponent(catalog.type)}/${encodeURIComponent(catalog.id)}/search=${encodeURIComponent(clean)}.json`;
      const res = await axios.get<{metas?: any[]}>(url, {signal, timeout: 9000});
      return (res.data?.metas ?? [])
        .map(m => mapStremioMeta(m, catalog.type))
        .filter((x): x is DiscoveryItem => Boolean(x));
    }),
  );

  const deduped = new Map<string, DiscoveryItem>();
  for (const res of results) {
    if (res.status !== 'fulfilled') continue;
    for (const item of res.value) {
      if (!deduped.has(item.id)) {
        deduped.set(item.id, item);
      }
    }
  }
  const merged = Array.from(deduped.values());
  searchCache.set(cacheKey, merged, SEARCH_TTL_MS);
  return merged;
}

async function enrichWithTmdbFallback(
  merged: DiscoveryItem,
  signal?: AbortSignal,
): Promise<DiscoveryItem> {
  if (!resolveEffectiveTmdbKey()) return merged;
  const needsCastPhotos =
    !merged.cast?.length || merged.cast.every(c => !c.profileUrl);
  const needsEnrichment =
    !merged.overview ||
    !merged.backdrop ||
    needsCastPhotos ||
    !merged.trailers?.length ||
    !merged.similar?.length ||
    !merged.tmdbId;

  if (!needsEnrichment) return merged;

  try {
    const found = await findTmdbMatchForItem(merged, signal);
    if (!found) return merged;

    const tmdbDetail = await getTmdbDetails(
      {
        ...merged,
        id: `tmdb:${found.tmdbType}:${found.tmdbId}`,
        source: 'tmdb',
        mediaType:
          merged.mediaType === 'anime'
            ? 'anime'
            : found.tmdbType === 'tv'
              ? 'series'
              : 'movie',
        tmdbId: found.tmdbId,
      },
      signal,
    );

    return {
      ...merged,
      tmdbId: tmdbDetail.tmdbId ?? found.tmdbId,
      overview: merged.overview || tmdbDetail.overview,
      tagline: merged.tagline || tmdbDetail.tagline,
      certification: merged.certification || tmdbDetail.certification,
      status: merged.status || tmdbDetail.status,
      director: merged.director || tmdbDetail.director,
      poster: merged.poster || tmdbDetail.poster,
      backdrop: merged.backdrop || tmdbDetail.backdrop,
      logo: merged.logo || tmdbDetail.logo,
      logoUrl: merged.logoUrl || merged.logo || tmdbDetail.logoUrl || tmdbDetail.logo,
      rating: merged.rating || tmdbDetail.rating,
      runtime: merged.runtime || tmdbDetail.runtime,
      genres: merged.genres?.length ? merged.genres : tmdbDetail.genres,
      alternateTitles: merged.alternateTitles?.length
        ? merged.alternateTitles
        : tmdbDetail.alternateTitles,
      seasons: merged.seasons?.length ? merged.seasons : tmdbDetail.seasons,
      cast: !needsCastPhotos ? merged.cast : tmdbDetail.cast ?? merged.cast,
      trailers: merged.trailers?.length ? merged.trailers : tmdbDetail.trailers,
      similar: merged.similar?.length ? merged.similar : tmdbDetail.similar,
    };
  } catch {
    return merged;
  }
}

export async function getAioDetails(
  item: DiscoveryItem,
  signal?: AbortSignal,
): Promise<DiscoveryItem> {
  const aioType = item.aioType || (item.mediaType === 'movie' ? 'movie' : 'series');
  const aioId = item.aioId || item.id.replace(/^aio:[^:]+:/, '');
  if (!aioId) return item;

  const {baseUrl} = normalizeAioManifestUrls();
  const hasTmdbFallback = Boolean(resolveEffectiveTmdbKey());
  const cacheKey = `aio:detail:${baseUrl}:${aioType}:${aioId}:hb=${hasTmdbFallback ? 1 : 0}`;
  const cached = detailCache.get(cacheKey);
  if (cached) return cached;

  let merged: DiscoveryItem = item;
  try {
    const res = await axios.get<{meta?: any}>(
      `${baseUrl}/meta/${encodeURIComponent(aioType)}/${encodeURIComponent(aioId)}.json`,
      {signal, timeout: 10000},
    );
    const meta = res.data?.meta;
    if (meta) {
      const mapped = mapStremioMeta(meta, aioType);
      if (mapped) {
        merged = {
          ...item,
          ...mapped,
          poster: mapped.poster || item.poster,
          backdrop: mapped.backdrop || item.backdrop || mapped.poster || item.poster,
          genres: mapped.genres?.length ? mapped.genres : item.genres,
          alternateTitles: mapped.alternateTitles?.length
            ? mapped.alternateTitles
            : item.alternateTitles,
        };
      }
    }
  } catch {
    // Keep partial item and still attempt TMDB fallback below if available
  }

  merged = await enrichWithTmdbFallback(merged, signal);
  detailCache.set(cacheKey, merged, DETAIL_TTL_MS);
  return merged;
}

export async function getAioSeasonEpisodes(
  item: DiscoveryItem,
  seasonNumber: number,
  signal?: AbortSignal,
): Promise<DiscoveryEpisode[]> {
  const cacheKey = `aio:season:${item.id}:${seasonNumber}:t=${resolveEffectiveTmdbKey() ? 1 : 0}`;
  const cached = aioSeasonCache.get(cacheKey);
  if (cached) return cached;

  let baseEpisodes: DiscoveryEpisode[] =
    item.aioVideosBySeason?.[seasonNumber] ?? [];

  if (baseEpisodes.length === 0 && !item.aioVideosBySeason) {
    const enrichedItem = await getAioDetails(item, signal);
    baseEpisodes = enrichedItem.aioVideosBySeason?.[seasonNumber] ?? [];
  }

  const missingRichEpisodeData =
    baseEpisodes.length === 0 ||
    baseEpisodes.some(ep => !ep.stillUrl || !ep.overview);

  if (missingRichEpisodeData && resolveEffectiveTmdbKey()) {
    try {
      const found = await findTmdbMatchForItem(item, signal);
      if (found && found.tmdbType === 'tv') {
        const tmdbEpisodes = await fetchSeasonEpisodes(
          found.tmdbId,
          seasonNumber,
          signal,
        );
        if (tmdbEpisodes.length > 0) {
          if (baseEpisodes.length === 0) {
            baseEpisodes = tmdbEpisodes;
          } else {
            const tmdbMap = new Map(
              tmdbEpisodes.map(ep => [ep.episodeNumber, ep]),
            );
            baseEpisodes = baseEpisodes.map(ep => {
              const tmdbEp = tmdbMap.get(ep.episodeNumber);
              if (!tmdbEp) return ep;
              const genericTitle = /^episode\s*\d+$/i.test(ep.name);
              return {
                ...ep,
                name: genericTitle && tmdbEp.name ? tmdbEp.name : ep.name,
                overview: ep.overview || tmdbEp.overview,
                stillUrl: ep.stillUrl || tmdbEp.stillUrl,
                airDate: ep.airDate || tmdbEp.airDate,
                runtime: ep.runtime || tmdbEp.runtime,
                rating: ep.rating || tmdbEp.rating,
              };
            });
          }
        }
      }
    } catch {
      // Keep AIOMetadata episodes cleanly
    }
  }

  aioSeasonCache.set(cacheKey, baseEpisodes, DETAIL_TTL_MS);
  return baseEpisodes;
}

export async function getAioQuickCategory(
  category: string,
  signal?: AbortSignal,
): Promise<DiscoveryItem[]> {
  const rows = await getAioHomeCatalogs(signal);
  const deduped = new Map<string, DiscoveryItem>();
  const lowerCat = category.toLowerCase();

  for (const row of rows) {
    for (const item of row.items) {
      if (lowerCat === 'trending') {
        if (!deduped.has(item.id)) deduped.set(item.id, item);
      } else if (lowerCat === 'anime') {
        if (item.mediaType === 'anime' && !deduped.has(item.id)) {
          deduped.set(item.id, item);
        }
      } else {
        const matchesGenre = item.genres?.some(g =>
          g.toLowerCase().includes(lowerCat),
        );
        if (matchesGenre && !deduped.has(item.id)) {
          deduped.set(item.id, item);
        }
      }
    }
  }

  if (deduped.size < 6 && lowerCat !== 'trending') {
    const searched = await searchAioCatalogs(category, signal).catch(
      () => [] as DiscoveryItem[],
    );
    for (const it of searched) {
      if (!deduped.has(it.id)) deduped.set(it.id, it);
    }
  }

  return Array.from(deduped.values()).slice(0, 24);
}

export function clearAioDiscoveryCache(): void {
  manifestCache.clear();
  catalogCache.clear();
  searchCache.clear();
  detailCache.clear();
  aioSeasonCache.clear();
}
