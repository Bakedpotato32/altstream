import axios from 'axios';
import {settingsStorage} from '../storage/SettingsStorage';
import {MemoryTtlCache} from './cache';
import type {
  DiscoveryCatalogRow,
  DiscoveryItem,
  DiscoveryMediaType,
  DiscoverySeason,
  DiscoveryTestResult,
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

const HOME_TTL_MS = 10 * 60 * 1000;
const SEARCH_TTL_MS = 5 * 60 * 1000;
const DETAIL_TTL_MS = 15 * 60 * 1000;

export function normalizeAioManifestUrls(rawUrl?: string): {
  manifestUrl: string;
  baseUrl: string;
} {
  const trimmed = (rawUrl !== undefined ? rawUrl : settingsStorage.getAioMetadataManifestUrl()).trim();
  if (!trimmed) {
    throw new Error('Enter an AIOMetadata / Stremio manifest URL in Discovery Settings.');
  }
  const clean = trimmed.replace(/\/+$/, '');
  const manifestUrl = clean.endsWith('/manifest.json') ? clean : `${clean}/manifest.json`;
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
  const candidate = String(raw?.releaseInfo || raw?.year || '').trim();
  const match = candidate.match(/\b(19|20)\d{2}\b/);
  return match?.[0];
}

function mapStremioMeta(raw: any, fallbackType = 'movie'): DiscoveryItem | null {
  const id = String(raw?.id || raw?.imdb_id || '').trim();
  const title = String(raw?.name || raw?.title || '').trim();
  if (!id || !title) return null;

  const genres = Array.isArray(raw?.genres) ? raw.genres.map(String).filter(Boolean) : undefined;
  const aioType = String(raw?.type || fallbackType || 'movie');
  const imdbId =
    typeof raw?.imdb_id === 'string'
      ? raw.imdb_id
      : id.startsWith('tt')
        ? id
        : undefined;

  let seasons: DiscoverySeason[] | undefined;
  if (Array.isArray(raw?.videos) && raw.videos.length > 0) {
    const bySeason = new Map<number, number>();
    for (const v of raw.videos) {
      const sNum = Number.isFinite(Number(v?.season)) ? Number(v.season) : 1;
      bySeason.set(sNum, (bySeason.get(sNum) ?? 0) + 1);
    }
    seasons = Array.from(bySeason.entries())
      .sort((a, b) => a[0] - b[0])
      .map(([seasonNumber, episodeCount]) => ({
        seasonNumber,
        name: seasonNumber === 0 ? 'Specials' : `Season ${seasonNumber}`,
        episodeCount,
      }));
  }

  const altTitles: string[] = Array.isArray(raw?.aliases)
    ? raw.aliases.map((x: any) => String(x || '').trim()).filter(Boolean).slice(0, 6)
    : [];

  return {
    id: `aio:${aioType}:${id}`,
    source: 'aiometadata',
    mediaType: mapMediaType(aioType, genres),
    title,
    originalTitle: raw?.originalName && raw.originalName !== title ? String(raw.originalName) : undefined,
    alternateTitles: altTitles.length ? altTitles : undefined,
    year: formatYear(raw),
    overview: raw?.description?.trim() || undefined,
    poster: raw?.poster?.trim() || undefined,
    backdrop: raw?.background?.trim() || raw?.poster?.trim() || undefined,
    logo: raw?.logo?.trim() || undefined,
    rating: raw?.imdbRating ? String(raw.imdbRating).trim() : undefined,
    genres,
    runtime: raw?.runtime ? String(raw.runtime).trim() : undefined,
    imdbId,
    aioType,
    aioId: id,
    seasons,
  };
}

function isBrowseCatalog(catalog: StremioCatalogDescriptor): boolean {
  if (Array.isArray(catalog.extra)) {
    return !catalog.extra.some(e => e.isRequired);
  }
  return !(Array.isArray(catalog.extraRequired) && catalog.extraRequired.length > 0);
}

function supportsSearch(catalog: StremioCatalogDescriptor): boolean {
  if (Array.isArray(catalog.extra)) {
    return catalog.extra.some(e => e.name === 'search');
  }
  return Array.isArray(catalog.extraSupported) && catalog.extraSupported.includes('search');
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
}

export async function testAioConnection(rawUrl?: string): Promise<DiscoveryTestResult> {
  try {
    const {manifest, baseUrl} = await fetchAioManifest(rawUrl);
    const catalogs = manifest.catalogs ?? [];
    const firstBrowsable = catalogs.find(isBrowseCatalog) ?? catalogs[0];
    if (firstBrowsable) {
      await axios.get(
        `${baseUrl}/catalog/${encodeURIComponent(firstBrowsable.type)}/${encodeURIComponent(firstBrowsable.id)}.json`,
        {timeout: 9000},
      ).catch(() => null);
    }
    return {
      ok: true,
      message: `Connected to ${manifest.name || 'AIOMetadata'} (${catalogs.length} catalogs).`,
    };
  } catch (err: any) {
    return {
      ok: false,
      message: err?.message || 'Failed to load AIOMetadata manifest.',
    };
  }
}

export async function getAioHomeCatalogs(signal?: AbortSignal): Promise<DiscoveryCatalogRow[]> {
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
        catalog.type === 'series' ? 'Series' : catalog.type === 'anime' ? 'Anime' : 'Movies';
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
    .filter((r): r is PromiseFulfilledResult<DiscoveryCatalogRow> => r.status === 'fulfilled')
    .map(r => r.value)
    .filter(row => row.items.length > 0);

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
  const targetCatalogs = (catalogs.length > 0 ? catalogs : (manifest.catalogs ?? [])).slice(0, 4);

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

export async function getAioDetails(
  item: DiscoveryItem,
  signal?: AbortSignal,
): Promise<DiscoveryItem> {
  const aioType = item.aioType || (item.mediaType === 'movie' ? 'movie' : 'series');
  const aioId = item.aioId || item.id.replace(/^aio:[^:]+:/, '');
  if (!aioId) return item;

  const {baseUrl} = normalizeAioManifestUrls();
  const cacheKey = `aio:detail:${baseUrl}:${aioType}:${aioId}`;
  const cached = detailCache.get(cacheKey);
  if (cached) return cached;

  try {
    const res = await axios.get<{meta?: any}>(
      `${baseUrl}/meta/${encodeURIComponent(aioType)}/${encodeURIComponent(aioId)}.json`,
      {signal, timeout: 10000},
    );
    const meta = res.data?.meta;
    if (!meta) return item;
    const mapped = mapStremioMeta(meta, aioType);
    if (!mapped) return item;
    const merged: DiscoveryItem = {
      ...item,
      ...mapped,
      poster: mapped.poster || item.poster,
      backdrop: mapped.backdrop || item.backdrop || mapped.poster || item.poster,
      genres: mapped.genres?.length ? mapped.genres : item.genres,
      alternateTitles: mapped.alternateTitles?.length
        ? mapped.alternateTitles
        : item.alternateTitles,
    };
    detailCache.set(cacheKey, merged, DETAIL_TTL_MS);
    return merged;
  } catch {
    return item;
  }
}

export function clearAioDiscoveryCache(): void {
  manifestCache.clear();
  catalogCache.clear();
  searchCache.clear();
  detailCache.clear();
}
