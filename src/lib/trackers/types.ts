import type {DiscoveryItem, DiscoveryMediaType} from '../discovery/types';

export type TrackerProviderId = 'anilist' | 'simkl';

export type TrackerListStatus = 'CURRENT' | 'PLANNING';

export interface TrackerUserProfile {
  provider: TrackerProviderId;
  id: string;
  username: string;
  avatarUrl?: string;
}

export interface TrackerListEntry {
  key: string;
  provider: TrackerProviderId;
  mediaType: DiscoveryMediaType;
  listStatus: TrackerListStatus;
  title: string;
  originalTitle?: string;
  poster?: string;
  backdrop?: string;
  year?: string;
  overview?: string;
  genres?: string[];
  rating?: string;
  progress: number;
  totalEpisodes?: number;
  anilistId?: number;
  malId?: number;
  tmdbId?: number;
  imdbId?: string;
  simklId?: number;
  updatedAt?: number;
}

export interface ScrobbleContext {
  title: string;
  mediaType: DiscoveryMediaType;
  seasonNumber?: number;
  episodeNumber?: number;
  tmdbId?: number;
  imdbId?: string;
  malId?: number;
  anilistId?: number;
  simklId?: number;
  totalEpisodes?: number;
}

export interface AiringScheduleItem {
  id: string;
  source: 'anilist' | 'tmdb';
  title: string;
  mediaType: DiscoveryMediaType;
  poster?: string;
  backdrop?: string;
  overview?: string;
  genres?: string[];
  rating?: string;
  year?: string;
  episodeNumber: number;
  seasonNumber?: number;
  totalEpisodes?: number;
  airingAtMs: number;
  hasAired: boolean;
  anilistId?: number;
  malId?: number;
  tmdbId?: number;
  discoveryItem: DiscoveryItem;
}
