import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import React from 'react';
import {
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type TextStyle,
  type ViewProps,
  type ViewStyle,
} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import {
  PRISM_ACCENTS,
  PRISM_GLASS_LAYERS,
  PRISM_RADII,
  PRISM_TEXT,
  type PrismAccent,
} from '../../theme/prismTheme';
import {FluidPressable} from './FluidPressable';

export type PrismElevation = 'none' | 'soft' | 'medium' | 'floating' | PrismAccent;

export interface PrismGlassCardProps extends ViewProps {
  accent?: PrismAccent;
  elevated?: boolean;
  elevation?: PrismElevation;
  radius?: number;
  padding?: number;
  showSpecularEdge?: boolean;
  borderColor?: string;
  contentStyle?: StyleProp<ViewStyle>;
}

/**
 * Crash-free multi-layered translucent frosted glass card ("AltStream Prism").
 * Built with 0.68-0.84 translucent white/tinted layers, diagonal specular sheen,
 * 1px top-edge highlight, crisp tinted inner border, and soft colored shadow.
 */
export const PrismGlassCard: React.FC<PrismGlassCardProps> = ({
  accent = 'sky',
  elevated = false,
  elevation,
  radius = PRISM_RADII.lg,
  padding = 16,
  showSpecularEdge = true,
  borderColor,
  style,
  contentStyle,
  children,
  ...props
}) => {
  const token = PRISM_ACCENTS[accent];
  const isElevated =
    elevated || elevation === 'floating' || elevation === 'medium';
  const surfaceBg = isElevated
    ? PRISM_GLASS_LAYERS.translucentElevated
    : accent === 'neutral'
      ? PRISM_GLASS_LAYERS.translucentLight
      : token.glassSurface;
  const resolvedShadow =
    elevation === 'none'
      ? undefined
      : elevation === 'soft'
        ? PRISM_ACCENTS.neutral.shadow
        : elevation && elevation in PRISM_ACCENTS
          ? PRISM_ACCENTS[elevation as PrismAccent].shadow
          : token.shadow;

  return (
    <View
      {...props}
      style={[
        styles.cardShadowWrap,
        resolvedShadow,
        {borderRadius: radius},
        style,
      ]}>
      <View
        style={[
          styles.cardClip,
          {
            backgroundColor: surfaceBg,
            borderColor: borderColor ?? token.border,
            borderRadius: radius,
          },
        ]}>
        {/* Diagonal specular highlight layer */}
        <LinearGradient
          pointerEvents="none"
          colors={[...token.sheen]}
          start={{x: 0, y: 0}}
          end={{x: 1, y: 1}}
          style={[StyleSheet.absoluteFill, styles.sheenLayer]}
        />

        {/* Crisp 1px inner bright border */}
        <View
          pointerEvents="none"
          style={[
            styles.innerBorder,
            {borderRadius: Math.max(radius - 1, 0)},
          ]}
        />

        {/* Top-edge specular catchlight */}
        {showSpecularEdge ? (
          <View pointerEvents="none" style={styles.specularTopEdge} />
        ) : null}

        <View style={[{padding}, contentStyle]}>{children}</View>
      </View>
    </View>
  );
};

export interface PrismPillProps {
  label?: string;
  icon?: React.ReactNode | string;
  rightIcon?: React.ReactNode | string;
  accent?: PrismAccent;
  active?: boolean;
  filled?: boolean;
  onPress?: () => void;
  disabled?: boolean;
  pressSheen?: boolean;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
  containerStyle?: StyleProp<ViewStyle>;
  textStyle?: StyleProp<TextStyle>;
  children?: React.ReactNode;
}

/**
 * Translucent glass pill badge/button with configurable accent tint,
 * specular top highlight, and optional spring press interaction.
 */
export const PrismPill: React.FC<PrismPillProps> = ({
  label,
  icon,
  rightIcon,
  accent = 'sky',
  active = false,
  filled = false,
  onPress,
  disabled = false,
  pressSheen = true,
  accessibilityLabel,
  style,
  containerStyle,
  textStyle,
  children,
}) => {
  const token = PRISM_ACCENTS[accent];
  const bg = filled
    ? token.main
    : active
      ? token.soft
      : PRISM_GLASS_LAYERS.translucentElevated;
  const border = filled
    ? token.main
    : active
      ? token.main
      : token.border;
  const labelColor = filled
    ? PRISM_TEXT.inverse
    : active || accent !== 'neutral'
      ? token.deep
      : PRISM_TEXT.primary;

  const pillBody = (
    <View
      style={[
        styles.pillBase,
        filled || active ? token.shadow : undefined,
        {
          backgroundColor: bg,
          borderColor: border,
        },
        style,
      ]}>
      {filled ? (
        <LinearGradient
          pointerEvents="none"
          colors={[...token.gradient]}
          start={{x: 0, y: 0}}
          end={{x: 1, y: 0}}
          style={StyleSheet.absoluteFill}
        />
      ) : (
        <LinearGradient
          pointerEvents="none"
          colors={[...token.sheen]}
          start={{x: 0, y: 0}}
          end={{x: 1, y: 1}}
          style={[StyleSheet.absoluteFill, styles.pillSheen]}
        />
      )}
      <View pointerEvents="none" style={styles.pillTopHighlight} />
      {typeof icon === 'string' ? (
        <MaterialCommunityIcons
          name={icon as any}
          size={14}
          color={labelColor}
        />
      ) : (
        icon
      )}
      {label !== undefined ? (
        <Text
          numberOfLines={1}
          style={[styles.pillLabel, {color: labelColor}, textStyle]}>
          {label}
        </Text>
      ) : null}
      {children}
      {typeof rightIcon === 'string' ? (
        <MaterialCommunityIcons
          name={rightIcon as any}
          size={14}
          color={labelColor}
        />
      ) : (
        rightIcon
      )}
    </View>
  );

  if (onPress) {
    return (
      <FluidPressable
        onPress={onPress}
        disabled={disabled}
        pressSheen={pressSheen}
        sheenBorderRadius={PRISM_RADII.pill}
        hapticPreset="softSelect"
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel ?? label}
        containerStyle={containerStyle}>
        {pillBody}
      </FluidPressable>
    );
  }

  return <View style={containerStyle}>{pillBody}</View>;
};

const styles = StyleSheet.create({
  cardShadowWrap: {
    backgroundColor: 'transparent',
  },
  cardClip: {
    borderWidth: 1,
    overflow: 'hidden',
    position: 'relative',
  },
  sheenLayer: {
    opacity: 0.52,
  },
  innerBorder: {
    ...StyleSheet.absoluteFill,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: PRISM_GLASS_LAYERS.innerBorderWhite,
    margin: 1,
    opacity: 0.78,
  },
  specularTopEdge: {
    position: 'absolute',
    top: 0,
    left: 16,
    right: 16,
    height: 1.5,
    backgroundColor: PRISM_GLASS_LAYERS.specularTopEdge,
    opacity: 0.9,
  },
  pillBase: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: PRISM_RADII.pill,
    borderWidth: 1,
    overflow: 'hidden',
    position: 'relative',
  },
  pillSheen: {
    opacity: 0.55,
  },
  pillTopHighlight: {
    position: 'absolute',
    top: 0,
    left: 12,
    right: 12,
    height: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.85)',
  },
  pillLabel: {
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0.15,
  },
});

export default PrismGlassCard;
