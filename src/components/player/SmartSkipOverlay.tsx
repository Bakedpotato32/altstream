import React, {useEffect, useMemo, useRef} from 'react';
import {StyleSheet, Text} from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import LinearGradient from 'react-native-linear-gradient';
import Ionicons from '@expo/vector-icons/Ionicons';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import type {MpvHudTheme} from '../../lib/storage';
import {
  getSkipActionLabel,
  type NormalizedSkipInterval,
} from '../../lib/player/skipTimes';
import {ALTSTREAM_SPRING} from '../ui/altstreamTheme';
import {BouncyPressable} from '../ui/BouncyPressable';
import {haptics} from '../ui/haptics';
import {getMpvGlassTokens, MPV_PALETTE} from './mpvTheme';

export interface AutoSkipToastState {
  label: string;
  returnToSec: number;
}

export interface SmartSkipOverlayProps {
  activeInterval: NormalizedSkipInterval | null;
  showSkipPill: boolean;
  undoToast: AutoSkipToastState | null;
  hudVisible: boolean;
  hudTheme: MpvHudTheme;
  onSkipPress: (interval: NormalizedSkipInterval) => void;
  onUndoPress: (returnToSec: number) => void;
}

export const SmartSkipOverlay = ({
  activeInterval,
  showSkipPill,
  undoToast,
  hudVisible,
  hudTheme,
  onSkipPress,
  onUndoPress,
}: SmartSkipOverlayProps) => {
  const insets = useSafeAreaInsets();
  const tokens = useMemo(() => getMpvGlassTokens(hudTheme), [hudTheme]);

  const pillVisible = Boolean(showSkipPill && activeInterval && !undoToast);
  const toastVisible = Boolean(undoToast);

  const lastIntervalRef = useRef<NormalizedSkipInterval | null>(null);
  if (activeInterval) {
    lastIntervalRef.current = activeInterval;
  }
  const lastToastRef = useRef<AutoSkipToastState | null>(null);
  if (undoToast) {
    lastToastRef.current = undoToast;
  }

  const displayInterval = activeInterval ?? lastIntervalRef.current;
  const displayToast = undoToast ?? lastToastRef.current;

  const pillProgress = useSharedValue(pillVisible ? 1 : 0);
  const toastProgress = useSharedValue(toastVisible ? 1 : 0);
  const offsetBottom = useSharedValue(
    (hudVisible ? 132 : 26) + Math.max(0, insets.bottom),
  );

  useEffect(() => {
    pillProgress.value = pillVisible
      ? withSpring(1, ALTSTREAM_SPRING.bouncy)
      : withTiming(0, {duration: 180});
  }, [pillProgress, pillVisible]);

  useEffect(() => {
    toastProgress.value = toastVisible
      ? withSpring(1, ALTSTREAM_SPRING.snappy)
      : withTiming(0, {duration: 180});
  }, [toastProgress, toastVisible]);

  useEffect(() => {
    offsetBottom.value = withSpring(
      (hudVisible ? 132 : 26) + Math.max(0, insets.bottom),
      ALTSTREAM_SPRING.snappy,
    );
  }, [hudVisible, insets.bottom, offsetBottom]);

  const containerStyle = useAnimatedStyle(() => ({
    bottom: offsetBottom.value,
  }));

  const pillStyle = useAnimatedStyle(() => ({
    opacity: pillProgress.value,
    transform: [
      {translateY: (1 - pillProgress.value) * 18},
      {scale: 0.9 + pillProgress.value * 0.1},
    ],
  }));

  const toastStyle = useAnimatedStyle(() => ({
    opacity: toastProgress.value,
    transform: [
      {translateY: (1 - toastProgress.value) * 14},
      {scale: 0.94 + toastProgress.value * 0.06},
    ],
  }));

  if (!displayInterval && !displayToast) {
    return null;
  }

  const rightOffset = Math.max(18, insets.right + 14);
  const pillLabel = displayInterval
    ? getSkipActionLabel(displayInterval.type)
    : 'Skip Intro';

  return (
    <Animated.View
      pointerEvents={pillVisible || toastVisible ? 'box-none' : 'none'}
      style={[
        {
          position: 'absolute',
          right: rightOffset,
          zIndex: 88,
          alignItems: 'flex-end',
          gap: 10,
        },
        containerStyle,
      ]}>
      {displayInterval && (
        <Animated.View
          pointerEvents={pillVisible ? 'auto' : 'none'}
          style={pillStyle}>
          <BouncyPressable
            accessibilityRole="button"
            accessibilityLabel={pillLabel}
            focusable={pillVisible}
            disabled={!pillVisible}
            importantForAccessibility={pillVisible ? 'yes' : 'no-hide-descendants'}
            onPress={() => {
              if (!activeInterval) return;
              haptics.bouncySuccess();
              onSkipPress(activeInterval);
            }}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 8,
              paddingHorizontal: 16,
              paddingVertical: 10,
              borderRadius: 999,
              overflow: 'hidden',
              backgroundColor: 'rgba(15, 23, 42, 0.42)',
              borderWidth: 1,
              borderColor: 'rgba(255, 255, 255, 0.38)',
              shadowColor: MPV_PALETTE.coral,
              shadowOffset: {width: 0, height: 6},
              shadowOpacity: 0.4,
              shadowRadius: 12,
              elevation: 10,
            }}>
            <LinearGradient
              colors={[
                'rgba(245, 158, 11, 0.88)',
                'rgba(244, 63, 94, 0.90)',
              ]}
              start={{x: 0, y: 0}}
              end={{x: 1, y: 0}}
              style={StyleSheet.absoluteFill}
            />
            <Ionicons name="play-forward" size={15} color="#FFFFFF" />
            <Text
              style={{
                color: '#FFFFFF',
                fontSize: 13,
                fontWeight: '800',
                letterSpacing: 0.2,
              }}>
              {pillLabel}
            </Text>
          </BouncyPressable>
        </Animated.View>
      )}

      {displayToast && (
        <Animated.View
          pointerEvents={toastVisible ? 'auto' : 'none'}
          style={toastStyle}>
          <BouncyPressable
            accessibilityRole="button"
            accessibilityLabel={`${displayToast.label}. Tap to undo`}
            focusable={toastVisible}
            disabled={!toastVisible}
            importantForAccessibility={toastVisible ? 'yes' : 'no-hide-descendants'}
            onPress={() => {
              if (!undoToast) return;
              haptics.softSelect();
              onUndoPress(undoToast.returnToSec);
            }}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 8,
              paddingLeft: 13,
              paddingRight: 14,
              paddingVertical: 9,
              borderRadius: 999,
              overflow: 'hidden',
              backgroundColor: tokens.surfaceStrongBg,
              borderWidth: 1,
              borderColor: 'rgba(251, 191, 36, 0.60)',
              shadowColor: '#000',
              shadowOffset: {width: 0, height: 6},
              shadowOpacity: 0.35,
              shadowRadius: 12,
              elevation: 10,
            }}>
            <LinearGradient
              colors={tokens.sheenColors}
              style={StyleSheet.absoluteFill}
            />
            <Ionicons
              name="checkmark-circle"
              size={15}
              color={MPV_PALETTE.emerald}
            />
            <Text
              style={{
                color: tokens.textPrimary,
                fontSize: 12,
                fontWeight: '800',
              }}>
              {displayToast.label}
            </Text>
            <Text
              style={{
                color: tokens.textMuted,
                fontSize: 12,
                fontWeight: '700',
              }}>
              •
            </Text>
            <Text
              style={{
                color: MPV_PALETTE.amber,
                fontSize: 12,
                fontWeight: '900',
              }}>
              Undo
            </Text>
          </BouncyPressable>
        </Animated.View>
      )}
    </Animated.View>
  );
};
