import type {Post} from '../providers/types';
import type {DiscoveryItem, MatchQuality, MatchedProviderPost} from './types';

const NOISE_TAG_REGEX =
  /\((?:19|20)\d{2}\)|\[[^\]]*]|\b(?:4k|2160p|uhd|hdr10\+?|hdr|dv|dolby\s*vision|1080p|720p|480p|360p|hevc|x265|x264|h264|h265|bluray|bdrip|brrip|web[- ]?dl|webrip|hdrip|hdcam|camrip|cam|dual\s*audio|multi\s*audio|hindi|english|tamil|telugu|malayalam|kannada|subbed|dubbed|esub|esubs|complete|season\s*\d+|s\d{1,2}(?:e\d{1,3})?)\b/gi;

export const MATCH_QUALITY_TIER: Record<MatchQuality, number> = {
  year: 4,
  exact: 3,
  good: 2,
  partial: 1,
};

export function extractYear(text?: string): string | undefined {
  if (!text) return undefined;
  const match = text.match(/\b(19\d{2}|20\d{2})\b/);
  return match?.[1];
}

const STREAM_TAG_RULES: ReadonlyArray<{pattern: RegExp; label: string}> = [
  {pattern: /\bdual\s*audio\b/i, label: 'Dual Audio'},
  {pattern: /\bhindi\b/i, label: 'Hindi'},
  {pattern: /\benglish\b/i, label: 'English'},
  {pattern: /\btamil\b/i, label: 'Tamil'},
  {pattern: /\btelugu\b/i, label: 'Telugu'},
  {pattern: /\bdub(?:bed)?\b/i, label: 'Dub'},
  {pattern: /\b(?:sub(?:bed)?|esub)\b/i, label: 'Sub'},
  {pattern: /\b(?:4k|2160p)\b/i, label: '4K'},
  {pattern: /\b1080p\b/i, label: '1080p'},
];

export function extractAudioStreamTags(title?: string): string[] {
  if (!title) return [];
  const tags: string[] = [];
  for (const rule of STREAM_TAG_RULES) {
    if (rule.pattern.test(title) && !tags.includes(rule.label)) {
      tags.push(rule.label);
    }
    if (tags.length >= 3) break;
  }
  return tags;
}

export function normalizeTitle(input?: string): string {
  if (!input) return '';
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(NOISE_TAG_REGEX, ' ')
    .replace(/['’`]/g, '')
    .replace(/&/g, ' and ')
    .replace(/\bpart\s+one\b/gi, 'part 1')
    .replace(/\bpart\s+two\b/gi, 'part 2')
    .replace(/\bpart\s+three\b/gi, 'part 3')
    .replace(/\bpart\s+four\b/gi, 'part 4')
    .replace(/\biii\b/gi, '3')
    .replace(/\bii\b/gi, '2')
    .replace(/\biv\b/gi, '4')
    .replace(/[^a-zA-Z0-9\u3040-\u30ff\u4e00-\u9faf]+/g, ' ')
    .trim()
    .toLowerCase();
}

export function buildSearchQueries(item: DiscoveryItem): string[] {
  const candidates: string[] = [];
  const pushUnique = (val?: string) => {
    const trimmed = val?.trim();
    if (!trimmed || trimmed.length < 2) return;
    if (!candidates.some(c => c.toLowerCase() === trimmed.toLowerCase())) {
      candidates.push(trimmed);
    }
  };

  pushUnique(item.title);
  if (item.title.includes(':')) {
    pushUnique(item.title.split(':')[0]);
  }
  pushUnique(item.originalTitle);
  item.alternateTitles?.forEach(pushUnique);

  return candidates.slice(0, 4);
}

function getTokenMetrics(a: string, b: string): {
  jaccard: number;
  dice: number;
  maxTokenCount: number;
  sharedCount: number;
} {
  const setA = new Set(a.split(' ').filter(Boolean));
  const setB = new Set(b.split(' ').filter(Boolean));
  if (setA.size === 0 || setB.size === 0) {
    return {jaccard: 0, dice: 0, maxTokenCount: 0, sharedCount: 0};
  }
  let shared = 0;
  for (const token of setA) {
    if (setB.has(token)) shared += 1;
  }
  const union = setA.size + setB.size - shared;
  const jaccard = union > 0 ? shared / union : 0;
  const dice = (2 * shared) / (setA.size + setB.size);
  return {
    jaccard,
    dice,
    maxTokenCount: Math.max(setA.size, setB.size),
    sharedCount: shared,
  };
}

export function scoreProviderMatch(
  item: DiscoveryItem,
  post: Post,
): {score: number; matchQuality: MatchQuality} | null {
  const postNormalized = normalizeTitle(post.title);
  if (!postNormalized) return null;

  const titleCandidates = [
    item.title,
    item.originalTitle,
    ...(item.alternateTitles ?? []),
  ]
    .map(normalizeTitle)
    .filter(Boolean);

  let bestTitleScore = 0;
  let isExactTitle = false;
  let isStrongTokenMatch = false;

  for (const target of titleCandidates) {
    if (postNormalized === target) {
      bestTitleScore = 100;
      isExactTitle = true;
      isStrongTokenMatch = true;
      break;
    }

    const {jaccard, dice} = getTokenMetrics(target, postNormalized);
    // Prevent naive single-word substring contamination (e.g., "Soul" vs "The Hunchback Soul of Paris")
    if (dice >= 0.85 && jaccard >= 0.74) {
      const candidateScore = Math.round(78 + dice * 16);
      if (candidateScore > bestTitleScore) {
        bestTitleScore = candidateScore;
        isStrongTokenMatch = true;
      }
    } else if (dice >= 0.74 && jaccard >= 0.6) {
      const candidateScore = Math.round(64 + dice * 18);
      if (candidateScore > bestTitleScore) {
        bestTitleScore = candidateScore;
        isStrongTokenMatch = true;
      }
    } else if (dice >= 0.58 && jaccard >= 0.42) {
      const candidateScore = Math.round(36 + dice * 35);
      if (candidateScore > bestTitleScore) {
        bestTitleScore = candidateScore;
      }
    }
  }

  if (bestTitleScore === 0) {
    return null;
  }

  const itemYear = extractYear(item.year);
  const postYear =
    extractYear(post.title) || extractYear(post.tag) || extractYear(post.cornerTag);

  let yearBonus = 0;
  let yearState: 'none' | 'exact' | 'close' | 'off' | 'mismatch' = 'none';

  if (itemYear && postYear) {
    const diff = Math.abs(Number(itemYear) - Number(postYear));
    if (diff === 0) {
      yearBonus = 25;
      yearState = 'exact';
    } else if (diff === 1) {
      yearBonus = 10;
      yearState = 'close';
    } else if (diff === 2) {
      yearBonus = -18;
      yearState = 'off';
    } else {
      yearBonus = -55;
      yearState = 'mismatch';
    }
  }

  const score = bestTitleScore + yearBonus;
  // Disqualify heavily year-mismatched partial titles outright
  if (yearState === 'mismatch' && !isExactTitle) {
    return null;
  }
  if (score < 38) {
    return null;
  }

  let matchQuality: MatchQuality;
  if (yearState === 'mismatch' || yearState === 'off') {
    // Year conflicts (>= 2 yrs) can never hold Exact Title or Strong Match
    matchQuality = 'partial';
  } else if (isExactTitle && yearState === 'exact') {
    matchQuality = 'year';
  } else if (isExactTitle) {
    matchQuality = 'exact';
  } else if (isStrongTokenMatch && bestTitleScore >= 74) {
    matchQuality = 'good';
  } else {
    matchQuality = 'partial';
  }

  return {score, matchQuality};
}

export function sortMatchedProviderPosts(
  matches: MatchedProviderPost[],
  priorityRank: Map<string, number>,
): MatchedProviderPost[] {
  return [...matches].sort((a, b) => {
    const tierDiff =
      MATCH_QUALITY_TIER[b.matchQuality] - MATCH_QUALITY_TIER[a.matchQuality];
    if (tierDiff !== 0) return tierDiff;
    if (b.score !== a.score) return b.score - a.score;
    const rankA = priorityRank.get(a.providerKey) ?? 9999;
    const rankB = priorityRank.get(b.providerKey) ?? 9999;
    return rankA - rankB;
  });
}
