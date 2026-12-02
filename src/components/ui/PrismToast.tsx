import React, {useEffect} from 'react';
import {StyleSheet, Text, View} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import {
  PRISM_ACCENTS,
  PRISM_GLASS_LAYERS,
  PRISM_RADII,
  PRISM_SPRINGS,
  PRISM_TEXT,
  type PrismAccent,
  type PrismToastVariant,
} from '../../theme/prismTheme';
import usePrismToastStore from '../../lib/zustand/prismToastStore';
import {FluidPressable} from './FluidPressable';

export interface PrismToastProps {
  visible: boolean;
  message: string;
  title?: string;
  variant?: PrismToastVariant | 'amber';
  icon?: string;
  actionLabel?: string;
  onAction?: () => void;
  onDismiss?: () => void;
  position?: 'top' | 'bottom';
}

const VARIANT_ICON: Record<
  PrismToastVariant,
  React.ComponentProps<typeof MaterialCommunityIcons>['name']
> = {
  sky: 'information',
  emerald: 'check-circle',
  orange: 'alert',
  coral: 'alert-circle',
};

const normalizeToastIcon = (
  icon: string | undefined,
  variant: PrismToastVariant,
): React.ComponentProps<typeof MaterialCommunityIcons>['name'] => {
  if (!icon) return VARIANT_ICON[variant];
  if (icon === 'checkmark-circle') return 'check-circle';
  if (icon === 'information-circle') return 'information';
  return icon as React.ComponentProps<typeof MaterialCommunityIcons>['name'];
};

/**
 * Floating colorful frosted-glass notification pill ("AltStream Prism").
 */
export const PrismToast: React.FC<PrismToastProps> = ({
  visible,
  message,
  title,
  variant = 'sky',
  icon,
  actionLabel,
  onAction,
  onDismiss,
  position = 'top',
}) => {
  const insets = useSafeAreaInsets();
  const reducedMotion = useReducedMotion();
  const progress = useSharedValue(visible ? 1 : 0);

  useEffect(() => {
    if (visible) {
      progress.value = reducedMotion
        ? 1
        : withSpring(1, PRISM_SPRINGS.bouncy);
    } else {
      progress.value = withTiming(0, {duration: 160});
    }
  }, [progress, reducedMotion, visible]);

  const animatedStyle = useAnimatedStyle(() => {
    const dir = position === 'top' ? -1 : 1;
    return {
      opacity: progress.value,
      transform: [
        {translateY: (1 - progress.value) * 24 * dir},
        {scale: 0.94 + progress.value * 0.06},
      ],
    };
  });

  if (!visible || !message) {
    return null;
  }

  const normalizedVariant: PrismToastVariant =
    variant === 'amber'
      ? 'orange'
      : (variant as PrismToastVariant) in PRISM_ACCENTS
        ? (variant as PrismToastVariant)
        : 'sky';
  const token = PRISM_ACCENTS[normalizedVariant as PrismAccent];
  const resolvedIcon = normalizeToastIcon(icon, normalizedVariant);
  const edgeStyle =
    position === 'top'
      ? {top: Math.max(14, insets.top + 8)}
      : {bottom: Math.max(20, insets.bottom + 14)};
  const showSeparateTitle = Boolean(title && title !== message);

  return (
    <Animated.View
      pointerEvents="box-none"
      accessibilityLiveRegion="polite"
      style={[styles.hostWrap, edgeStyle, animatedStyle]}>
      <FluidPressable
        onPress={onDismiss}
        pressScale={0.97}
        sheenBorderRadius={PRISM_RADII.pill}
        accessibilityRole="alert"
        accessibilityLabel={title ? `${title}. ${message}` : message}
        style={[
          styles.pillShadow,
          token.shadow,
        ]}>
        <View
          style={[
            styles.pillSurface,
            {
              borderColor: token.border,
            },
          ]}>
          <LinearGradient
            pointerEvents="none"
            colors={[...token.sheen]}
            start={{x: 0, y: 0}}
            end={{x: 1, y: 1}}
            style={[StyleSheet.absoluteFill, styles.sheen]}
          />
          <View pointerEvents="none" style={styles.innerBorder} />

          <View style={[styles.iconBadge, {backgroundColor: token.soft}]}>
            <MaterialCommunityIcons
              name={resolvedIcon}
              size={18}
              color={token.deep}
            />
          </View>

          <View style={styles.textCol}>
            {showSeparateTitle ? (
              <Text numberOfLines={1} style={styles.titleText}>
                {title}
              </Text>
            ) : null}
            <Text numberOfLines={2} style={styles.messageText}>
              {message}
            </Text>
          </View>

          {actionLabel && onAction ? (
            <FluidPressable
              onPress={() => {
                onAction();
                onDismiss?.();
              }}
              hapticPreset="softSelect"
              sheenBorderRadius={999}
              style={[
                styles.actionPill,
                {backgroundColor: token.soft, borderColor: token.border},
              ]}>
              <Text style={[styles.actionLabel, {color: token.deep}]}>
                {actionLabel}
              </Text>
            </FluidPressable>
          ) : null}
        </View>
      </FluidPressable>
    </Animated.View>
  );
};

/**
 * Global floating PrismToast host mounted once at app root.
 */
export const PrismToastHost: React.FC = () => {
  const toast = usePrismToastStore(state => state.toast);
  const dismissToast = usePrismToastStore(state => state.dismissToast);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => {
      dismissToast(toast.id);
    }, toast.durationMs);
    return () => clearTimeout(timer);
  }, [dismissToast, toast]);

  if (!toast) {
    return null;
  }

  return (
    <PrismToast
      visible
      title={toast.title}
      message={toast.message}
      variant={toast.variant}
      icon={toast.icon as any}
      actionLabel={toast.actionLabel}
      onAction={toast.onAction}
      onDismiss={() => dismissToast(toast.id)}
    />
  );
};

const styles = StyleSheet.create({
  hostWrap: {
    position: 'absolute',
    left: 16,
    right: 16,
    alignItems: 'center',
    zIndex: 1200,
  },
  pillShadow: {
    maxWidth: 420,
    backgroundColor: 'transparent',
  },
  pillSurface: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 11,
    paddingHorizontal: 14,
    borderRadius: PRISM_RADII.pill,
    backgroundColor: 'rgba(255, 255, 255, 0.94)',
    borderWidth: 1.5,
    overflow: 'hidden',
    position: 'relative',
  },
  sheen: {
    opacity: 0.48,
  },
  innerBorder: {
    ...StyleSheet.absoluteFillObject,
    borderRadius: PRISM_RADII.pill,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: PRISM_GLASS_LAYERS.innerBorderWhite,
    margin: 1,
  },
  iconBadge: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  textCol: {
    flexShrink: 1,
    gap: 2,
  },
  titleText: {
    color: '#0F172A',
    fontSize: 13,
    fontWeight: '800',
  },
  messageText: {
    color: '#0F172A',
    fontSize: 13,
    fontWeight: '700',
  },
  actionPill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: PRISM_RADII.pill,
    borderWidth: 1,
  },
  actionLabel: {
    fontSize: 11,
    fontWeight: '800',
  },
});

export default PrismToast;
