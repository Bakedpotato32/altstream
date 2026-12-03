import React, {useCallback} from 'react';
import {
  Pressable,
  StyleSheet,
  View,
  type GestureResponderEvent,
  type LayoutChangeEvent,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import LinearGradient from 'react-native-linear-gradient';
import {isTV} from '../../lib/tv';
import {TVFocusable} from '../tv';
import {haptics, type HapticPreset} from '../ui/haptics';

const WATER_DROP_SPRING = {
  damping: 11,
  stiffness: 260,
  mass: 0.75,
} as const;

const TILT_SPRING = {
  damping: 10,
  stiffness: 340,
  mass: 0.65,
} as const;

export interface WaterDropButtonProps {
  children: React.ReactNode;
  onPress?: () => void;
  onLongPress?: () => void;
  onFocus?: () => void;
  onLayout?: (e: LayoutChangeEvent) => void;
  disabled?: boolean;
  size?: number;
  borderRadius?: number;
  pressScale?: number;
  tiltOnPressDeg?: number;
  backgroundColor?: string;
  rimColor?: string;
  sheenColors?: readonly [string, string, ...string[]];
  rippleColor?: string;
  haptic?: boolean;
  hapticPreset?: HapticPreset;
  hasTVPreferredFocus?: boolean;
  nextFocusUp?: number | null;
  nextFocusDown?: number | null;
  nextFocusLeft?: number | null;
  nextFocusRight?: number | null;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  accessibilityRole?: 'button' | 'tab' | 'switch';
  hitSlop?:
    | number
    | {top?: number; bottom?: number; left?: number; right?: number};
  style?: StyleProp<ViewStyle>;
  containerStyle?: StyleProp<ViewStyle>;
  contentStyle?: StyleProp<ViewStyle>;
  testID?: string;
}

/**
 * Translucent liquid water-drop glass button with Reanimated spring squish
 * (scale 0.86), 1px bright specular rim, optional tap tilt, expanding
 * white-cyan water-ripple ring, and haptic tick.
 */
export const WaterDropButton = React.forwardRef<View, WaterDropButtonProps>(
  (
    {
      children,
      onPress,
      onLongPress,
      onFocus,
      onLayout,
      disabled = false,
      size,
      borderRadius = 999,
      pressScale = 0.86,
      tiltOnPressDeg,
      backgroundColor = 'rgba(15, 23, 42, 0.28)',
      rimColor = 'rgba(255, 255, 255, 0.30)',
      sheenColors = ['rgba(255, 255, 255, 0.22)', 'rgba(255, 255, 255, 0.02)'],
      rippleColor = 'rgba(186, 230, 253, 0.86)',
      haptic = true,
      hapticPreset = 'lightTap',
      hasTVPreferredFocus = false,
      nextFocusUp,
      nextFocusDown,
      nextFocusLeft,
      nextFocusRight,
      accessibilityLabel,
      accessibilityHint,
      accessibilityRole = 'button',
      hitSlop,
      style,
      containerStyle,
      contentStyle,
      testID,
    },
    ref,
  ) => {
    const scale = useSharedValue(1);
    const tiltDeg = useSharedValue(0);
    const rippleProgress = useSharedValue(0);
    const rippleOpacity = useSharedValue(0);
    const reducedMotion = useReducedMotion();

    const triggerWaterRipple = useCallback(() => {
      if (reducedMotion) return;
      rippleProgress.value = 0;
      rippleOpacity.value = 0.9;
      rippleProgress.value = withTiming(1, {
        duration: 420,
        easing: Easing.out(Easing.cubic),
      });
      rippleOpacity.value = withTiming(0, {
        duration: 420,
        easing: Easing.out(Easing.quad),
      });
    }, [reducedMotion, rippleOpacity, rippleProgress]);

    const triggerTilt = useCallback(() => {
      if (reducedMotion || !tiltOnPressDeg) return;
      tiltDeg.value = withSequence(
        withSpring(tiltOnPressDeg, TILT_SPRING),
        withSpring(0, WATER_DROP_SPRING),
      );
    }, [reducedMotion, tiltDeg, tiltOnPressDeg]);

    const handlePressIn = useCallback(
      (_event: GestureResponderEvent) => {
        if (disabled) return;
        if (!reducedMotion) {
          scale.value = withSpring(pressScale, WATER_DROP_SPRING);
        }
        triggerWaterRipple();
      },
      [disabled, pressScale, reducedMotion, scale, triggerWaterRipple],
    );

    const handlePressOut = useCallback(
      (_event: GestureResponderEvent) => {
        if (!reducedMotion) {
          scale.value = withSpring(1, WATER_DROP_SPRING);
        }
      },
      [reducedMotion, scale],
    );

    const handlePress = useCallback(() => {
      if (disabled) return;
      if (haptic) {
        haptics.trigger(hapticPreset);
      }
      triggerTilt();
      onPress?.();
    }, [disabled, haptic, hapticPreset, onPress, triggerTilt]);

    const bodyAnimatedStyle = useAnimatedStyle(() => ({
      transform: [
        {scale: scale.value},
        {rotate: `${tiltDeg.value}deg`},
      ],
    }));

    const rippleRingStyle = useAnimatedStyle(() => ({
      opacity: rippleOpacity.value,
      transform: [{scale: 0.78 + rippleProgress.value * 0.72}],
    }));

    const resolvedRadius = size ? size / 2 : borderRadius;
    const sizeStyle: ViewStyle | undefined = size
      ? {
          width: size,
          height: size,
          borderRadius: resolvedRadius,
          alignItems: 'center',
          justifyContent: 'center',
        }
      : undefined;

    if (isTV) {
      return (
        <TVFocusable
          ref={ref}
          registerScreenFocus={false}
          onPress={handlePress}
          onLongPress={onLongPress}
          onFocus={onFocus}
          onLayout={onLayout}
          nextFocusUp={nextFocusUp}
          nextFocusDown={nextFocusDown}
          nextFocusLeft={nextFocusLeft}
          nextFocusRight={nextFocusRight}
          disabled={disabled}
          focusScale={1.06}
          showFocusBorder={false}
          borderRadius={resolvedRadius}
          hasTVPreferredFocus={hasTVPreferredFocus}
          accessibilityRole={accessibilityRole}
          accessibilityLabel={accessibilityLabel}
          accessibilityHint={accessibilityHint}
          testID={testID}
          style={containerStyle}>
          {({focused}) => (
            <View
              style={[
                {
                  backgroundColor: focused
                    ? 'rgba(56, 189, 248, 0.36)'
                    : backgroundColor,
                  borderWidth: focused ? 2.5 : 1,
                  borderColor: focused ? '#38BDF8' : rimColor,
                  borderRadius: resolvedRadius,
                  overflow: 'hidden',
                  shadowColor: focused ? '#38BDF8' : '#0EA5E9',
                  shadowOffset: {width: 0, height: 4},
                  shadowOpacity: focused ? 0.55 : 0.16,
                  shadowRadius: focused ? 12 : 6,
                  elevation: focused ? 8 : 2,
                },
                sizeStyle,
                style,
                contentStyle,
              ]}>
              <LinearGradient
                pointerEvents="none"
                colors={
                  focused
                    ? ['rgba(255, 255, 255, 0.38)', 'rgba(56, 189, 248, 0.16)']
                    : [...sheenColors]
                }
                start={{x: 0, y: 0}}
                end={{x: 1, y: 1}}
                style={StyleSheet.absoluteFill}
              />
              {children}
            </View>
          )}
        </TVFocusable>
      );
    }

    return (
      <Animated.View
        style={[
          {overflow: 'visible'},
          containerStyle,
          bodyAnimatedStyle,
        ]}>
        <Animated.View
          pointerEvents="none"
          style={[
            StyleSheet.absoluteFill,
            {
              borderRadius: resolvedRadius,
              borderWidth: 1.5,
              borderColor: rippleColor,
              backgroundColor: 'rgba(224, 242, 254, 0.14)',
            },
            rippleRingStyle,
          ]}
        />
        <Pressable
          ref={ref}
          testID={testID}
          disabled={disabled}
          hitSlop={hitSlop}
          onLayout={onLayout}
          onPressIn={handlePressIn}
          onPressOut={handlePressOut}
          onPress={handlePress}
          onLongPress={onLongPress}
          onFocus={onFocus}
          accessibilityRole={accessibilityRole}
          accessibilityLabel={accessibilityLabel}
          accessibilityHint={accessibilityHint}
          style={[
            {
              backgroundColor,
              borderWidth: 1,
              borderColor: rimColor,
              borderRadius: resolvedRadius,
              overflow: 'hidden',
              shadowColor: '#0EA5E9',
              shadowOffset: {width: 0, height: 4},
              shadowOpacity: 0.22,
              shadowRadius: 10,
              elevation: 6,
            },
            sizeStyle,
            style,
            contentStyle,
          ]}>
          <LinearGradient
            pointerEvents="none"
            colors={[...sheenColors]}
            start={{x: 0, y: 0}}
            end={{x: 1, y: 1}}
            style={StyleSheet.absoluteFill}
          />
          {children}
        </Pressable>
      </Animated.View>
    );
  },
);
