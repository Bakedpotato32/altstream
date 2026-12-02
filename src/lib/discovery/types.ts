import type {Post} from '../providers/types';
import type {DiscoveryMode} from '../storage/SettingsStorage';

export type DiscoveryMediaType = 'movie' | 'series' | 'anime';

export interface DiscoveryCast {
  id: string;
  name: string;
  character?: string;
  profileUrl?: string;
}

export interface DiscoveryTrailer {
  id: string;
  name: string;
  site: string;
  key: string;
  type?: string;
  url?: string;
}

export interface DiscoveryEpisode {
  episodeNumber: number;
  seasonNumber: number;
  name: string;
  overview?: string;
  stillUrl?: string;
  airDate?: string;
  runtime?: string;
  rating?: string;
}

export interface DiscoverySeason {
  seasonNumber: number;
  name: string;
  episodeCount: number;
  poster?: string;
  overview?: string;
  airDate?: string;
  episodes?: DiscoveryEpisode[];
}

export interface DiscoveryItem {
  id: string;
  source: Exclude<DiscoveryMode, 'off'>;
  mediaType: DiscoveryMediaType;
  title: string;
  originalTitle?: string;
  alternateTitles?: string[];
  year?: string;
  overview?: string;
  tagline?: string;
  certification?: string;
  status?: string;
  director?: string;
  poster?: string;
  backdrop?: string;
  logo?: string;
  logoUrl?: string;
  rating?: string;
  genres?: string[];
  runtime?: string;
  imdbId?: string;
  tmdbId?: number;
  malId?: number;
  aioType?: string;
  aioId?: string;
  seasons?: DiscoverySeason[];
  cast?: DiscoveryCast[];
  trailers?: DiscoveryTrailer[];
  similar?: DiscoveryItem[];
  aioVideosBySeason?: Record<number, DiscoveryEpisode[]>;
}

export type DiscoveryDetail = DiscoveryItem;

export interface DiscoveryCatalogRow {
  id: string;
  title: string;
  mediaType?: DiscoveryMediaType;
  items: DiscoveryItem[];
}

export interface DiscoveryTestResult {
  ok: boolean;
  message: string;
}

export type MatchQuality = 'exact' | 'year' | 'good' | 'partial';

export interface MatchedProviderPost {
  providerKey: string;
  providerValue: string;
  providerName: string;
  providerIcon?: string;
  post: Post;
  score: number;
  matchQuality: MatchQuality;
  matchedQuery: string;
}

export interface DiscoveryPlaybackContext {
  item: DiscoveryItem;
  seasonNumber?: number;
  episodeNumber?: number;
  dubLabel?: string;
}
