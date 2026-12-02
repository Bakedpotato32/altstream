import type {DiscoveryMode} from '../storage/SettingsStorage';
import {
  clearAioDiscoveryCache,
  getAioDetails,
  getAioHomeCatalogs,
  searchAioCatalogs,
  testAioConnection,
} from './aioClient';
import {
  clearTmdbDiscoveryCache,
  getTmdbDetails,
  getTmdbHomeCatalogs,
  searchTmdb,
  testTmdbConnection,
} from './tmdbClient';
import type {
  DiscoveryCatalogRow,
  DiscoveryItem,
  DiscoveryTestResult,
} from './types';

export * from './types';
export * from './matcher';
export {clearAioDiscoveryCache, clearTmdbDiscoveryCache};

export function clearAllDiscoveryCaches(): void {
  clearTmdbDiscoveryCache();
  clearAioDiscoveryCache();
}

export async function testDiscoveryConnection(
  mode: Exclude<DiscoveryMode, 'off'>,
  valueOverride?: string,
): Promise<DiscoveryTestResult> {
  if (mode === 'tmdb') {
    return testTmdbConnection(valueOverride);
  }
  return testAioConnection(valueOverride);
}

export async function getDiscoveryHomeCatalogs(
  mode: Exclude<DiscoveryMode, 'off'>,
  signal?: AbortSignal,
): Promise<DiscoveryCatalogRow[]> {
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
  if (mode === 'tmdb') {
    return searchTmdb(query, signal);
  }
  return searchAioCatalogs(query, signal);
}

export async function getDiscoveryItemDetails(
  item: DiscoveryItem,
  signal?: AbortSignal,
): Promise<DiscoveryItem> {
  if (item.source === 'tmdb') {
    return getTmdbDetails(item, signal);
  }
  return getAioDetails(item, signal);
}
