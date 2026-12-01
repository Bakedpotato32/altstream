import type {MaterialColors} from './colors';
import {mixHex} from './seeds';

/** Palette the Info page derives from a poster accent; shared with the remote player. */
export const buildDetailPalette = (
  colors: MaterialColors,
  imageAccent: string,
): MaterialColors => {
  const richAccent = mixHex(imageAccent, '#0F172A', 0.12);
  const lightContent = '#FFFFFF' as const;
  const darkInk = '#0F172A' as const;
  const tintedSurface = (base: string, amount: number) =>
    mixHex(base, imageAccent, amount);
  return {
    ...colors,
    primary: richAccent,
    onPrimary: lightContent,
    primaryContainer: mixHex(imageAccent, '#FFFFFF', 0.82),
    onPrimaryContainer: darkInk,
    secondary: mixHex(imageAccent, '#10B981', 0.35),
    onSecondary: lightContent,
    secondaryContainer: mixHex(imageAccent, '#FFFFFF', 0.86),
    onSecondaryContainer: darkInk,
    tertiary: mixHex(imageAccent, '#06B6D4', 0.4),
    onTertiary: lightContent,
    tertiaryContainer: mixHex(imageAccent, '#FFFFFF', 0.88),
    onTertiaryContainer: darkInk,
    surfaceTint: richAccent,
    background: tintedSurface('#F8FAFC', 0.06),
    surface: tintedSurface('#FFFFFF', 0.05),
    surfaceDim: tintedSurface('#F1F5F9', 0.06),
    surfaceContainerLowest: '#FFFFFF',
    surfaceContainerLow: tintedSurface('#F0F9FF', 0.08),
    surfaceContainer: tintedSurface('#F8FAFC', 0.08),
    surfaceContainerHigh: tintedSurface('#E0F2FE', 0.12),
    surfaceContainerHighest: tintedSurface('#E2E8F0', 0.14),
    surfaceBright: '#FFFFFF',
    surfaceVariant: tintedSurface('#F1F5F9', 0.1),
    onBackground: darkInk,
    onSurface: darkInk,
    onSurfaceVariant: '#475569',
    outline: mixHex(imageAccent, '#94A3B8', 0.65),
    outlineVariant: tintedSurface('#CBD5E1', 0.16),
  };
};
