import React, {useCallback} from 'react';
import {
  Pressable,
  type GestureResponderEvent,
  type PressableProps,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import {ALTSTREAM_SPRING} from './altstreamTheme';
import {haptics, type HapticPreset} from './haptics';

export interface BouncyPressableProps extends PressableProps {
  children: React.ReactNode;
  pressScale?: number;
  haptic?: boolean;
  hapticPreset?: HapticPreset;
  containerStyle?: StyleProp<ViewStyle>;
}

export const BouncyPressable = ({
  children,
  pressScale = 0.95,
  haptic = true,
  hapticPreset = 'lightTap',
  containerStyle,
  disabled,
  onPressIn,
  onPressOut,
  style,
  ...props
}: BouncyPressableProps) => {
  const scale = useSharedValue(1);
  const reducedMotion = useReducedMotion();

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{scale: scale.value}],
  }));

  const handlePressIn = useCallback(
    (event: GestureResponderEvent) => {
      if (!disabled) {
        if (!reducedMotion) {
          scale.value = withSpring(pressScale, ALTSTREAM_SPRING.bouncy);
        }
        if (haptic) {
          haptics.trigger(hapticPreset);
        }
      }
      onPressIn?.(event);
    },
    [disabled, haptic, hapticPreset, onPressIn, pressScale, reducedMotion, scale],
  );

  const handlePressOut = useCallback(
    (event: GestureResponderEvent) => {
      if (!reducedMotion) {
        scale.value = withSpring(1, ALTSTREAM_SPRING.bouncy);
      }
      onPressOut?.(event);
    },
    [onPressOut, reducedMotion, scale],
  );

  return (
    <Animated.View style={[containerStyle, animatedStyle]}>
      <Pressable
        {...props}
        disabled={disabled}
        onPressIn={handlePressIn}
        onPressOut={handlePressOut}
        style={style}>
        {children}
      </Pressable>
    </Animated.View>
  );
};

export default BouncyPressable;
