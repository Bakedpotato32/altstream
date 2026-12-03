import type {MpvAspectMode, MpvHudTheme} from '../../lib/storage';

export const MPV_PALETTE = {
  sky: '#0EA5E9',
  emerald: '#10B981',
  amber: '#F59E0B',
  coral: '#F43F5E',
  cyan: '#06B6D4',
  yellow: '#FACC15',
} as const;

export interface MpvGlassTokens {
  isDark: boolean;
  surfaceBg: string;
  surfaceStrongBg: string;
  chipBg: string;
  chipActiveBg: string;
  sheenColors: [string, string];
  border: string;
  borderStrong: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  trackBg: string;
  drawerBg: string;
  scrimTop: [string, string, string];
  scrimBottom: [string, string, string];
  iconSky: string;
  iconEmerald: string;
  iconAmber: string;
  iconCoral: string;
  iconCyan: string;
}

const DARK_GLASS: MpvGlassTokens = {
  isDark: true,
  surfaceBg: 'rgba(15, 23, 42, 0.20)',
  surfaceStrongBg: 'rgba(15, 23, 42, 0.26)',
  chipBg: 'rgba(15, 23, 42, 0.20)',
  chipActiveBg: 'rgba(56, 189, 248, 0.22)',
  sheenColors: ['rgba(255, 255, 255, 0.24)', 'rgba(255, 255, 255, 0.03)'],
  border: 'rgba(255, 255, 255, 0.30)',
  borderStrong: 'rgba(56, 189, 248, 0.65)',
  textPrimary: '#F8FAFC',
  textSecondary: '#E2E8F0',
  textMuted: '#CBD5E1',
  trackBg: 'rgba(255, 255, 255, 0.22)',
  drawerBg: 'rgba(15, 23, 42, 0.82)',
  scrimTop: ['rgba(2, 6, 23, 0.44)', 'rgba(2, 6, 23, 0.14)', 'rgba(2, 6, 23, 0)'],
  scrimBottom: ['rgba(2, 6, 23, 0)', 'rgba(2, 6, 23, 0.18)', 'rgba(2, 6, 23, 0.52)'],
  iconSky: '#38BDF8',
  iconEmerald: '#34D399',
  iconAmber: '#FBBF24',
  iconCoral: '#FB7185',
  iconCyan: '#22D3EE',
};

const LIGHT_GLASS: MpvGlassTokens = {
  isDark: false,
  surfaceBg: 'rgba(255, 255, 255, 0.34)',
  surfaceStrongBg: 'rgba(255, 255, 255, 0.46)',
  chipBg: 'rgba(255, 255, 255, 0.34)',
  chipActiveBg: 'rgba(14, 165, 233, 0.22)',
  sheenColors: ['rgba(255, 255, 255, 0.52)', 'rgba(224, 242, 254, 0.14)'],
  border: 'rgba(255, 255, 255, 0.72)',
  borderStrong: 'rgba(14, 165, 233, 0.65)',
  textPrimary: '#0F172A',
  textSecondary: '#1E293B',
  textMuted: '#475569',
  trackBg: 'rgba(15, 23, 42, 0.18)',
  drawerBg: 'rgba(248, 250, 252, 0.88)',
  scrimTop: ['rgba(15, 23, 42, 0.26)', 'rgba(15, 23, 42, 0.08)', 'rgba(15, 23, 42, 0)'],
  scrimBottom: ['rgba(15, 23, 42, 0)', 'rgba(15, 23, 42, 0.12)', 'rgba(15, 23, 42, 0.36)'],
  iconSky: '#0284C7',
  iconEmerald: '#059669',
  iconAmber: '#D97706',
  iconCoral: '#E11D48',
  iconCyan: '#0891B2',
};

export function getMpvGlassTokens(theme: MpvHudTheme = 'dark'): MpvGlassTokens {
  return theme === 'light' ? LIGHT_GLASS : DARK_GLASS;
}

export function formatMpvTime(totalSeconds: number, forceHours = false): string {
  const negative = totalSeconds < 0;
  const safe = Math.max(0, Math.floor(Math.abs(totalSeconds)));
  const hours = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  const pad = (n: number) => (n < 10 ? `0${n}` : `${n}`);
  const formatted =
    hours > 0 || forceHours
      ? `${hours}:${pad(mins)}:${pad(secs)}`
      : `${pad(mins)}:${pad(secs)}`;
  return negative ? `-${formatted}` : formatted;
}

export function getAspectLabel(mode: MpvAspectMode): string {
  switch (mode) {
    case 'fill':
      return 'Fill';
    case 'stretch':
      return 'Stretch';
    case '16:9':
      return '16:9';
    case '4:3':
      return '4:3';
    default:
      return 'Fit';
  }
}
