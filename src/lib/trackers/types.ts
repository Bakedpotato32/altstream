export type TrackerProviderId = 'anilist' | 'simkl';
export type TrackerMediaType = 'movie' | 'series' | 'anime';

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
  mediaType: TrackerMediaType;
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
  mediaType: TrackerMediaType;
  seasonNumber?: number;
  episodeNumber?: number;
  tmdbId?: number;
  imdbId?: string;
  malId?: number;
  anilistId?: number;
  simklId?: number;
  totalEpisodes?: number;
}
