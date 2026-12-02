import * as FileSystem from 'expo-file-system/legacy';

export interface SubtitleCue {
  id: string;
  startSec: number;
  endSec: number;
  text: string;
  italic?: boolean;
  bold?: boolean;
}

const cueMemoryCache = new Map<string, SubtitleCue[]>();
const cueInFlight = new Map<string, Promise<SubtitleCue[]>>();

/**
 * Parses SRT / WebVTT timestamps (`HH:MM:SS,mmm`, `HH:MM:SS.mmm`, `MM:SS.mmm`)
 * into seconds. Returns NaN on malformed tokens.
 */
export function parseSubtitleTimestamp(raw: string): number {
  const cleaned = raw.trim().replace(',', '.');
  const match = cleaned.match(/^(?:(\d{1,2}):)?(\d{1,2}):(\d{1,2})(?:\.(\d{1,3}))?$/);
  if (!match) return NaN;
  const hours = match[1] ? Number(match[1]) : 0;
  const mins = Number(match[2]);
  const secs = Number(match[3]);
  const msRaw = (match[4] || '0').padEnd(3, '0').slice(0, 3);
  const ms = Number(msRaw);
  if (
    !Number.isFinite(hours) ||
    !Number.isFinite(mins) ||
    !Number.isFinite(secs) ||
    !Number.isFinite(ms)
  ) {
    return NaN;
  }
  return hours * 3600 + mins * 60 + secs + ms / 1000;
}

function cleanCueText(rawLines: string[]): {
  text: string;
  italic: boolean;
  bold: boolean;
} {
  const joined = rawLines.join('\n');
  const italic = /<\s*i\b|{\s*\\i1\s*}/i.test(joined);
  const bold = /<\s*b\b|{\s*\\b1\s*}/i.test(joined);

  const text = joined
    .replace(/\{\\[^}]*\}/g, '') // Strip SSA/ASS override tags like {\an8}
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/?(?:i|b|u|s|font|c|v|lang|ruby|rt)[^>]*>/gi, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .split('\n')
    .map(line => line.trim())
    .filter((line, idx, arr) => line.length > 0 || (idx > 0 && idx < arr.length - 1))
    .join('\n')
    .trim();

  return {text, italic, bold};
}

/**
 * Parses raw SRT or WebVTT subtitle content into sorted, sanitized cue intervals.
 */
export function parseSrtOrVtt(rawContent: string): SubtitleCue[] {
  if (!rawContent || typeof rawContent !== 'string') return [];

  const normalized = rawContent
    .replace(/^\uFEFF/, '')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n');

  const lines = normalized.split('\n');
  const cues: SubtitleCue[] = [];

  let i = 0;
  // Skip WEBVTT header/metadata/NOTE/STYLE/REGION blocks
  if (lines[0]?.trim().toUpperCase().startsWith('WEBVTT')) {
    i = 1;
    while (i < lines.length && lines[i].trim() !== '') {
      i += 1;
    }
  }

  while (i < lines.length) {
    const line = lines[i].trim();
    if (!line) {
      i += 1;
      continue;
    }

    // Skip WebVTT NOTE / STYLE / REGION blocks
    if (/^(NOTE|STYLE|REGION)\b/i.test(line)) {
      i += 1;
      while (i < lines.length && lines[i].trim() !== '') {
        i += 1;
      }
      continue;
    }

    let timingLine = line;
    let cueId: string | undefined;

    // If current line doesn't contain `-->`, check if the next line has the timing
    if (!timingLine.includes('-->')) {
      const nextLine = lines[i + 1]?.trim() || '';
      if (nextLine.includes('-->')) {
        cueId = timingLine;
        i += 1;
        timingLine = nextLine;
      } else {
        i += 1;
        continue;
      }
    }

    const arrowIdx = timingLine.indexOf('-->');
    const startPart = timingLine.slice(0, arrowIdx).trim();
    // End timestamp stops at first whitespace (VTT cue settings follow after space)
    const endPart = timingLine
      .slice(arrowIdx + 3)
      .trim()
      .split(/\s+/)[0];

    const startSec = parseSubtitleTimestamp(startPart);
    const endSec = parseSubtitleTimestamp(endPart);

    i += 1;
    const textLines: string[] = [];
    while (i < lines.length && lines[i].trim() !== '') {
      textLines.push(lines[i]);
      i += 1;
    }

    if (
      Number.isFinite(startSec) &&
      Number.isFinite(endSec) &&
      endSec > startSec &&
      textLines.length > 0
    ) {
      const cleaned = cleanCueText(textLines);
      if (cleaned.text) {
        cues.push({
          id: cueId || `${cues.length}:${startSec.toFixed(3)}`,
          startSec,
          endSec,
          text: cleaned.text,
          italic: cleaned.italic,
          bold: cleaned.bold,
        });
      }
    }
  }

  return cues.sort((a, b) => a.startSec - b.startSec);
}

/**
 * Finds all active cues at `timeSec` (supports overlapping dialogue lines).
 */
export function findActiveSubtitleCues(
  cues: SubtitleCue[],
  timeSec: number,
): SubtitleCue[] {
  if (!cues.length || !Number.isFinite(timeSec) || timeSec < 0) return [];

  // Binary search for last cue starting <= timeSec
  let lo = 0;
  let hi = cues.length - 1;
  let anchor = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (cues[mid].startSec <= timeSec) {
      anchor = mid;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }

  if (anchor < 0) return [];

  // Look back a small window for overlapping cues that started earlier but haven't ended
  const active: SubtitleCue[] = [];
  const startScan = Math.max(0, anchor - 8);
  for (let idx = startScan; idx <= anchor; idx += 1) {
    const cue = cues[idx];
    if (cue.startSec <= timeSec && timeSec < cue.endSec) {
      active.push(cue);
    }
  }
  return active;
}

export async function loadAndParseSubtitleUri(
  uri: string,
  signal?: AbortSignal,
): Promise<SubtitleCue[]> {
  const cleanUri = uri.trim();
  if (!cleanUri) return [];

  // TTML XML requires a dedicated XML DOM; let native ExoPlayer handle TTML
  if (/\.(ttml|dfxp|xml)(?:\?|$)/i.test(cleanUri)) {
    return [];
  }

  const cached = cueMemoryCache.get(cleanUri);
  if (cached) return cached;

  const existing = cueInFlight.get(cleanUri);
  if (existing) return existing;

  const task = (async (): Promise<SubtitleCue[]> => {
    try {
      let rawText = '';
      if (/^https?:\/\//i.test(cleanUri)) {
        const res = await fetch(cleanUri, {signal});
        if (!res.ok) return [];
        rawText = await res.text();
      } else {
        rawText = await FileSystem.readAsStringAsync(cleanUri);
      }

      if (signal?.aborted || !rawText) return [];
      const parsed = parseSrtOrVtt(rawText);
      if (parsed.length > 0) {
        cueMemoryCache.set(cleanUri, parsed);
      }
      return parsed;
    } catch {
      return [];
    } finally {
      cueInFlight.delete(cleanUri);
    }
  })();

  cueInFlight.set(cleanUri, task);
  return task;
}
