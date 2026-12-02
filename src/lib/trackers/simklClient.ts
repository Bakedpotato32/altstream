import type {ScrobbleContext, TrackerListEntry, TrackerUserProfile} from './types';

const SIMKL_BASE_URL = 'https://api.simkl.com';

function buildSimklHeaders(token: string, clientId?: string): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'application/json',
    Authorization: `Bearer ${token.trim()}`,
  };
  if (clientId?.trim()) {
    headers['simkl-api-key'] = clientId.trim();
  }
  return headers;
}

export async function fetchSimklUser(
  token: string,
  clientId?: string,
  signal?: AbortSignal,
): Promise<TrackerUserProfile> {
  const res = await fetch(`${SIMKL_BASE_URL}/users/settings`, {
    method: 'GET',
    headers: buildSimklHeaders(token, clientId),
    signal,
  });
  if (!res.ok) {
    throw new Error(`Simkl HTTP ${res.status}: check API key / OAuth token`);
  }
  const data = await res.json();
  const user = data?.user;
  const account = data?.account;
  const username = user?.name || account?.id ? String(user?.name || `User #${account?.id}`) : '';
  if (!username) {
    throw new Error('Unable to read Simkl profile');
  }

  return {
    provider: 'simkl',
    id: String(account?.id || username),
    username,
    avatarUrl: user?.avatar,
  };
}

function toSimklPoster(poster?: string): string | undefined {
  if (!poster) return undefined;
  if (poster.startsWith('http')) return poster;
  return `https://simkl.in/posters/${poster}_m.jpg`;
}

export async function fetchSimklLists(
  token: string,
  clientId?: string,
  signal?: AbortSignal,
): Promise<{profile: TrackerUserProfile; entries: TrackerListEntry[]}> {
  const profile = await fetchSimklUser(token, clientId, signal);

  const res = await fetch(`${SIMKL_BASE_URL}/sync/all-items/?extended=full`, {
    method: 'GET',
    headers: buildSimklHeaders(token, clientId),
    signal,
  });
  if (!res.ok) {
    throw new Error(`Simkl sync HTTP ${res.status}`);
  }
  const data = await res.json();
  const entries: TrackerListEntry[] = [];

  const buckets: Array<{
    items: any[];
    mediaType: 'series' | 'anime' | 'movie';
    keyName: 'show' | 'movie';
  }> = [
    {items: Array.isArray(data?.shows) ? data.shows : [], mediaType: 'series', keyName: 'show'},
    {items: Array.isArray(data?.anime) ? data.anime : [], mediaType: 'anime', keyName: 'show'},
    {items: Array.isArray(data?.movies) ? data.movies : [], mediaType: 'movie', keyName: 'movie'},
  ];

  for (const bucket of buckets) {
    for (const item of bucket.items) {
      const statusRaw = String(item?.status || '').toLowerCase();
      if (statusRaw !== 'watching' && statusRaw !== 'plantowatch') {
        continue;
      }
      const listStatus = statusRaw === 'plantowatch' ? 'PLANNING' : 'CURRENT';
      const meta = item?.[bucket.keyName];
      const ids = meta?.ids || {};
      const title = String(meta?.title || '').trim();
      if (!title) continue;

      const simklId = typeof ids?.simkl === 'number' ? ids.simkl : undefined;
      const tmdbId = ids?.tmdb ? Number(ids.tmdb) : undefined;
      const malId = ids?.mal ? Number(ids.mal) : undefined;

      entries.push({
        key: `simkl:${bucket.mediaType}:${simklId || ids?.imdb || title}`,
        provider: 'simkl',
        mediaType: bucket.mediaType,
        listStatus,
        title,
        poster: toSimklPoster(meta?.poster),
        year: meta?.year ? String(meta.year) : undefined,
        progress: Number(item?.watched_episodes_count) || 0,
        totalEpisodes: Number(item?.total_episodes_count) || undefined,
        tmdbId: Number.isFinite(tmdbId) && (tmdbId || 0) > 0 ? tmdbId : undefined,
        imdbId: ids?.imdb ? String(ids.imdb) : undefined,
        malId: Number.isFinite(malId) && (malId || 0) > 0 ? malId : undefined,
        simklId,
        anilistId: ids?.anilist ? Number(ids.anilist) : undefined,
      });
    }
  }

  return {profile, entries};
}

export async function scrobbleSimklProgress(
  token: string,
  clientId: string | undefined,
  ctx: ScrobbleContext,
): Promise<{synced: boolean; label?: string}> {
  const ids: Record<string, string | number> = {};
  if (ctx.simklId) ids.simkl = ctx.simklId;
  if (ctx.imdbId) ids.imdb = ctx.imdbId;
  if (ctx.tmdbId) ids.tmdb = ctx.tmdbId;
  if (ctx.malId) ids.mal = ctx.malId;
  if (ctx.anilistId) ids.anilist = ctx.anilistId;

  const isMovie = ctx.mediaType === 'movie';
  const payload = isMovie
    ? {
        movies: [
          {
            title: ctx.title,
            ...(Object.keys(ids).length > 0 ? {ids} : {}),
          },
        ],
      }
    : {
        shows: [
          {
            title: ctx.title,
            ...(Object.keys(ids).length > 0 ? {ids} : {}),
            seasons: [
              {
                number: Math.max(1, ctx.seasonNumber || 1),
                episodes: [{number: Math.max(1, ctx.episodeNumber || 1)}],
              },
            ],
          },
        ],
      };

  const res = await fetch(`${SIMKL_BASE_URL}/sync/history`, {
    method: 'POST',
    headers: buildSimklHeaders(token, clientId),
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    return {synced: false};
  }

  return {
    synced: true,
    label: isMovie ? ctx.title : `E${Math.max(1, ctx.episodeNumber || 1)}`,
  };
}
