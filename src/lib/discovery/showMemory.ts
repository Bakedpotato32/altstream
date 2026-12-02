import {mainStorage} from '../storage/StorageService';

const SHOW_MEMORY_STORAGE_KEY = 'discoveryShowMemory';
const MAX_SHOW_MEMORY_ENTRIES = 200;

export interface DiscoveryShowMemoryEntry {
  providerValue: string;
  providerName: string;
  dubLabel?: string;
  matchedItemUrl: string;
  matchedTitle?: string;
  matchedPoster?: string;
  updatedAt: number;
}

type ShowMemoryMap = Record<string, DiscoveryShowMemoryEntry>;

let memoryCache: ShowMemoryMap | null = null;

function readMemoryMap(): ShowMemoryMap {
  if (memoryCache) {
    return memoryCache;
  }
  const stored = mainStorage.getObject<ShowMemoryMap>(SHOW_MEMORY_STORAGE_KEY);
  memoryCache =
    stored && typeof stored === 'object' && !Array.isArray(stored)
      ? stored
      : {};
  return memoryCache;
}

function writeMemoryMap(map: ShowMemoryMap): void {
  const entries = Object.entries(map);
  let nextMap: ShowMemoryMap = map;
  if (entries.length > MAX_SHOW_MEMORY_ENTRIES) {
    entries.sort((a, b) => (b[1]?.updatedAt ?? 0) - (a[1]?.updatedAt ?? 0));
    nextMap = Object.fromEntries(entries.slice(0, MAX_SHOW_MEMORY_ENTRIES));
  }
  memoryCache = nextMap;
  mainStorage.setObject(SHOW_MEMORY_STORAGE_KEY, nextMap);
}

export function getShowMemory(
  discoveryId?: string,
): DiscoveryShowMemoryEntry | undefined {
  if (!discoveryId) {
    return undefined;
  }
  const map = readMemoryMap();
  const entry = map[discoveryId];
  if (!entry?.providerValue || !entry?.matchedItemUrl) {
    return undefined;
  }
  return entry;
}

export function saveShowMemory(
  discoveryId: string | undefined,
  entry: Omit<DiscoveryShowMemoryEntry, 'updatedAt'>,
): void {
  if (!discoveryId || !entry.providerValue || !entry.matchedItemUrl) {
    return;
  }
  const current = readMemoryMap();
  const next: ShowMemoryMap = {
    ...current,
    [discoveryId]: {
      ...entry,
      updatedAt: Date.now(),
    },
  };
  writeMemoryMap(next);
}

export function clearShowMemory(discoveryId?: string): void {
  if (!discoveryId) {
    return;
  }
  const current = readMemoryMap();
  if (!(discoveryId in current)) {
    return;
  }
  const next = {...current};
  delete next[discoveryId];
  writeMemoryMap(next);
}

export function clearAllShowMemory(): void {
  memoryCache = {};
  mainStorage.delete(SHOW_MEMORY_STORAGE_KEY);
}
