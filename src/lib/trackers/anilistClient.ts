import type {TrackerListEntry, TrackerUserProfile} from './types';

const ANILIST_GRAPHQL_URL = 'https://graphql.anilist.co';

async function anilistRequest<T = any>(
  query: string,
  variables: Record<string, unknown> = {},
  token?: string,
  signal?: AbortSignal,
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'application/json',
  };
  if (token?.trim()) {
    headers.Authorization = `Bearer ${token.trim()}`;
  }

  const res = await fetch(ANILIST_GRAPHQL_URL, {
    method: 'POST',
    headers,
    body: JSON.stringify({query, variables}),
    signal,
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(
      `AniList HTTP ${res.status}${errText ? `: ${errText.slice(0, 120)}` : ''}`,
    );
  }

  const json = await res.json();
  if (Array.isArray(json?.errors) && json.errors.length > 0) {
    throw new Error(json.errors[0]?.message || 'AniList API error');
  }
  return json.data as T;
}

export async function fetchAniListViewer(
  token: string,
  signal?: AbortSignal,
): Promise<TrackerUserProfile> {
  const query = `
    query {
      Viewer {
        id
        name
        avatar {
          medium
        }
      }
    }
  `;
  const data = await anilistRequest<{
    Viewer?: {id: number; name: string; avatar?: {medium?: string}};
  }>(query, {}, token, signal);

  const viewer = data?.Viewer;
  if (!viewer?.id || !viewer?.name) {
    throw new Error('Invalid AniList token or unable to load Viewer profile');
  }

  return {
    provider: 'anilist',
    id: String(viewer.id),
    username: viewer.name,
    avatarUrl: viewer.avatar?.medium,
  };
}

function stripHtmlTags(raw?: string | null): string | undefined {
  if (!raw) return undefined;
  const cleaned = raw.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  return cleaned || undefined;
}

export async function fetchAniListLists(
  token: string,
  userId?: string,
  signal?: AbortSignal,
): Promise<{profile: TrackerUserProfile; entries: TrackerListEntry[]}> {
  const profile = await fetchAniListViewer(token, signal);
  const resolvedId = Number(userId || profile.id);

  const query = `
    query ($userId: Int!) {
      MediaListCollection(userId: $userId, type: ANIME, status_in: [CURRENT, PLANNING], sort: UPDATED_TIME_DESC) {
        lists {
          status
          entries {
            id
            status
            progress
            updatedAt
            media {
              id
              idMal
              isAdult
              episodes
              seasonYear
              averageScore
              genres
              description(asHtml: false)
              title {
                english
                romaji
                native
              }
              coverImage {
                extraLarge
                large
              }
              bannerImage
            }
          }
        }
      }
    }
  `;

  const data = await anilistRequest<any>(
    query,
    {userId: resolvedId},
    token,
    signal,
  );

  const lists: any[] = data?.MediaListCollection?.lists || [];
  const entries: TrackerListEntry[] = [];
  const seenMediaIds = new Set<number>();

  for (const list of lists) {
    const rawEntries: any[] = Array.isArray(list?.entries) ? list.entries : [];
    for (const raw of rawEntries) {
      const media = raw?.media;
      if (!media?.id || media?.isAdult) continue;
      if (seenMediaIds.has(media.id)) continue;
      seenMediaIds.add(media.id);

      const listStatus = raw.status === 'PLANNING' ? 'PLANNING' : 'CURRENT';
      const title =
        media.title?.english?.trim() ||
        media.title?.romaji?.trim() ||
        media.title?.native?.trim() ||
        'Untitled Anime';

      entries.push({
        key: `anilist:${media.id}`,
        provider: 'anilist',
        mediaType: 'anime',
        listStatus,
        title,
        originalTitle: media.title?.romaji?.trim() || media.title?.native?.trim(),
        poster: media.coverImage?.extraLarge || media.coverImage?.large,
        backdrop: media.bannerImage || undefined,
        year: media.seasonYear ? String(media.seasonYear) : undefined,
        overview: stripHtmlTags(media.description),
        genres: Array.isArray(media.genres) ? media.genres.slice(0, 4) : undefined,
        rating:
          typeof media.averageScore === 'number' && media.averageScore > 0
            ? (media.averageScore / 10).toFixed(1)
            : undefined,
        progress: Number(raw.progress) || 0,
        totalEpisodes: typeof media.episodes === 'number' ? media.episodes : undefined,
        anilistId: media.id,
        malId: typeof media.idMal === 'number' ? media.idMal : undefined,
        updatedAt: Number(raw.updatedAt) ? Number(raw.updatedAt) * 1000 : undefined,
      });
    }
  }

  return {profile, entries};
}

export async function resolveAniListMediaByQuery(
  params: {anilistId?: number; malId?: number; title?: string},
  token?: string,
  signal?: AbortSignal,
): Promise<{
  id: number;
  episodes?: number;
  progress?: number;
  title?: string;
} | null> {
  if (params.anilistId || params.malId) {
    const query = `
      query ($id: Int, $idMal: Int) {
        Media(id: $id, idMal: $idMal, type: ANIME) {
          id
          episodes
          title { english romaji }
          mediaListEntry {
            progress
          }
        }
      }
    `;
    const data = await anilistRequest<any>(
      query,
      {
        id: params.anilistId || undefined,
        idMal: !params.anilistId ? params.malId : undefined,
      },
      token,
      signal,
    );
    const media = data?.Media;
    if (media?.id) {
      return {
        id: media.id,
        episodes: media.episodes,
        progress: media.mediaListEntry?.progress,
        title: media.title?.english || media.title?.romaji,
      };
    }
  }

  const trimmed = params.title?.trim();
  if (!trimmed) return null;

  const searchQuery = `
    query ($search: String!) {
      Media(search: $search, type: ANIME, sort: POPULARITY_DESC) {
        id
        episodes
        title { english romaji }
        mediaListEntry {
          progress
        }
      }
    }
  `;
  const searchData = await anilistRequest<any>(
    searchQuery,
    {search: trimmed},
    token,
    signal,
  );
  const found = searchData?.Media;
  if (!found?.id) return null;
  return {
    id: found.id,
    episodes: found.episodes,
    progress: found.mediaListEntry?.progress,
    title: found.title?.english || found.title?.romaji,
  };
}

export async function scrobbleAniListProgress(
  token: string,
  params: {
    episodeNumber: number;
    anilistId?: number;
    malId?: number;
    title?: string;
  },
): Promise<{synced: boolean; label?: string}> {
  const media = await resolveAniListMediaByQuery(
    {
      anilistId: params.anilistId,
      malId: params.malId,
      title: params.title,
    },
    token,
  );
  if (!media?.id) {
    return {synced: false};
  }

  const targetProgress = Math.max(1, Math.floor(params.episodeNumber));
  const currentProgress = Number(media.progress) || 0;
  if (currentProgress >= targetProgress) {
    return {synced: false};
  }

  const completed =
    typeof media.episodes === 'number' &&
    media.episodes > 0 &&
    targetProgress >= media.episodes;

  const mutation = `
    mutation ($mediaId: Int!, $progress: Int!, $status: MediaListStatus) {
      SaveMediaListEntry(mediaId: $mediaId, progress: $progress, status: $status) {
        id
        progress
        status
      }
    }
  `;

  await anilistRequest(
    mutation,
    {
      mediaId: media.id,
      progress: targetProgress,
      status: completed ? 'COMPLETED' : 'CURRENT',
    },
    token,
  );

  return {
    synced: true,
    label: `E${targetProgress}`,
  };
}
