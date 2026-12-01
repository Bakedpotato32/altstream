export type SeedOption = {
  name: string;
  color: string;
};

export const DEFAULT_SEED = '#0EA5E9';
export const LEGACY_TERTIARY_BACKGROUND = '#F8FAFC';

type HexColor = `#${string}`;

export const mixHex = (
  color: string,
  target: string,
  amount: number,
): HexColor => {
  const parse = (value: string) =>
    [1, 3, 5].map(index => parseInt(value.slice(index, index + 2), 16));
  const sourceRgb = parse(color);
  const targetRgb = parse(target);
  const mixed = sourceRgb.map((channel, index) =>
    Math.round(channel + (targetRgb[index] - channel) * amount),
  );
  return `#${mixed.map(channel => channel.toString(16).padStart(2, '0')).join('')}`.toUpperCase() as HexColor;
};

export const readableOnColor = (color: string): HexColor => {
  const [red, green, blue] = [1, 3, 5].map(index =>
    parseInt(color.slice(index, index + 2), 16),
  );
  const luminance = (red * 299 + green * 587 + blue * 114) / 1000;
  return luminance > 165 ? '#0F172A' : '#FFFFFF';
};

export const createCoherentAccentRoles = (seed: string) => {
  const primary = seed.toUpperCase() as HexColor;
  const primaryContainer = mixHex(primary, '#FFFFFF', 0.84);
  const fixed = mixHex(primary, '#FFFFFF', 0.86);
  const fixedDim = mixHex(primary, '#FFFFFF', 0.65);

  return {
    primary,
    onPrimary: readableOnColor(primary),
    primaryContainer,
    onPrimaryContainer: '#0F172A' as const,
    inversePrimary: mixHex(primary, '#FFFFFF', 0.35),
    secondary: '#10B981' as const,
    onSecondary: '#FFFFFF' as const,
    secondaryContainer: '#D1FAE5' as const,
    onSecondaryContainer: '#064E3B' as const,
    tertiary: '#06B6D4' as const,
    onTertiary: '#FFFFFF' as const,
    tertiaryContainer: '#CFFAFE' as const,
    onTertiaryContainer: '#164E63' as const,
    surfaceTint: primary,
    primaryFixed: fixed,
    primaryFixedDim: fixedDim,
    onPrimaryFixed: '#0F172A' as const,
    onPrimaryFixedVariant: '#334155' as const,
    secondaryFixed: '#D1FAE5' as const,
    secondaryFixedDim: '#A7F3D0' as const,
    onSecondaryFixed: '#064E3B' as const,
    onSecondaryFixedVariant: '#047857' as const,
    tertiaryFixed: '#CFFAFE' as const,
    tertiaryFixedDim: '#A5F3FC' as const,
    onTertiaryFixed: '#164E63' as const,
    onTertiaryFixedVariant: '#0E7490' as const,
    background: '#F8FAFC' as const,
    surface: '#FFFFFF' as const,
    surfaceDim: '#F1F5F9' as const,
    surfaceContainerLowest: '#FFFFFF' as const,
    surfaceContainerLow: '#F0F9FF' as const,
    surfaceContainer: '#F8FAFC' as const,
    surfaceContainerHigh: '#E0F2FE' as const,
    surfaceContainerHighest: '#E2E8F0' as const,
    surfaceBright: '#FFFFFF' as const,
    surfaceVariant: '#F1F5F9' as const,
    onBackground: '#0F172A' as const,
    onSurface: '#0F172A' as const,
    onSurfaceVariant: '#475569' as const,
    outline: '#94A3B8' as const,
    outlineVariant: '#CBD5E1' as const,
  } as const;
};

export const LEGACY_NEUTRAL_SURFACE_ROLES = {
  surface: '#FFFFFF',
  surfaceDim: '#F1F5F9',
  surfaceContainerLowest: '#FFFFFF',
  surfaceContainerLow: '#F0F9FF',
  surfaceContainer: LEGACY_TERTIARY_BACKGROUND,
  surfaceContainerHigh: '#E0F2FE',
  surfaceContainerHighest: '#E2E8F0',
  surfaceBright: '#FFFFFF',
  surfaceVariant: '#F1F5F9',
  onSurface: '#0F172A',
  onSurfaceVariant: '#475569',
  outline: '#94A3B8',
  outlineVariant: '#CBD5E1',
} as const;

/**
 * Curated seed colors. Each one produces bright, airy light-theme contrast
 * with AltStream's vibrant Sky, Emerald, Cyan, Amber, and Coral palette.
 */
export const M3_SEEDS: SeedOption[] = [
  {name: 'Sky Blue', color: DEFAULT_SEED},
  {name: 'Emerald', color: '#10B981'},
  {name: 'Cyan', color: '#06B6D4'},
  {name: 'Golden Orange', color: '#F59E0B'},
  {name: 'Coral Red', color: '#F43F5E'},
];

export const isCuratedSeed = (color: string): boolean =>
  M3_SEEDS.some(seed => seed.color.toLowerCase() === color.toLowerCase());

export const isDisallowedSeed = (color: string): boolean => {
  const normalized = color.trim().toUpperCase();
  if (!/^#[0-9A-F]{6}$/.test(normalized) || normalized === '#FFFFFF') {
    return true;
  }
  const red = parseInt(normalized.slice(1, 3), 16);
  const green = parseInt(normalized.slice(3, 5), 16);
  const blue = parseInt(normalized.slice(5, 7), 16);
  return blue > green + 15 && red > green + 5 && blue >= red - 20;
};
