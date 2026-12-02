import React, {useCallback, useMemo, useState} from 'react';
import {Text, View, type LayoutChangeEvent} from 'react-native';
import {Gesture, GestureDetector} from 'react-native-gesture-handler';
import LinearGradient from 'react-native-linear-gradient';
import Animated, {
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import {isTV} from '../../lib/tv';
import {TVFocusable} from '../tv';
import {ALTSTREAM_SPRING} from '../ui/altstreamTheme';
import {haptics} from '../ui/haptics';
import {MPV_PALETTE, type MpvGlassTokens} from './mpvTheme';

interface MpvGlassSliderProps {
  value: number;
  min: number;
  max: number;
  step?: number;
  accentColor?: string;
  secondaryColor?: string;
  tokens: MpvGlassTokens;
  onValueChange: (val: number) => void;
  onSlidingComplete?: (val: number) => void;
}

const quantizeValue = (
  ratio: number,
  min: number,
  max: number,
  step: number,
): number => {
  const raw = min + Math.max(0, Math.min(1, ratio)) * (max - min);
  const stepped = Math.round((raw - min) / step) * step + min;
  const clamped = Math.max(min, Math.min(max, stepped));
  return Number(clamped.toFixed(2));
};

export const MpvGlassSlider = ({
  value,
  min,
  max,
  step = 0.05,
  accentColor = MPV_PALETTE.sky,
  secondaryColor = MPV_PALETTE.emerald,
  tokens,
  onValueChange,
  onSlidingComplete,
}: MpvGlassSliderProps) => {
  const [trackWidth, setTrackWidth] = useState(0);
  const widthShared = useSharedValue(0);
  const thumbScale = useSharedValue(1);

  const ratio =
    max > min ? Math.max(0, Math.min(1, (value - min) / (max - min))) : 0;

  const handleLayout = useCallback(
    (e: LayoutChangeEvent) => {
      const w = e.nativeEvent.layout.width;
      setTrackWidth(w);
      widthShared.value = w;
    },
    [widthShared],
  );

  const emitChange = useCallback(
    (x: number, isEnd: boolean) => {
      const w = Math.max(1, widthShared.value || trackWidth);
      const next = quantizeValue(x / w, min, max, step);
      if (next !== value) {
        haptics.softSelect();
        onValueChange(next);
      }
      if (isEnd) {
        onSlidingComplete?.(next);
      }
    },
    [
      widthShared,
      trackWidth,
      min,
      max,
      step,
      value,
      onValueChange,
      onSlidingComplete,
    ],
  );

  const panGesture = useMemo(
    () =>
      Gesture.Pan()
        .minDistance(0)
        .onStart(e => {
          'worklet';
          thumbScale.value = withSpring(1.32, ALTSTREAM_SPRING.bouncy);
          runOnJS(emitChange)(e.x, false);
        })
        .onUpdate(e => {
          'worklet';
          runOnJS(emitChange)(e.x, false);
        })
        .onEnd(e => {
          'worklet';
          thumbScale.value = withSpring(1, ALTSTREAM_SPRING.bouncy);
          runOnJS(emitChange)(e.x, true);
        })
        .onFinalize(() => {
          'worklet';
          thumbScale.value = withSpring(1, ALTSTREAM_SPRING.bouncy);
        }),
    [thumbScale, emitChange],
  );

  const tapGesture = useMemo(
    () =>
      Gesture.Tap()
        .maxDistance(12)
        .onEnd(e => {
          'worklet';
          runOnJS(emitChange)(e.x, true);
        }),
    [emitChange],
  );

  const composed = useMemo(
    () => Gesture.Race(panGesture, tapGesture),
    [panGesture, tapGesture],
  );

  const thumbAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{scale: thumbScale.value}],
  }));

  const thumbLeft = trackWidth > 0 ? ratio * trackWidth - 9 : 0;

  const stepValue = useCallback(
    (delta: number) => {
      const next = Math.max(
        min,
        Math.min(max, Number((value + delta).toFixed(2))),
      );
      if (next !== value) {
        haptics.softSelect();
        onValueChange(next);
        onSlidingComplete?.(next);
      }
    },
    [max, min, onSlidingComplete, onValueChange, value],
  );

  const sliderTrack = (
    <GestureDetector gesture={composed}>
      <View
        onLayout={handleLayout}
        style={{
          height: 32,
          width: isTV ? undefined : '100%',
          flex: isTV ? 1 : undefined,
          justifyContent: 'center',
        }}>
        <View
          style={{
            height: 6,
            borderRadius: 999,
            backgroundColor: tokens.trackBg,
            overflow: 'hidden',
          }}>
          <View
            style={{
              height: '100%',
              width: `${Math.round(ratio * 1000) / 10}%` as `${number}%`,
              borderRadius: 999,
              overflow: 'hidden',
            }}>
            <LinearGradient
              colors={[accentColor, secondaryColor]}
              start={{x: 0, y: 0}}
              end={{x: 1, y: 0}}
              style={{flex: 1}}
            />
          </View>
        </View>
        {trackWidth > 0 && (
          <Animated.View
            pointerEvents="none"
            style={[
              {
                position: 'absolute',
                left: Math.max(-9, Math.min(trackWidth - 9, thumbLeft)),
                width: 18,
                height: 18,
                borderRadius: 9,
                backgroundColor: '#FFFFFF',
                borderWidth: 2.5,
                borderColor: accentColor,
                shadowColor: accentColor,
                shadowOffset: {width: 0, height: 2},
                shadowOpacity: 0.45,
                shadowRadius: 4,
                elevation: 4,
              },
              thumbAnimatedStyle,
            ]}
          />
        )}
      </View>
    </GestureDetector>
  );

  if (isTV) {
    return (
      <View style={{flexDirection: 'row', alignItems: 'center', gap: 8}}>
        <TVFocusable
          registerScreenFocus={false}
          onPress={() => stepValue(-step)}
          borderRadius={10}
          accessibilityRole="button"
          accessibilityLabel="Decrease slider value"
          style={{
            width: 28,
            height: 28,
            borderRadius: 10,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: tokens.surfaceBg,
            borderWidth: 1,
            borderColor: tokens.border,
          }}>
          <Text style={{color: tokens.textPrimary, fontSize: 15, fontWeight: '800'}}>
            −
          </Text>
        </TVFocusable>
        {sliderTrack}
        <TVFocusable
          registerScreenFocus={false}
          onPress={() => stepValue(step)}
          borderRadius={10}
          accessibilityRole="button"
          accessibilityLabel="Increase slider value"
          style={{
            width: 28,
            height: 28,
            borderRadius: 10,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: tokens.surfaceBg,
            borderWidth: 1,
            borderColor: tokens.border,
          }}>
          <Text style={{color: tokens.textPrimary, fontSize: 15, fontWeight: '800'}}>
            +
          </Text>
        </TVFocusable>
      </View>
    );
  }

  return sliderTrack;
};
