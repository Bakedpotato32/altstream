import type {ProviderHealthEntry} from '../providers/providerHealth';
import {mainStorage} from '../storage/StorageService';
import {MATCH_QUALITY_TIER} from './matcher';
import type {MatchedProviderPost} from './types';

export type PreferredAudioFilter = 'any' | 'hindi' | 'english' | 'sub';
export type PreferredQualityFilter = 'auto' | '4k' | '1080p' | '720p' | '480p';
export type SmartSortOrder = 'smart' | 'priority' | 'fastest';
export type SourcesCardDensity = 'rich' | 'compact' | 'auto-expand';

export interface SourcesPreferences {
  preferredAudio: PreferredAudioFilter;
  preferredQuality: PreferredQualityFilter;
  smartSortOrder: SmartSortOrder;
  cardDensity: SourcesCardDensity;
  silentVerificationSkip: boolean;
  exactAndStrongOnly: boolean;
}

export const DEFAULT_SOURCES_PREFERENCES: SourcesPreferences = {
  preferredAudio: 'any',
  preferredQuality: 'auto',
  smartSortOrder: 'smart',
  cardDensity: 'rich',
  silentVerificationSkip: true,
  exactAndStrongOnly: true,
};

const STORAGE_KEY = 'discovery_sources_preferences_v1';

export const AUDIO_PREF_OPTIONS: ReadonlyArray<{
  value: PreferredAudioFilter;
  label: string;
}> = [
  {value: 'any', label: 'Any'},
  {value: 'hindi', label: 'Hindi'},
  {value: 'english', label: 'English'},
  {value: 'sub', label: 'Sub'},
];

export const QUALITY_PREF_OPTIONS: ReadonlyArray<{
  value: PreferredQualityFilter;
  label: string;
}> = [
  {value: 'auto', label: 'Auto'},
  {value: '4k', label: '4K'},
  {value: '1080p', label: '1080p'},
  {value: '720p', label: '720p'},
  {value: '480p', label: '480p'},
];

export const SORT_ORDER_OPTIONS: ReadonlyArray<{
  value: SmartSortOrder;
  label: string;
}> = [
  {value: 'smart', label: 'Smart Score'},
  {value: 'priority', label: 'Priority'},
  {value: 'fastest', label: 'Fastest'},
];

export const CARD_DENSITY_OPTIONS: ReadonlyArray<{
  value: SourcesCardDensity;
  label: string;
}> = [
  {value: 'rich', label: 'Rich'},
  {value: 'compact', label: 'Compact'},
  {value: 'auto-expand', label: 'Auto-Expand'},
];

function sanitizePreferences(
  raw: Partial<SourcesPreferences> | null | undefined,
): SourcesPreferences {
  const audioValid = AUDIO_PREF_OPTIONS.some(o => o.value === raw?.preferredAudio)
    ? raw!.preferredAudio!
    : DEFAULT_SOURCES_PREFERENCES.preferredAudio;
  const qualityValid = QUALITY_PREF_OPTIONS.some(
    o => o.value === raw?.preferredQuality,
  )
    ? raw!.preferredQuality!
    : DEFAULT_SOURCES_PREFERENCES.preferredQuality;
  const sortValid = SORT_ORDER_OPTIONS.some(o => o.value === raw?.smartSortOrder)
    ? raw!.smartSortOrder!
    : DEFAULT_SOURCES_PREFERENCES.smartSortOrder;
  const densityValid = CARD_DENSITY_OPTIONS.some(
    o => o.value === raw?.cardDensity,
  )
    ? raw!.cardDensity!
    : DEFAULT_SOURCES_PREFERENCES.cardDensity;

  return {
    preferredAudio: audioValid,
    preferredQuality: qualityValid,
    smartSortOrder: sortValid,
    cardDensity: densityValid,
    silentVerificationSkip:
      typeof raw?.silentVerificationSkip === 'boolean'
        ? raw.silentVerificationSkip
        : DEFAULT_SOURCES_PREFERENCES.silentVerificationSkip,
    exactAndStrongOnly:
      typeof raw?.exactAndStrongOnly === 'boolean'
        ? raw.exactAndStrongOnly
        : DEFAULT_SOURCES_PREFERENCES.exactAndStrongOnly,
  };
}

export function getSourcesPreferences(): SourcesPreferences {
  try {
    const raw = mainStorage.getString(STORAGE_KEY);
    if (!raw) return {...DEFAULT_SOURCES_PREFERENCES};
    return sanitizePreferences(JSON.parse(raw));
  } catch {
    return {...DEFAULT_SOURCES_PREFERENCES};
  }
}

export function setSourcesPreferences(
  patch: Partial<SourcesPreferences>,
): SourcesPreferences {
  const next = sanitizePreferences({...getSourcesPreferences(), ...patch});
  try {
    mainStorage.setString(STORAGE_KEY, JSON.stringify(next));
  } catch {}
  return next;
}

export function resetSourcesPreferences(): SourcesPreferences {
  try {
    mainStorage.setString(
      STORAGE_KEY,
      JSON.stringify(DEFAULT_SOURCES_PREFERENCES),
    );
  } catch {}
  return {...DEFAULT_SOURCES_PREFERENCES};
}

export function matchesAudioPreference(
  title: string | undefined,
  pref: PreferredAudioFilter,
): boolean {
  if (!title || pref === 'any') return true;
  const lower = title.toLowerCase();
  if (pref === 'hindi') {
    return /\b(hindi|dual\s*audio|multi\s*audio)\b/i.test(lower);
  }
  if (pref === 'english') {
    return /\b(english|eng|dual\s*audio|multi\s*audio|dub(?:bed)?)\b/i.test(
      lower,
    );
  }
  if (pref === 'sub') {
    return /\b(sub(?:bed)?|esub|esubs)\b/i.test(lower);
  }
  return true;
}

export function matchesQualityPreference(
  title: string | undefined,
  pref: PreferredQualityFilter,
): boolean {
  if (!title || pref === 'auto') return true;
  const lower = title.toLowerCase();
  if (pref === '4k') return /\b(4k|2160p|uhd)\b/i.test(lower);
  if (pref === '1080p') return /\b1080p\b/i.test(lower);
  if (pref === '720p') return /\b720p\b/i.test(lower);
  if (pref === '480p') return /\b480p\b/i.test(lower);
  return true;
}

export function sortAndRankSources(
  matches: MatchedProviderPost[],
  prefs: SourcesPreferences,
  priorityRank: Map<string, number>,
  healthByProviderKey: Map<string, ProviderHealthEntry | undefined>,
): MatchedProviderPost[] {
  const audioBoost = (title?: string) =>
    prefs.preferredAudio !== 'any' &&
    matchesAudioPreference(title, prefs.preferredAudio)
      ? 24
      : 0;
  const qualityBoost = (title?: string) =>
    prefs.preferredQuality !== 'auto' &&
    matchesQualityPreference(title, prefs.preferredQuality)
      ? 18
      : 0;

  return [...matches].sort((a, b) => {
    if (prefs.smartSortOrder === 'priority') {
      const rankA = priorityRank.get(a.providerKey);
      const rankB = priorityRank.get(b.providerKey);
      if (rankA !== undefined && rankB !== undefined && rankA !== rankB) {
        return rankA - rankB;
      }
      if (rankA !== undefined && rankB === undefined) return -1;
      if (rankB !== undefined && rankA === undefined) return 1;
    } else if (prefs.smartSortOrder === 'fastest') {
      const healthA = healthByProviderKey.get(a.providerKey);
      const healthB = healthByProviderKey.get(b.providerKey);
      const latA =
        healthA?.status === 'offline'
          ? 999999
          : (healthA?.latencyMs ?? 5000);
      const latB =
        healthB?.status === 'offline'
          ? 999999
          : (healthB?.latencyMs ?? 5000);
      if (latA !== latB) return latA - latB;
    }

    const tierDiff =
      MATCH_QUALITY_TIER[b.matchQuality] - MATCH_QUALITY_TIER[a.matchQuality];
    if (tierDiff !== 0) return tierDiff;

    const scoreA = a.score + audioBoost(a.post.title) + qualityBoost(a.post.title);
    const scoreB = b.score + audioBoost(b.post.title) + qualityBoost(b.post.title);
    if (scoreB !== scoreA) return scoreB - scoreA;

    const rankA = priorityRank.get(a.providerKey);
    const rankB = priorityRank.get(b.providerKey);
    if (rankA !== undefined && rankB !== undefined && rankA !== rankB) {
      return rankA - rankB;
    }
    if (rankA !== undefined && rankB === undefined) return -1;
    if (rankB !== undefined && rankA === undefined) return 1;

    return a.providerName.localeCompare(b.providerName);
  });
}
