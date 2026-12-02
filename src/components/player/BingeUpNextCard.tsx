import React, {useEffect, useMemo, useRef, useState} from 'react';
import {BackHandler, StyleSheet, Text, View} from 'react-native';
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
import {ALTSTREAM_SPRING} from '../ui/altstreamTheme';
import {BouncyPressable} from '../ui/BouncyPressable';
import {haptics} from '../ui/haptics';
import {getMpvGlassTokens, MPV_PALETTE} from './mpvTheme';

export interface BingeUpNextCardProps {
  visible: boolean;
  seconds: number;
  nextEpisodeTag: string;
  hudVisible: boolean;
  hudTheme: MpvHudTheme;
  onPlayNow: () => void;
  onCancel: () => void;
}

/**
 * Compact translucent glass "Up Next: E{next} • 5s" countdown card that
 * spring-slides into the bottom-right corner during the final 15 seconds or
 * detected outro/ending of an episode.
 */
export const BingeUpNextCard = ({
  visible,
  seconds,
  nextEpisodeTag,
  hudVisible,
  hudTheme,
  onPlayNow,
  onCancel,
}: BingeUpNextCardProps) => {
  const insets = useSafeAreaInsets();
  const tokens = useMemo(() => getMpvGlassTokens(hudTheme), [hudTheme]);
  const [remaining, setRemaining] = useState(seconds);
  const firedRef = useRef(false);
  const onPlayNowRef = useRef(onPlayNow);
  onPlayNowRef.current = onPlayNow;
  const onCancelRef = useRef(onCancel);
  onCancelRef.current = onCancel;

  const progress = useSharedValue(visible ? 1 : 0);
  const offsetBottom = useSharedValue(
    (hudVisible ? 132 : 24) + Math.max(0, insets.bottom),
  );

  useEffect(() => {
    progress.value = visible
      ? withSpring(1, ALTSTREAM_SPRING.bouncy)
      : withTiming(0, {duration: 180});
  }, [progress, visible]);

  useEffect(() => {
    offsetBottom.value = withSpring(
      (hudVisible ? 132 : 24) + Math.max(0, insets.bottom),
      ALTSTREAM_SPRING.snappy,
    );
  }, [hudVisible, insets.bottom, offsetBottom]);

  useEffect(() => {
    if (!visible) {
      firedRef.current = false;
      setRemaining(seconds);
      return;
    }
    firedRef.current = false;
    setRemaining(seconds);
    const interval = setInterval(() => {
      setRemaining(prev => Math.max(0, prev - 1));
    }, 1000);
    return () => clearInterval(interval);
  }, [seconds, visible]);

  useEffect(() => {
    if (visible && remaining === 0 && !firedRef.current) {
      firedRef.current = true;
      onPlayNowRef.current();
    }
  }, [remaining, visible]);

  useEffect(() => {
    if (!visible) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      onCancelRef.current();
      return true;
    });
    return () => sub.remove();
  }, [visible]);

  const animatedStyle = useAnimatedStyle(() => ({
    bottom: offsetBottom.value,
    opacity: progress.value,
    transform: [
      {translateY: (1 - progress.value) * 26},
      {translateX: (1 - progress.value) * 18},
      {scale: 0.92 + progress.value * 0.08},
    ],
  }));

  if (!visible) {
    return null;
  }

  const rightOffset = Math.max(18, insets.right + 14);
  const labelText = `Up Next: ${nextEpisodeTag} • ${remaining}s`;

  return (
    <Animated.View
      accessibilityLiveRegion="polite"
      pointerEvents="box-none"
      style={[
        {
          position: 'absolute',
          right: rightOffset,
          zIndex: 89,
          borderRadius: 18,
          overflow: 'hidden',
          backgroundColor: tokens.surfaceStrongBg,
          borderWidth: 1,
          borderColor: tokens.borderStrong,
          paddingHorizontal: 13,
          paddingVertical: 10,
          gap: 9,
          shadowColor: '#000',
          shadowOffset: {width: 0, height: 8},
          shadowOpacity: 0.38,
          shadowRadius: 14,
          elevation: 12,
        },
        animatedStyle,
      ]}>
      <LinearGradient
        pointerEvents="none"
        colors={tokens.sheenColors}
        style={StyleSheet.absoluteFill}
      />
      <View style={{flexDirection: 'row', alignItems: 'center', gap: 6}}>
        <Ionicons name="sparkles" size={14} color={MPV_PALETTE.sky} />
        <Text
          numberOfLines={1}
          style={{
            color: tokens.textPrimary,
            fontSize: 13,
            fontWeight: '800',
            fontVariant: ['tabular-nums'],
            letterSpacing: 0.15,
          }}>
          {labelText}
        </Text>
      </View>

      <View style={{flexDirection: 'row', alignItems: 'center', gap: 8}}>
        <BouncyPressable
          accessibilityRole="button"
          accessibilityLabel="Play Now"
          onPress={() => {
            if (firedRef.current) return;
            firedRef.current = true;
            haptics.bouncySuccess();
            onPlayNow();
          }}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 5,
            paddingHorizontal: 12,
            paddingVertical: 6,
            borderRadius: 999,
            overflow: 'hidden',
            backgroundColor: MPV_PALETTE.sky,
          }}>
          <LinearGradient
            colors={[MPV_PALETTE.sky, MPV_PALETTE.emerald]}
            start={{x: 0, y: 0}}
            end={{x: 1, y: 0}}
            style={StyleSheet.absoluteFill}
          />
          <Ionicons name="play" size={12} color="#FFFFFF" />
          <Text style={{color: '#FFFFFF', fontSize: 12, fontWeight: '800'}}>
            Play Now
          </Text>
        </BouncyPressable>

        <BouncyPressable
          accessibilityRole="button"
          accessibilityLabel="Cancel"
          onPress={() => {
            haptics.lightTap();
            onCancel();
          }}
          style={{
            paddingHorizontal: 11,
            paddingVertical: 6,
            borderRadius: 999,
            backgroundColor: tokens.chipBg,
            borderWidth: 1,
            borderColor: tokens.border,
          }}>
          <Text
            style={{
              color: tokens.textSecondary,
              fontSize: 12,
              fontWeight: '700',
            }}>
            Cancel
          </Text>
        </BouncyPressable>
      </View>
    </Animated.View>
  );
};
