import React, {useCallback} from 'react';
import {
  Pressable,
  StyleSheet,
  type GestureResponderEvent,
  type PressableProps,
  type StyleProp,
  type View,
  type ViewStyle,
} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import {PRISM_SPRINGS} from '../../theme/prismTheme';
import {haptics, type HapticPreset} from './haptics';

export interface FluidPressableProps extends PressableProps {
  children:
    | React.ReactNode
    | ((state: {pressed: boolean}) => React.ReactNode);
  pressScale?: number;
  pressSheen?: boolean;
  sheenBorderRadius?: number;
  haptic?: boolean;
  hapticPreset?: HapticPreset;
  containerStyle?: StyleProp<ViewStyle>;
}

/**
 * Reanimated spring button/card with tactile squish, bouncy release,
 * haptics feedback, and optional diagonal press sheen.
 */
export const FluidPressable = React.forwardRef<View, FluidPressableProps>(
  (
    {
      children,
      pressScale = 0.955,
      pressSheen = true,
      sheenBorderRadius = 18,
      haptic = true,
      hapticPreset = 'lightTap',
      containerStyle,
      disabled,
      accessible,
      onPressIn,
      onPressOut,
      style,
      ...props
    },
    ref,
  ) => {
    const scale = useSharedValue(1);
    const sheenOpacity = useSharedValue(0);
    const reducedMotion = useReducedMotion();

    const animatedContainerStyle = useAnimatedStyle(() => ({
      transform: [{scale: scale.value}],
    }));

    const animatedSheenStyle = useAnimatedStyle(() => ({
      opacity: sheenOpacity.value,
    }));

    const handlePressIn = useCallback(
      (event: GestureResponderEvent) => {
        if (!disabled) {
          if (!reducedMotion) {
            scale.value = withSpring(pressScale, PRISM_SPRINGS.bouncy);
          }
          if (pressSheen) {
            sheenOpacity.value = withTiming(1, {duration: 90});
          }
          if (haptic) {
            haptics.trigger(hapticPreset);
          }
        }
        onPressIn?.(event);
      },
      [
        disabled,
        haptic,
        hapticPreset,
        onPressIn,
        pressScale,
        pressSheen,
        reducedMotion,
        scale,
        sheenOpacity,
      ],
    );

    const handlePressOut = useCallback(
      (event: GestureResponderEvent) => {
        if (!reducedMotion) {
          scale.value = withSpring(1, PRISM_SPRINGS.bouncy);
        }
        if (pressSheen) {
          sheenOpacity.value = withTiming(0, {duration: 180});
        }
        onPressOut?.(event);
      },
      [onPressOut, pressSheen, reducedMotion, scale, sheenOpacity],
    );

    return (
      <Animated.View style={[containerStyle, animatedContainerStyle]}>
        <Pressable
          ref={ref}
          {...props}
          disabled={disabled}
          accessible={accessible ?? true}
          onPressIn={handlePressIn}
          onPressOut={handlePressOut}
          style={style}>
          {state => (
            <>
              {typeof children === 'function'
                ? children({pressed: state.pressed})
                : children}
              {pressSheen ? (
                <Animated.View
                  pointerEvents="none"
                  style={[
                    StyleSheet.absoluteFill,
                    {borderRadius: sheenBorderRadius, overflow: 'hidden'},
                    animatedSheenStyle,
                  ]}>
                  <LinearGradient
                    colors={[
                      'rgba(255, 255, 255, 0.42)',
                      'rgba(255, 255, 255, 0.06)',
                    ]}
                    start={{x: 0, y: 0}}
                    end={{x: 1, y: 1}}
                    style={StyleSheet.absoluteFill}
                  />
                </Animated.View>
              ) : null}
            </>
          )}
        </Pressable>
      </Animated.View>
    );
  },
);

export default FluidPressable;
