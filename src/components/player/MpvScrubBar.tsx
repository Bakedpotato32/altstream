import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  findNodeHandle,
  Image,
  StyleSheet,
  Text,
  View,
  type LayoutChangeEvent,
} from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  runOnJS,
} from 'react-native-reanimated';
import {Gesture, GestureDetector} from 'react-native-gesture-handler';
import Ionicons from '@expo/vector-icons/Ionicons';
import LinearGradient from 'react-native-linear-gradient';
import type {SkipInterval} from '../../lib/providers/types';
import {
  normalizeAnySkipInterval,
  type NormalizedSkipInterval,
} from '../../lib/player/skipTimes';
import {isTV} from '../../lib/tv';
import {ALTSTREAM_SPRING} from '../ui/altstreamTheme';
import {BouncyPressable} from '../ui/BouncyPressable';
import {haptics} from '../ui/haptics';
import {WaterDropButton} from './WaterDropButton';
import {formatMpvTime, MPV_PALETTE, type MpvGlassTokens} from './mpvTheme';

const SCRUB_TRACK_SPRING = {
  damping: 12,
  stiffness: 280,
  mass: 0.75,
} as const;

interface MpvScrubBarProps {
  currentTime: number;
  duration: number;
  cachedDuration: number;
  isLive?: boolean;
  canSeek?: boolean;
  showTimeRemaining: boolean;
  seekIntervalSec?: number;
  nextFocusUp?: number | null;
  nextFocusDown?: number | null;
  onEntryHandle?: (handle: number | null) => void;
  onToggleTimer: () => void;
  onSeekCommit: (targetSec: number) => void;
  clearControlTimeout: () => void;
  resetControlTimeout: () => void;
  onInteraction?: () => void;
  skips?: Array<NormalizedSkipInterval | SkipInterval>;
  seekThumbnailUri?: string | null;
  tokens: MpvGlassTokens;
}

export const MpvScrubBar = ({
  currentTime,
  duration,
  cachedDuration,
  isLive = false,
  canSeek = true,
  showTimeRemaining,
  seekIntervalSec = 10,
  nextFocusUp,
  nextFocusDown,
  onEntryHandle,
  onToggleTimer,
  onSeekCommit,
  clearControlTimeout,
  resetControlTimeout,
  onInteraction,
  skips,
  seekThumbnailUri,
  tokens,
}: MpvScrubBarProps) => {
  const [barWidth, setBarWidth] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [dragRatio, setDragRatio] = useState<number | null>(null);
  const barWidthShared = useSharedValue(0);
  const thumbScale = useSharedValue(1);
  const thumbGlowOpacity = useSharedValue(0.35);
  const trackHeight = useSharedValue(4);
  const dragRatioRef = useRef<number | null>(null);
  const minusRef = useRef<View>(null);
  const plusRef = useRef<View>(null);
  const timerRef = useRef<View>(null);
  const [handles, setHandles] = useState<{
    minus?: number | null;
    plus?: number | null;
    timer?: number | null;
  }>({});

  const refreshHandles = useCallback(() => {
    if (!isTV) return;
    setHandles({
      minus: findNodeHandle(minusRef.current),
      plus: findNodeHandle(plusRef.current),
      timer: findNodeHandle(timerRef.current),
    });
  }, []);

  useEffect(() => {
    if (!isTV) return;
    const primary = handles.minus ?? handles.timer ?? null;
    onEntryHandle?.(primary ?? null);
  }, [handles.minus, handles.timer, onEntryHandle]);

  const safeDuration = Number.isFinite(duration) && duration > 0 ? duration : 0;
  const liveRatio =
    safeDuration > 0 ? Math.max(0, Math.min(1, currentTime / safeDuration)) : 0;
  const activeRatio =
    dragging && dragRatio !== null ? dragRatio : liveRatio;
  const cachedRatio =
    safeDuration > 0
      ? Math.max(activeRatio, Math.min(1, cachedDuration / safeDuration))
      : 0;

  const previewTimeSec =
    dragging && dragRatio !== null ? dragRatio * safeDuration : currentTime;

  const handleLayout = useCallback(
    (e: LayoutChangeEvent) => {
      const width = e.nativeEvent.layout.width;
      setBarWidth(width);
      barWidthShared.value = width;
    },
    [barWidthShared],
  );

  const startDrag = useCallback(
    (x: number) => {
      if (!canSeek || safeDuration <= 0 || isLive) return;
      onInteraction?.();
      clearControlTimeout();
      haptics.softSelect();
      const width = Math.max(1, barWidthShared.value || barWidth);
      const ratio = Math.max(0, Math.min(1, x / width));
      dragRatioRef.current = ratio;
      setDragRatio(ratio);
      setDragging(true);
    },
    [canSeek, safeDuration, isLive, onInteraction, clearControlTimeout, barWidthShared, barWidth],
  );

  const updateDrag = useCallback(
    (x: number) => {
      if (!canSeek || safeDuration <= 0 || isLive) return;
      const width = Math.max(1, barWidthShared.value || barWidth);
      const ratio = Math.max(0, Math.min(1, x / width));
      dragRatioRef.current = ratio;
      setDragRatio(ratio);
    },
    [canSeek, safeDuration, isLive, barWidthShared, barWidth],
  );

  const commitDrag = useCallback(
    (x: number) => {
      if (!canSeek || safeDuration <= 0 || isLive) {
        setDragging(false);
        setDragRatio(null);
        dragRatioRef.current = null;
        return;
      }
      const width = Math.max(1, barWidthShared.value || barWidth);
      const finalRatio = Math.max(0, Math.min(1, x / width));
      const targetSec = finalRatio * safeDuration;
      setDragging(false);
      setDragRatio(null);
      dragRatioRef.current = null;
      haptics.lightTap();
      onSeekCommit(targetSec);
      resetControlTimeout();
    },
    [canSeek, safeDuration, isLive, barWidthShared, barWidth, onSeekCommit, resetControlTimeout],
  );

  const panGesture = useMemo(
    () =>
      Gesture.Pan()
        .enabled(canSeek && !isLive)
        .minDistance(0)
        .onStart(e => {
          'worklet';
          thumbScale.value = withSpring(1.42, ALTSTREAM_SPRING.bouncy);
          thumbGlowOpacity.value = withSpring(0.95, SCRUB_TRACK_SPRING);
          trackHeight.value = withSpring(10, SCRUB_TRACK_SPRING);
          runOnJS(startDrag)(e.x);
        })
        .onUpdate(e => {
          'worklet';
          runOnJS(updateDrag)(e.x);
        })
        .onEnd(e => {
          'worklet';
          thumbScale.value = withSpring(1, ALTSTREAM_SPRING.bouncy);
          thumbGlowOpacity.value = withSpring(0.35, SCRUB_TRACK_SPRING);
          trackHeight.value = withSpring(4, SCRUB_TRACK_SPRING);
          runOnJS(commitDrag)(e.x);
        })
        .onFinalize(() => {
          'worklet';
          thumbScale.value = withSpring(1, ALTSTREAM_SPRING.bouncy);
          thumbGlowOpacity.value = withSpring(0.35, SCRUB_TRACK_SPRING);
          trackHeight.value = withSpring(4, SCRUB_TRACK_SPRING);
        }),
    [
      canSeek,
      isLive,
      thumbScale,
      thumbGlowOpacity,
      trackHeight,
      startDrag,
      updateDrag,
      commitDrag,
    ],
  );

  const tapGesture = useMemo(
    () =>
      Gesture.Tap()
        .enabled(canSeek && !isLive)
        .maxDistance(12)
        .onEnd(e => {
          'worklet';
          runOnJS(commitDrag)(e.x);
        }),
    [canSeek, isLive, commitDrag],
  );

  const scrubGesture = useMemo(
    () => Gesture.Race(panGesture, tapGesture),
    [panGesture, tapGesture],
  );

  const thumbAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{scale: thumbScale.value}],
  }));

  const thumbHaloStyle = useAnimatedStyle(() => ({
    opacity: thumbGlowOpacity.value,
    transform: [{scale: thumbScale.value * 1.35}],
  }));

  const trackAnimatedStyle = useAnimatedStyle(() => ({
    height: trackHeight.value,
  }));

  const thumbLeftPx = barWidth > 0 ? activeRatio * barWidth : 0;
  const previewHalfWidth = seekThumbnailUri ? 52 : 42;
  const previewLeftPx = Math.max(
    previewHalfWidth,
    Math.min(Math.max(previewHalfWidth, barWidth - previewHalfWidth), thumbLeftPx),
  );

  const leftTimeText = useMemo(() => {
    if (isLive) return 'LIVE';
    if (showTimeRemaining && safeDuration > 0) {
      return formatMpvTime(-(safeDuration - previewTimeSec), safeDuration >= 3600);
    }
    return formatMpvTime(previewTimeSec, safeDuration >= 3600);
  }, [isLive, showTimeRemaining, safeDuration, previewTimeSec]);

  const totalTimeText = useMemo(() => {
    if (isLive) return '';
    return formatMpvTime(safeDuration, safeDuration >= 3600);
  }, [isLive, safeDuration]);

  const stepSeekBy = useCallback(
    (deltaSec: number) => {
      if (!canSeek || isLive || safeDuration <= 0) return;
      onInteraction?.();
      const target = Math.max(0, Math.min(safeDuration, currentTime + deltaSec));
      onSeekCommit(target);
      resetControlTimeout();
    },
    [
      canSeek,
      currentTime,
      isLive,
      onInteraction,
      onSeekCommit,
      resetControlTimeout,
      safeDuration,
    ],
  );

  const trackView = (
    <View
      onLayout={handleLayout}
      style={{
        flex: 1,
        height: 36,
        justifyContent: 'center',
      }}>
      {/* Expanding liquid scrubber track: 4px -> 10px while dragging */}
      <Animated.View
        style={[
          {
            width: '100%',
            borderRadius: 999,
            backgroundColor: tokens.trackBg,
            borderWidth: 0.75,
            borderColor: 'rgba(255, 255, 255, 0.24)',
            overflow: 'hidden',
          },
          trackAnimatedStyle,
        ]}>
        {/* Buffered segment */}
        <View
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            bottom: 0,
            width: `${Math.round(cachedRatio * 1000) / 10}%` as `${number}%`,
            backgroundColor: tokens.isDark
              ? 'rgba(255, 255, 255, 0.30)'
              : 'rgba(14, 165, 233, 0.24)',
            borderRadius: 999,
          }}
        />

        {/* Skip interval chapter markers */}
        {safeDuration > 0 &&
          skips?.map((rawSkip, idx) => {
            const skip = normalizeAnySkipInterval(rawSkip);
            if (!skip) return null;
            const startPct = Math.max(
              0,
              Math.min(100, (skip.startTime / safeDuration) * 100),
            );
            const endPct = Math.max(
              startPct,
              Math.min(100, (skip.endTime / safeDuration) * 100),
            );
            const widthPct = endPct - startPct;
            if (widthPct <= 0.2) return null;
            const markerColor =
              skip.type === 'recap'
                ? 'rgba(56, 189, 248, 0.72)'
                : skip.type === 'ed' || skip.type === 'outro'
                  ? 'rgba(244, 63, 94, 0.70)'
                  : 'rgba(245, 158, 11, 0.72)';
            return (
              <View
                key={`${skip.type}-${idx}`}
                style={{
                  position: 'absolute',
                  top: 0,
                  bottom: 0,
                  left: `${startPct}%` as `${number}%`,
                  width: `${widthPct}%` as `${number}%`,
                  backgroundColor: markerColor,
                }}
              />
            );
          })}

        {/* Sky-to-Cyan-to-Emerald active liquid progress */}
        <View
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            bottom: 0,
            width: `${Math.round(activeRatio * 1000) / 10}%` as `${number}%`,
            borderRadius: 999,
            overflow: 'hidden',
          }}>
          <LinearGradient
            colors={[MPV_PALETTE.sky, MPV_PALETTE.cyan, MPV_PALETTE.emerald]}
            start={{x: 0, y: 0}}
            end={{x: 1, y: 0}}
            style={{flex: 1}}
          />
        </View>
      </Animated.View>

      {/* Glowing liquid thumb bead + outer glow halo */}
      {!isLive && barWidth > 0 && (
        <>
          <Animated.View
            pointerEvents="none"
            style={[
              {
                position: 'absolute',
                left: Math.max(-10, Math.min(barWidth - 10, thumbLeftPx - 10)),
                width: 20,
                height: 20,
                borderRadius: 10,
                backgroundColor: 'rgba(56, 189, 248, 0.35)',
                borderWidth: 1,
                borderColor: 'rgba(186, 230, 253, 0.55)',
              },
              thumbHaloStyle,
            ]}
          />
          <Animated.View
            pointerEvents="none"
            style={[
              {
                position: 'absolute',
                left: Math.max(-7, Math.min(barWidth - 7, thumbLeftPx - 7)),
                width: 14,
                height: 14,
                borderRadius: 7,
                backgroundColor: '#FFFFFF',
                borderWidth: 2,
                borderColor: MPV_PALETTE.cyan,
                shadowColor: '#38BDF8',
                shadowOffset: {width: 0, height: 0},
                shadowOpacity: 0.9,
                shadowRadius: 8,
                elevation: 8,
              },
              thumbAnimatedStyle,
            ]}
          />
        </>
      )}
    </View>
  );

  return (
    <View style={{width: '100%'}}>
      {/* Floating water-drop timestamp bubble while dragging */}
      {dragging && safeDuration > 0 && !isLive && (
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            bottom: 48,
            left: previewLeftPx - previewHalfWidth,
            width: previewHalfWidth * 2,
            alignItems: 'center',
            zIndex: 60,
          }}>
          <View
            style={{
              borderRadius: 18,
              overflow: 'hidden',
              backgroundColor: tokens.surfaceStrongBg,
              borderWidth: 1,
              borderColor: 'rgba(255, 255, 255, 0.45)',
              paddingHorizontal: seekThumbnailUri ? 5 : 13,
              paddingVertical: seekThumbnailUri ? 5 : 7,
              alignItems: 'center',
              shadowColor: MPV_PALETTE.sky,
              shadowOffset: {width: 0, height: 6},
              shadowOpacity: 0.45,
              shadowRadius: 12,
              elevation: 10,
            }}>
            <LinearGradient
              pointerEvents="none"
              colors={tokens.sheenColors}
              start={{x: 0, y: 0}}
              end={{x: 1, y: 1}}
              style={StyleSheet.absoluteFill}
            />
            {seekThumbnailUri ? (
              <Image
                source={{uri: seekThumbnailUri}}
                style={{
                  width: 92,
                  height: 52,
                  borderRadius: 12,
                  marginBottom: 4,
                  backgroundColor: '#0F172A',
                }}
                resizeMode="cover"
              />
            ) : null}
            <Text
              style={{
                color: tokens.textPrimary,
                fontSize: 13,
                fontWeight: '800',
                fontVariant: ['tabular-nums'],
              }}>
              {formatMpvTime(previewTimeSec, safeDuration >= 3600)}
            </Text>
          </View>
        </View>
      )}

      {/* Scrub bar row */}
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 10,
        }}>
        {isTV && canSeek && !isLive && safeDuration > 0 && (
          <BouncyPressable
            ref={minusRef}
            onLayout={refreshHandles}
            onFocus={resetControlTimeout}
            nextFocusUp={nextFocusUp ?? undefined}
            nextFocusDown={nextFocusDown ?? undefined}
            nextFocusRight={handles.plus ?? handles.timer ?? undefined}
            accessibilityRole="button"
            accessibilityLabel={`Seek backward ${seekIntervalSec} seconds`}
            focusBorderColor={tokens.iconAmber}
            onPress={() => stepSeekBy(-seekIntervalSec)}
            style={{
              width: 32,
              height: 32,
              borderRadius: 16,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: tokens.chipBg,
              borderWidth: 1,
              borderColor: tokens.border,
            }}>
            <Ionicons name="play-back" size={14} color={tokens.iconAmber} />
          </BouncyPressable>
        )}

        {/* Interactive track */}
        {isTV ? (
          <View style={{flex: 1}}>{trackView}</View>
        ) : (
          <GestureDetector gesture={scrubGesture}>{trackView}</GestureDetector>
        )}

        {isTV && canSeek && !isLive && safeDuration > 0 && (
          <BouncyPressable
            ref={plusRef}
            onLayout={refreshHandles}
            onFocus={resetControlTimeout}
            nextFocusUp={nextFocusUp ?? undefined}
            nextFocusDown={nextFocusDown ?? undefined}
            nextFocusLeft={handles.minus ?? undefined}
            nextFocusRight={handles.timer ?? undefined}
            accessibilityRole="button"
            accessibilityLabel={`Seek forward ${seekIntervalSec} seconds`}
            focusBorderColor={tokens.iconSky}
            onPress={() => stepSeekBy(seekIntervalSec)}
            style={{
              width: 32,
              height: 32,
              borderRadius: 16,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: tokens.chipBg,
              borderWidth: 1,
              borderColor: tokens.border,
            }}>
            <Ionicons name="play-forward" size={14} color={tokens.iconSky} />
          </BouncyPressable>
        )}

        {/* Tappable Water-Drop Timestamp Capsule */}
        <WaterDropButton
          ref={timerRef}
          onLayout={refreshHandles}
          onFocus={resetControlTimeout}
          nextFocusUp={nextFocusUp ?? undefined}
          nextFocusDown={nextFocusDown ?? undefined}
          nextFocusLeft={handles.plus ?? handles.minus ?? undefined}
          accessibilityLabel={isLive ? 'Live indicator' : 'Toggle remaining time'}
          backgroundColor={tokens.chipBg}
          rimColor={tokens.border}
          sheenColors={tokens.sheenColors}
          pressScale={0.9}
          onPress={() => {
            onInteraction?.();
            onToggleTimer();
            resetControlTimeout();
          }}
          hitSlop={10}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 6,
            paddingHorizontal: 11,
            paddingVertical: 5,
            borderRadius: 999,
          }}>
          {isLive ? (
            <>
              <View
                style={{
                  width: 7,
                  height: 7,
                  borderRadius: 3.5,
                  backgroundColor: MPV_PALETTE.coral,
                }}
              />
              <Text
                style={{
                  color: MPV_PALETTE.coral,
                  fontSize: 12,
                  fontWeight: '800',
                  fontVariant: ['tabular-nums'],
                }}>
                LIVE
              </Text>
            </>
          ) : (
            <Text
              style={{
                color: tokens.textPrimary,
                fontSize: 12,
                fontWeight: '700',
                fontVariant: ['tabular-nums'],
              }}>
              {`${leftTimeText} / ${totalTimeText}`}
            </Text>
          )}
        </WaterDropButton>
      </View>
    </View>
  );
};
