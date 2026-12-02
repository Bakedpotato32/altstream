import type {DiscoveryMode} from '../storage/SettingsStorage';
import {
  clearAioDiscoveryCache,
  getAioDetails,
  getAioHomeCatalogs,
  getAioQuickCategory,
  getAioSeasonEpisodes,
  searchAioCatalogs,
  testAioConnection,
} from './aioClient';
import {
  clearAutoDiscoveryCache,
  getAutoDetails,
  getAutoHomeCatalogs,
  getAutoQuickCategory,
  getAutoSeasonEpisodes,
  searchAutoCatalogs,
  testAutoConnection,
} from './autoDiscovery';
import {
  clearTmdbDiscoveryCache,
  fetchSeasonEpisodes,
  getTmdbDetails,
  getTmdbHomeCatalogs,
  getTmdbQuickCategory,
  resolveEffectiveTmdbKey,
  searchTmdb,
  testTmdbConnection,
} from './tmdbClient';
import type {
  DiscoveryCatalogRow,
  DiscoveryEpisode,
  DiscoveryItem,
  DiscoveryTestResult,
} from './types';

export * from './types';
export * from './matcher';
export * from './ambientTint';
export * from './showMemory';
export * from './headlessResolver';
export * from './sourcesPreferences';
export {
  clearAioDiscoveryCache,
  clearAutoDiscoveryCache,
  clearTmdbDiscoveryCache,
  fetchSeasonEpisodes,
  resolveEffectiveTmdbKey,
};

export function clearAllDiscoveryCaches(): void {
  clearAutoDiscoveryCache();
  clearTmdbDiscoveryCache();
  clearAioDiscoveryCache();
}

export async function testDiscoveryConnection(
  mode: Exclude<DiscoveryMode, 'off'>,
  valueOverride?: string,
): Promise<DiscoveryTestResult> {
  if (mode === 'auto') {
    return testAutoConnection();
  }
  if (mode === 'tmdb') {
    return testTmdbConnection(valueOverride);
  }
  return testAioConnection(valueOverride);
}

export async function getDiscoveryHomeCatalogs(
  mode: Exclude<DiscoveryMode, 'off'>,
  signal?: AbortSignal,
): Promise<DiscoveryCatalogRow[]> {
  if (mode === 'auto') {
    return getAutoHomeCatalogs(signal);
  }
  if (mode === 'tmdb') {
    return getTmdbHomeCatalogs(signal);
  }
  return getAioHomeCatalogs(signal);
}

export async function searchDiscoveryCatalog(
  mode: Exclude<DiscoveryMode, 'off'>,
  query: string,
  signal?: AbortSignal,
): Promise<DiscoveryItem[]> {
  if (mode === 'auto') {
    return searchAutoCatalogs(query, signal);
  }
  if (mode === 'tmdb') {
    return searchTmdb(query, signal);
  }
  return searchAioCatalogs(query, signal);
}

export async function getDiscoveryItemDetails(
  item: DiscoveryItem,
  signal?: AbortSignal,
): Promise<DiscoveryItem> {
  if (item.source === 'auto') {
    return getAutoDetails(item, signal);
  }
  if (item.source === 'tmdb') {
    return getTmdbDetails(item, signal);
  }
  return getAioDetails(item, signal);
}

export const SEARCH_QUICK_GENRES = [
  'Trending',
  'Airing',
  'Action',
  'Anime',
  'Sci-Fi',
  'Thriller',
  'Comedy',
  'Romance',
  'Horror',
] as const;

export async function getDiscoveryQuickCategory(
  mode: Exclude<DiscoveryMode, 'off'>,
  category: string,
  signal?: AbortSignal,
): Promise<DiscoveryItem[]> {
  if (mode === 'auto') {
    return getAutoQuickCategory(category, signal);
  }
  if (mode === 'tmdb') {
    return getTmdbQuickCategory(category, signal);
  }
  return getAioQuickCategory(category, signal);
}

export async function fetchDiscoverySeasonEpisodes(
  item: DiscoveryItem,
  seasonNumber: number,
  signal?: AbortSignal,
): Promise<DiscoveryEpisode[]> {
  if (item.source === 'auto') {
    return getAutoSeasonEpisodes(item, seasonNumber, signal);
  }
  if (item.source === 'tmdb') {
    const tmdbId = item.tmdbId || Number(item.id.split(':').pop());
    if (!Number.isFinite(tmdbId) || !tmdbId) return [];
    return fetchSeasonEpisodes(tmdbId, seasonNumber, signal);
  }
  return getAioSeasonEpisodes(item, seasonNumber, signal);
}
