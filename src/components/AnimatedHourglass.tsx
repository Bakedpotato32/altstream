import React, {useEffect} from 'react';
import {StyleSheet, View} from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import {ALTSTREAM_COLORS, ALTSTREAM_GLASS} from './ui/altstreamTheme';

type AnimatedHourglassProps = {
  sandColor?: string;
  size?: number;
  frameColor?: string;
};

const BAR_COLORS = [
  ALTSTREAM_COLORS.accents.sky,
  ALTSTREAM_COLORS.accents.cyan,
  ALTSTREAM_COLORS.accents.emerald,
  ALTSTREAM_COLORS.accents.amber,
  ALTSTREAM_COLORS.accents.coral,
] as const;

const WaveBar = ({
  color,
  delayMs,
  maxBarHeight,
  barWidth,
}: {
  color: string;
  delayMs: number;
  maxBarHeight: number;
  barWidth: number;
}) => {
  const scaleY = useSharedValue(0.36);
  const opacity = useSharedValue(0.62);

  useEffect(() => {
    scaleY.value = withDelay(
      delayMs,
      withRepeat(
        withSequence(
          withTiming(1, {duration: 380, easing: Easing.inOut(Easing.ease)}),
          withTiming(0.32, {duration: 380, easing: Easing.inOut(Easing.ease)}),
        ),
        -1,
        false,
      ),
    );
    opacity.value = withDelay(
      delayMs,
      withRepeat(
        withSequence(
          withTiming(1, {duration: 380, easing: Easing.inOut(Easing.ease)}),
          withTiming(0.55, {duration: 380, easing: Easing.inOut(Easing.ease)}),
        ),
        -1,
        false,
      ),
    );
  }, [delayMs, opacity, scaleY]);

  const animStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{scaleY: scaleY.value}],
  }));

  return (
    <Animated.View
      style={[
        {
          width: barWidth,
          height: maxBarHeight,
          borderRadius: barWidth,
          backgroundColor: color,
        },
        animStyle,
      ]}
    />
  );
};

/**
 * Sleek colorful pulsing AltStream wave loader replacing the legacy black
 * hourglass while preserving the original prop contract.
 */
export default function AnimatedHourglass({
  size = 112,
}: AnimatedHourglassProps) {
  const haloScale = useSharedValue(0.95);

  useEffect(() => {
    haloScale.value = withRepeat(
      withSequence(
        withTiming(1.06, {duration: 900, easing: Easing.inOut(Easing.ease)}),
        withTiming(0.95, {duration: 900, easing: Easing.inOut(Easing.ease)}),
      ),
      -1,
      false,
    );
  }, [haloScale]);

  const haloStyle = useAnimatedStyle(() => ({
    transform: [{scale: haloScale.value}],
  }));

  const badgeSize = Math.max(64, Math.round(size * 0.78));
  const barWidth = Math.max(5, Math.round(badgeSize * 0.085));
  const maxBarHeight = Math.max(24, Math.round(badgeSize * 0.44));

  return (
    <View
      accessibilityRole="progressbar"
      accessibilityLabel="Loading AltStream playback"
      style={[styles.wrapper, {width: size, height: size}]}>
      <Animated.View
        style={[
          styles.outerHalo,
          {
            width: badgeSize + 18,
            height: badgeSize + 18,
            borderRadius: (badgeSize + 18) / 2,
          },
          haloStyle,
        ]}
      />
      <View
        style={[
          styles.glassCore,
          {
            width: badgeSize,
            height: badgeSize,
            borderRadius: badgeSize / 2,
            gap: Math.max(4, Math.round(barWidth * 0.72)),
          },
        ]}>
        {BAR_COLORS.map((barColor, index) => (
          <WaveBar
            key={barColor}
            color={barColor}
            delayMs={index * 95}
            maxBarHeight={maxBarHeight}
            barWidth={barWidth}
          />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  outerHalo: {
    position: 'absolute',
    backgroundColor: 'rgba(14, 165, 233, 0.18)',
    borderWidth: 1,
    borderColor: 'rgba(16, 185, 129, 0.35)',
  },
  glassCore: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: ALTSTREAM_GLASS.surfaceElevated,
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.92)',
    shadowColor: ALTSTREAM_COLORS.accents.sky,
    shadowOffset: {width: 0, height: 8},
    shadowOpacity: 0.25,
    shadowRadius: 16,
    elevation: 10,
  },
});
