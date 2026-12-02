import {create} from 'zustand';
import {cacheStorage, mainStorage} from '../storage/StorageService';
import {SettingsKeys} from '../storage/settingsKeys';
import {resolveEffectiveTmdbKey} from '../discovery/tmdbClient';
import type {DiscoveryItem} from '../discovery/types';
import {fetchAniListLists, fetchAniListViewer} from './anilistClient';
import {fetchSimklLists, fetchSimklUser} from './simklClient';
import type {TrackerListEntry, TrackerUserProfile} from './types';

const SYNCED_CACHE_KEY = 'trackerSyncedEntriesCache_v1';

const readJson = <T,>(raw: string | undefined, fallback: T): T => {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
};

const readProfile = (key: SettingsKeys): TrackerUserProfile | null => {
  return readJson<TrackerUserProfile | null>(mainStorage.getString(key), null);
};

const readAutoScrobble = (): boolean => {
  const val = mainStorage.getBool(SettingsKeys.TRACKER_AUTO_SCROBBLE);
  return val === undefined ? true : val;
};

export function trackerEntryToDiscoveryItem(entry: TrackerListEntry): DiscoveryItem {
  const hasTmdb = Boolean(entry.tmdbId) || Boolean(resolveEffectiveTmdbKey());
  const tmdbType = entry.mediaType === 'movie' ? 'movie' : 'tv';
  const useAuto = !hasTmdb;
  const id = entry.tmdbId
    ? `tmdb:${tmdbType}:${entry.tmdbId}`
    : useAuto && entry.anilistId
      ? `auto:anime:${entry.anilistId}`
      : useAuto && entry.imdbId
        ? `auto:${entry.mediaType === 'movie' ? 'movie' : 'series'}:${entry.imdbId}`
        : `tracker:${entry.provider}:${entry.key}`;

  return {
    id,
    source: hasTmdb ? 'tmdb' : 'auto',
    mediaType: entry.mediaType,
    title: entry.title,
    originalTitle: entry.originalTitle,
    year: entry.year,
    overview: entry.overview,
    poster: entry.poster,
    backdrop: entry.backdrop,
    rating: entry.rating,
    genres: entry.genres,
    tmdbId: entry.tmdbId,
    imdbId: entry.imdbId,
    malId: entry.malId,
    aioId: entry.anilistId ? String(entry.anilistId) : entry.imdbId,
    aioType: entry.mediaType,
  };
}

interface TrackerState {
  anilistToken: string;
  anilistProfile: TrackerUserProfile | null;
  simklToken: string;
  simklClientId: string;
  simklProfile: TrackerUserProfile | null;
  autoScrobble: boolean;
  syncing: boolean;
  lastError: string | null;
  lastSyncedAt: number | null;
  syncedEntries: TrackerListEntry[];

  setAutoScrobble: (enabled: boolean) => void;
  connectAniList: (token: string) => Promise<TrackerUserProfile>;
  disconnectAniList: () => void;
  connectSimkl: (token: string, clientId?: string) => Promise<TrackerUserProfile>;
  disconnectSimkl: () => void;
  refreshSyncedLists: () => Promise<TrackerListEntry[]>;
  syncFromStorage: () => void;
}

const useTrackerStore = create<TrackerState>()((set, get) => ({
  anilistToken: mainStorage.getString(SettingsKeys.ANILIST_TOKEN) || '',
  anilistProfile: readProfile(SettingsKeys.ANILIST_USER),
  simklToken: mainStorage.getString(SettingsKeys.SIMKL_TOKEN) || '',
  simklClientId: mainStorage.getString(SettingsKeys.SIMKL_CLIENT_ID) || '',
  simklProfile: readProfile(SettingsKeys.SIMKL_USER),
  autoScrobble: readAutoScrobble(),
  syncing: false,
  lastError: null,
  lastSyncedAt: null,
  syncedEntries: readJson<TrackerListEntry[]>(
    cacheStorage.getString(SYNCED_CACHE_KEY),
    [],
  ),

  setAutoScrobble: enabled => {
    mainStorage.setBool(SettingsKeys.TRACKER_AUTO_SCROBBLE, enabled);
    set({autoScrobble: enabled});
  },

  connectAniList: async rawToken => {
    const token = rawToken.trim();
    if (!token) {
      throw new Error('Paste an AniList personal access token first.');
    }
    const profile = await fetchAniListViewer(token);
    mainStorage.setString(SettingsKeys.ANILIST_TOKEN, token);
    mainStorage.setString(SettingsKeys.ANILIST_USER, JSON.stringify(profile));
    set({anilistToken: token, anilistProfile: profile, lastError: null});
    void get().refreshSyncedLists().catch(() => {});
    return profile;
  },

  disconnectAniList: () => {
    mainStorage.setString(SettingsKeys.ANILIST_TOKEN, '');
    mainStorage.setString(SettingsKeys.ANILIST_USER, '');
    const remaining = get().syncedEntries.filter(e => e.provider !== 'anilist');
    cacheStorage.setString(SYNCED_CACHE_KEY, JSON.stringify(remaining));
    set({
      anilistToken: '',
      anilistProfile: null,
      syncedEntries: remaining,
    });
  },

  connectSimkl: async (rawToken, rawClientId) => {
    const token = rawToken.trim();
    const clientId = (rawClientId ?? get().simklClientId).trim();
    if (!token) {
      throw new Error('Paste a Simkl OAuth access token first.');
    }
    const profile = await fetchSimklUser(token, clientId || undefined);
    mainStorage.setString(SettingsKeys.SIMKL_TOKEN, token);
    mainStorage.setString(SettingsKeys.SIMKL_CLIENT_ID, clientId);
    mainStorage.setString(SettingsKeys.SIMKL_USER, JSON.stringify(profile));
    set({
      simklToken: token,
      simklClientId: clientId,
      simklProfile: profile,
      lastError: null,
    });
    void get().refreshSyncedLists().catch(() => {});
    return profile;
  },

  disconnectSimkl: () => {
    mainStorage.setString(SettingsKeys.SIMKL_TOKEN, '');
    mainStorage.setString(SettingsKeys.SIMKL_USER, '');
    const remaining = get().syncedEntries.filter(e => e.provider !== 'simkl');
    cacheStorage.setString(SYNCED_CACHE_KEY, JSON.stringify(remaining));
    set({
      simklToken: '',
      simklProfile: null,
      syncedEntries: remaining,
    });
  },

  refreshSyncedLists: async () => {
    const {anilistToken, anilistProfile, simklToken, simklClientId} = get();
    if (!anilistToken && !simklToken) {
      set({syncedEntries: [], syncing: false, lastError: null});
      return [];
    }

    set({syncing: true, lastError: null});
    const combined: TrackerListEntry[] = [];
    const errors: string[] = [];

    if (anilistToken) {
      try {
        const res = await fetchAniListLists(anilistToken, anilistProfile?.id);
        mainStorage.setString(SettingsKeys.ANILIST_USER, JSON.stringify(res.profile));
        set({anilistProfile: res.profile});
        combined.push(...res.entries);
      } catch (err) {
        errors.push(
          err instanceof Error ? err.message : 'Failed to sync AniList',
        );
      }
    }

    if (simklToken) {
      try {
        const res = await fetchSimklLists(simklToken, simklClientId || undefined);
        mainStorage.setString(SettingsKeys.SIMKL_USER, JSON.stringify(res.profile));
        set({simklProfile: res.profile});
        combined.push(...res.entries);
      } catch (err) {
        errors.push(
          err instanceof Error ? err.message : 'Failed to sync Simkl',
        );
      }
    }

    // Prioritize CURRENT items before PLANNING, keeping recent updates near the front.
    combined.sort((a, b) => {
      if (a.listStatus !== b.listStatus) {
        return a.listStatus === 'CURRENT' ? -1 : 1;
      }
      return (b.updatedAt || 0) - (a.updatedAt || 0);
    });

    cacheStorage.setString(SYNCED_CACHE_KEY, JSON.stringify(combined));
    set({
      syncedEntries: combined,
      syncing: false,
      lastError: errors.length > 0 ? errors.join(' • ') : null,
      lastSyncedAt: Date.now(),
    });
    return combined;
  },

  syncFromStorage: () => {
    set({
      anilistToken: mainStorage.getString(SettingsKeys.ANILIST_TOKEN) || '',
      anilistProfile: readProfile(SettingsKeys.ANILIST_USER),
      simklToken: mainStorage.getString(SettingsKeys.SIMKL_TOKEN) || '',
      simklClientId: mainStorage.getString(SettingsKeys.SIMKL_CLIENT_ID) || '',
      simklProfile: readProfile(SettingsKeys.SIMKL_USER),
      autoScrobble: readAutoScrobble(),
    });
  },
}));

export default useTrackerStore;
