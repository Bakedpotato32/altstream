import React from 'react';
import {
  Platform,
  StyleSheet,
  View,
  type StyleProp,
  type ViewProps,
  type ViewStyle,
} from 'react-native';
import {BlurView} from '@react-native-community/blur';
import LinearGradient from 'react-native-linear-gradient';
import {
  ALTSTREAM_BORDERS,
  ALTSTREAM_GLASS,
  ALTSTREAM_GRADIENTS,
  ALTSTREAM_RADII,
  ALTSTREAM_SHADOWS,
  type AltStreamGradientKey,
  type AltStreamShadowTone,
} from './altstreamTheme';

export type GlassTone = 'neutral' | 'elevated' | 'sky' | 'mint' | 'peach';

export interface GlassSurfaceProps extends ViewProps {
  tone?: GlassTone;
  shadowTone?: AltStreamShadowTone | 'none';
  radius?: number;
  /**
   * Live native blur via `@react-native-community/blur`.
   * Defaults to true on iOS and false on Android so scrolling lists stay smooth;
   * pass `enableBlur` explicitly for static Android surfaces or floating bars.
   */
  enableBlur?: boolean;
  blurAmount?: number;
  gradientPreset?: AltStreamGradientKey | 'none';
  borderColor?: string;
  contentStyle?: StyleProp<ViewStyle>;
}

const TONE_BACKGROUND: Record<GlassTone, string> = {
  neutral: ALTSTREAM_GLASS.surface,
  elevated: ALTSTREAM_GLASS.surfaceElevated,
  sky: ALTSTREAM_GLASS.surfaceSky,
  mint: ALTSTREAM_GLASS.surfaceMint,
  peach: ALTSTREAM_GLASS.surfacePeach,
};

const TONE_BORDER: Record<GlassTone, string> = {
  neutral: ALTSTREAM_BORDERS.hairlineWhite,
  elevated: ALTSTREAM_BORDERS.innerWhite,
  sky: ALTSTREAM_BORDERS.sky,
  mint: ALTSTREAM_BORDERS.emerald,
  peach: ALTSTREAM_BORDERS.amber,
};

export const GlassSurface = ({
  children,
  tone = 'neutral',
  shadowTone = 'soft',
  radius = ALTSTREAM_RADII.lg,
  enableBlur = Platform.OS === 'ios',
  blurAmount = 16,
  gradientPreset = 'glassSheen',
  borderColor,
  style,
  contentStyle,
  ...props
}: GlassSurfaceProps) => {
  const outerShadow =
    shadowTone === 'none' ? undefined : ALTSTREAM_SHADOWS[shadowTone];
  const resolvedBorderColor = borderColor ?? TONE_BORDER[tone];
  const gradient =
    gradientPreset === 'none' ? null : ALTSTREAM_GRADIENTS[gradientPreset];

  return (
    <View
      {...props}
      style={[
        styles.outer,
        outerShadow,
        {
          borderRadius: radius,
        },
        style,
      ]}>
      <View
        style={[
          styles.innerClip,
          {
            backgroundColor: TONE_BACKGROUND[tone],
            borderColor: resolvedBorderColor,
            borderRadius: radius,
          },
        ]}>
        {enableBlur ? (
          <View pointerEvents="none" style={StyleSheet.absoluteFill}>
            <BlurView
              style={StyleSheet.absoluteFill}
              blurType="light"
              blurAmount={blurAmount}
              reducedTransparencyFallbackColor={TONE_BACKGROUND[tone]}
            />
          </View>
        ) : null}
        {gradient ? (
          <View pointerEvents="none" style={StyleSheet.absoluteFill}>
            <LinearGradient
              colors={[...gradient.colors]}
              start={{x: gradient.start.x, y: gradient.start.y}}
              end={{x: gradient.end.x, y: gradient.end.y}}
              style={[StyleSheet.absoluteFill, styles.sheenOpacity]}
            />
          </View>
        ) : null}
        <View
          pointerEvents="none"
          style={[
            styles.innerHairline,
            {
              borderRadius: Math.max(radius - 1, 0),
            },
          ]}
        />
        <View style={contentStyle}>{children}</View>
      </View>
    </View>
  );
};

export interface GlassCardProps extends GlassSurfaceProps {
  padding?: number;
}

export const GlassCard = ({
  padding = 16,
  shadowTone = 'sky',
  radius = ALTSTREAM_RADII.lg,
  contentStyle,
  ...props
}: GlassCardProps) => (
  <GlassSurface
    {...props}
    shadowTone={shadowTone}
    radius={radius}
    contentStyle={[{padding}, contentStyle]}
  />
);

const styles = StyleSheet.create({
  outer: {
    backgroundColor: 'transparent',
  },
  innerClip: {
    borderWidth: 1,
    overflow: 'hidden',
    position: 'relative',
  },
  sheenOpacity: {
    opacity: 0.45,
  },
  innerHairline: {
    ...StyleSheet.absoluteFillObject,
    borderColor: ALTSTREAM_BORDERS.innerWhite,
    borderWidth: StyleSheet.hairlineWidth,
    margin: 1,
    opacity: 0.7,
  },
});

export default GlassSurface;
