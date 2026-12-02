import React, {useEffect, useId} from 'react';
import {StyleSheet, View, type StyleProp, type ViewStyle} from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import Svg, {Circle, Defs, LinearGradient, Stop} from 'react-native-svg';

export interface LiquidRingSpinnerProps {
  size?: number;
  strokeWidth?: number;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
}

/**
 * Glowing Sky-to-Emerald liquid ring spinner replacing boxy Material/Android loaders
 * across Player loading, buffering, and center Play/Pause orb states.
 */
export const LiquidRingSpinner = ({
  size = 44,
  strokeWidth,
  style,
  accessibilityLabel = 'Loading playback',
}: LiquidRingSpinnerProps) => {
  const rawId = useId();
  const gradientId = `skyEmeraldRing_${rawId.replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const rotation = useSharedValue(0);
  const innerRotation = useSharedValue(0);
  const pulse = useSharedValue(0.95);
  const reducedMotion = useReducedMotion();

  useEffect(() => {
    if (reducedMotion) {
      rotation.value = 0;
      innerRotation.value = 0;
      pulse.value = 1;
      return;
    }
    rotation.value = withRepeat(
      withTiming(360, {duration: 1050, easing: Easing.linear}),
      -1,
      false,
    );
    innerRotation.value = withRepeat(
      withTiming(-360, {duration: 1650, easing: Easing.linear}),
      -1,
      false,
    );
    pulse.value = withRepeat(
      withSequence(
        withTiming(1.06, {duration: 850, easing: Easing.inOut(Easing.ease)}),
        withTiming(0.94, {duration: 850, easing: Easing.inOut(Easing.ease)}),
      ),
      -1,
      false,
    );
  }, [innerRotation, pulse, reducedMotion, rotation]);

  const outerSpinStyle = useAnimatedStyle(() => ({
    transform: [{rotate: `${rotation.value}deg`}],
  }));

  const innerSpinStyle = useAnimatedStyle(() => ({
    transform: [{rotate: `${innerRotation.value}deg`}],
  }));

  const haloStyle = useAnimatedStyle(() => ({
    transform: [{scale: pulse.value}],
  }));

  const resolvedStroke = strokeWidth ?? Math.max(3, Math.round(size * 0.095));
  const radius = (size - resolvedStroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const arcLength = circumference * 0.68;
  const innerSize = Math.round(size * 0.68);
  const innerStroke = Math.max(2, Math.round(resolvedStroke * 0.6));
  const innerRadius = (innerSize - innerStroke) / 2;
  const innerCircumference = 2 * Math.PI * innerRadius;
  const innerArc = innerCircumference * 0.36;

  return (
    <View
      accessibilityRole="progressbar"
      accessibilityLabel={accessibilityLabel}
      style={[
        {
          width: size,
          height: size,
          alignItems: 'center',
          justifyContent: 'center',
        },
        style,
      ]}>
      {/* Soft Sky-to-Emerald ambient glow */}
      <Animated.View
        pointerEvents="none"
        style={[
          {
            position: 'absolute',
            width: size + 10,
            height: size + 10,
            borderRadius: (size + 10) / 2,
            backgroundColor: 'rgba(14, 165, 233, 0.14)',
            borderWidth: 1,
            borderColor: 'rgba(16, 185, 129, 0.28)',
            shadowColor: '#0EA5E9',
            shadowOffset: {width: 0, height: 0},
            shadowOpacity: 0.45,
            shadowRadius: 12,
          },
          haloStyle,
        ]}
      />

      {/* Outer Sky-to-Emerald liquid arc */}
      <Animated.View
        pointerEvents="none"
        style={[StyleSheet.absoluteFill, outerSpinStyle]}>
        <Svg width={size} height={size}>
          <Defs>
            <LinearGradient id={gradientId} x1="0%" y1="0%" x2="100%" y2="100%">
              <Stop offset="0%" stopColor="#38BDF8" stopOpacity="1" />
              <Stop offset="50%" stopColor="#06B6D4" stopOpacity="1" />
              <Stop offset="100%" stopColor="#10B981" stopOpacity="1" />
            </LinearGradient>
          </Defs>
          <Circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            stroke="rgba(255, 255, 255, 0.14)"
            strokeWidth={resolvedStroke}
            fill="none"
          />
          <Circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            stroke={`url(#${gradientId})`}
            strokeWidth={resolvedStroke}
            strokeLinecap="round"
            strokeDasharray={`${arcLength} ${circumference}`}
            fill="none"
          />
        </Svg>
      </Animated.View>

      {/* Inner specular water-ripple arc */}
      <Animated.View
        pointerEvents="none"
        style={[
          {
            width: innerSize,
            height: innerSize,
            alignItems: 'center',
            justifyContent: 'center',
          },
          innerSpinStyle,
        ]}>
        <Svg width={innerSize} height={innerSize}>
          <Circle
            cx={innerSize / 2}
            cy={innerSize / 2}
            r={innerRadius}
            stroke="rgba(255, 255, 255, 0.55)"
            strokeWidth={innerStroke}
            strokeLinecap="round"
            strokeDasharray={`${innerArc} ${innerCircumference}`}
            fill="none"
          />
        </Svg>
      </Animated.View>
    </View>
  );
};
