import React, {useCallback, useRef, useState} from 'react';
import {
  Pressable,
  StyleSheet,
  View,
  type GestureResponderEvent,
  type NativeSyntheticEvent,
  type PressableProps,
  type StyleProp,
  type TargetedEvent,
  type ViewStyle,
} from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import {isTV} from '../../lib/tv/constants';
import {ALTSTREAM_COLORS, ALTSTREAM_SPRING} from './altstreamTheme';
import {haptics, type HapticPreset} from './haptics';

export interface BouncyPressableProps extends PressableProps {
  children: React.ReactNode | ((state: {focused: boolean; pressed: boolean}) => React.ReactNode);
  pressScale?: number;
  focusScale?: number;
  focusBorderColor?: string;
  showFocusRing?: boolean;
  haptic?: boolean;
  hapticPreset?: HapticPreset;
  containerStyle?: StyleProp<ViewStyle>;
}

export const BouncyPressable = React.forwardRef<View, BouncyPressableProps>(
  (
    {
      children,
      pressScale = 0.95,
      focusScale = isTV ? 1.04 : 1.02,
      focusBorderColor = ALTSTREAM_COLORS.accents.sky,
      showFocusRing = true,
      haptic = true,
      hapticPreset = 'lightTap',
      containerStyle,
      disabled,
      accessible,
      focusable,
      onPressIn,
      onPressOut,
      onFocus,
      onBlur,
      style,
      ...props
    },
    ref,
  ) => {
    const scale = useSharedValue(1);
    const reducedMotion = useReducedMotion();
    const [focused, setFocused] = useState(false);
    const focusedRef = useRef(false);

    const canFocus = isTV && !disabled && (focusable ?? true);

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
          scale.value = withSpring(
            focusedRef.current ? focusScale : 1,
            ALTSTREAM_SPRING.bouncy,
          );
        }
        onPressOut?.(event);
      },
      [focusScale, onPressOut, reducedMotion, scale],
    );

    const handleFocus = useCallback(
      (event: NativeSyntheticEvent<TargetedEvent>) => {
        focusedRef.current = true;
        setFocused(true);
        if (!reducedMotion) {
          scale.value = withSpring(focusScale, ALTSTREAM_SPRING.snappy);
        }
        onFocus?.(event);
      },
      [focusScale, onFocus, reducedMotion, scale],
    );

    const handleBlur = useCallback(
      (event: NativeSyntheticEvent<TargetedEvent>) => {
        focusedRef.current = false;
        setFocused(false);
        if (!reducedMotion) {
          scale.value = withSpring(1, ALTSTREAM_SPRING.snappy);
        }
        onBlur?.(event);
      },
      [onBlur, reducedMotion, scale],
    );

    const flatStyle =
      typeof style === 'function' ? undefined : StyleSheet.flatten(style);
    const resolvedRadius =
      typeof flatStyle?.borderRadius === 'number' ? flatStyle.borderRadius : 16;
    const pressableFlexStyle =
      typeof flatStyle?.flex === 'number' ? {flex: flatStyle.flex} : undefined;

    return (
      <Animated.View style={[containerStyle, animatedStyle]}>
        <Pressable
          ref={ref}
          {...props}
          disabled={disabled}
          accessible={accessible ?? true}
          focusable={isTV ? canFocus : focusable}
          {...(isTV ? ({isTVSelectable: canFocus} as any) : null)}
          onPressIn={handlePressIn}
          onPressOut={handlePressOut}
          onFocus={isTV ? handleFocus : onFocus}
          onBlur={isTV ? handleBlur : onBlur}
          style={pressableFlexStyle}>
          {state => {
            const base = typeof style === 'function' ? style(state) : style;
            return (
              <View style={[base, isTV && focused && {zIndex: 10}]}>
                {typeof children === 'function'
                  ? children({focused: isTV && focused, pressed: state.pressed})
                  : children}
                {isTV && showFocusRing && focused && !disabled && (
                  <View
                    pointerEvents="none"
                    style={[
                      StyleSheet.absoluteFillObject,
                      {
                        borderRadius: resolvedRadius,
                        borderWidth: 2.5,
                        borderColor: focusBorderColor,
                      },
                    ]}
                  />
                )}
              </View>
            );
          }}
        </Pressable>
      </Animated.View>
    );
  },
);

export default BouncyPressable;
