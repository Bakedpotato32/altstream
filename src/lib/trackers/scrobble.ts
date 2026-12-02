import {showPrismToast} from '../zustand/prismToastStore';
import {scrobbleAniListProgress} from './anilistClient';
import {scrobbleSimklProgress} from './simklClient';
import useTrackerStore from './trackerStore';
import type {ScrobbleContext} from './types';

const scrobbledSessionKeys = new Set<string>();
const inFlightKeys = new Set<string>();

export function parseEpisodeAndSeason(
  title?: string,
  fallbackSeason?: number,
  fallbackEpisode?: number,
): {seasonNumber?: number; episodeNumber?: number} {
  let seasonNumber = fallbackSeason;
  let episodeNumber = fallbackEpisode;
  const raw = title?.trim();
  if (raw) {
    const sxe = raw.match(/S(\d{1,2})\s*[.\-_ ]*E(\d{1,4})/i);
    if (sxe) {
      seasonNumber = seasonNumber ?? Number(sxe[1]);
      episodeNumber = episodeNumber ?? Number(sxe[2]);
    } else {
      const epMatch = raw.match(/(?:\bEp(?:isode)?\.?\s*|\bE)(\d{1,4})\b/i);
      if (epMatch) {
        episodeNumber = episodeNumber ?? Number(epMatch[1]);
      } else {
        const bareNum = raw.match(/^\s*(\d{1,4})\s*$/);
        if (bareNum) {
          episodeNumber = episodeNumber ?? Number(bareNum[1]);
        }
      }
    }
  }
  return {seasonNumber, episodeNumber};
}

export async function maybeAutoScrobbleAtThreshold(
  ctx: ScrobbleContext,
  progressFraction: number,
): Promise<void> {
  if (!Number.isFinite(progressFraction) || progressFraction < 0.85) {
    return;
  }

  const state = useTrackerStore.getState();
  if (!state.autoScrobble) return;
  if (!state.anilistToken && !state.simklToken) return;

  const epKey =
    ctx.mediaType === 'movie'
      ? 'movie'
      : `s${ctx.seasonNumber || 1}e${ctx.episodeNumber || 1}`;
  const dedupeKey = `${ctx.title.toLowerCase()}::${ctx.anilistId || ctx.malId || ctx.tmdbId || ctx.imdbId || 'title'}::${epKey}`;
  if (scrobbledSessionKeys.has(dedupeKey) || inFlightKeys.has(dedupeKey)) {
    return;
  }

  inFlightKeys.add(dedupeKey);
  try {
    const syncedTargets: string[] = [];
    let epLabel =
      ctx.mediaType === 'movie'
        ? ctx.title
        : `E${Math.max(1, ctx.episodeNumber || 1)}`;

    // Sync to AniList when connected and item is anime or has AniList/MAL ID
    if (
      state.anilistToken &&
      (ctx.mediaType === 'anime' || Boolean(ctx.anilistId) || Boolean(ctx.malId)) &&
      ctx.mediaType !== 'movie'
    ) {
      const aniRes = await scrobbleAniListProgress(state.anilistToken, {
        episodeNumber: Math.max(1, ctx.episodeNumber || 1),
        anilistId: ctx.anilistId,
        malId: ctx.malId,
        title: ctx.title,
      }).catch(() => ({synced: false as const}));
      if (aniRes.synced) {
        syncedTargets.push('AniList');
        if (aniRes.label) epLabel = aniRes.label;
      }
    }

    // Sync to Simkl across movies, TV series, and anime when connected
    if (state.simklToken) {
      const simklRes = await scrobbleSimklProgress(
        state.simklToken,
        state.simklClientId || undefined,
        ctx,
      ).catch(() => ({synced: false as const}));
      if (simklRes.synced) {
        syncedTargets.push('Simkl');
        if (simklRes.label) epLabel = simklRes.label;
      }
    }

    scrobbledSessionKeys.add(dedupeKey);

    if (syncedTargets.length > 0) {
      showPrismToast({
        title: `Synced ${epLabel} to ${syncedTargets.join(' & ')} ✓`,
        variant: 'emerald',
        icon: 'check-circle-outline',
      });
      void state.refreshSyncedLists().catch(() => {});
    }
  } finally {
    inFlightKeys.delete(dedupeKey);
  }
}
