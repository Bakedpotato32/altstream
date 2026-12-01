import React, {useMemo} from 'react';
import {View} from 'react-native';
import {vars} from 'nativewind';
import {getMaterialColors} from '@expo/ui/jetpack-compose';
import {M3_COLOR_ROLES, roleToCssVar} from './colors';
import {
  createCoherentAccentRoles,
  DEFAULT_SEED,
  isDisallowedSeed,
  LEGACY_NEUTRAL_SURFACE_ROLES,
} from './seeds';
import {M3HostThemeContext, M3PaletteContext} from './M3PaletteContext';
import useThemeStore from '../lib/zustand/themeStore';

export const FIXED_THEME_PRIMARY = '#0EA5E9';

export const M3ThemeProvider = ({children}: {children: React.ReactNode}) => {
  const primary = useThemeStore(state => state.primary);
  const source = useThemeStore(state => state.source);
  const safeSeed = isDisallowedSeed(primary) ? DEFAULT_SEED : primary;
  const palette = useMemo(() => {
    const generatedPalette = getMaterialColors({
      scheme: 'light',
      ...(source === 'custom' ? {seedColor: safeSeed} : {seedColor: DEFAULT_SEED}),
    });
    const customAccentRoles =
      source === 'custom' && safeSeed.toUpperCase() === DEFAULT_SEED
        ? createCoherentAccentRoles(DEFAULT_SEED)
        : {};
    return {
      ...generatedPalette,
      ...customAccentRoles,
      ...LEGACY_NEUTRAL_SURFACE_ROLES,
      background: '#F8FAFC',
      onBackground: '#0F172A',
      onSurface: '#0F172A',
      onSurfaceVariant: '#475569',
      outline: '#94A3B8',
      outlineVariant: '#CBD5E1',
      error: '#F43F5E',
      onError: '#FFFFFF',
      errorContainer: '#FFE4E6',
      onErrorContainer: '#881337',
    } as const;
  }, [safeSeed, source]);
  const hostTheme = useMemo(
    () => ({
      colorScheme: 'light' as const,
      ...(source === 'custom' ? {seedColor: safeSeed} : {seedColor: DEFAULT_SEED}),
    }),
    [safeSeed, source],
  );

  const style = useMemo(() => {
    const entries = M3_COLOR_ROLES.map(role => [
      roleToCssVar(role),
      palette[role],
    ]);
    return vars(Object.fromEntries(entries));
  }, [palette]);

  return (
    <M3HostThemeContext.Provider value={hostTheme}>
      <M3PaletteContext.Provider value={palette}>
        <View style={[{flex: 1}, style]}>{children}</View>
      </M3PaletteContext.Provider>
    </M3HostThemeContext.Provider>
  );
};

export {useM3Colors} from './M3PaletteContext';
