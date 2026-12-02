import type {ProviderExtension} from '../../lib/storage/extensionStorage';
import type {PreferredAudioFilter} from '../../lib/discovery';

export type ProviderSearchStatus =
  | 'queued'
  | 'searching'
  | 'done'
  | 'empty'
  | 'verify'
  | 'error';

export type SmartCategoryFilter = 'all' | 'best' | 'hindi' | 'hd';

export interface ProviderStatusEntry {
  key: string;
  name: string;
  priority: boolean;
  status: ProviderSearchStatus;
  count: number;
  error?: string;
  verifyUrl?: string;
  provider?: ProviderExtension;
}

const EXACT_DUB_CODE_MAP: Record<string, string> = {
  esla: 'Spanish (LatAm)',
  'es-la': 'Spanish (LatAm)',
  'es_la': 'Spanish (LatAm)',
  latam: 'Spanish (LatAm)',
  spanish: 'Spanish',
  spa: 'Spanish',
  es: 'Spanish',
  castellano: 'Spanish (Spain)',
  ptbr: 'Portuguese (BR)',
  'pt-br': 'Portuguese (BR)',
  'pt_br': 'Portuguese (BR)',
  portuguese: 'Portuguese',
  por: 'Portuguese',
  pt: 'Portuguese',
  hi: 'Hindi Dub',
  hin: 'Hindi Dub',
  hindi: 'Hindi Dub',
  en: 'English',
  eng: 'English',
  english: 'English',
  ja: 'Japanese',
  jp: 'Japanese',
  jpn: 'Japanese',
  japanese: 'Japanese',
  ko: 'Korean',
  kor: 'Korean',
  korean: 'Korean',
  zh: 'Chinese',
  zho: 'Chinese',
  chi: 'Chinese',
  fr: 'French',
  fre: 'French',
  fra: 'French',
  french: 'French',
  de: 'German',
  ger: 'German',
  deu: 'German',
  german: 'German',
  it: 'Italian',
  ita: 'Italian',
  italian: 'Italian',
  ru: 'Russian',
  rus: 'Russian',
  russian: 'Russian',
  ar: 'Arabic',
  ara: 'Arabic',
  arabic: 'Arabic',
  tr: 'Turkish',
  tur: 'Turkish',
  turkish: 'Turkish',
  id: 'Indonesian',
  ind: 'Indonesian',
  indonesian: 'Indonesian',
  th: 'Thai',
  tha: 'Thai',
  thai: 'Thai',
  vi: 'Vietnamese',
  vie: 'Vietnamese',
  vietnamese: 'Vietnamese',
  tl: 'Filipino',
  fil: 'Filipino',
  ta: 'Tamil Dub',
  tam: 'Tamil Dub',
  tamil: 'Tamil Dub',
  te: 'Telugu Dub',
  tel: 'Telugu Dub',
  telugu: 'Telugu Dub',
  ml: 'Malayalam',
  mal: 'Malayalam',
  malayalam: 'Malayalam',
  bn: 'Bengali',
  ben: 'Bengali',
  bengali: 'Bengali',
  dual: 'Dual Audio',
  'dual audio': 'Dual Audio',
  multi: 'Multi Audio',
  'multi audio': 'Multi Audio',
  sub: 'Subtitled',
  subs: 'Subtitled',
  esub: 'English Sub',
  esubs: 'English Sub',
  orig: 'Original Audio',
  original: 'Original Audio',
};

const toTitleCase = (value: string): string =>
  value
    .split(/\s+/)
    .filter(Boolean)
    .map(word => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join(' ');

/**
 * Normalizes raw provider dub/track labels (e.g. "esla dub", "ptbr dub", "hin")
 * into crisp human-readable labels for the 2-column track grid.
 */
export const formatDubTrackLabel = (rawLabel: string): string => {
  const trimmed = rawLabel.trim();
  if (!trimmed) {
    return 'Default Audio';
  }

  const normalized = trimmed
    .toLowerCase()
    .replace(/[_|[\]()]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (EXACT_DUB_CODE_MAP[normalized]) {
    return EXACT_DUB_CODE_MAP[normalized];
  }

  const hasSubWord = /\b(sub|subs|subbed|subtitled)\b/i.test(normalized);
  const withoutTagSuffix = normalized
    .replace(/\b(dub|dubbed|sub|subs|subbed|subtitled|audio|track)\b/gi, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (withoutTagSuffix && EXACT_DUB_CODE_MAP[withoutTagSuffix]) {
    const base = EXACT_DUB_CODE_MAP[withoutTagSuffix];
    if (hasSubWord && !base.includes('Sub')) {
      return `${base.replace(/ Dub$/, '')} (Sub)`;
    }
    return base;
  }

  // Handle multi-token labels like "en-us" or "es latam"
  const tokens = normalized.split(' ').filter(Boolean);
  for (const token of tokens) {
    if (EXACT_DUB_CODE_MAP[token]) {
      const mapped = EXACT_DUB_CODE_MAP[token];
      if (hasSubWord && !mapped.includes('Sub')) {
        return `${mapped.replace(/ Dub$/, '')} (Sub)`;
      }
      return mapped;
    }
  }

  return toTitleCase(trimmed);
};

/**
 * Highlights preferred languages (user preference, or Hindi / English by default).
 */
export const isPreferredDubTrack = (
  label: string,
  preferredAudio: PreferredAudioFilter,
): boolean => {
  const lower = formatDubTrackLabel(label).toLowerCase();
  if (preferredAudio === 'hindi') {
    return /hindi|dual audio/.test(lower);
  }
  if (preferredAudio === 'english') {
    return /english|dual audio/.test(lower);
  }
  if (preferredAudio === 'sub') {
    return /sub|japanese|original/.test(lower);
  }
  return /hindi|english|dual audio/.test(lower);
};

export const formatEpisodeSubtitle = ({
  subtitleHint,
  seasonNumber,
  episodeNumber,
  fallbackYear,
}: {
  subtitleHint?: string;
  seasonNumber?: number;
  episodeNumber?: number;
  fallbackYear?: string;
}): string => {
  if (subtitleHint && subtitleHint.trim().length > 0) {
    const cleaned = subtitleHint.trim();
    if (
      typeof seasonNumber === 'number' &&
      typeof episodeNumber === 'number' &&
      !/^s\d+\s*e\d+/i.test(cleaned)
    ) {
      return `S${seasonNumber} E${episodeNumber} • ${cleaned}`;
    }
    return cleaned;
  }
  if (typeof seasonNumber === 'number' && typeof episodeNumber === 'number') {
    return `S${seasonNumber} E${episodeNumber}`;
  }
  if (fallbackYear) {
    return fallbackYear;
  }
  return 'All Available Streams';
};
