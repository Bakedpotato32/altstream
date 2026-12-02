import type {RootStackParamList} from '../../App';
import {
  getEpisodesCacheKey,
  readCachedContentInfo,
  writeCachedContentInfo,
  writeCachedEpisodes,
} from '../contentCache';
import {registerTitleMetadataHint} from '../player/skipTimes';
import {providerOrderKey} from '../providerOrder';
import {
  getCachedProviderHealth,
  isSkipOfflineProvidersEnabled,
} from '../providers/providerHealth';
import type {EpisodeLink, Info, Link, Post} from '../providers/types';
import {extensionManager, providerManager} from '../services';
import {guardWafPrompts} from '../services/wafSession';
import {cacheStorage, extensionStorage, settingsStorage} from '../storage';
import type {ProviderExtension} from '../storage/extensionStorage';
import {isExcludedQuality} from '../streamQuality';
import {isTV} from '../tv';
import {toChronologicalEpisodes} from '../utils/episodeProgress';
import {buildSearchQueries, scoreProviderMatch} from './matcher';
import {getShowMemory, saveShowMemory} from './showMemory';
import {getSourcesPreferences} from './sourcesPreferences';
import type {
  DiscoveryItem,
  DiscoveryPlaybackContext,
  MatchedProviderPost,
} from './types';

export const HEADLESS_RESOLVE_TIMEOUT_MS = 7000;

export interface DubBucketOption {
  id: string;
  label: string;
  rawTitle: string;
  bucketIndex: number;
}

export type HeadlessResolveResult =
  | {
      status: 'ready';
      streamParams: RootStackParamList['Player'];
      selectedDubLabel?: string;
      matchedProviderValue: string;
      matchedProviderName: string;
      matchedItemUrl: string;
      info: Info;
    }
  | {
      status: 'needs_dub_choice';
      dubBuckets: DubBucketOption[];
      matchedProviderValue: string;
      matchedProviderName: string;
      matchedItemUrl: string;
      info: Info;
    }
  | {
      status: 'not_found' | 'timeout' | 'error';
      error: string;
    };

export type InstantPlaybackResult =
  | {
      status: 'ready';
      streamParams: RootStackParamList['Player'];
      selectedDubLabel?: string;
      matchedProviderValue: string;
      matchedProviderName: string;
      matchedItemUrl: string;
    }
  | {
      status: 'needs_dub_choice';
      matchedPost: MatchedProviderPost;
      dubBuckets: DubBucketOption[];
    }
  | {
      status: 'cancelled';
    }
  | {
      status: 'not_found';
      reason: string;
    };

const AUDIO_BUCKET_PATTERN =
  /\b(hindi|english|eng|tamil|telugu|malayalam|kannada|bengali|marathi|punjabi|japanese|jap|jpn|korean|kor|spanish|latino|castellano|french|german|italian|portuguese|arabic|russian|turkish|indonesian|dub|dubbed|sub|subbed|esub|esubs|multi[- ]?audio|dual[- ]?audio|original(?:\s+audio)?|raw)\b/i;

const AUDIO_TOKEN_GLOBAL_PATTERN =
  /\b(hindi|english|eng|tamil|telugu|malayalam|kannada|bengali|marathi|punjabi|japanese|jap|jpn|korean|kor|spanish|latino|castellano|french|german|italian|portuguese|arabic|russian|turkish|indonesian|dub|dubbed|sub|subbed|esub|multi|dual|original|raw)\b/gi;

const SEASON_BUCKET_PATTERN =
  /(?:^|[^a-z0-9])(?:season|s|part|cour)[ ._-]*0*(\d{1,3})(?!\d)/i;

const SPECIALS_BUCKET_PATTERN = /\b(specials?|ova|ona)\b/i;

const EXPLICIT_SE_PATTERN =
  /(?:^|[^a-z0-9])s(\d{1,3})[ ._-]*e(\d{1,4})(?!\d)/i;
const CROSS_SE_PATTERN =
  /(?:^|[^a-z0-9])(\d{1,3})x(\d{1,4})(?!\d)/i;
const EPISODE_RANGE_PATTERN =
  /(?:e|episode|ep)[ .:_#-]*(\d{1,4})\s*[-–~]\s*(?:e|episode|ep)?[ .:_#-]*(\d{1,4})(?!\d)/i;
const EXPLICIT_EP_PATTERN =
  /(?:^|[^a-z0-9])(?:episode|ep|e)[ .:_#-]*(\d{1,4})(?!\d)/i;
const LEADING_EP_PATTERN =
  /^\s*(\d{1,4})(?:\s*$|\s*[.:_-](?!\d)|\s+\S)/;

function createLinkedTimeoutSignal(
  outerSignal?: AbortSignal,
  timeoutMs = HEADLESS_RESOLVE_TIMEOUT_MS,
): {
  signal: AbortSignal;
  didTimeout: () => boolean;
  cleanup: () => void;
} {
  const controller = new AbortController();
  let timedOut = false;

  const onOuterAbort = () => {
    controller.abort();
  };

  if (outerSignal) {
    if (outerSignal.aborted) {
      controller.abort();
    } else {
      outerSignal.addEventListener('abort', onOuterAbort, {once: true});
    }
  }

  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  return {
    signal: controller.signal,
    didTimeout: () => timedOut && !outerSignal?.aborted,
    cleanup: () => {
      clearTimeout(timer);
      outerSignal?.removeEventListener('abort', onOuterAbort);
    },
  };
}

function extractSeasonNumber(title?: string): number | undefined {
  if (!title) return undefined;
  const match = title.match(SEASON_BUCKET_PATTERN);
  if (match) {
    const num = Number(match[1]);
    return Number.isFinite(num) ? num : undefined;
  }
  if (SPECIALS_BUCKET_PATTERN.test(title)) {
    return 0;
  }
  return undefined;
}

function cleanDubBucketLabel(rawTitle: string, seasonNumber?: number): string {
  let label = rawTitle.trim();
  if (seasonNumber !== undefined) {
    label = label
      .replace(
        new RegExp(
          `(?:^|\\b)(?:season|s)[ ._-]*0*${seasonNumber}(?:\\b|\\s*[-–:|•]\\s*)`,
          'ig',
        ),
        ' ',
      )
      .replace(/^[\s\-–:|•]+|[\s\-–:|•]+$/g, '')
      .trim();
  }
  return label || rawTitle.trim();
}

function isDubBucketSet(candidates: Link[]): boolean {
  if (candidates.length <= 1) {
    return false;
  }
  const matching = candidates.filter(c =>
    AUDIO_BUCKET_PATTERN.test(`${c.title || ''} ${c.quality || ''}`),
  );
  if (matching.length < 2) {
    return false;
  }
  const distinctLabels = new Set(
    matching.map(c => (c.title || c.quality || '').trim().toLowerCase()),
  );
  return distinctLabels.size >= 2;
}

function normalizeAudioTokens(text?: string): Set<string> {
  const tokens = new Set<string>();
  if (!text) return tokens;
  const matches = text.toLowerCase().match(AUDIO_TOKEN_GLOBAL_PATTERN);
  if (matches) {
    for (const token of matches) {
      if (token === 'eng') tokens.add('english');
      else if (token === 'jap' || token === 'jpn') tokens.add('japanese');
      else if (token === 'kor') tokens.add('korean');
      else if (token === 'dubbed') tokens.add('dub');
      else if (token === 'subbed' || token === 'esub' || token === 'esubs') {
        tokens.add('sub');
      } else {
        tokens.add(token);
      }
    }
  }
  return tokens;
}

function matchPreferredDubBucket(
  candidates: Link[],
  preferredDubLabel: string,
  seasonNumber?: number,
): Link | undefined {
  const targetNorm = preferredDubLabel.trim().toLowerCase();
  if (!targetNorm) return undefined;

  // 1. Exact label match
  const exact = candidates.find(c => {
    const raw = (c.title || '').trim().toLowerCase();
    const cleaned = cleanDubBucketLabel(c.title || '', seasonNumber).toLowerCase();
    return raw === targetNorm || cleaned === targetNorm;
  });
  if (exact) return exact;

  // 2. Shared audio/language token match
  const targetTokens = normalizeAudioTokens(targetNorm);
  if (targetTokens.size === 0) return undefined;

  let bestBucket: Link | undefined;
  let bestOverlap = 0;
  for (const candidate of candidates) {
    const candidateTokens = normalizeAudioTokens(
      `${candidate.title || ''} ${candidate.quality || ''}`,
    );
    let overlap = 0;
    for (const tok of targetTokens) {
      if (candidateTokens.has(tok)) overlap += 1;
    }
    if (overlap > bestOverlap) {
      bestOverlap = overlap;
      bestBucket = candidate;
    }
  }
  return bestOverlap > 0 ? bestBucket : undefined;
}

function pickBestQualityBucket(candidates: Link[]): Link {
  const scoreQuality = (link: Link): number => {
    const text = `${link.title || ''} ${link.quality || ''}`.toLowerCase();
    if (/\b(2160|4k|uhd)\b/.test(text)) return 4;
    if (/\b1080p?\b/.test(text)) return 3;
    if (/\b720p?\b/.test(text)) return 2;
    if (/\b480p?\b/.test(text)) return 1;
    if (/\b(cam|hdcam|camrip)\b/.test(text)) return -2;
    return 0;
  };
  let best = candidates[0];
  let bestScore = scoreQuality(best);
  for (let i = 1; i < candidates.length; i += 1) {
    const s = scoreQuality(candidates[i]);
    if (s > bestScore) {
      bestScore = s;
      best = candidates[i];
    }
  }
  return best;
}

interface ParsedEpisodeInfo {
  season?: number;
  episode?: number;
  rangeEnd?: number;
}

function parseEpisodeInfo(title?: string): ParsedEpisodeInfo {
  if (!title) return {};
  const seMatch = title.match(EXPLICIT_SE_PATTERN) || title.match(CROSS_SE_PATTERN);
  if (seMatch) {
    return {
      season: Number(seMatch[1]),
      episode: Number(seMatch[2]),
    };
  }
  const rangeMatch = title.match(EPISODE_RANGE_PATTERN);
  if (rangeMatch) {
    const start = Number(rangeMatch[1]);
    const end = Number(rangeMatch[2]);
    if (Number.isFinite(start) && Number.isFinite(end) && end >= start) {
      return {episode: start, rangeEnd: end};
    }
  }
  const epMatch = title.match(EXPLICIT_EP_PATTERN);
  if (epMatch) {
    return {episode: Number(epMatch[1])};
  }
  const leadMatch = title.match(LEADING_EP_PATTERN);
  if (leadMatch) {
    return {episode: Number(leadMatch[1])};
  }
  return {};
}

function findMatchingEpisodeIndex(
  episodes: EpisodeLink[],
  targetSeason: number | undefined,
  targetEpisode: number | undefined,
  bucketMatchedSeason: boolean,
): number {
  if (episodes.length === 0) return -1;
  if (targetEpisode === undefined) {
    return 0;
  }

  const parsedList = episodes.map(ep => parseEpisodeInfo(ep.title));

  // 1. Exact season + episode match
  if (targetSeason !== undefined) {
    const exactBoth = parsedList.findIndex(
      p =>
        p.season === targetSeason &&
        (p.episode === targetEpisode ||
          (p.rangeEnd !== undefined &&
            p.episode !== undefined &&
            targetEpisode >= p.episode &&
            targetEpisode <= p.rangeEnd)),
    );
    if (exactBoth >= 0) return exactBoth;
  }

  // 2. Episode match with compatible or unspecified season
  const epOnly = parsedList.findIndex(
    p =>
      (p.season === undefined || targetSeason === undefined || p.season === targetSeason) &&
      (p.episode === targetEpisode ||
        (p.rangeEnd !== undefined &&
          p.episode !== undefined &&
          targetEpisode >= p.episode &&
          targetEpisode <= p.rangeEnd)),
  );
  if (epOnly >= 0) return epOnly;

  // 3. Index fallback when titles do not carry explicit episode numbering
  const explicitCount = parsedList.filter(p => p.episode !== undefined).length;
  const allowIndexFallback =
    explicitCount < Math.ceil(episodes.length / 2) &&
    targetEpisode >= 1 &&
    targetEpisode <= episodes.length &&
    (targetSeason === undefined || targetSeason <= 1 || bucketMatchedSeason);

  if (allowIndexFallback) {
    return targetEpisode - 1;
  }

  return -1;
}

async function fetchInfoCached(
  link: string,
  providerValue: string,
  signal: AbortSignal,
): Promise<Info> {
  const cached = readCachedContentInfo(cacheStorage, link, providerValue);
  if (cached && Array.isArray(cached.linkList) && cached.linkList.length > 0) {
    return cached;
  }
  const info = await providerManager.getMetaData({
    link,
    provider: providerValue,
    signal,
  });
  if (info && Array.isArray(info.linkList) && info.linkList.length > 0) {
    writeCachedContentInfo(cacheStorage, link, providerValue, info);
  }
  return info;
}

async function fetchEpisodesCached(
  episodesLink: string,
  providerValue: string,
  signal: AbortSignal,
): Promise<EpisodeLink[]> {
  const cacheKey = getEpisodesCacheKey(episodesLink, providerValue);
  const cachedJson =
    cacheStorage.getString(cacheKey) || cacheStorage.getString(episodesLink);
  if (cachedJson) {
    try {
      const parsed = JSON.parse(cachedJson);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed as EpisodeLink[];
      }
    } catch {
      // Ignore malformed cache
    }
  }

  const hasEpisodesModule = Boolean(
    extensionManager.getProviderModules(providerValue)?.modules.episodes,
  );
  if (!hasEpisodesModule) {
    return [];
  }

  const episodes = await providerManager.getEpisodes({
    url: episodesLink,
    providerValue,
    silent: true,
    signal,
  });
  if (Array.isArray(episodes) && episodes.length > 0) {
    writeCachedEpisodes(cacheStorage, episodesLink, providerValue, episodes);
  }
  return episodes || [];
}

export async function resolveMatchedPostHeadless({
  discoveryItem,
  matchedPost,
  seasonNumber,
  episodeNumber,
  preferredDubLabel,
  explicitBucketIndex,
  timeoutMs = HEADLESS_RESOLVE_TIMEOUT_MS,
  signal: outerSignal,
}: {
  discoveryItem: DiscoveryItem;
  matchedPost: MatchedProviderPost;
  seasonNumber?: number;
  episodeNumber?: number;
  preferredDubLabel?: string;
  explicitBucketIndex?: number;
  timeoutMs?: number;
  signal?: AbortSignal;
}): Promise<HeadlessResolveResult> {
  const {signal, didTimeout, cleanup} = createLinkedTimeoutSignal(
    outerSignal,
    timeoutMs,
  );

  try {
    const info = await fetchInfoCached(
      matchedPost.post.link,
      matchedPost.providerValue,
      signal,
    );

    if (!info || !Array.isArray(info.linkList) || info.linkList.length === 0) {
      return {
        status: 'not_found',
        error: `No playable links listed on ${matchedPost.providerName}`,
      };
    }

    const excludedQualities = settingsStorage.getExcludedQualities();
    const filtered = info.linkList.filter(
      (item: Link) => !isExcludedQuality(item.quality, excludedQualities),
    );
    const linkList = filtered.length > 0 ? filtered : info.linkList;

    let selectedBucket: Link | undefined;
    let bucketMatchedSeason = false;
    let selectedDubLabel: string | undefined;

    if (
      typeof explicitBucketIndex === 'number' &&
      explicitBucketIndex >= 0 &&
      explicitBucketIndex < linkList.length
    ) {
      selectedBucket = linkList[explicitBucketIndex];
      bucketMatchedSeason =
        seasonNumber !== undefined &&
        extractSeasonNumber(selectedBucket.title) === seasonNumber;
      selectedDubLabel = cleanDubBucketLabel(
        selectedBucket.title || selectedBucket.quality || '',
        seasonNumber,
      );
    } else {
      let candidates = linkList;

      if (seasonNumber !== undefined && linkList.length > 1) {
        const withSeason = linkList.map(link => ({
          link,
          season: extractSeasonNumber(link.title),
        }));
        const exactSeason = withSeason
          .filter(entry => entry.season === seasonNumber)
          .map(entry => entry.link);

        if (exactSeason.length > 0) {
          candidates = exactSeason;
          bucketMatchedSeason = true;
        } else if (withSeason.some(entry => entry.season !== undefined)) {
          return {
            status: 'not_found',
            error: `Season ${seasonNumber} not listed on ${matchedPost.providerName}`,
          };
        }
      } else if (seasonNumber !== undefined && linkList.length === 1) {
        const onlySeason = extractSeasonNumber(linkList[0].title);
        if (onlySeason !== undefined && onlySeason !== seasonNumber) {
          return {
            status: 'not_found',
            error: `Season ${seasonNumber} not listed on ${matchedPost.providerName}`,
          };
        }
        bucketMatchedSeason = onlySeason === seasonNumber;
      }

      if (candidates.length === 1) {
        selectedBucket = candidates[0];
        if (AUDIO_BUCKET_PATTERN.test(selectedBucket.title || '')) {
          selectedDubLabel = cleanDubBucketLabel(
            selectedBucket.title || '',
            seasonNumber,
          );
        }
      } else if (isDubBucketSet(candidates)) {
        const matchedDub = preferredDubLabel
          ? matchPreferredDubBucket(candidates, preferredDubLabel, seasonNumber)
          : undefined;

        if (matchedDub) {
          selectedBucket = matchedDub;
          selectedDubLabel = cleanDubBucketLabel(
            matchedDub.title || matchedDub.quality || '',
            seasonNumber,
          );
        } else {
          const dubBuckets: DubBucketOption[] = candidates.map((bucket, idx) => {
            const rawTitle = bucket.title || bucket.quality || `Audio ${idx + 1}`;
            return {
              id: `${idx}:${rawTitle}`,
              label: cleanDubBucketLabel(rawTitle, seasonNumber),
              rawTitle,
              bucketIndex: linkList.indexOf(bucket),
            };
          });
          return {
            status: 'needs_dub_choice',
            dubBuckets,
            matchedProviderValue: matchedPost.providerValue,
            matchedProviderName: matchedPost.providerName,
            matchedItemUrl: matchedPost.post.link,
            info,
          };
        }
      } else {
        selectedBucket = pickBestQualityBucket(candidates);
      }
    }

    if (!selectedBucket) {
      return {
        status: 'not_found',
        error: `No matching source bucket on ${matchedPost.providerName}`,
      };
    }

    let rawEpisodes: EpisodeLink[] = [];
    if (Array.isArray(selectedBucket.directLinks) && selectedBucket.directLinks.length > 0) {
      rawEpisodes = selectedBucket.directLinks
        .filter(dl => dl && dl.title && dl.link)
        .map(dl => ({
          title: dl.title,
          link: dl.link,
          description: dl.description,
          image: dl.image,
          quickDownload: dl.quickDownload,
          skip: dl.skip,
        }));
    } else if (selectedBucket.episodesLink) {
      rawEpisodes = await fetchEpisodesCached(
        selectedBucket.episodesLink,
        matchedPost.providerValue,
        signal,
      );
    }

    const validEpisodes = rawEpisodes.filter(ep => ep && ep.title && ep.link);
    const episodeList = toChronologicalEpisodes(validEpisodes, selectedBucket.title);

    if (episodeList.length === 0) {
      return {
        status: 'not_found',
        error: `No episodes available on ${matchedPost.providerName}`,
      };
    }

    const linkIndex = findMatchingEpisodeIndex(
      episodeList,
      seasonNumber,
      episodeNumber,
      bucketMatchedSeason,
    );

    if (linkIndex < 0 || !episodeList[linkIndex]) {
      return {
        status: 'not_found',
        error:
          episodeNumber !== undefined
            ? `S${seasonNumber ?? '?'} E${episodeNumber} not found on ${matchedPost.providerName}`
            : `No playable link found on ${matchedPost.providerName}`,
      };
    }

    const tmdbId =
      discoveryItem.tmdbId ??
      (typeof info.tmdbId === 'number'
        ? info.tmdbId
        : Number(info.tmdbId) || undefined);
    const imdbId = discoveryItem.imdbId || info.imdbId;
    const genres = discoveryItem.genres ?? info.tags;
    const playbackType =
      info.type ||
      (discoveryItem.mediaType === 'movie' ? 'movie' : 'series');

    registerTitleMetadataHint([matchedPost.post.link, discoveryItem.title], {
      malId: discoveryItem.malId,
      tmdbId,
      imdbId,
      mediaType: discoveryItem.mediaType,
      genres,
    });

    const discoveryContext: DiscoveryPlaybackContext = {
      item: discoveryItem,
      seasonNumber,
      episodeNumber,
      dubLabel: selectedDubLabel,
    };

    const streamParams: RootStackParamList['Player'] = {
      linkIndex,
      episodeList,
      type: playbackType,
      primaryTitle: discoveryItem.title || info.title,
      secondaryTitle:
        selectedBucket.title ||
        (seasonNumber !== undefined ? `Season ${seasonNumber}` : info.title),
      poster: {
        logo: discoveryItem.logoUrl || discoveryItem.logo || info.logo,
        poster:
          discoveryItem.poster || info.poster || matchedPost.post.image,
        background:
          discoveryItem.backdrop || info.image || discoveryItem.poster,
      },
      providerValue: matchedPost.providerValue,
      infoUrl: matchedPost.post.link,
      imdbId,
      tmdbId,
      malId: discoveryItem.malId,
      genres,
      mediaType: discoveryItem.mediaType,
      alwaysCast: !isTV && settingsStorage.isAlwaysCastMode(),
      discoveryContext,
    };

    return {
      status: 'ready',
      streamParams,
      selectedDubLabel,
      matchedProviderValue: matchedPost.providerValue,
      matchedProviderName: matchedPost.providerName,
      matchedItemUrl: matchedPost.post.link,
      info,
    };
  } catch (error: any) {
    if (didTimeout()) {
      return {
        status: 'timeout',
        error: `${matchedPost.providerName} timed out`,
      };
    }
    if (outerSignal?.aborted) {
      return {
        status: 'error',
        error: 'Cancelled',
      };
    }
    return {
      status: 'error',
      error: error?.message || `Failed to load ${matchedPost.providerName}`,
    };
  } finally {
    cleanup();
  }
}

async function searchSingleProviderMatches(
  discoveryItem: DiscoveryItem,
  provider: ProviderExtension,
  signal: AbortSignal,
): Promise<MatchedProviderPost[]> {
  const {signal: linkedSignal, cleanup} = createLinkedTimeoutSignal(
    signal,
    HEADLESS_RESOLVE_TIMEOUT_MS,
  );
  if (getSourcesPreferences().silentVerificationSkip) {
    guardWafPrompts(linkedSignal, () => false);
  }
  try {
    const queries = buildSearchQueries(discoveryItem);
    const titleWithYear = discoveryItem.year
      ? `${discoveryItem.title} ${discoveryItem.year}`.trim()
      : undefined;
    const primaryQuery = queries[0] || discoveryItem.title;

    let posts = await providerManager
      .getSearchPosts({
        searchQuery: primaryQuery,
        page: 1,
        providerValue: provider.value,
        signal: linkedSignal,
      })
      .catch(() => [] as Post[]);

    const scorePosts = (rawPosts: Post[], queryUsed: string) => {
      const seen = new Set<string>();
      const scored: MatchedProviderPost[] = [];
      for (const post of rawPosts) {
        if (!post?.link || seen.has(post.link)) continue;
        seen.add(post.link);
        const match = scoreProviderMatch(discoveryItem, post);
        if (match) {
          scored.push({
            providerKey: providerOrderKey(provider),
            providerValue: provider.value,
            providerName: provider.display_name,
            providerIcon: provider.icon,
            post,
            score: match.score,
            matchQuality: match.matchQuality,
            matchedQuery: queryUsed,
          });
        }
      }
      scored.sort((a, b) => b.score - a.score);
      return scored;
    };

    let matched = scorePosts(posts, primaryQuery);

    if (
      matched.every(m => m.matchQuality === 'partial') &&
      !linkedSignal.aborted
    ) {
      const secondaryQuery =
        titleWithYear && titleWithYear.toLowerCase() !== primaryQuery.toLowerCase()
          ? titleWithYear
          : queries[1];
      if (secondaryQuery) {
        const extraPosts = await providerManager
          .getSearchPosts({
            searchQuery: secondaryQuery,
            page: 1,
            providerValue: provider.value,
            signal: linkedSignal,
          })
          .catch(() => [] as Post[]);
        if (extraPosts.length > 0) {
          matched = scorePosts([...posts, ...extraPosts], secondaryQuery);
        }
      }
    }

    return matched;
  } finally {
    cleanup();
  }
}

export async function resolveDiscoveryInstantPlayback({
  discoveryItem,
  installedProviders,
  priorityProviderKeys,
  seasonNumber,
  episodeNumber,
  preferredDubLabel,
  signal,
  onStatus,
}: {
  discoveryItem: DiscoveryItem;
  installedProviders: ProviderExtension[];
  priorityProviderKeys: string[];
  seasonNumber?: number;
  episodeNumber?: number;
  preferredDubLabel?: string;
  signal?: AbortSignal;
  onStatus?: (message: string) => void;
}): Promise<InstantPlaybackResult> {
  let effectiveInstalled = installedProviders;
  let effectivePriority = priorityProviderKeys;
  if (effectiveInstalled.length === 0) {
    onStatus?.('Setting up streaming sources...');
    try {
      const {ensureDefaultSourcesInstalled} = await import(
        '../bootstrapDefaultSources'
      );
      await ensureDefaultSourcesInstalled({quiet: true});
      effectiveInstalled = extensionStorage.getInstalledProviders().filter(p => !p.disabled);
      effectivePriority = settingsStorage.getDiscoveryPriorityProviders();
    } catch {}
  }

  const targetLabel =
    seasonNumber !== undefined && episodeNumber !== undefined
      ? `S${seasonNumber} E${episodeNumber}`
      : discoveryItem.title;

  const memory = getShowMemory(discoveryItem.id);
  let triedStickyProviderValue: string | undefined;

  // 1. Check Per-Show Sticky Memory first
  if (memory) {
    const stickyProvider = effectiveInstalled.find(
      p => p.value === memory.providerValue,
    );
    if (stickyProvider) {
      triedStickyProviderValue = stickyProvider.value;
      onStatus?.(`Finding ${targetLabel} on ${stickyProvider.display_name}...`);

      const stickyMatch: MatchedProviderPost = {
        providerKey: providerOrderKey(stickyProvider),
        providerValue: stickyProvider.value,
        providerName: stickyProvider.display_name,
        providerIcon: stickyProvider.icon,
        post: {
          title: memory.matchedTitle || discoveryItem.title,
          link: memory.matchedItemUrl,
          image: memory.matchedPoster || discoveryItem.poster || '',
        },
        score: 120,
        matchQuality: 'exact',
        matchedQuery: discoveryItem.title,
      };

      const res = await resolveMatchedPostHeadless({
        discoveryItem,
        matchedPost: stickyMatch,
        seasonNumber,
        episodeNumber,
        preferredDubLabel: preferredDubLabel ?? memory.dubLabel,
        signal,
      });

      if (signal?.aborted) {
        return {status: 'cancelled'};
      }
      if (res.status === 'ready') {
        saveShowMemory(discoveryItem.id, {
          providerValue: res.matchedProviderValue,
          providerName: res.matchedProviderName,
          dubLabel: res.selectedDubLabel ?? memory.dubLabel,
          matchedItemUrl: res.matchedItemUrl,
          matchedTitle: stickyMatch.post.title,
          matchedPoster: stickyMatch.post.image,
        });
        return {
          status: 'ready',
          streamParams: res.streamParams,
          selectedDubLabel: res.selectedDubLabel,
          matchedProviderValue: res.matchedProviderValue,
          matchedProviderName: res.matchedProviderName,
          matchedItemUrl: res.matchedItemUrl,
        };
      }
      if (res.status === 'needs_dub_choice') {
        return {
          status: 'needs_dub_choice',
          matchedPost: stickyMatch,
          dubBuckets: res.dubBuckets,
        };
      }
    }
  }

  // 2. Iterate through top 3 Priority Providers in order (or top 3 installed if none set)
  const providerByKey = new Map(
    effectiveInstalled.map(p => [providerOrderKey(p), p]),
  );
  const orderedPriority = effectivePriority
    .map(k => providerByKey.get(k))
    .filter((p): p is ProviderExtension => Boolean(p));

  const basePool =
    orderedPriority.length > 0 ? orderedPriority : effectiveInstalled;
  const healthFilteredPool = isSkipOfflineProvidersEnabled()
    ? basePool.filter(p => getCachedProviderHealth(p)?.status !== 'offline')
    : basePool;
  const candidatePool =
    healthFilteredPool.length > 0 ? healthFilteredPool : basePool;
  const topCandidates = candidatePool
    .filter(p => p.value !== triedStickyProviderValue)
    .slice(0, 3);

  for (const provider of topCandidates) {
    if (signal?.aborted) {
      return {status: 'cancelled'};
    }
    onStatus?.(`Finding ${targetLabel} on ${provider.display_name}...`);

    const matches = await searchSingleProviderMatches(
      discoveryItem,
      provider,
      signal ?? new AbortController().signal,
    );

    if (signal?.aborted) {
      return {status: 'cancelled'};
    }
    if (matches.length === 0) {
      continue;
    }

    // Try up to top 2 scored matches on this provider (handles multi-entry results)
    for (const match of matches.slice(0, 2)) {
      if (signal?.aborted) {
        return {status: 'cancelled'};
      }
      const res = await resolveMatchedPostHeadless({
        discoveryItem,
        matchedPost: match,
        seasonNumber,
        episodeNumber,
        preferredDubLabel: preferredDubLabel ?? memory?.dubLabel,
        signal,
      });

      if (signal?.aborted) {
        return {status: 'cancelled'};
      }
      if (res.status === 'ready') {
        saveShowMemory(discoveryItem.id, {
          providerValue: res.matchedProviderValue,
          providerName: res.matchedProviderName,
          dubLabel: res.selectedDubLabel,
          matchedItemUrl: res.matchedItemUrl,
          matchedTitle: match.post.title,
          matchedPoster: match.post.image,
        });
        return {
          status: 'ready',
          streamParams: res.streamParams,
          selectedDubLabel: res.selectedDubLabel,
          matchedProviderValue: res.matchedProviderValue,
          matchedProviderName: res.matchedProviderName,
          matchedItemUrl: res.matchedItemUrl,
        };
      }
      if (res.status === 'needs_dub_choice') {
        return {
          status: 'needs_dub_choice',
          matchedPost: match,
          dubBuckets: res.dubBuckets,
        };
      }
    }
  }

  return {
    status: 'not_found',
    reason:
      topCandidates.length === 0 && !triedStickyProviderValue
        ? 'No installed providers available. Install providers in Settings → Provider Manager.'
        : `Could not auto-play ${targetLabel} on your priority providers. Pick a source manually below.`,
  };
}

export function getNextDiscoveryEpisodeTarget(
  item: DiscoveryItem,
  seasonNumber?: number,
  episodeNumber?: number,
): {seasonNumber: number; episodeNumber: number} | undefined {
  if (
    item.mediaType === 'movie' ||
    seasonNumber === undefined ||
    episodeNumber === undefined
  ) {
    return undefined;
  }
  const seasons = (item.seasons ?? [])
    .filter(s => s.seasonNumber > 0 && s.episodeCount > 0)
    .sort((a, b) => a.seasonNumber - b.seasonNumber);
  if (seasons.length === 0) {
    return undefined;
  }

  const currentSeasonIdx = seasons.findIndex(
    s => s.seasonNumber === seasonNumber,
  );
  if (currentSeasonIdx < 0) {
    return undefined;
  }
  const currentSeason = seasons[currentSeasonIdx];
  const explicitNextInList = currentSeason.episodes?.find(
    ep => ep.episodeNumber > episodeNumber,
  );
  if (explicitNextInList) {
    return {
      seasonNumber,
      episodeNumber: explicitNextInList.episodeNumber,
    };
  }
  if (episodeNumber < currentSeason.episodeCount) {
    return {
      seasonNumber,
      episodeNumber: episodeNumber + 1,
    };
  }
  const nextSeason = seasons[currentSeasonIdx + 1];
  if (nextSeason) {
    return {
      seasonNumber: nextSeason.seasonNumber,
      episodeNumber: nextSeason.episodes?.[0]?.episodeNumber ?? 1,
    };
  }
  return undefined;
}

export function openProviderInfoFallback(
  navigation: {navigate: (screen: any, params: any) => void},
  discoveryItem: DiscoveryItem,
  matchedPost: MatchedProviderPost,
): void {
  registerTitleMetadataHint([matchedPost.post.link, discoveryItem.title], {
    malId: discoveryItem.malId,
    tmdbId: discoveryItem.tmdbId,
    imdbId: discoveryItem.imdbId,
    mediaType: discoveryItem.mediaType,
    genres: discoveryItem.genres,
  });
  navigation.navigate('Info', {
    link: matchedPost.post.link,
    provider: matchedPost.providerValue,
    poster: matchedPost.post.image || discoveryItem.poster,
  });
}
