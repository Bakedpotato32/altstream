import type {Post} from '../providers/types';
import type {DiscoveryMode} from '../storage/SettingsStorage';

export type DiscoveryMediaType = 'movie' | 'series' | 'anime';

export interface DiscoverySeason {
  seasonNumber: number;
  name: string;
  episodeCount: number;
  poster?: string;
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
  poster?: string;
  backdrop?: string;
  logo?: string;
  rating?: string;
  genres?: string[];
  runtime?: string;
  imdbId?: string;
  tmdbId?: number;
  aioType?: string;
  aioId?: string;
  seasons?: DiscoverySeason[];
}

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
