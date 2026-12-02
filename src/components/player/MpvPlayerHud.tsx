import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  ActivityIndicator,
  findNodeHandle,
  NativeModules,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  UIManager,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import Animated, {
  FadeIn,
  FadeOut,
  useAnimatedStyle,
  withTiming,
} from 'react-native-reanimated';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import LinearGradient from 'react-native-linear-gradient';
import Ionicons from '@expo/vector-icons/Ionicons';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import type {SkipInterval} from '../../lib/providers/types';
import {
  getSkipActionLabel,
  normalizeAnySkipInterval,
  type NormalizedSkipInterval,
} from '../../lib/player/skipTimes';
import type {MpvAspectMode, MpvHudTheme} from '../../lib/storage';
import {isTV} from '../../lib/tv';
import {TVFocusable, TVFocusGuide} from '../tv';
import {BouncyPressable} from '../ui/BouncyPressable';
import {haptics} from '../ui/haptics';
import {MpvScrubBar} from './MpvScrubBar';
import {getAspectLabel, getMpvGlassTokens, MPV_PALETTE} from './mpvTheme';

export type MpvDrawerTab = 'video' | 'playback' | 'subtitles' | 'audio' | 'hud';

export interface MpvPlayerHudProps {
  visible: boolean;
  initialFocusTarget?: 'default' | 'settings';
  isLocked: boolean;
  showUnlockButton: boolean;
  onLockedTap: () => void;
  onToggleLock: () => void;

  titlePrimary: string;
  titleSecondary?: string;
  sourceLabel?: string;
  resolutionLabel?: string;
  decoderLabel: string;

  paused: boolean;
  loading: boolean;
  buffering: boolean;
  currentTime: number;
  duration: number;
  cachedDuration: number;
  isLive?: boolean;
  canSeek?: boolean;
  showTimeRemaining: boolean;
  playbackRate: number;
  aspectMode: MpvAspectMode;
  seekIntervalSec: number;
  skipIntroSeconds: number;
  hudTheme: MpvHudTheme;
  showClockBattery: boolean;
  showStats: boolean;

  skips?: Array<NormalizedSkipInterval | SkipInterval>;
  seekThumbnailUri?: string | null;

  hasPreviousEpisode: boolean;
  hasNextEpisode: boolean;
  hasEpisodesList: boolean;
  hasMultipleSources: boolean;
  canCast: boolean;
  canPip: boolean;
  isFullscreenLandscape: boolean;

  onBack: () => void;
  onTogglePlayPause: () => void;
  onRewind: () => void;
  onForward: () => void;
  onPreviousEpisode: () => void;
  onNextEpisode: () => void;
  onSeekCommit: (targetSec: number) => void;
  onToggleTimer: () => void;
  onToggleOrientation: () => void;
  onEnterPip: () => void;
  onOpenCast: () => void;
  onCycleAspect: () => void;
  onOpenSources: () => void;
  onOpenEpisodes: () => void;
  onOpenDrawer: (tab?: MpvDrawerTab) => void;
  onSkipIntro: (targetSec: number) => void;
  clearControlTimeout: () => void;
  resetControlTimeout: () => void;
}

const formatClockTime = () => {
  const now = new Date();
  const hh = now.getHours().toString().padStart(2, '0');
  const mm = now.getMinutes().toString().padStart(2, '0');
  return `${hh}:${mm}`;
};

export const MpvPlayerHud = ({
  visible,
  initialFocusTarget = 'default',
  isLocked,
  showUnlockButton,
  onLockedTap,
  onToggleLock,
  titlePrimary,
  titleSecondary,
  sourceLabel,
  resolutionLabel,
  decoderLabel,
  paused,
  loading,
  buffering,
  currentTime,
  duration,
  cachedDuration,
  isLive = false,
  canSeek = true,
  showTimeRemaining,
  playbackRate,
  aspectMode,
  seekIntervalSec,
  skipIntroSeconds,
  hudTheme,
  showClockBattery,
  showStats,
  skips,
  seekThumbnailUri,
  hasPreviousEpisode,
  hasNextEpisode,
  hasEpisodesList,
  hasMultipleSources,
  canCast,
  canPip,
  isFullscreenLandscape,
  onBack,
  onTogglePlayPause,
  onRewind,
  onForward,
  onPreviousEpisode,
  onNextEpisode,
  onSeekCommit,
  onToggleTimer,
  onToggleOrientation,
  onEnterPip,
  onOpenCast,
  onCycleAspect,
  onOpenSources,
  onOpenEpisodes,
  onOpenDrawer,
  onSkipIntro,
  clearControlTimeout,
  resetControlTimeout,
}: MpvPlayerHudProps) => {
  const insets = useSafeAreaInsets();
  const tokens = useMemo(() => getMpvGlassTokens(hudTheme), [hudTheme]);

  const [clockText, setClockText] = useState(formatClockTime);
  const [battery, setBattery] = useState<{level: number; isCharging: boolean}>({
    level: -1,
    isCharging: false,
  });

  useEffect(() => {
    if (!showClockBattery) return;
    let active = true;

    const refresh = () => {
      setClockText(formatClockTime());
      const mod = NativeModules?.DeviceBattery;
      if (mod && typeof mod.getBatteryStatus === 'function') {
        mod
          .getBatteryStatus()
          .then((res: {level?: number; isCharging?: boolean} | null) => {
            if (!active || !res) return;
            setBattery({
              level: typeof res.level === 'number' ? res.level : -1,
              isCharging: Boolean(res.isCharging),
            });
          })
          .catch(() => {});
      }
    };

    refresh();
    const timer = setInterval(refresh, 30000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [showClockBattery]);

  const hudOpacityStyle = useAnimatedStyle(
    () => ({
      opacity: withTiming(visible && !isLocked ? 1 : 0, {duration: 210}),
    }),
    [visible, isLocked],
  );

  const topSlideStyle = useAnimatedStyle(
    () => ({
      transform: [
        {translateY: withTiming(visible && !isLocked ? 0 : -14, {duration: 210})},
      ],
    }),
    [visible, isLocked],
  );

  const bottomSlideStyle = useAnimatedStyle(
    () => ({
      transform: [
        {translateY: withTiming(visible && !isLocked ? 0 : 16, {duration: 210})},
      ],
    }),
    [visible, isLocked],
  );

  const activeSkipInterval = useMemo(() => {
    if (!skips?.length) return null;
    for (const raw of skips) {
      const normalized = normalizeAnySkipInterval(raw);
      if (
        normalized &&
        currentTime >= normalized.startTime - 1 &&
        currentTime < normalized.endTime - 1
      ) {
        return normalized;
      }
    }
    return null;
  }, [skips, currentTime]);

  const preferSettingsFocus = visible && !isLocked && initialFocusTarget === 'settings';
  const preferSkipFocus =
    visible &&
    !isLocked &&
    !preferSettingsFocus &&
    Boolean(activeSkipInterval) &&
    !isLive &&
    canSeek;
  const preferPlayPauseFocus =
    visible && !isLocked && !preferSettingsFocus && !preferSkipFocus;

  // Refs & explicit Android TV D-pad focus handles across Top Bar, Center, Scrub Bar, and Dock
  const backRef = useRef<View>(null);
  const pipRef = useRef<View>(null);
  const castRef = useRef<View>(null);
  const settingsGearRef = useRef<View>(null);
  const centerPrevEpRef = useRef<View>(null);
  const rewindRef = useRef<View>(null);
  const playPauseRef = useRef<View>(null);
  const forwardRef = useRef<View>(null);
  const centerNextEpRef = useRef<View>(null);
  const skipIntroRef = useRef<View>(null);
  const speedRef = useRef<View>(null);
  const audioRef = useRef<View>(null);
  const subtitlesRef = useRef<View>(null);
  const aspectRef = useRef<View>(null);
  const sourceRef = useRef<View>(null);
  const episodesRef = useRef<View>(null);
  const dockPrevEpRef = useRef<View>(null);
  const dockNextEpRef = useRef<View>(null);

  const [handles, setHandles] = useState<Record<string, number | null>>({});
  const [scrubEntryHandle, setScrubEntryHandle] = useState<number | null>(null);

  const registerHandle = useCallback((key: string, node: View | null) => {
    const handle = node ? findNodeHandle(node) : null;
    setHandles(prev => (prev[key] === handle ? prev : {...prev, [key]: handle}));
  }, []);

  useEffect(() => {
    if (!visible || isLocked) return;
    const timer = setTimeout(() => {
      const target = preferSettingsFocus
        ? settingsGearRef.current
        : preferSkipFocus
          ? skipIntroRef.current
          : playPauseRef.current;
      if (target) {
        (target as any).focus?.();
        const node = findNodeHandle(target);
        if (node) {
          UIManager.dispatchViewManagerCommand(node, 'requestTVFocus', []);
        }
      }
    }, 60);
    return () => clearTimeout(timer);
  }, [visible, isLocked, preferSettingsFocus, preferSkipFocus]);

  const skipButtonLabel = useMemo(() => {
    if (activeSkipInterval) {
      return getSkipActionLabel(activeSkipInterval.type);
    }
    return `Skip Intro +${skipIntroSeconds}s`;
  }, [activeSkipInterval, skipIntroSeconds]);

  const handleSkipIntroPress = () => {
    haptics.bouncySuccess();
    resetControlTimeout();
    if (activeSkipInterval) {
      onSkipIntro(activeSkipInterval.endTime);
    } else {
      const target =
        duration > 0
          ? Math.min(duration - 1, currentTime + skipIntroSeconds)
          : currentTime + skipIntroSeconds;
      onSkipIntro(target);
    }
  };

  // Screen Lock Mode: blocks gestures & shows only Unlock pill on tap
  if (isLocked) {
    return (
      <Pressable
        focusable={false}
        isTVSelectable={false}
        importantForAccessibility="no"
        onPress={onLockedTap}
        style={[StyleSheet.absoluteFill, {zIndex: 95}]}>
        {showUnlockButton && (
          <View
            style={{
              position: 'absolute',
              top: Math.max(18, insets.top + 10),
              left: 0,
              right: 0,
              alignItems: 'center',
            }}>
            <BouncyPressable
              onPress={() => {
                haptics.bouncySuccess();
                onToggleLock();
              }}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 8,
                paddingHorizontal: 18,
                paddingVertical: 10,
                borderRadius: 999,
                overflow: 'hidden',
                backgroundColor: tokens.surfaceStrongBg,
                borderWidth: 1,
                borderColor: MPV_PALETTE.amber,
                shadowColor: '#000',
                shadowOffset: {width: 0, height: 6},
                shadowOpacity: 0.35,
                shadowRadius: 10,
                elevation: 8,
              }}>
              <LinearGradient
                colors={[
                  'rgba(245, 158, 11, 0.22)',
                  'rgba(244, 63, 94, 0.14)',
                ]}
                start={{x: 0, y: 0}}
                end={{x: 1, y: 0}}
                style={StyleSheet.absoluteFill}
              />
              <Ionicons name="lock-open" size={16} color={MPV_PALETTE.amber} />
              <Text
                style={{
                  color: tokens.textPrimary,
                  fontSize: 13,
                  fontWeight: '800',
                }}>
                Locked · Tap to Unlock
              </Text>
            </BouncyPressable>
          </View>
        )}
      </Pressable>
    );
  }

  // Conditionally unmount interactive HUD controls when hidden so invisible buttons never trap D-pad focus
  if (!visible) {
    return null;
  }

  const batteryColor =
    battery.isCharging || battery.level >= 50
      ? MPV_PALETTE.emerald
      : battery.level >= 20
        ? MPV_PALETTE.amber
        : MPV_PALETTE.coral;

  const bufferAheadSec = Math.max(0, Math.round(cachedDuration - currentTime));
  const horizontalPad = Math.max(16, insets.left + 8, insets.right + 8);
  const tvCanFocus = visible && !isLocked;

  const topOrder = [
    'back',
    ...(canPip && Platform.OS === 'android' ? ['pip'] : []),
    ...(canCast ? ['cast'] : []),
    'settingsGear',
  ];
  const centerOrder = [
    ...(hasPreviousEpisode ? ['centerPrevEp'] : []),
    'rewind',
    'playPause',
    'forward',
    ...(hasNextEpisode ? ['centerNextEp'] : []),
  ];
  const dockOrder = [
    ...(!isLive && canSeek ? ['skipIntro'] : []),
    'speed',
    'audio',
    'subtitles',
    'aspect',
    ...(hasMultipleSources ? ['source'] : []),
    ...(hasEpisodesList ? ['episodes'] : []),
    ...(hasPreviousEpisode ? ['dockPrevEp'] : []),
    ...(hasNextEpisode ? ['dockNextEp'] : []),
  ];

  const topNeighbor = (key: string, dir: -1 | 1) => {
    const idx = topOrder.indexOf(key);
    return idx >= 0 ? handles[topOrder[idx + dir]] ?? null : null;
  };
  const centerNeighbor = (key: string, dir: -1 | 1) => {
    const idx = centerOrder.indexOf(key);
    return idx >= 0 ? handles[centerOrder[idx + dir]] ?? null : null;
  };
  const dockNeighbor = (key: string, dir: -1 | 1) => {
    const idx = dockOrder.indexOf(key);
    return idx >= 0 ? handles[dockOrder[idx + dir]] ?? null : null;
  };

  const dockFirstHandle = handles[dockOrder[0]] ?? null;
  const centerDownHandle = scrubEntryHandle ?? dockFirstHandle ?? null;
  const dockUpHandle = scrubEntryHandle ?? handles.playPause ?? null;
  const topLeftDownHandle = handles.centerPrevEp ?? handles.rewind ?? handles.playPause ?? null;
  const topRightDownHandle = handles.forward ?? handles.playPause ?? null;
  const topSettingsHandle = handles.settingsGear ?? handles.back ?? null;

  const hudBody = (
    <>
      {/* Top & bottom vertical edge gradient scrims (visible with HUD, pointerEvents none) */}
      <LinearGradient
        pointerEvents="none"
        colors={tokens.scrimTop}
        locations={[0, 0.5, 1]}
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          height: 142,
        }}
      />
      <LinearGradient
        pointerEvents="none"
        colors={tokens.scrimBottom}
        locations={[0, 0.45, 1]}
        style={{
          position: 'absolute',
          bottom: 0,
          left: 0,
          right: 0,
          height: 215,
        }}
      />

      {/* TOP FLOATING BAR */}
      <Animated.View
        pointerEvents={visible ? 'box-none' : 'none'}
        style={[
          {
            paddingTop: Math.max(12, insets.top + 6),
            paddingHorizontal: horizontalPad,
          },
          topSlideStyle,
        ]}>
        <View
          pointerEvents="box-none"
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 10,
          }}>
          {/* Back + Title Pill */}
          <View
            pointerEvents="box-none"
            style={{
              flex: 1,
              flexDirection: 'row',
              alignItems: 'center',
              gap: 8,
            }}>
            <HudPressable
              ref={backRef}
              onLayout={() => registerHandle('back', backRef.current)}
              nextFocusRight={topNeighbor('back', 1)}
              nextFocusDown={topLeftDownHandle}
              disabled={isTV && !tvCanFocus}
              onFocus={resetControlTimeout}
              borderRadius={20}
              accessibilityLabel="Back"
              onPress={() => {
                haptics.lightTap();
                onBack();
              }}
              style={{
                width: 40,
                height: 40,
                borderRadius: 20,
                alignItems: 'center',
                justifyContent: 'center',
                overflow: 'hidden',
                backgroundColor: tokens.surfaceBg,
                borderWidth: 1,
                borderColor: tokens.border,
              }}>
              <LinearGradient
                colors={tokens.sheenColors}
                style={StyleSheet.absoluteFill}
              />
              <Ionicons
                name="chevron-back"
                size={21}
                color={tokens.textPrimary}
              />
            </HudPressable>

            <View
              style={{
                flexShrink: 1,
                paddingHorizontal: 14,
                paddingVertical: 7,
                borderRadius: 18,
                overflow: 'hidden',
                backgroundColor: tokens.surfaceBg,
                borderWidth: 1,
                borderColor: tokens.border,
              }}>
              <LinearGradient
                colors={tokens.sheenColors}
                style={StyleSheet.absoluteFill}
              />
              <Text
                numberOfLines={1}
                style={{
                  color: tokens.textPrimary,
                  fontSize: 14,
                  fontWeight: '800',
                }}>
                {titlePrimary || 'Playing Video'}
              </Text>
              {titleSecondary ? (
                <Text
                  numberOfLines={1}
                  style={{
                    color: MPV_PALETTE.sky,
                    fontSize: 11,
                    fontWeight: '700',
                    marginTop: 1,
                  }}>
                  {titleSecondary}
                </Text>
              ) : null}
            </View>
          </View>

          {/* Clock/Battery + Top Utility Pills */}
          <View
            pointerEvents="box-none"
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 6,
            }}>
            {showClockBattery && (
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 6,
                  paddingHorizontal: 10,
                  height: 36,
                  borderRadius: 18,
                  overflow: 'hidden',
                  backgroundColor: tokens.surfaceBg,
                  borderWidth: 1,
                  borderColor: tokens.border,
                }}>
                <LinearGradient
                  colors={tokens.sheenColors}
                  style={StyleSheet.absoluteFill}
                />
                <Text
                  style={{
                    color: tokens.textPrimary,
                    fontSize: 12,
                    fontWeight: '700',
                    fontVariant: ['tabular-nums'],
                  }}>
                  {clockText}
                </Text>
                {battery.level >= 0 && (
                  <View
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 3,
                    }}>
                    <Ionicons
                      name={
                        battery.isCharging
                          ? 'battery-charging'
                          : battery.level >= 60
                            ? 'battery-full'
                            : battery.level >= 25
                              ? 'battery-half'
                              : 'battery-dead'
                      }
                      size={14}
                      color={batteryColor}
                    />
                    <Text
                      style={{
                        color: batteryColor,
                        fontSize: 11,
                        fontWeight: '800',
                        fontVariant: ['tabular-nums'],
                      }}>
                      {battery.level}%
                    </Text>
                  </View>
                )}
              </View>
            )}

            {/* Orientation Rotate Pill */}
            {!isTV && (
              <HudPressable
                onPress={() => {
                  resetControlTimeout();
                  onToggleOrientation();
                }}
                accessibilityLabel="Toggle orientation"
                style={{
                  width: 38,
                  height: 38,
                  borderRadius: 19,
                  alignItems: 'center',
                  justifyContent: 'center',
                  overflow: 'hidden',
                  backgroundColor: tokens.surfaceBg,
                  borderWidth: 1,
                  borderColor: tokens.border,
                }}>
                <LinearGradient
                  colors={tokens.sheenColors}
                  style={StyleSheet.absoluteFill}
                />
                <MaterialCommunityIcons
                  name={
                    isFullscreenLandscape
                      ? 'phone-rotate-portrait'
                      : 'phone-rotate-landscape'
                  }
                  size={18}
                  color={tokens.textPrimary}
                />
              </HudPressable>
            )}

            {/* PiP Button */}
            {canPip && Platform.OS === 'android' && (
              <HudPressable
                ref={pipRef}
                onLayout={() => registerHandle('pip', pipRef.current)}
                nextFocusLeft={topNeighbor('pip', -1)}
                nextFocusRight={topNeighbor('pip', 1)}
                nextFocusDown={topRightDownHandle}
                disabled={isTV && !tvCanFocus}
                onFocus={resetControlTimeout}
                borderRadius={19}
                accessibilityLabel="Picture in Picture"
                onPress={() => {
                  resetControlTimeout();
                  onEnterPip();
                }}
                style={{
                  width: 38,
                  height: 38,
                  borderRadius: 19,
                  alignItems: 'center',
                  justifyContent: 'center',
                  overflow: 'hidden',
                  backgroundColor: tokens.surfaceBg,
                  borderWidth: 1,
                  borderColor: tokens.border,
                }}>
                <LinearGradient
                  colors={tokens.sheenColors}
                  style={StyleSheet.absoluteFill}
                />
                <MaterialCommunityIcons
                  name="picture-in-picture-bottom-right"
                  size={18}
                  color={tokens.iconCyan}
                />
              </HudPressable>
            )}

            {/* Cast Button */}
            {canCast && (
              <HudPressable
                ref={castRef}
                onLayout={() => registerHandle('cast', castRef.current)}
                nextFocusLeft={topNeighbor('cast', -1)}
                nextFocusRight={topNeighbor('cast', 1)}
                nextFocusDown={topRightDownHandle}
                disabled={isTV && !tvCanFocus}
                onFocus={resetControlTimeout}
                borderRadius={19}
                accessibilityLabel="Cast"
                onPress={() => {
                  resetControlTimeout();
                  onOpenCast();
                }}
                style={{
                  width: 38,
                  height: 38,
                  borderRadius: 19,
                  alignItems: 'center',
                  justifyContent: 'center',
                  overflow: 'hidden',
                  backgroundColor: tokens.surfaceBg,
                  borderWidth: 1,
                  borderColor: tokens.border,
                }}>
                <LinearGradient
                  colors={tokens.sheenColors}
                  style={StyleSheet.absoluteFill}
                />
                <Ionicons name="tv-outline" size={18} color={tokens.iconSky} />
              </HudPressable>
            )}

            {/* Screen Lock Pill */}
            {!isTV && (
              <HudPressable
                onPress={() => {
                  haptics.bouncySuccess();
                  onToggleLock();
                }}
                accessibilityLabel="Lock screen"
                style={{
                  width: 38,
                  height: 38,
                  borderRadius: 19,
                  alignItems: 'center',
                  justifyContent: 'center',
                  overflow: 'hidden',
                  backgroundColor: tokens.surfaceBg,
                  borderWidth: 1,
                  borderColor: tokens.border,
                }}>
                <LinearGradient
                  colors={tokens.sheenColors}
                  style={StyleSheet.absoluteFill}
                />
                <Ionicons
                  name="lock-closed-outline"
                  size={17}
                  color={tokens.iconAmber}
                />
              </HudPressable>
            )}

            {/* Quick Settings Gear */}
            <HudPressable
              ref={settingsGearRef}
              onLayout={() => registerHandle('settingsGear', settingsGearRef.current)}
              hasTVPreferredFocus={preferSettingsFocus}
              nextFocusLeft={topNeighbor('settingsGear', -1)}
              nextFocusDown={topRightDownHandle}
              disabled={isTV && !tvCanFocus}
              onFocus={resetControlTimeout}
              borderRadius={19}
              accessibilityLabel="Open Player Studio"
              onPress={() => {
                resetControlTimeout();
                onOpenDrawer('video');
              }}
              style={{
                width: 38,
                height: 38,
                borderRadius: 19,
                alignItems: 'center',
                justifyContent: 'center',
                overflow: 'hidden',
                backgroundColor: tokens.surfaceBg,
                borderWidth: 1,
                borderColor: tokens.borderStrong,
              }}>
              <LinearGradient
                colors={['rgba(56, 189, 248, 0.24)', 'rgba(34, 211, 238, 0.14)']}
                style={StyleSheet.absoluteFill}
              />
              <Ionicons
                name="settings-sharp"
                size={18}
                color={tokens.iconSky}
              />
            </HudPressable>
          </View>
        </View>

        {/* Stream Stats Overlay (when toggled in Video Drawer) */}
        {showStats && (
          <View
            pointerEvents="none"
            style={{
              marginTop: 8,
              alignSelf: 'flex-start',
              paddingHorizontal: 12,
              paddingVertical: 6,
              borderRadius: 14,
              overflow: 'hidden',
              backgroundColor: tokens.surfaceStrongBg,
              borderWidth: 1,
              borderColor: tokens.border,
              flexDirection: 'row',
              alignItems: 'center',
              gap: 10,
            }}>
            <Text style={{color: MPV_PALETTE.sky, fontSize: 11, fontWeight: '800'}}>
              {resolutionLabel || 'AUTO'}
            </Text>
            <Text style={{color: MPV_PALETTE.emerald, fontSize: 11, fontWeight: '800'}}>
              {decoderLabel}
            </Text>
            {sourceLabel ? (
              <Text
                numberOfLines={1}
                style={{
                  color: tokens.textSecondary,
                  fontSize: 11,
                  fontWeight: '600',
                  maxWidth: 140,
                }}>
                {sourceLabel}
              </Text>
            ) : null}
            <Text style={{color: MPV_PALETTE.amber, fontSize: 11, fontWeight: '700'}}>
              Buf +{bufferAheadSec}s
            </Text>
            <Text style={{color: tokens.textMuted, fontSize: 11, fontWeight: '700'}}>
              {playbackRate.toFixed(2).replace(/\.00$/, '.0')}×
            </Text>
          </View>
        )}
      </Animated.View>

      {/* CENTER PLAYBACK TRANSPORT */}
      <View
        pointerEvents="box-none"
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 18,
          paddingHorizontal: horizontalPad,
        }}>
        {hasPreviousEpisode && (
          <HudPressable
            ref={centerPrevEpRef}
            onLayout={() => registerHandle('centerPrevEp', centerPrevEpRef.current)}
            nextFocusRight={centerNeighbor('centerPrevEp', 1)}
            nextFocusUp={handles.back ?? null}
            nextFocusDown={centerDownHandle}
            disabled={isTV && !tvCanFocus}
            onFocus={resetControlTimeout}
            borderRadius={22}
            accessibilityLabel="Previous Episode"
            onPress={() => {
              resetControlTimeout();
              onPreviousEpisode();
            }}
            style={{
              width: 44,
              height: 44,
              borderRadius: 22,
              alignItems: 'center',
              justifyContent: 'center',
              overflow: 'hidden',
              backgroundColor: tokens.surfaceBg,
              borderWidth: 1,
              borderColor: tokens.border,
            }}>
            <LinearGradient
              colors={tokens.sheenColors}
              style={StyleSheet.absoluteFill}
            />
            <Ionicons
              name="play-skip-back"
              size={20}
              color={tokens.textPrimary}
            />
          </HudPressable>
        )}

        <HudPressable
          ref={rewindRef}
          onLayout={() => registerHandle('rewind', rewindRef.current)}
          nextFocusLeft={centerNeighbor('rewind', -1)}
          nextFocusRight={centerNeighbor('rewind', 1)}
          nextFocusUp={handles.back ?? null}
          nextFocusDown={centerDownHandle}
          disabled={isTV && !tvCanFocus}
          onFocus={resetControlTimeout}
          borderRadius={24}
          accessibilityLabel={`Rewind ${seekIntervalSec} seconds`}
          onPress={() => {
            resetControlTimeout();
            onRewind();
          }}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 4,
            paddingHorizontal: 14,
            height: 48,
            borderRadius: 24,
            overflow: 'hidden',
            backgroundColor: tokens.surfaceBg,
            borderWidth: 1,
            borderColor: tokens.border,
          }}>
          <LinearGradient
            colors={tokens.sheenColors}
            style={StyleSheet.absoluteFill}
          />
          <Ionicons
            name="play-back"
            size={18}
            color={tokens.iconAmber}
          />
          <Text
            style={{
              color: tokens.textPrimary,
              fontSize: 13,
              fontWeight: '800',
            }}>
            -{seekIntervalSec}s
          </Text>
        </HudPressable>

        {/* Center Play / Pause / Buffering Glass Circle */}
        <HudPressable
          ref={playPauseRef}
          onLayout={() => registerHandle('playPause', playPauseRef.current)}
          nextFocusLeft={centerNeighbor('playPause', -1)}
          nextFocusRight={centerNeighbor('playPause', 1)}
          nextFocusUp={topSettingsHandle}
          nextFocusDown={centerDownHandle}
          disabled={isTV && !tvCanFocus}
          onFocus={resetControlTimeout}
          hasTVPreferredFocus={preferPlayPauseFocus}
          borderRadius={36}
          pressScale={0.9}
          accessibilityLabel={paused ? 'Play' : 'Pause'}
          onPress={() => {
            resetControlTimeout();
            onTogglePlayPause();
          }}
          style={{
            width: 72,
            height: 72,
            borderRadius: 36,
            alignItems: 'center',
            justifyContent: 'center',
            overflow: 'hidden',
            backgroundColor: tokens.surfaceStrongBg,
            borderWidth: 1.8,
            borderColor: paused ? tokens.iconSky : tokens.iconEmerald,
            shadowColor: paused ? tokens.iconSky : tokens.iconEmerald,
            shadowOffset: {width: 0, height: 6},
            shadowOpacity: 0.35,
            shadowRadius: 12,
            elevation: 8,
          }}>
          <LinearGradient
            colors={
              paused
                ? ['rgba(56, 189, 248, 0.25)', 'rgba(52, 211, 153, 0.14)']
                : ['rgba(52, 211, 153, 0.22)', 'rgba(56, 189, 248, 0.14)']
            }
            style={StyleSheet.absoluteFill}
          />
          {loading || buffering ? (
            <ActivityIndicator size="large" color={tokens.iconSky} />
          ) : (
            <Ionicons
              name={paused ? 'play' : 'pause'}
              size={32}
              color={tokens.textPrimary}
              style={{marginLeft: paused ? 3 : 0}}
            />
          )}
        </HudPressable>

        <HudPressable
          ref={forwardRef}
          onLayout={() => registerHandle('forward', forwardRef.current)}
          nextFocusLeft={centerNeighbor('forward', -1)}
          nextFocusRight={centerNeighbor('forward', 1)}
          nextFocusUp={topSettingsHandle}
          nextFocusDown={centerDownHandle}
          disabled={isTV && !tvCanFocus}
          onFocus={resetControlTimeout}
          borderRadius={24}
          accessibilityLabel={`Forward ${seekIntervalSec} seconds`}
          onPress={() => {
            resetControlTimeout();
            onForward();
          }}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 4,
            paddingHorizontal: 14,
            height: 48,
            borderRadius: 24,
            overflow: 'hidden',
            backgroundColor: tokens.surfaceBg,
            borderWidth: 1,
            borderColor: tokens.border,
          }}>
          <LinearGradient
            colors={tokens.sheenColors}
            style={StyleSheet.absoluteFill}
          />
          <Text
            style={{
              color: tokens.textPrimary,
              fontSize: 13,
              fontWeight: '800',
            }}>
            +{seekIntervalSec}s
          </Text>
          <Ionicons name="play-forward" size={18} color={tokens.iconSky} />
        </HudPressable>

        {hasNextEpisode && (
          <HudPressable
            ref={centerNextEpRef}
            onLayout={() => registerHandle('centerNextEp', centerNextEpRef.current)}
            nextFocusLeft={centerNeighbor('centerNextEp', -1)}
            nextFocusUp={topSettingsHandle}
            nextFocusDown={centerDownHandle}
            disabled={isTV && !tvCanFocus}
            onFocus={resetControlTimeout}
            borderRadius={22}
            accessibilityLabel="Next Episode"
            onPress={() => {
              resetControlTimeout();
              onNextEpisode();
            }}
            style={{
              width: 44,
              height: 44,
              borderRadius: 22,
              alignItems: 'center',
              justifyContent: 'center',
              overflow: 'hidden',
              backgroundColor: tokens.surfaceBg,
              borderWidth: 1,
              borderColor: tokens.border,
            }}>
            <LinearGradient
              colors={tokens.sheenColors}
              style={StyleSheet.absoluteFill}
            />
            <Ionicons
              name="play-skip-forward"
              size={20}
              color={tokens.textPrimary}
            />
          </HudPressable>
        )}
      </View>

      {/* BOTTOM FLOATING GLASS DOCK */}
      <Animated.View
        pointerEvents={visible ? 'box-none' : 'none'}
        style={[
          {
            paddingHorizontal: horizontalPad,
            paddingBottom: Math.max(12, insets.bottom + 8),
          },
          bottomSlideStyle,
        ]}>
        <View
          style={{
            borderRadius: 22,
            backgroundColor: tokens.surfaceBg,
            borderWidth: 1,
            borderColor: tokens.border,
            paddingHorizontal: 14,
            paddingTop: 8,
            paddingBottom: 10,
            shadowColor: '#000',
            shadowOffset: {width: 0, height: 8},
            shadowOpacity: 0.3,
            shadowRadius: 16,
            elevation: 10,
          }}>
          <View
            pointerEvents="none"
            style={[
              StyleSheet.absoluteFill,
              {borderRadius: 22, overflow: 'hidden'},
            ]}>
            <LinearGradient
              colors={tokens.sheenColors}
              style={StyleSheet.absoluteFill}
            />
          </View>

          <MpvScrubBar
            currentTime={currentTime}
            duration={duration}
            cachedDuration={cachedDuration}
            isLive={isLive}
            canSeek={canSeek}
            showTimeRemaining={showTimeRemaining}
            seekIntervalSec={seekIntervalSec}
            nextFocusUp={handles.playPause ?? null}
            nextFocusDown={dockFirstHandle}
            onEntryHandle={setScrubEntryHandle}
            onToggleTimer={onToggleTimer}
            onSeekCommit={onSeekCommit}
            clearControlTimeout={clearControlTimeout}
            resetControlTimeout={resetControlTimeout}
            skips={skips}
            seekThumbnailUri={seekThumbnailUri}
            tokens={tokens}
          />

          {/* Balanced Bottom Action Row: Left/Center Action Pills + Right Episode & Watermark Cluster */}
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 8,
              paddingTop: 8,
            }}>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={{flex: 1}}
              contentContainerStyle={{
                alignItems: 'center',
                gap: 7,
                paddingRight: 4,
              }}>
              {/* Skip Intro Pill */}
              {!isLive && canSeek && (
                <HudPressable
                  ref={skipIntroRef}
                  onLayout={() => registerHandle('skipIntro', skipIntroRef.current)}
                  hasTVPreferredFocus={preferSkipFocus}
                  nextFocusLeft={dockNeighbor('skipIntro', -1)}
                  nextFocusRight={dockNeighbor('skipIntro', 1)}
                  nextFocusUp={dockUpHandle}
                  disabled={isTV && !tvCanFocus}
                  onFocus={resetControlTimeout}
                  borderRadius={999}
                  accessibilityLabel={skipButtonLabel}
                  onPress={handleSkipIntroPress}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 5,
                    paddingHorizontal: 13,
                    paddingVertical: 7,
                    borderRadius: 999,
                    overflow: 'hidden',
                    borderWidth: 1,
                    borderColor: 'rgba(251, 191, 36, 0.72)',
                  }}>
                  <LinearGradient
                    colors={[MPV_PALETTE.amber, MPV_PALETTE.coral]}
                    start={{x: 0, y: 0}}
                    end={{x: 1, y: 0}}
                    style={StyleSheet.absoluteFill}
                  />
                  <Ionicons name="play-forward" size={13} color="#FFFFFF" />
                  <Text
                    style={{
                      color: '#FFFFFF',
                      fontSize: 12,
                      fontWeight: '800',
                    }}>
                    {skipButtonLabel}
                  </Text>
                </HudPressable>
              )}

              {/* Speed Pill */}
              <QuickActionPill
                ref={speedRef}
                onLayout={() => registerHandle('speed', speedRef.current)}
                nextFocusLeft={dockNeighbor('speed', -1)}
                nextFocusRight={dockNeighbor('speed', 1)}
                nextFocusUp={dockUpHandle}
                disabled={isTV && !tvCanFocus}
                onFocus={resetControlTimeout}
                icon="speedometer-outline"
                label={`${Number(playbackRate.toFixed(2))}×`}
                accent={tokens.iconEmerald}
                tokens={tokens}
                onPress={() => {
                  resetControlTimeout();
                  onOpenDrawer('playback');
                }}
              />

              {/* Audio Tracks Pill */}
              <QuickActionPill
                ref={audioRef}
                onLayout={() => registerHandle('audio', audioRef.current)}
                nextFocusLeft={dockNeighbor('audio', -1)}
                nextFocusRight={dockNeighbor('audio', 1)}
                nextFocusUp={dockUpHandle}
                disabled={isTV && !tvCanFocus}
                onFocus={resetControlTimeout}
                icon="volume-high-outline"
                label="Audio"
                accent={tokens.iconCoral}
                tokens={tokens}
                onPress={() => {
                  resetControlTimeout();
                  onOpenDrawer('audio');
                }}
              />

              {/* Subtitles Pill */}
              <QuickActionPill
                ref={subtitlesRef}
                onLayout={() => registerHandle('subtitles', subtitlesRef.current)}
                nextFocusLeft={dockNeighbor('subtitles', -1)}
                nextFocusRight={dockNeighbor('subtitles', 1)}
                nextFocusUp={dockUpHandle}
                disabled={isTV && !tvCanFocus}
                onFocus={resetControlTimeout}
                icon="chatbox-ellipses-outline"
                label="Subtitles"
                accent={tokens.iconAmber}
                tokens={tokens}
                onPress={() => {
                  resetControlTimeout();
                  onOpenDrawer('subtitles');
                }}
              />

              {/* Aspect / Zoom Pill */}
              <QuickActionPill
                ref={aspectRef}
                onLayout={() => registerHandle('aspect', aspectRef.current)}
                nextFocusLeft={dockNeighbor('aspect', -1)}
                nextFocusRight={dockNeighbor('aspect', 1)}
                nextFocusUp={dockUpHandle}
                disabled={isTV && !tvCanFocus}
                onFocus={resetControlTimeout}
                icon="expand-outline"
                label={getAspectLabel(aspectMode)}
                accent={tokens.iconSky}
                tokens={tokens}
                onPress={() => {
                  resetControlTimeout();
                  onCycleAspect();
                }}
                onLongPress={() => {
                  resetControlTimeout();
                  onOpenDrawer('video');
                }}
              />

              {/* Quality / Source Switcher Pill */}
              {hasMultipleSources && (
                <QuickActionPill
                  ref={sourceRef}
                  onLayout={() => registerHandle('source', sourceRef.current)}
                  nextFocusLeft={dockNeighbor('source', -1)}
                  nextFocusRight={dockNeighbor('source', 1)}
                  nextFocusUp={dockUpHandle}
                  disabled={isTV && !tvCanFocus}
                  onFocus={resetControlTimeout}
                  icon="layers-outline"
                  label="Source"
                  accent={tokens.iconCyan}
                  tokens={tokens}
                  onPress={() => {
                    resetControlTimeout();
                    onOpenSources();
                  }}
                />
              )}

              {/* Episodes Pill */}
              {hasEpisodesList && (
                <QuickActionPill
                  ref={episodesRef}
                  onLayout={() => registerHandle('episodes', episodesRef.current)}
                  nextFocusLeft={dockNeighbor('episodes', -1)}
                  nextFocusRight={dockNeighbor('episodes', 1)}
                  nextFocusUp={dockUpHandle}
                  disabled={isTV && !tvCanFocus}
                  onFocus={resetControlTimeout}
                  icon="list-outline"
                  label="Episodes"
                  accent={tokens.iconSky}
                  tokens={tokens}
                  onPress={() => {
                    resetControlTimeout();
                    onOpenEpisodes();
                  }}
                />
              )}
            </ScrollView>

            {/* Right Cluster: Prev / Next Ep Pills + Subtle Author Watermark */}
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 6,
                flexShrink: 0,
              }}>
              {hasPreviousEpisode && (
                <QuickActionPill
                  ref={dockPrevEpRef}
                  onLayout={() => registerHandle('dockPrevEp', dockPrevEpRef.current)}
                  nextFocusLeft={dockNeighbor('dockPrevEp', -1)}
                  nextFocusRight={dockNeighbor('dockPrevEp', 1)}
                  nextFocusUp={dockUpHandle}
                  disabled={isTV && !tvCanFocus}
                  onFocus={resetControlTimeout}
                  icon="play-skip-back"
                  label="Prev Ep"
                  accent={tokens.iconSky}
                  tokens={tokens}
                  onPress={() => {
                    resetControlTimeout();
                    onPreviousEpisode();
                  }}
                />
              )}
              {hasNextEpisode && (
                <QuickActionPill
                  ref={dockNextEpRef}
                  onLayout={() => registerHandle('dockNextEp', dockNextEpRef.current)}
                  nextFocusLeft={dockNeighbor('dockNextEp', -1)}
                  nextFocusRight={dockNeighbor('dockNextEp', 1)}
                  nextFocusUp={dockUpHandle}
                  disabled={isTV && !tvCanFocus}
                  onFocus={resetControlTimeout}
                  icon="play-skip-forward"
                  label="Next Ep"
                  accent={tokens.iconEmerald}
                  tokens={tokens}
                  onPress={() => {
                    resetControlTimeout();
                    onNextEpisode();
                  }}
                />
              )}
              <View
                pointerEvents="none"
                style={{
                  paddingHorizontal: 9,
                  paddingVertical: 5,
                  borderRadius: 999,
                  backgroundColor: tokens.isDark
                    ? 'rgba(255, 255, 255, 0.08)'
                    : 'rgba(15, 23, 42, 0.06)',
                  borderWidth: 1,
                  borderColor: tokens.isDark
                    ? 'rgba(255, 255, 255, 0.14)'
                    : 'rgba(15, 23, 42, 0.10)',
                }}>
                <Text
                  style={{
                    color: tokens.textSecondary,
                    fontSize: 10,
                    fontWeight: '700',
                    letterSpacing: 0.2,
                  }}>
                  Made with ❤️ by Karan
                </Text>
              </View>
            </View>
          </View>
        </View>
      </Animated.View>
    </>
  );

  return (
    <Animated.View
      entering={isTV ? undefined : FadeIn.duration(160)}
      exiting={isTV ? undefined : FadeOut.duration(140)}
      pointerEvents={visible ? 'box-none' : 'none'}
      style={[
        StyleSheet.absoluteFill,
        {zIndex: 80, justifyContent: 'space-between'},
        hudOpacityStyle,
      ]}>
      {isTV ? (
        <TVFocusGuide
          autoFocus={tvCanFocus}
          trapFocusUp={tvCanFocus}
          trapFocusDown={tvCanFocus}
          trapFocusLeft={tvCanFocus}
          trapFocusRight={tvCanFocus}
          style={{flex: 1, justifyContent: 'space-between'}}>
          {hudBody}
        </TVFocusGuide>
      ) : (
        hudBody
      )}
    </Animated.View>
  );
};

interface HudPressableProps {
  children: React.ReactNode;
  onPress: () => void;
  onLongPress?: () => void;
  onFocus?: () => void;
  onLayout?: () => void;
  nextFocusUp?: number | null;
  nextFocusDown?: number | null;
  nextFocusLeft?: number | null;
  nextFocusRight?: number | null;
  disabled?: boolean;
  borderRadius?: number;
  hasTVPreferredFocus?: boolean;
  pressScale?: number;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
}

const HudPressable = React.forwardRef<View, HudPressableProps>(
  (
    {
      children,
      onPress,
      onLongPress,
      onFocus,
      onLayout,
      nextFocusUp,
      nextFocusDown,
      nextFocusLeft,
      nextFocusRight,
      disabled,
      borderRadius = 999,
      hasTVPreferredFocus = false,
      pressScale,
      accessibilityLabel,
      style,
    },
    ref,
  ) => {
    if (isTV) {
      return (
        <TVFocusable
          ref={ref}
          registerScreenFocus={false}
          onPress={onPress}
          onLongPress={onLongPress}
          onFocus={onFocus}
          onLayout={onLayout}
          nextFocusUp={nextFocusUp}
          nextFocusDown={nextFocusDown}
          nextFocusLeft={nextFocusLeft}
          nextFocusRight={nextFocusRight}
          disabled={disabled}
          borderRadius={borderRadius}
          hasTVPreferredFocus={hasTVPreferredFocus}
          accessibilityRole="button"
          accessibilityLabel={accessibilityLabel}
          style={style}>
          {children}
        </TVFocusable>
      );
    }
    return (
      <BouncyPressable
        ref={ref}
        onPress={onPress}
        onLongPress={onLongPress}
        onFocus={onFocus}
        onLayout={onLayout}
        nextFocusUp={nextFocusUp ?? undefined}
        nextFocusDown={nextFocusDown ?? undefined}
        nextFocusLeft={nextFocusLeft ?? undefined}
        nextFocusRight={nextFocusRight ?? undefined}
        hasTVPreferredFocus={hasTVPreferredFocus}
        disabled={disabled}
        pressScale={pressScale}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        style={style}>
        {children}
      </BouncyPressable>
    );
  },
);

interface QuickActionPillProps {
  icon: React.ComponentProps<typeof Ionicons>['name'];
  label: string;
  accent: string;
  tokens: ReturnType<typeof getMpvGlassTokens>;
  onPress: () => void;
  onLongPress?: () => void;
  onFocus?: () => void;
  onLayout?: () => void;
  nextFocusUp?: number | null;
  nextFocusDown?: number | null;
  nextFocusLeft?: number | null;
  nextFocusRight?: number | null;
  disabled?: boolean;
}

const QuickActionPill = React.forwardRef<View, QuickActionPillProps>(
  (
    {
      icon,
      label,
      accent,
      tokens,
      onPress,
      onLongPress,
      onFocus,
      onLayout,
      nextFocusUp,
      nextFocusDown,
      nextFocusLeft,
      nextFocusRight,
      disabled,
    },
    ref,
  ) => (
    <HudPressable
      ref={ref}
      disabled={disabled}
      onFocus={onFocus}
      onLayout={onLayout}
      nextFocusUp={nextFocusUp}
      nextFocusDown={nextFocusDown}
      nextFocusLeft={nextFocusLeft}
      nextFocusRight={nextFocusRight}
      borderRadius={999}
      accessibilityLabel={label}
      onPress={onPress}
      onLongPress={onLongPress}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        paddingHorizontal: 11,
        paddingVertical: 7,
        borderRadius: 999,
        backgroundColor: tokens.chipBg,
        borderWidth: 1,
        borderColor: tokens.border,
      }}>
      <Ionicons name={icon} size={14} color={accent} />
      <Text
        style={{
          color: tokens.textPrimary,
          fontSize: 12,
          fontWeight: '700',
        }}>
        {label}
      </Text>
    </HudPressable>
  ),
);
