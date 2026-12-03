import { View, Text, useWindowDimensions } from 'react-native';
import type { LayoutChangeEvent } from 'react-native';
import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import Animated, {
  Easing,
  useAnimatedStyle,
  withSpring,
  withTiming,
  withSequence,
  useSharedValue,
  withDelay,
  runOnJS,
  cancelAnimation,
} from 'react-native-reanimated';
import type { SharedValue } from 'react-native-reanimated';
import LinearGradient from 'react-native-linear-gradient';
import Ionicons from '@expo/vector-icons/Ionicons';
import * as Brightness from 'expo-brightness';
import { VolumeManager } from 'react-native-volume-manager';
import ReactNativeHapticFeedback from 'react-native-haptic-feedback';
import { settingsStorage, type MpvAspectMode } from '../../../lib/storage';
import { getPlayerVolumeLevels } from '../../../lib/playerVolume';
import { GestureDetector, Gesture } from 'react-native-gesture-handler';

type GesturesProps = {
  maxVolume: number;
  onVolumeBoostChange: (boost: number) => void;
  forward: (time?: number) => void;
  rewind: (time?: number) => void;
  togglePlayPause: () => void;
  seekerWidth: number;
  doubleTapTime: number;
  toggleControls: () => void;
  tapActionTimeout: React.MutableRefObject<NodeJS.Timeout | null>;
  tapAnywhereToPause: boolean;
  rewindTime: number;
  showControls: boolean;

  seekButtonsEnabled?: boolean;
  seekEnabled?: boolean;
  disableGesture: boolean;
  baseRate?: number;
  setPlayback: (rate: number) => void;
  clearControlTimeout: () => void;
  setControlTimeout: () => void;
  zoomScale: SharedValue<number>;
  zoomStartScale: SharedValue<number>;
  onSkipFeedback?: (side: 'left' | 'right', totalTime: number) => void;

  /** MPV gesture customization & horizontal precision scrub */
  holdSpeedRate?: number;
  enableBrightnessGesture?: boolean;
  enableVolumeGesture?: boolean;
  enableHorizontalSeekGesture?: boolean;
  enableHoldSpeedGesture?: boolean;
  enablePinchToZoom?: boolean;
  onPinchZoomSnap?: (snapMode: 'fit' | 'fill') => void;
  aspectMode?: MpvAspectMode;
  currentTime?: number;
  duration?: number;
  onScrubSeek?: (targetSec: number) => void;
  fullSurface?: boolean;
};

const SWIPE_RANGE = 320;
const RIPPLE_FADE_DURATION = 420;
const INDICATOR_FADE_IN = 110;
const INDICATOR_FADE_OUT = 220;

const formatScrubTime = (sec: number): string => {
  const safe = Math.max(0, Math.floor(sec));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  const pad = (n: number) => (n < 10 ? `0${n}` : `${n}`);
  return hrs > 0 ? `${hrs}:${pad(mins)}:${pad(secs)}` : `${pad(mins)}:${pad(secs)}`;
};

const Ripple = React.memo(
  ({
    visible,
    isLeft,
    totalTime,
    tapPosition,
  }: {
    visible: boolean;
    isLeft: boolean;
    totalTime: number;
    tapPosition: { x: number; y: number } | null;
  }) => {
    const outerProgress = useSharedValue(0);
    const innerProgress = useSharedValue(0);
    const badgeScale = useSharedValue(0.82);
    const badgeOpacity = useSharedValue(0);

    useEffect(() => {
      cancelAnimation(outerProgress);
      cancelAnimation(innerProgress);
      cancelAnimation(badgeScale);
      cancelAnimation(badgeOpacity);

      if (visible) {
        outerProgress.value = 0;
        innerProgress.value = 0;
        badgeScale.value = 0.82;
        badgeOpacity.value = 0;

        outerProgress.value = withTiming(1, {
          duration: 480,
          easing: Easing.out(Easing.cubic),
        });
        innerProgress.value = withDelay(
          75,
          withTiming(1, {
            duration: 440,
            easing: Easing.out(Easing.cubic),
          }),
        );
        badgeScale.value = withSpring(1, {
          damping: 11,
          stiffness: 280,
          mass: 0.72,
        });
        badgeOpacity.value = withSequence(
          withTiming(1, { duration: 100 }),
          withDelay(180, withTiming(0, { duration: 200 })),
        );
      } else {
        outerProgress.value = 0;
        innerProgress.value = 0;
        badgeScale.value = 0.82;
        badgeOpacity.value = 0;
      }
    }, [visible, totalTime, outerProgress, innerProgress, badgeScale, badgeOpacity]);

    const outerRingStyle = useAnimatedStyle(() => ({
      opacity: (1 - outerProgress.value) * 0.82,
      transform: [{ scale: 0.28 + outerProgress.value * 1.42 }],
    }));

    const innerRingStyle = useAnimatedStyle(() => ({
      opacity: (1 - innerProgress.value) * 0.7,
      transform: [{ scale: 0.22 + innerProgress.value * 1.15 }],
    }));

    const contentRippleStyle = useAnimatedStyle(() => ({
      opacity: badgeOpacity.value,
      transform: [{ scale: badgeScale.value }],
    }));

    const accentColor = isLeft ? '#F59E0B' : '#38BDF8';
    const ringBorderColor = isLeft
      ? 'rgba(251, 191, 36, 0.78)'
      : 'rgba(125, 211, 252, 0.85)';

    if (!visible) {
      return null;
    }

    const ringCenterStyle = tapPosition
      ? {
          left: tapPosition.x - 84,
          top: tapPosition.y - 84,
        }
      : {
          top: '50%' as const,
          marginTop: -84,
          left: isLeft ? ('22%' as const) : undefined,
          right: isLeft ? undefined : ('22%' as const),
          marginLeft: isLeft ? -84 : 0,
          marginRight: isLeft ? 0 : -84,
        };

    return (
      <View
        style={{
          position: 'absolute',
          top: 0,
          right: 0,
          bottom: 0,
          left: 0,
          zIndex: 999,
        }}
        pointerEvents="none">
        {/* Outer radial translucent water ripple */}
        <Animated.View
          style={[
            {
              position: 'absolute',
              width: 168,
              height: 168,
              borderRadius: 84,
              backgroundColor: 'rgba(224, 242, 254, 0.14)',
              borderWidth: 1.5,
              borderColor: ringBorderColor,
            },
            ringCenterStyle,
            outerRingStyle,
          ]}
        />
        {/* Inner white-cyan specular water ripple */}
        <Animated.View
          style={[
            {
              position: 'absolute',
              width: 168,
              height: 168,
              borderRadius: 84,
              borderWidth: 1.5,
              borderColor: 'rgba(255, 255, 255, 0.72)',
            },
            ringCenterStyle,
            innerRingStyle,
          ]}
        />
        {/* Floating water-drop seek badge */}
        <Animated.View
          style={[
            {
              position: 'absolute',
              top: '50%',
              marginTop: -24,
              left: isLeft ? '22%' : undefined,
              right: isLeft ? undefined : '22%',
              marginLeft: isLeft ? -48 : 0,
              marginRight: isLeft ? 0 : -48,
              paddingHorizontal: 15,
              paddingVertical: 10,
              borderRadius: 999,
              overflow: 'hidden',
              backgroundColor: 'rgba(15, 23, 42, 0.44)',
              borderWidth: 1,
              borderColor: 'rgba(255, 255, 255, 0.34)',
              flexDirection: 'row',
              justifyContent: 'center',
              alignItems: 'center',
              gap: 6,
            },
            contentRippleStyle,
          ]}>
          <LinearGradient
            colors={['rgba(255, 255, 255, 0.24)', 'rgba(255, 255, 255, 0.03)']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={{
              position: 'absolute',
              top: 0,
              left: 0,
              right: 0,
              bottom: 0,
            }}
          />
          {isLeft && <Ionicons name="play-back" size={16} color={accentColor} />}
          {!isNaN(totalTime) && totalTime > 0 && (
            <Text
              style={{
                color: '#F8FAFC',
                fontSize: 16,
                fontWeight: '800',
                fontVariant: ['tabular-nums'],
              }}>
              {isLeft ? `-${Math.floor(totalTime)}s` : `+${Math.floor(totalTime)}s`}
            </Text>
          )}
          {!isLeft && <Ionicons name="play-forward" size={16} color={accentColor} />}
        </Animated.View>
      </View>
    );
  },
);

const ControlOverlay = React.memo(
  ({
    value,
    isVisible,
    isVolume,
    maximum = 1,
  }: {
    value: number;
    isVisible: boolean;
    isVolume: boolean;
    maximum?: number;
  }) => {
    const opacity = useSharedValue(0);
    const scale = useSharedValue(0.92);
    const [mounted, setMounted] = useState(isVisible);
    const unmountRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    useEffect(() => {
      if (unmountRef.current) {
        clearTimeout(unmountRef.current);
        unmountRef.current = null;
      }
      cancelAnimation(opacity);
      cancelAnimation(scale);

      if (isVisible) {
        setMounted(true);
        opacity.value = withTiming(1, { duration: INDICATOR_FADE_IN });
        scale.value = withSpring(1, { damping: 12, stiffness: 280, mass: 0.75 });
      } else {
        opacity.value = withTiming(0, { duration: INDICATOR_FADE_OUT });
        scale.value = withTiming(0.92, { duration: INDICATOR_FADE_OUT });
        unmountRef.current = setTimeout(() => {
          setMounted(false);
          unmountRef.current = null;
        }, INDICATOR_FADE_OUT);
      }
    }, [isVisible, opacity, scale]);

    useEffect(
      () => () => {
        if (unmountRef.current) {
          clearTimeout(unmountRef.current);
        }
      },
      [],
    );

    const fadeStyle = useAnimatedStyle(
      () => ({
        opacity: opacity.value,
        transform: [{ scale: scale.value }],
      }),
      [],
    );

    const fillColor = isVolume
      ? value > 1
        ? '#F43F5E'
        : '#38BDF8'
      : '#F59E0B';
    const fillGradient: [string, string] = isVolume
      ? value > 1
        ? ['#F59E0B', '#F43F5E']
        : ['#10B981', '#0EA5E9']
      : ['#FACC15', '#F59E0B'];

    const iconName = useMemo<React.ComponentProps<typeof Ionicons>['name']>(() => {
      if (isVolume) {
        return value <= 0.01
          ? 'volume-mute'
          : value < 0.3
            ? 'volume-low'
            : value < 0.7
              ? 'volume-medium'
              : 'volume-high';
      }
      return 'sunny';
    }, [isVolume, value]);

    if (!mounted) return null;

    const pct = Math.round(Math.max(0, Math.min(1, value / maximum)) * 100);
    const hasBoostZone = isVolume && maximum > 1;

    return (
      <Animated.View
        style={[
          {
            position: 'absolute',
            top: '50%',
            marginTop: -108,
            left: isVolume ? '6%' : undefined,
            right: isVolume ? undefined : '6%',
            borderRadius: 28,
            width: 56,
            paddingHorizontal: 8,
            paddingVertical: 14,
            alignItems: 'center',
            zIndex: 1000,
            overflow: 'hidden',
            backgroundColor: 'rgba(15, 23, 42, 0.42)',
            borderWidth: 1,
            borderColor: 'rgba(255, 255, 255, 0.32)',
            shadowColor: fillColor,
            shadowOffset: { width: 0, height: 6 },
            shadowOpacity: 0.32,
            shadowRadius: 14,
            elevation: 8,
          },
          fadeStyle,
        ]}>
        <LinearGradient
          colors={['rgba(255, 255, 255, 0.24)', 'rgba(255, 255, 255, 0.03)']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
          }}
        />
        <Text
          style={{
            color: '#F8FAFC',
            marginBottom: 10,
            fontSize: 12,
            fontWeight: '800',
            fontVariant: ['tabular-nums'],
          }}>
          {Math.round(value * 100)}%
        </Text>
        <View
          style={{
            width: 9,
            height: 124,
            borderRadius: 999,
            overflow: 'hidden',
            justifyContent: 'flex-end',
            backgroundColor: 'rgba(255, 255, 255, 0.16)',
            borderWidth: 0.75,
            borderColor: 'rgba(255, 255, 255, 0.24)',
          }}>
          <View
            style={{
              width: '100%',
              height: `${pct}%` as `${number}%`,
              borderRadius: 999,
              overflow: 'hidden',
            }}>
            <LinearGradient
              colors={fillGradient}
              start={{ x: 0, y: 1 }}
              end={{ x: 0, y: 0 }}
              style={{ flex: 1 }}
            />
            <View
              style={{
                position: 'absolute',
                top: 0,
                left: 0,
                right: 0,
                height: 2,
                backgroundColor: 'rgba(255, 255, 255, 0.85)',
              }}
            />
          </View>
          {hasBoostZone ? (
            <View
              pointerEvents="none"
              style={{
                position: 'absolute',
                left: 0,
                right: 0,
                bottom: `${Math.round((1 / maximum) * 100)}%` as `${number}%`,
                height: 1.5,
                backgroundColor: 'rgba(255, 255, 255, 0.75)',
              }}
            />
          ) : null}
        </View>
        <View style={{ marginTop: 10 }}>
          <Ionicons name={iconName} size={20} color={fillColor} />
        </View>
      </Animated.View>
    );
  },
);

const Gestures = ({
  maxVolume,
  onVolumeBoostChange,
  forward,
  rewind,
  togglePlayPause,
  toggleControls,
  doubleTapTime,
  tapActionTimeout,
  tapAnywhereToPause,
  rewindTime = 10,
  showControls = false,
  seekButtonsEnabled = false,
  seekEnabled = true,
  disableGesture,
  baseRate = 1,
  setPlayback,
  clearControlTimeout,
  setControlTimeout,
  zoomScale,
  zoomStartScale,
  onSkipFeedback,
  holdSpeedRate = 2.0,
  enableBrightnessGesture = true,
  enableVolumeGesture = true,
  enableHorizontalSeekGesture = true,
  enableHoldSpeedGesture = true,
  enablePinchToZoom = true,
  onPinchZoomSnap,
  aspectMode,
  currentTime = 0,
  duration = 0,
  onScrubSeek,
  fullSurface = false,
}: GesturesProps) => {
  const baseRateRef = useRef(baseRate);
  baseRateRef.current = baseRate;

  const [rippleVisible, setRippleVisible] = useState(false);
  const [isLeftRipple, setIsLeftRipple] = useState(false);
  const [rippleTapPos, setRippleTapPos] = useState<{ x: number; y: number } | null>(null);
  const [totalSkipTime, setTotalSkipTime] = useState(0);
  const [displayVolume, setDisplayVolume] = useState(0);
  const [displayBrightness, setDisplayBrightness] = useState(0);
  const [isVolumeVisible, setIsVolumeVisible] = useState(false);
  const [isBrightnessVisible, setIsBrightnessVisible] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [toastAccent, setToastAccent] = useState<'speed' | 'zoom'>('speed');
  const [toastIcon, setToastIcon] = useState<React.ComponentProps<typeof Ionicons>['name']>('play-forward');
  const [scrubOverlay, setScrubOverlay] = useState<{
    visible: boolean;
    targetSec: number;
    deltaSec: number;
  }>({ visible: false, targetSec: 0, deltaSec: 0 });

  const { width: SCREEN_WIDTH } = useWindowDimensions();

  const initialTapPosition = useRef({ x: 0, y: 0 });
  const isDoubleTapRef = useRef(false);
  const currentSideRef = useRef<'left' | 'right' | null>(null);
  const tapCountRef = useRef(0);
  const skipTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const rippleHideRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const toastHideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastTapTimeRef = useRef(0);
  const originalSettings = useRef({ volume: 0, brightness: 0 });
  const longPressTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const touchStartPosRef = useRef<{ x: number; y: number } | null>(null);
  const is2xActiveRef = useRef(false);
  const pinchSnappedFillRef = useRef(aspectMode === 'fill');

  useEffect(() => {
    if (aspectMode !== undefined) {
      pinchSnappedFillRef.current = aspectMode === 'fill';
    }
  }, [aspectMode]);

  const gestureWidth = useSharedValue(0);
  const volumeValue = useSharedValue(0);
  const brightnessValue = useSharedValue(0);
  const startVolume = useSharedValue(0);
  const startBrightness = useSharedValue(0);
  const toastOpacity = useSharedValue(0);
  const toastScale = useSharedValue(0.8);
  const is2xActiveShared = useSharedValue(false);
  const isPanActive = useSharedValue(false);
  const pinchActiveShared = useSharedValue(false);
  const panAxis = useSharedValue<'none' | 'horizontal' | 'brightness' | 'volume'>('none');
  const currentTimeShared = useSharedValue(currentTime);
  const durationShared = useSharedValue(duration);
  const scrubStartSecShared = useSharedValue(0);
  const scrubTargetSecShared = useSharedValue(0);

  useEffect(() => {
    currentTimeShared.value = currentTime;
  }, [currentTime, currentTimeShared]);

  useEffect(() => {
    durationShared.value = duration;
  }, [duration, durationShared]);

  const toastAnimatedStyle = useAnimatedStyle(
    () => ({
      opacity: toastOpacity.value,
      transform: [
        { scale: toastScale.value },
        { translateY: (1 - toastOpacity.value) * -6 },
      ] as any,
    }),
    [],
  );

  const showGlassToast = useCallback(
    (
      label: string,
      accent: 'speed' | 'zoom',
      autoHideMs?: number,
      icon?: React.ComponentProps<typeof Ionicons>['name'],
    ) => {
      if (toastHideTimerRef.current) {
        clearTimeout(toastHideTimerRef.current);
        toastHideTimerRef.current = null;
      }
      setToastAccent(accent);
      setToastIcon(icon ?? (accent === 'speed' ? 'play-forward' : 'expand-outline'));
      setToastMessage(label);
      toastScale.value = 0.78;
      toastOpacity.value = withTiming(1, { duration: 140 });
      toastScale.value = withSpring(1, {
        damping: 10,
        stiffness: 280,
        mass: 0.72,
      });
      if (autoHideMs && autoHideMs > 0) {
        toastHideTimerRef.current = setTimeout(() => {
          toastScale.value = withTiming(0.88, { duration: 160 });
          toastOpacity.value = withTiming(0, { duration: 180 }, finished => {
            if (finished) {
              runOnJS(setToastMessage)(null);
            }
          });
        }, autoHideMs);
      }
    },
    [toastOpacity, toastScale],
  );

  const hideToast = useCallback(() => {
    if (toastHideTimerRef.current) {
      clearTimeout(toastHideTimerRef.current);
      toastHideTimerRef.current = null;
    }
    toastScale.value = withTiming(0.86, { duration: 150 });
    toastOpacity.value = withTiming(0, { duration: 150 }, finished => {
      if (finished) {
        runOnJS(setToastMessage)(null);
      }
    });
  }, [toastOpacity, toastScale]);

  const start2x = useCallback(() => {
    if (
      disableGesture ||
      showControls ||
      isPanActive.value ||
      !enableHoldSpeedGesture
    ) {
      return;
    }
    if (settingsStorage.isHapticFeedbackEnabled()) {
      ReactNativeHapticFeedback.trigger('impactMedium', {
        enableVibrateFallback: true,
        ignoreAndroidSystemSettings: false,
      });
    }
    is2xActiveRef.current = true;
    is2xActiveShared.value = true;
    setPlayback(holdSpeedRate);
    showGlassToast(`${holdSpeedRate.toFixed(1)}x Speed`, 'speed', undefined, 'play-forward');
  }, [
    disableGesture,
    showControls,
    enableHoldSpeedGesture,
    holdSpeedRate,
    setPlayback,
    showGlassToast,
    isPanActive,
    is2xActiveShared,
  ]);

  const cancel2x = useCallback(() => {
    if (longPressTimeoutRef.current) {
      clearTimeout(longPressTimeoutRef.current);
      longPressTimeoutRef.current = null;
    }
    touchStartPosRef.current = null;
    is2xActiveShared.value = false;
    if (is2xActiveRef.current) {
      is2xActiveRef.current = false;
      setPlayback(baseRateRef.current);
      hideToast();
    }
  }, [hideToast, setPlayback, is2xActiveShared]);

  const handleTouchDown = useCallback(
    (x: number, y: number) => {
      if (disableGesture || showControls || !enableHoldSpeedGesture) return;
      cancel2x();
      touchStartPosRef.current = { x, y };
      longPressTimeoutRef.current = setTimeout(() => {
        start2x();
      }, 420);
    },
    [disableGesture, showControls, enableHoldSpeedGesture, cancel2x, start2x],
  );

  const handleTouchMove = useCallback(
    (x: number, y: number) => {
      if (is2xActiveRef.current) return;
      if (!touchStartPosRef.current) return;
      const dx = Math.abs(x - touchStartPosRef.current.x);
      const dy = Math.abs(y - touchStartPosRef.current.y);
      if (dx > 8 || dy > 8) {
        cancel2x();
      }
    },
    [cancel2x],
  );

  const handleTouchUp = useCallback(() => {
    cancel2x();
  }, [cancel2x]);

  const resetState = useCallback(() => {
    isDoubleTapRef.current = false;
    currentSideRef.current = null;
    tapCountRef.current = 0;
    lastTapTimeRef.current = 0;
    if (skipTimeoutRef.current) {
      clearTimeout(skipTimeoutRef.current);
      skipTimeoutRef.current = null;
    }
  }, []);

  const handleSkip = useCallback(() => {
    const side = currentSideRef.current;
    const count = Number(tapCountRef.current) - 1;
    const baseTime = Number(rewindTime);
    const skipTime = baseTime * count;

    if (!isNaN(skipTime) && skipTime > 0) {
      if (side === 'left') {
        rewind(skipTime);
      } else if (side === 'right') {
        forward(skipTime);
      }
    }

    resetState();
    onSkipFeedback?.(side ?? 'right', 0);
    if (rippleHideRef.current) {
      clearTimeout(rippleHideRef.current);
    }
    rippleHideRef.current = setTimeout(() => {
      setRippleVisible(false);
      setTotalSkipTime(0);
      rippleHideRef.current = null;
    }, RIPPLE_FADE_DURATION);
    setControlTimeout();
  }, [
    rewindTime,
    rewind,
    forward,
    resetState,
    setControlTimeout,
    onSkipFeedback,
  ]);

  const handleTap = useCallback(
    (touchX: number, touchY: number, side: 'left' | 'right') => {
      if (!seekEnabled) {
        if (tapActionTimeout.current) clearTimeout(tapActionTimeout.current);
        tapActionTimeout.current = setTimeout(() => {
          if (tapAnywhereToPause) togglePlayPause();
          else toggleControls();
        }, doubleTapTime);
        return;
      }

      clearControlTimeout();
      const now = Date.now();
      if (now - lastTapTimeRef.current > 500) {
        resetState();
      }

      if (!isDoubleTapRef.current) {
        isDoubleTapRef.current = true;
        initialTapPosition.current = { x: touchX, y: touchY };
        currentSideRef.current = side;
        tapCountRef.current = 1;
        lastTapTimeRef.current = now;

        tapActionTimeout.current = setTimeout(() => {
          if (tapAnywhereToPause) {
            togglePlayPause();
          } else {
            toggleControls();
          }
          resetState();
        }, doubleTapTime);
      } else {
        if (tapActionTimeout.current) {
          clearTimeout(tapActionTimeout.current);
          tapActionTimeout.current = null;
        }

        if (currentSideRef.current === side) {
          tapCountRef.current += 1;
          lastTapTimeRef.current = now;

          if (settingsStorage.isHapticFeedbackEnabled()) {
            ReactNativeHapticFeedback.trigger('impactLight', {
              enableVibrateFallback: true,
              ignoreAndroidSystemSettings: false,
            });
          }

          const count = Number(tapCountRef.current) - 1;
          const baseTime = Number(rewindTime);
          const newSkipTime = baseTime * count;

          if (seekButtonsEnabled) {
            onSkipFeedback?.(side, newSkipTime);
          } else {
            if (rippleHideRef.current) {
              clearTimeout(rippleHideRef.current);
              rippleHideRef.current = null;
            }
            setTotalSkipTime(newSkipTime);
            setIsLeftRipple(side === 'left');
            setRippleTapPos({ x: touchX, y: touchY });
            setRippleVisible(true);
          }

          if (skipTimeoutRef.current) {
            clearTimeout(skipTimeoutRef.current);
          }
          skipTimeoutRef.current = setTimeout(handleSkip, 340);
        } else {
          resetState();
          isDoubleTapRef.current = true;
          initialTapPosition.current = { x: touchX, y: touchY };
          currentSideRef.current = side;
          tapCountRef.current = 1;
          lastTapTimeRef.current = now;

          tapActionTimeout.current = setTimeout(() => {
            resetState();
          }, doubleTapTime);
        }
      }
    },
    [
      resetState,
      tapAnywhereToPause,
      togglePlayPause,
      toggleControls,
      doubleTapTime,
      rewindTime,
      handleSkip,
      clearControlTimeout,
      onSkipFeedback,
      seekButtonsEnabled,
      seekEnabled,
      tapActionTimeout,
    ],
  );

  const lastSystemVolume = useRef<number | null>(null);
  const updateSystemVolume = useCallback(
    (newVolume: number) => {
      const { level, system, boost } = getPlayerVolumeLevels(newVolume, maxVolume);
      if (lastSystemVolume.current !== system) {
        lastSystemVolume.current = system;
        VolumeManager.setVolume(system).catch(() => {});
      }
      onVolumeBoostChange(boost);
      setDisplayVolume(level);
    },
    [maxVolume, onVolumeBoostChange],
  );

  useEffect(() => {
    if (volumeValue.value > maxVolume) {
      volumeValue.value = maxVolume;
      updateSystemVolume(maxVolume);
    }
  }, [maxVolume, updateSystemVolume, volumeValue]);

  useEffect(() => {
    const listener = VolumeManager.addVolumeListener(({ volume: system }) => {
      if (isPanActive.value) return;
      lastSystemVolume.current = system;
      if (system >= 1 && volumeValue.value > 1) return;
      volumeValue.value = system;
      setDisplayVolume(system);
      onVolumeBoostChange(1);
    });
    return () => listener.remove();
  }, [isPanActive, onVolumeBoostChange, volumeValue]);

  const updateSystemBrightness = useCallback((newBrightness: number) => {
    const clampedBrightness = Math.max(0, Math.min(1, newBrightness));
    Brightness.setBrightnessAsync(clampedBrightness);
    setDisplayBrightness(clampedBrightness);
  }, []);

  const updateScrubBadge = useCallback(
    (visible: boolean, targetSec: number, deltaSec: number) => {
      setScrubOverlay({ visible, targetSec, deltaSec });
    },
    [],
  );

  const commitHorizontalScrub = useCallback(
    (targetSec: number) => {
      setScrubOverlay(prev => (prev.visible ? { ...prev, visible: false } : prev));
      if (typeof onScrubSeek === 'function') {
        onScrubSeek(targetSec);
      } else {
        const diff = targetSec - currentTimeShared.value;
        if (diff > 0.5) {
          forward(Math.round(diff));
        } else if (diff < -0.5) {
          rewind(Math.round(-diff));
        }
      }
      setControlTimeout();
    },
    [onScrubSeek, currentTimeShared, forward, rewind, setControlTimeout],
  );

  const handlePinchFinalize = useCallback(
    (finalScale: number) => {
      if (finalScale > 1.14 && !pinchSnappedFillRef.current) {
        pinchSnappedFillRef.current = true;
        onPinchZoomSnap?.('fill');
        showGlassToast('Fill (Crop)', 'zoom', 950, 'expand-outline');
      } else if (finalScale < 0.92 && pinchSnappedFillRef.current) {
        pinchSnappedFillRef.current = false;
        onPinchZoomSnap?.('fit');
        showGlassToast('Fit to Screen', 'zoom', 950, 'contract-outline');
      }
    },
    [onPinchZoomSnap, showGlassToast],
  );

  const panGesture = useMemo(
    () =>
      Gesture.Pan()
        .enabled(!disableGesture)
        .maxPointers(1)
        .minDistance(12)
        .onTouchesDown(event => {
          'worklet';
          if (event.allTouches && event.allTouches.length > 1) {
            runOnJS(cancel2x)();
            return;
          }
          isPanActive.value = false;
          is2xActiveShared.value = false;
          panAxis.value = 'none';
          if (event.allTouches && event.allTouches.length === 1) {
            runOnJS(handleTouchDown)(
              event.allTouches[0].x,
              event.allTouches[0].y,
            );
          }
        })
        .onTouchesMove(event => {
          'worklet';
          if (event.allTouches && event.allTouches.length === 1) {
            runOnJS(handleTouchMove)(
              event.allTouches[0].x,
              event.allTouches[0].y,
            );
          } else if (event.allTouches && event.allTouches.length > 1) {
            runOnJS(cancel2x)();
          }
        })
        .onTouchesUp(() => {
          'worklet';
          runOnJS(handleTouchUp)();
        })
        .onTouchesCancelled(() => {
          'worklet';
          runOnJS(handleTouchUp)();
        })
        .onStart(event => {
          'worklet';
          if (
            is2xActiveShared.value ||
            pinchActiveShared.value ||
            event.numberOfPointers > 1
          ) {
            return;
          }
          isPanActive.value = true;
          runOnJS(cancel2x)();

          const absX = Math.abs(event.translationX);
          const absY = Math.abs(event.translationY);

          if (
            absX > absY * 1.15 &&
            enableHorizontalSeekGesture &&
            seekEnabled &&
            durationShared.value > 0
          ) {
            panAxis.value = 'horizontal';
            scrubStartSecShared.value = currentTimeShared.value;
            scrubTargetSecShared.value = currentTimeShared.value;
            runOnJS(clearControlTimeout)();
            return;
          }

          const isLeftSide = event.x < (gestureWidth.value || SCREEN_WIDTH) / 2;
          if (isLeftSide && enableBrightnessGesture) {
            panAxis.value = 'brightness';
            startBrightness.value = brightnessValue.value;
            runOnJS(setIsBrightnessVisible)(true);
          } else if (!isLeftSide && enableVolumeGesture) {
            panAxis.value = 'volume';
            startVolume.value = volumeValue.value;
            runOnJS(setIsVolumeVisible)(true);
          } else {
            panAxis.value = 'none';
          }
        })
        .onUpdate(event => {
          'worklet';
          if (is2xActiveShared.value || !isPanActive.value) {
            return;
          }

          if (panAxis.value === 'horizontal') {
            const width = Math.max(240, gestureWidth.value || SCREEN_WIDTH);
            const dur = durationShared.value;
            if (dur <= 0) return;
            const spanSeconds = Math.min(180, Math.max(45, dur * 0.45));
            const rawDelta = (event.translationX / width) * spanSeconds;
            const target = Math.max(
              0,
              Math.min(dur, scrubStartSecShared.value + rawDelta),
            );
            scrubTargetSecShared.value = target;
            runOnJS(updateScrubBadge)(
              true,
              target,
              target - scrubStartSecShared.value,
            );
            return;
          }

          const change = -event.translationY / SWIPE_RANGE;
          if (panAxis.value === 'brightness') {
            const newBrightness = Math.max(
              0,
              Math.min(1, startBrightness.value + change),
            );
            brightnessValue.value = newBrightness;
            runOnJS(updateSystemBrightness)(newBrightness);
          } else if (panAxis.value === 'volume') {
            const newVolume = Math.max(
              0,
              Math.min(maxVolume, startVolume.value + change),
            );
            volumeValue.value = newVolume;
            runOnJS(updateSystemVolume)(newVolume);
          }
        })
        .onEnd(() => {
          'worklet';
          if (panAxis.value === 'horizontal') {
            const target = scrubTargetSecShared.value;
            panAxis.value = 'none';
            runOnJS(commitHorizontalScrub)(target);
          }
        })
        .onFinalize(() => {
          'worklet';
          if (panAxis.value === 'horizontal') {
            runOnJS(updateScrubBadge)(false, 0, 0);
          }
          panAxis.value = 'none';
          isPanActive.value = false;
          is2xActiveShared.value = false;
          runOnJS(handleTouchUp)();
          runOnJS(setIsVolumeVisible)(false);
          runOnJS(setIsBrightnessVisible)(false);
        }),
    [
      SCREEN_WIDTH,
      gestureWidth,
      disableGesture,
      is2xActiveShared,
      isPanActive,
      pinchActiveShared,
      panAxis,
      enableBrightnessGesture,
      enableVolumeGesture,
      enableHorizontalSeekGesture,
      seekEnabled,
      currentTimeShared,
      durationShared,
      scrubStartSecShared,
      scrubTargetSecShared,
      clearControlTimeout,
      handleTouchDown,
      handleTouchMove,
      handleTouchUp,
      cancel2x,
      updateSystemBrightness,
      updateSystemVolume,
      updateScrubBadge,
      commitHorizontalScrub,
      maxVolume,
    ],
  );

  useEffect(() => {
    let mounted = true;
    Promise.all([
      VolumeManager.getVolume(),
      Brightness.getBrightnessAsync(),
    ])
      .then(([currentVolume, currentBrightness]) => {
        if (!mounted) return;
        originalSettings.current = {
          volume: currentVolume.volume,
          brightness: currentBrightness,
        };
        volumeValue.value = currentVolume.volume;
        lastSystemVolume.current = currentVolume.volume;
        brightnessValue.value = currentBrightness;
        setDisplayVolume(currentVolume.volume);
        setDisplayBrightness(currentBrightness);
      })
      .catch(() => {});

    return () => {
      mounted = false;
    };
  }, [brightnessValue, volumeValue]);

  useEffect(() => {
    return () => {
      if (skipTimeoutRef.current) clearTimeout(skipTimeoutRef.current);
      if (rippleHideRef.current) clearTimeout(rippleHideRef.current);
      if (tapActionTimeout.current) clearTimeout(tapActionTimeout.current);
      if (longPressTimeoutRef.current) clearTimeout(longPressTimeoutRef.current);
      if (toastHideTimerRef.current) clearTimeout(toastHideTimerRef.current);
    };
  }, [tapActionTimeout]);

  const containerStyle = useMemo(
    () => ({
      width: '100%' as const,
      height: fullSurface ? ('100%' as const) : ('70%' as const),
    }),
    [fullSurface],
  );

  const handleGestureLayout = useCallback(
    (event: LayoutChangeEvent) => {
      gestureWidth.value = event.nativeEvent.layout.width;
    },
    [gestureWidth],
  );

  const pinchGesture = useMemo(
    () =>
      Gesture.Pinch()
        .enabled(enablePinchToZoom && !disableGesture)
        .shouldCancelWhenOutside(false)
        .onStart(event => {
          'worklet';
          if (
            isPanActive.value ||
            is2xActiveShared.value ||
            event.numberOfPointers < 2
          ) {
            pinchActiveShared.value = false;
            return;
          }
          pinchActiveShared.value = true;
          zoomStartScale.value = zoomScale.value;
          runOnJS(cancel2x)();
          runOnJS(clearControlTimeout)();
        })
        .onUpdate(event => {
          'worklet';
          if (
            !pinchActiveShared.value ||
            isPanActive.value ||
            event.numberOfPointers < 2
          ) {
            return;
          }
          zoomScale.value = Math.max(
            0.8,
            Math.min(2.5, zoomStartScale.value * event.scale),
          );
        })
        .onFinalize(() => {
          'worklet';
          const wasPinch = pinchActiveShared.value;
          pinchActiveShared.value = false;
          if (!wasPinch) {
            return;
          }
          const currentScale = zoomScale.value;
          if (currentScale < 1.08) {
            zoomScale.value = withTiming(1, { duration: 160 });
          }
          zoomStartScale.value = currentScale < 1.08 ? 1 : currentScale;
          runOnJS(handlePinchFinalize)(currentScale);
          runOnJS(setControlTimeout)();
        }),
    [
      enablePinchToZoom,
      disableGesture,
      isPanActive,
      is2xActiveShared,
      pinchActiveShared,
      cancel2x,
      clearControlTimeout,
      setControlTimeout,
      zoomScale,
      zoomStartScale,
      handlePinchFinalize,
    ],
  );

  const tapGesture = useMemo(
    () =>
      Gesture.Tap()
        .enabled(true)
        .maxDuration(250)
        .maxDistance(14)
        .onEnd((event, success) => {
          'worklet';
          if (success && !is2xActiveShared.value && !pinchActiveShared.value) {
            const side =
              event.x < (gestureWidth.value || SCREEN_WIDTH) / 2
                ? 'left'
                : 'right';
            runOnJS(handleTap)(event.x, event.y, side);
          }
        }),
    [SCREEN_WIDTH, gestureWidth, handleTap, is2xActiveShared, pinchActiveShared],
  );

  const composedGesture = useMemo(
    () => Gesture.Race(pinchGesture, Gesture.Simultaneous(panGesture, tapGesture)),
    [panGesture, pinchGesture, tapGesture],
  );

  const deltaRounded = Math.round(scrubOverlay.deltaSec);
  const deltaSign = deltaRounded >= 0 ? '+' : '-';
  const deltaText = `(${deltaSign}${formatScrubTime(Math.abs(deltaRounded))})`;

  return (
    <>
      <View style={containerStyle}>
        <GestureDetector gesture={composedGesture}>
          <View
            style={{
              position: 'relative',
              width: '100%',
              height: '100%',
              flexDirection: 'row',
            }}
            onLayout={handleGestureLayout}
          />
        </GestureDetector>
      </View>

      <View
        style={{
          position: 'absolute',
          top: 0,
          right: 0,
          bottom: 0,
          left: 0,
          zIndex: 100000,
        }}
        pointerEvents="none">
        <Ripple
          visible={rippleVisible && isLeftRipple}
          isLeft={true}
          totalTime={totalSkipTime}
          tapPosition={rippleTapPos}
        />
        <Ripple
          visible={rippleVisible && !isLeftRipple}
          isLeft={false}
          totalTime={totalSkipTime}
          tapPosition={rippleTapPos}
        />

        {toastMessage ? (
          <Animated.View
            style={[
              {
                position: 'absolute',
                width: '100%',
                top: 38,
                justifyContent: 'center',
                alignItems: 'center',
                paddingHorizontal: 12,
                zIndex: 1200,
              },
              toastAnimatedStyle,
            ]}>
            <View
              style={{
                borderRadius: 999,
                overflow: 'hidden',
                paddingHorizontal: 18,
                paddingVertical: 8,
                flexDirection: 'row',
                alignItems: 'center',
                gap: 7,
                backgroundColor: 'rgba(15, 23, 42, 0.44)',
                borderWidth: 1,
                borderColor: 'rgba(255, 255, 255, 0.36)',
                shadowColor: toastAccent === 'speed' ? '#10B981' : '#0EA5E9',
                shadowOffset: { width: 0, height: 6 },
                shadowOpacity: 0.38,
                shadowRadius: 12,
                elevation: 8,
              }}>
              <LinearGradient
                colors={
                  toastAccent === 'speed'
                    ? ['rgba(16, 185, 129, 0.30)', 'rgba(14, 165, 233, 0.22)']
                    : ['rgba(14, 165, 233, 0.28)', 'rgba(6, 182, 212, 0.16)']
                }
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={{
                  position: 'absolute',
                  top: 0,
                  left: 0,
                  right: 0,
                  bottom: 0,
                }}
              />
              <Ionicons
                name={toastIcon}
                size={15}
                color={toastAccent === 'speed' ? '#34D399' : '#38BDF8'}
              />
              <Text
                style={{
                  color: '#F8FAFC',
                  fontSize: 14,
                  fontWeight: '800',
                  letterSpacing: 0.3,
                  fontVariant: ['tabular-nums'],
                }}>
                {toastMessage}
              </Text>
            </View>
          </Animated.View>
        ) : null}

        {scrubOverlay.visible ? (
          <View
            style={{
              position: 'absolute',
              top: 0,
              left: 0,
              right: 0,
              bottom: 0,
              justifyContent: 'center',
              alignItems: 'center',
              zIndex: 1100,
            }}>
            <View
              style={{
                paddingHorizontal: 22,
                paddingVertical: 12,
                borderRadius: 24,
                overflow: 'hidden',
                backgroundColor: 'rgba(15, 23, 42, 0.44)',
                borderWidth: 1,
                borderColor: 'rgba(255, 255, 255, 0.34)',
                alignItems: 'center',
              }}>
              <LinearGradient
                colors={['rgba(14, 165, 233, 0.24)', 'rgba(16, 185, 129, 0.14)']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={{
                  position: 'absolute',
                  top: 0,
                  left: 0,
                  right: 0,
                  bottom: 0,
                }}
              />
              <Text
                style={{
                  color: '#F8FAFC',
                  fontSize: 22,
                  fontWeight: '800',
                  letterSpacing: 0.5,
                  fontVariant: ['tabular-nums'],
                }}>
                {formatScrubTime(scrubOverlay.targetSec)}
              </Text>
              <Text
                style={{
                  marginTop: 2,
                  color: deltaRounded >= 0 ? '#34D399' : '#FB7185',
                  fontSize: 13,
                  fontWeight: '700',
                  fontVariant: ['tabular-nums'],
                }}>
                {deltaText}
              </Text>
            </View>
          </View>
        ) : null}

        <ControlOverlay
          value={displayVolume}
          maximum={maxVolume}
          isVisible={isVolumeVisible}
          isVolume={true}
        />
        <ControlOverlay
          value={displayBrightness}
          isVisible={isBrightnessVisible}
          isVolume={false}
        />
      </View>
    </>
  );
};

export default Gestures;
