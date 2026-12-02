export type SubtitleFontId = 'default' | 'rounded' | 'serif' | 'monospace';
export type SubtitleEdgeStyle =
  | 'none'
  | 'outline'
  | 'heavyOutline'
  | 'dropShadow'
  | 'raised'
  | 'depressed';
export type SubtitleAlignment = 'left' | 'center' | 'right';

export const SUBTITLE_OUTLINE_MIN = 0;
export const SUBTITLE_OUTLINE_MAX = 2.5;
export const SUBTITLE_OUTLINE_STEP = 0.25;

export function clampSubtitleOutlineWidth(width: number): number {
  if (!Number.isFinite(width)) return 1.5;
  const clamped = Math.max(
    SUBTITLE_OUTLINE_MIN,
    Math.min(SUBTITLE_OUTLINE_MAX, width),
  );
  return Math.round(clamped * 4) / 4;
}

export interface SubtitlePreferences {
  fontSize: number;
  fontFamily: SubtitleFontId;
  bold: boolean;
  italic: boolean;
  textColor: string;
  textOpacity: number;
  edgeType: SubtitleEdgeStyle;
  outlineWidth: number;
  edgeColor: string;
  dropShadow: boolean;
  shadowBlur: number;
  bottomMarginPct: number;
  alignment: SubtitleAlignment;
  lineHeight: number;
  maxWidthPct: number;
  backgroundColor: string;
  backgroundOpacity: number;
  backgroundRadius: number;
}

export const SUBTITLE_FONT_CHIPS: Array<{
  id: SubtitleFontId;
  label: string;
  rnFontFamily?: string;
  nativeFontFamily: string;
}> = [
  {
    id: 'default',
    label: 'Default Sans',
    rnFontFamily: undefined,
    nativeFontFamily: 'default',
  },
  {
    id: 'rounded',
    label: 'Bold Rounded',
    rnFontFamily: 'sans-serif-medium',
    nativeFontFamily: 'sans-serif',
  },
  {
    id: 'serif',
    label: 'Serif',
    rnFontFamily: 'serif',
    nativeFontFamily: 'serif',
  },
  {
    id: 'monospace',
    label: 'Monospace',
    rnFontFamily: 'monospace',
    nativeFontFamily: 'monospace',
  },
];

export const SUBTITLE_TEXT_COLOR_CHIPS: Array<{
  label: string;
  hex: string;
}> = [
  {label: 'White', hex: '#FFFFFF'},
  {label: 'Yellow', hex: '#FACC15'},
  {label: 'Sky', hex: '#38BDF8'},
  {label: 'Mint', hex: '#34D399'},
  {label: 'Coral', hex: '#FB7185'},
];

export const SUBTITLE_EDGE_STYLE_CHIPS: Array<{
  id: 'none' | 'outline' | 'raised';
  label: string;
}> = [
  {id: 'none', label: 'None'},
  {id: 'outline', label: 'Crisp Outline'},
  {id: 'raised', label: 'Raised'},
];

export const SUBTITLE_EDGE_COLOR_CHIPS: Array<{
  label: string;
  hex: string;
}> = [
  {label: 'Black', hex: '#000000'},
  {label: 'Slate', hex: '#0F172A'},
  {label: 'Navy', hex: '#0C4A6E'},
  {label: 'Brown', hex: '#451A03'},
];

export const SUBTITLE_ALIGNMENT_CHIPS: Array<{
  id: SubtitleAlignment;
  label: string;
}> = [
  {id: 'left', label: 'Left'},
  {id: 'center', label: 'Center'},
  {id: 'right', label: 'Right'},
];

export const SUBTITLE_BG_COLOR_CHIPS: Array<{
  label: string;
  color: string;
}> = [
  {label: 'Black', color: '#000000'},
  {label: 'Frosted Slate', color: '#0F172A'},
  {label: 'Transparent', color: 'transparent'},
];

export const MPV_DEFAULT_SUBTITLE_PREFS: SubtitlePreferences = {
  fontSize: 22,
  fontFamily: 'default',
  bold: true,
  italic: false,
  textColor: '#FFFFFF',
  textOpacity: 1,
  edgeType: 'outline',
  outlineWidth: 1.5,
  edgeColor: '#000000',
  dropShadow: false,
  shadowBlur: 0,
  bottomMarginPct: 8,
  alignment: 'center',
  lineHeight: 1.25,
  maxWidthPct: 90,
  backgroundColor: '#000000',
  backgroundOpacity: 0,
  backgroundRadius: 8,
};

export function normalizeSubtitleFontId(raw?: string): SubtitleFontId {
  switch (raw) {
    case 'rounded':
    case 'casual':
      return 'rounded';
    case 'serif':
      return 'serif';
    case 'monospace':
      return 'monospace';
    default:
      return 'default';
  }
}

export function resolveRnSubtitleFontFamily(id: SubtitleFontId): string | undefined {
  return SUBTITLE_FONT_CHIPS.find(f => f.id === id)?.rnFontFamily;
}

export function hexWithOpacity(hex: string, opacity: number): string {
  const clamped = Math.max(0, Math.min(1, opacity));
  if (!hex || hex === 'transparent') return 'transparent';
  const clean = hex.replace('#', '');
  const rgb = clean.length === 8 ? clean.slice(2) : clean;
  if (!/^[0-9a-f]{6}$/i.test(rgb)) return hex;
  const r = parseInt(rgb.slice(0, 2), 16);
  const g = parseInt(rgb.slice(2, 4), 16);
  const b = parseInt(rgb.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${Number(clamped.toFixed(2))})`;
}

export function hexWithNativeAlpha(hex: string, opacity: number): string {
  const clean = (hex || '#FFFFFF').replace('#', '');
  const rgb = clean.length === 8 ? clean.slice(2) : clean;
  if (!/^[0-9a-f]{6}$/i.test(rgb) || opacity >= 1) return `#${rgb}`;
  const alpha = Math.round(Math.max(0, Math.min(1, opacity)) * 255)
    .toString(16)
    .padStart(2, '0');
  return `#${alpha}${rgb}`;
}

export interface NativeSubtitleStylePayload {
  fontSize: number;
  opacity: number;
  paddingBottom: number;
  textColor: string;
  fontFamily: string;
  edgeType: 'outline' | 'dropShadow' | 'raised' | 'depressed' | 'none';
  edgeColor: string;
  outlineWidth: number;
  subtitlesFollowVideo: boolean;
}

export function buildNativeSubtitleStyle(
  prefs: SubtitlePreferences,
  viewportHeight = 400,
  controlsLiftPx = 0,
): NativeSubtitleStylePayload {
  const fontMeta =
    SUBTITLE_FONT_CHIPS.find(f => f.id === prefs.fontFamily) ||
    SUBTITLE_FONT_CHIPS[0];

  const clampedOutline = clampSubtitleOutlineWidth(prefs.outlineWidth);
  const hasOutline =
    clampedOutline > 0 &&
    (prefs.edgeType === 'outline' || prefs.edgeType === 'heavyOutline');
  const hasDropShadow =
    !hasOutline && (prefs.dropShadow || prefs.edgeType === 'dropShadow');

  const mappedEdgeType: NativeSubtitleStylePayload['edgeType'] = hasOutline
    ? 'outline'
    : hasDropShadow
      ? 'dropShadow'
      : prefs.edgeType === 'heavyOutline'
        ? 'none'
        : prefs.edgeType;

  const nativeOutlineWidth = hasOutline
    ? Math.max(1, Math.min(3, Math.round(clampedOutline)))
    : 0;

  const marginDp = Math.round((prefs.bottomMarginPct / 100) * Math.max(240, viewportHeight));
  const bgOpacity =
    prefs.backgroundColor === 'transparent' ? 0 : prefs.backgroundOpacity;

  return {
    fontSize: Math.round(Math.max(12, Math.min(44, prefs.fontSize))),
    opacity: Math.max(0, Math.min(1, bgOpacity)),
    paddingBottom: Math.max(marginDp, controlsLiftPx),
    textColor: hexWithNativeAlpha(prefs.textColor, prefs.textOpacity),
    fontFamily: fontMeta.nativeFontFamily,
    edgeType: mappedEdgeType,
    edgeColor: hexWithNativeAlpha(prefs.edgeColor, prefs.textOpacity),
    outlineWidth: nativeOutlineWidth,
    subtitlesFollowVideo: false,
  };
}
