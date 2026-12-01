import React, {createContext, useContext} from 'react';
import type {MaterialColors} from './colors';

export type M3HostTheme = {
  colorScheme: 'light';
  seedColor?: string;
};

const fallbackPalette: MaterialColors = {
  primary: '#0EA5E9',
  onPrimary: '#FFFFFF',
  primaryContainer: '#E0F2FE',
  onPrimaryContainer: '#0C4A6E',
  inversePrimary: '#7DD3FC',
  secondary: '#10B981',
  onSecondary: '#FFFFFF',
  secondaryContainer: '#D1FAE5',
  onSecondaryContainer: '#064E3B',
  tertiary: '#06B6D4',
  onTertiary: '#FFFFFF',
  tertiaryContainer: '#CFFAFE',
  onTertiaryContainer: '#164E63',
  background: '#F8FAFC',
  onBackground: '#0F172A',
  surface: '#FFFFFF',
  onSurface: '#0F172A',
  surfaceVariant: '#F1F5F9',
  onSurfaceVariant: '#475569',
  surfaceTint: '#0EA5E9',
  inverseSurface: '#0F172A',
  inverseOnSurface: '#F8FAFC',
  error: '#F43F5E',
  onError: '#FFFFFF',
  errorContainer: '#FFE4E6',
  onErrorContainer: '#881337',
  outline: '#94A3B8',
  outlineVariant: '#CBD5E1',
  scrim: '#0F172A',
  surfaceBright: '#FFFFFF',
  surfaceDim: '#F1F5F9',
  surfaceContainer: '#F8FAFC',
  surfaceContainerHigh: '#E0F2FE',
  surfaceContainerHighest: '#E2E8F0',
  surfaceContainerLow: '#F0F9FF',
  surfaceContainerLowest: '#FFFFFF',
  primaryFixed: '#E0F2FE',
  primaryFixedDim: '#BAE6FD',
  onPrimaryFixed: '#0C4A6E',
  onPrimaryFixedVariant: '#0369A1',
  secondaryFixed: '#D1FAE5',
  secondaryFixedDim: '#A7F3D0',
  onSecondaryFixed: '#064E3B',
  onSecondaryFixedVariant: '#047857',
  tertiaryFixed: '#CFFAFE',
  tertiaryFixedDim: '#A5F3FC',
  onTertiaryFixed: '#164E63',
  onTertiaryFixedVariant: '#0E7490',
};

export const M3PaletteContext = createContext<MaterialColors>(fallbackPalette);
export const M3HostThemeContext = createContext<M3HostTheme>({
  colorScheme: 'light',
});

export const useM3Colors = (): MaterialColors => useContext(M3PaletteContext);
export const useM3HostTheme = (): M3HostTheme => useContext(M3HostThemeContext);
