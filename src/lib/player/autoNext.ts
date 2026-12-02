/** Seconds shown before the next episode starts on its own. */
export const AUTO_NEXT_COUNTDOWN_SECONDS = 10;

/** Binge-mode "Up Next" countdown seconds shown in the final window or outro. */
export const BINGE_UP_NEXT_COUNTDOWN_SECONDS = 5;

/** Final seconds window at the end of an episode that triggers the Up Next card. */
export const BINGE_UP_NEXT_TRIGGER_WINDOW_SECONDS = 15;

/**
 * A seek that lands this many seconds or more before the end means the viewer
 * went back to watch something again, so the pending countdown is dropped.
 */
export const AUTO_NEXT_SEEK_BACK_SECONDS = 3;

export interface AutoNextConditions {
  enabled: boolean;
  hasNext: boolean;
  isCasting: boolean;
  isMovie: boolean;
}

export function shouldAutoPlayNext({
  enabled,
  hasNext,
  isCasting,
  isMovie,
}: AutoNextConditions): boolean {
  return enabled && hasNext && !isCasting && !isMovie;
}

/** True when a seek moved playback clearly away from the end of the video. */
export function isSeekAwayFromEnd(seekTime: number, duration: number): boolean {
  if (!Number.isFinite(seekTime) || !Number.isFinite(duration)) {
    return false;
  }
  if (duration <= 0) {
    return false;
  }
  return duration - seekTime >= AUTO_NEXT_SEEK_BACK_SECONDS;
}

/** Format a compact episode label like `E12` for the Binge-Mode Up Next card. */
export function formatUpNextEpisodeTag(
  title?: string,
  fallbackEpisodeNumber?: number,
): string {
  if (title) {
    const seMatch = title.match(/(?:^|[^a-z0-9])s\d{1,3}[ ._-]*e(\d{1,4})(?!\d)/i);
    if (seMatch) {
      return `E${Number(seMatch[1])}`;
    }
    const epMatch = title.match(
      /(?:^|[^a-z0-9])(?:episode|ep|e)[ .:_#-]*(\d{1,4})(?!\d)/i,
    );
    if (epMatch) {
      return `E${Number(epMatch[1])}`;
    }
    const leadMatch = title.match(/^\s*(\d{1,4})(?:\s*$|\s*[.:_-](?!\d)|\s+\S)/);
    if (leadMatch) {
      return `E${Number(leadMatch[1])}`;
    }
  }
  if (
    typeof fallbackEpisodeNumber === 'number' &&
    Number.isFinite(fallbackEpisodeNumber) &&
    fallbackEpisodeNumber > 0
  ) {
    return `E${Math.round(fallbackEpisodeNumber)}`;
  }
  return 'Next';
}
