import type {ViewStyle} from 'react-native';

export type GradientPreset = {
  readonly colors: readonly [string, string, ...string[]];
  readonly start: {readonly x: number; readonly y: number};
  readonly end: {readonly x: number; readonly y: number};
};

export type ShadowToken = Pick<
  ViewStyle,
  'shadowColor' | 'shadowOffset' | 'shadowOpacity' | 'shadowRadius' | 'elevation'
>;

export const ALTSTREAM_COLORS = {
  canvas: {
    alabaster: '#F8FAFC',
    skyMist: '#F0F9FF',
    mintMist: '#ECFDF5',
    peachMist: '#FFF7ED',
    coralMist: '#FFF1F2',
    surface: '#FFFFFF',
    surfaceSubtle: '#F1F5F9',
    surfaceSky: '#E0F2FE',
  },
  accents: {
    sky: '#0EA5E9',
    skySoft: '#E0F2FE',
    skyDeep: '#0284C7',
    emerald: '#10B981',
    emeraldSoft: '#D1FAE5',
    emeraldDeep: '#059669',
    amber: '#F59E0B',
    amberSoft: '#FEF3C7',
    amberDeep: '#D97706',
    coral: '#F43F5E',
    coralSoft: '#FFE4E6',
    coralDeep: '#E11D48',
    cyan: '#06B6D4',
    cyanSoft: '#CFFAFE',
    cyanDeep: '#0891B2',
  },
  text: {
    primary: '#0F172A',
    secondary: '#475569',
    muted: '#64748B',
    inverse: '#FFFFFF',
  },
  status: {
    success: '#10B981',
    warning: '#F59E0B',
    danger: '#F43F5E',
    info: '#0EA5E9',
  },
} as const;

export const ALTSTREAM_GRADIENTS = {
  ocean: {
    colors: ['#0EA5E9', '#10B981'],
    start: {x: 0, y: 0},
    end: {x: 1, y: 1},
  },
  emeraldSky: {
    colors: ['#10B981', '#0EA5E9'],
    start: {x: 0, y: 0},
    end: {x: 1, y: 0},
  },
  sunset: {
    colors: ['#F43F5E', '#F59E0B'],
    start: {x: 0, y: 0},
    end: {x: 1, y: 1},
  },
  skyAmber: {
    colors: ['#0EA5E9', '#F59E0B'],
    start: {x: 0, y: 0},
    end: {x: 1, y: 1},
  },
  skyCyan: {
    colors: ['#0EA5E9', '#06B6D4'],
    start: {x: 0, y: 0},
    end: {x: 1, y: 1},
  },
  ambientCanvas: {
    colors: ['#E0F2FE', '#F8FAFC', '#D1FAE5', '#FEF3C7'],
    start: {x: 0, y: 0},
    end: {x: 1, y: 1},
  },
  ambientWarm: {
    colors: ['#F0F9FF', '#F8FAFC', '#FEF3C7'],
    start: {x: 0, y: 0},
    end: {x: 1, y: 1},
  },
  glassSheen: {
    colors: ['rgba(255, 255, 255, 0.88)', 'rgba(240, 249, 255, 0.72)'],
    start: {x: 0, y: 0},
    end: {x: 1, y: 1},
  },
} as const satisfies Record<string, GradientPreset>;

export const ALTSTREAM_GLASS = {
  surface: 'rgba(255, 255, 255, 0.72)',
  surfaceElevated: 'rgba(255, 255, 255, 0.84)',
  surfaceSubtle: 'rgba(248, 250, 252, 0.68)',
  surfaceSky: 'rgba(240, 249, 255, 0.78)',
  surfaceMint: 'rgba(236, 253, 245, 0.78)',
  surfacePeach: 'rgba(255, 247, 237, 0.78)',
  surfaceCoral: 'rgba(255, 241, 242, 0.78)',
  surfaceCyan: 'rgba(236, 254, 255, 0.78)',
  scrim: 'rgba(15, 23, 42, 0.24)',
} as const;

export const ALTSTREAM_BORDERS = {
  hairlineWhite: 'rgba(255, 255, 255, 0.88)',
  innerWhite: 'rgba(255, 255, 255, 0.96)',
  subtleSlate: 'rgba(15, 23, 42, 0.08)',
  sky: 'rgba(14, 165, 233, 0.24)',
  emerald: 'rgba(16, 185, 129, 0.24)',
  amber: 'rgba(245, 158, 11, 0.24)',
  coral: 'rgba(244, 63, 94, 0.24)',
  cyan: 'rgba(6, 182, 212, 0.24)',
} as const;

export const ALTSTREAM_SHADOWS = {
  soft: {
    shadowColor: '#0F172A',
    shadowOffset: {width: 0, height: 6},
    shadowOpacity: 0.07,
    shadowRadius: 16,
    elevation: 4,
  },
  sky: {
    shadowColor: '#0EA5E9',
    shadowOffset: {width: 0, height: 8},
    shadowOpacity: 0.16,
    shadowRadius: 18,
    elevation: 6,
  },
  emerald: {
    shadowColor: '#10B981',
    shadowOffset: {width: 0, height: 8},
    shadowOpacity: 0.16,
    shadowRadius: 18,
    elevation: 6,
  },
  amber: {
    shadowColor: '#F59E0B',
    shadowOffset: {width: 0, height: 8},
    shadowOpacity: 0.16,
    shadowRadius: 18,
    elevation: 6,
  },
  coral: {
    shadowColor: '#F43F5E',
    shadowOffset: {width: 0, height: 8},
    shadowOpacity: 0.16,
    shadowRadius: 18,
    elevation: 6,
  },
  cyan: {
    shadowColor: '#06B6D4',
    shadowOffset: {width: 0, height: 8},
    shadowOpacity: 0.16,
    shadowRadius: 18,
    elevation: 6,
  },
} as const satisfies Record<string, ShadowToken>;

export const ALTSTREAM_RADII = {
  sm: 12,
  md: 18,
  lg: 24,
  xl: 28,
  pill: 999,
} as const;

export const ALTSTREAM_SPRING = {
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
} as const;

export const altstreamTheme = {
  mode: 'light' as const,
  colors: ALTSTREAM_COLORS,
  gradients: ALTSTREAM_GRADIENTS,
  glass: ALTSTREAM_GLASS,
  borders: ALTSTREAM_BORDERS,
  shadows: ALTSTREAM_SHADOWS,
  radii: ALTSTREAM_RADII,
  spring: ALTSTREAM_SPRING,
} as const;

export type AltStreamTheme = typeof altstreamTheme;
export type AltStreamGradientKey = keyof typeof ALTSTREAM_GRADIENTS;
export type AltStreamShadowTone = keyof typeof ALTSTREAM_SHADOWS;
