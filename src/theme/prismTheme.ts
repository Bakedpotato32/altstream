import type {ViewStyle} from 'react-native';

export type PrismAccent =
  | 'sky'
  | 'emerald'
  | 'orange'
  | 'coral'
  | 'cyan'
  | 'neutral';

export type PrismToastVariant = 'sky' | 'emerald' | 'orange' | 'coral';

export type PrismGradientPreset = {
  readonly colors: readonly [string, string, ...string[]];
  readonly start: {readonly x: number; readonly y: number};
  readonly end: {readonly x: number; readonly y: number};
};

export type PrismShadowToken = Pick<
  ViewStyle,
  'shadowColor' | 'shadowOffset' | 'shadowOpacity' | 'shadowRadius' | 'elevation'
>;

export interface PrismAccentToken {
  readonly main: string;
  readonly deep: string;
  readonly soft: string;
  readonly glassSurface: string;
  readonly glassStrong: string;
  readonly border: string;
  readonly sheen: readonly [string, string];
  readonly gradient: readonly [string, string];
  readonly shadow: PrismShadowToken;
}

export const PRISM_CANVAS = {
  base: '#F8FAFC',
  skyWash: '#E0F2FE',
  emeraldWash: '#D1FAE5',
  peachWash: '#FEF3C7',
  coralWash: '#FFE4E6',
  cyanWash: '#CFFAFE',
  surface: '#FFFFFF',
  surfaceSubtle: '#F1F5F9',
} as const;

export const PRISM_TEXT = {
  primary: '#0F172A',
  secondary: '#475569',
  muted: '#64748B',
  inverse: '#FFFFFF',
} as const;

export const PRISM_GLASS_LAYERS = {
  translucentLight: 'rgba(255, 255, 255, 0.68)',
  translucentBase: 'rgba(255, 255, 255, 0.76)',
  translucentElevated: 'rgba(255, 255, 255, 0.84)',
  specularTopEdge: 'rgba(255, 255, 255, 0.96)',
  specularSheen: ['rgba(255, 255, 255, 0.86)', 'rgba(255, 255, 255, 0.18)'] as const,
  innerBorderWhite: 'rgba(255, 255, 255, 0.92)',
  subtleSlateBorder: 'rgba(15, 23, 42, 0.08)',
  backdropScrim: 'rgba(15, 23, 42, 0.28)',
} as const;

export const PRISM_RADII = {
  sm: 12,
  md: 18,
  lg: 24,
  xl: 28,
  pill: 999,
} as const;

export const PRISM_SPRINGS = {
  bouncy: {
    damping: 12,
    stiffness: 260,
    mass: 0.8,
  },
  snappy: {
    damping: 16,
    stiffness: 320,
    mass: 0.8,
  },
  sheet: {
    damping: 20,
    stiffness: 240,
    mass: 0.9,
  },
} as const;

export const PRISM_ACCENTS: Record<PrismAccent, PrismAccentToken> = {
  sky: {
    main: '#0EA5E9',
    deep: '#0284C7',
    soft: '#E0F2FE',
    glassSurface: 'rgba(240, 249, 255, 0.76)',
    glassStrong: 'rgba(224, 242, 254, 0.84)',
    border: 'rgba(14, 165, 233, 0.28)',
    sheen: ['rgba(255, 255, 255, 0.86)', 'rgba(224, 242, 254, 0.34)'],
    gradient: ['#0EA5E9', '#06B6D4'],
    shadow: {
      shadowColor: '#0EA5E9',
      shadowOffset: {width: 0, height: 8},
      shadowOpacity: 0.16,
      shadowRadius: 18,
      elevation: 6,
    },
  },
  emerald: {
    main: '#10B981',
    deep: '#059669',
    soft: '#D1FAE5',
    glassSurface: 'rgba(236, 253, 245, 0.76)',
    glassStrong: 'rgba(209, 250, 229, 0.84)',
    border: 'rgba(16, 185, 129, 0.28)',
    sheen: ['rgba(255, 255, 255, 0.86)', 'rgba(209, 250, 229, 0.34)'],
    gradient: ['#10B981', '#0EA5E9'],
    shadow: {
      shadowColor: '#10B981',
      shadowOffset: {width: 0, height: 8},
      shadowOpacity: 0.16,
      shadowRadius: 18,
      elevation: 6,
    },
  },
  orange: {
    main: '#F59E0B',
    deep: '#D97706',
    soft: '#FEF3C7',
    glassSurface: 'rgba(255, 247, 237, 0.78)',
    glassStrong: 'rgba(254, 243, 199, 0.84)',
    border: 'rgba(245, 158, 11, 0.28)',
    sheen: ['rgba(255, 255, 255, 0.88)', 'rgba(254, 243, 199, 0.36)'],
    gradient: ['#F59E0B', '#F43F5E'],
    shadow: {
      shadowColor: '#F59E0B',
      shadowOffset: {width: 0, height: 8},
      shadowOpacity: 0.16,
      shadowRadius: 18,
      elevation: 6,
    },
  },
  coral: {
    main: '#F43F5E',
    deep: '#E11D48',
    soft: '#FFE4E6',
    glassSurface: 'rgba(255, 241, 242, 0.78)',
    glassStrong: 'rgba(255, 228, 230, 0.84)',
    border: 'rgba(244, 63, 94, 0.28)',
    sheen: ['rgba(255, 255, 255, 0.86)', 'rgba(255, 228, 230, 0.34)'],
    gradient: ['#F43F5E', '#F59E0B'],
    shadow: {
      shadowColor: '#F43F5E',
      shadowOffset: {width: 0, height: 8},
      shadowOpacity: 0.16,
      shadowRadius: 18,
      elevation: 6,
    },
  },
  cyan: {
    main: '#06B6D4',
    deep: '#0891B2',
    soft: '#CFFAFE',
    glassSurface: 'rgba(236, 254, 255, 0.76)',
    glassStrong: 'rgba(207, 250, 254, 0.84)',
    border: 'rgba(6, 182, 212, 0.28)',
    sheen: ['rgba(255, 255, 255, 0.86)', 'rgba(207, 250, 254, 0.34)'],
    gradient: ['#06B6D4', '#0EA5E9'],
    shadow: {
      shadowColor: '#06B6D4',
      shadowOffset: {width: 0, height: 8},
      shadowOpacity: 0.16,
      shadowRadius: 18,
      elevation: 6,
    },
  },
  neutral: {
    main: '#0F172A',
    deep: '#0F172A',
    soft: '#F1F5F9',
    glassSurface: 'rgba(255, 255, 255, 0.76)',
    glassStrong: 'rgba(255, 255, 255, 0.84)',
    border: 'rgba(255, 255, 255, 0.90)',
    sheen: ['rgba(255, 255, 255, 0.88)', 'rgba(240, 249, 255, 0.42)'],
    gradient: ['#0EA5E9', '#10B981'],
    shadow: {
      shadowColor: '#0F172A',
      shadowOffset: {width: 0, height: 6},
      shadowOpacity: 0.08,
      shadowRadius: 16,
      elevation: 5,
    },
  },
};

export const prismTheme = {
  mode: 'light' as const,
  canvas: PRISM_CANVAS,
  text: PRISM_TEXT,
  glass: PRISM_GLASS_LAYERS,
  accents: PRISM_ACCENTS,
  radii: PRISM_RADII,
  springs: PRISM_SPRINGS,
} as const;

export type PrismTheme = typeof prismTheme;
