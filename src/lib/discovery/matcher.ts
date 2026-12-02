import type {Post} from '../providers/types';
import type {DiscoveryItem, MatchQuality} from './types';

const NOISE_TAG_REGEX =
  /\((?:19|20)\d{2}\)|\[[^\]]*]|\b(?:4k|uhd|hdr|1080p|720p|480p|bluray|web[- ]?dl|webrip|dual audio|hindi|english|subbed|dubbed|season\s*\d+|s\d+)\b/gi;

export function extractYear(text?: string): string | undefined {
  if (!text) return undefined;
  const match = text.match(/\b(19\d{2}|20\d{2})\b/);
  return match?.[1];
}

export function normalizeTitle(input?: string): string {
  if (!input) return '';
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(NOISE_TAG_REGEX, ' ')
    .replace(/['’`]/g, '')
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

function tokenOverlapScore(a: string, b: string): number {
  const tokensA = a.split(' ').filter(Boolean);
  const tokensB = new Set(b.split(' ').filter(Boolean));
  if (tokensA.length === 0 || tokensB.size === 0) return 0;
  let hits = 0;
  for (const token of tokensA) {
    if (tokensB.has(token)) hits += 1;
  }
  return hits / Math.max(tokensA.length, tokensB.size);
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

  for (const target of titleCandidates) {
    if (postNormalized === target) {
      bestTitleScore = 100;
      isExactTitle = true;
      break;
    }
    if (postNormalized.startsWith(target + ' ') || target.startsWith(postNormalized + ' ')) {
      bestTitleScore = Math.max(bestTitleScore, 84);
    } else if (postNormalized.includes(target) || target.includes(postNormalized)) {
      bestTitleScore = Math.max(bestTitleScore, 74);
    } else {
      const overlap = tokenOverlapScore(target, postNormalized);
      if (overlap >= 0.6) {
        bestTitleScore = Math.max(bestTitleScore, Math.round(overlap * 70));
      }
    }
  }

  // Fallback partial match if user manually typed custom query or provider shortened title
  if (bestTitleScore === 0) {
    return null;
  }

  const itemYear = extractYear(item.year);
  const postYear =
    extractYear(post.title) || extractYear(post.tag) || extractYear(post.cornerTag);
  let yearBonus = 0;
  let yearMatched = false;

  if (itemYear && postYear) {
    if (itemYear === postYear) {
      yearBonus = 22;
      yearMatched = true;
    } else if (Math.abs(Number(itemYear) - Number(postYear)) <= 1) {
      yearBonus = 8;
    } else {
      yearBonus = -18;
    }
  }

  const score = bestTitleScore + yearBonus;
  if (score < 38) return null;

  const matchQuality: MatchQuality =
    isExactTitle && yearMatched
      ? 'year'
      : isExactTitle
        ? 'exact'
        : bestTitleScore >= 72
          ? 'good'
          : 'partial';

  return {score, matchQuality};
}
