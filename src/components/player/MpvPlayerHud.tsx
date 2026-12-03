import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  findNodeHandle,
  NativeModules,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  UIManager,
  View,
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
import {TVFocusGuide} from '../tv';
import {haptics} from '../ui/haptics';
import {LiquidRingSpinner} from './LiquidRingSpinner';
import {MpvScrubBar} from './MpvScrubBar';
import {WaterDropButton} from './WaterDropButton';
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
  onOpenExternalPlayer?: () => void;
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
  onOpenExternalPlayer,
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

  const preferSettingsFocus =
    visible && !isLocked && initialFocusTarget === 'settings';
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
  const aspectRef = useRef<View>(null);
  const settingsGearRef = useRef<View>(null);
  const centerPrevEpRef = useRef<View>(null);
  const rewindRef = useRef<View>(null);
  const playPauseRef = useRef<View>(null);
  const forwardRef = useRef<View>(null);
  const centerNextEpRef = useRef<View>(null);
  const speedRef = useRef<View>(null);
  const audioRef = useRef<View>(null);
  const subtitlesRef = useRef<View>(null);
  const skipIntroRef = useRef<View>(null);
  const sourceRef = useRef<View>(null);
  const dockNextEpRef = useRef<View>(null);
  const externalRef = useRef<View>(null);
  const episodesRef = useRef<View>(null);
  const dockPrevEpRef = useRef<View>(null);
  const castRef = useRef<View>(null);

  const [handles, setHandles] = useState<Record<string, number | null>>({});
  const [scrubEntryHandle, setScrubEntryHandle] = useState<number | null>(null);

  const registerHandle = useCallback((key: string, node: View | null) => {
    if (!isTV) return;
    const handle = node ? findNodeHandle(node) : null;
    setHandles(prev => (prev[key] === handle ? prev : {...prev, [key]: handle}));
  }, []);

  useEffect(() => {
    if (!isTV || !visible || isLocked) return;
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
    return `Skip Intro`;
  }, [activeSkipInterval]);

  const handleSkipIntroPress = useCallback(() => {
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
  }, [
    activeSkipInterval,
    currentTime,
    duration,
    onSkipIntro,
    resetControlTimeout,
    skipIntroSeconds,
  ]);

  // Screen Lock Mode: blocks gestures & shows only Unlock water-drop pill on tap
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
            <WaterDropButton
              hapticPreset="bouncySuccess"
              accessibilityLabel="Unlock screen"
              backgroundColor={tokens.surfaceStrongBg}
              rimColor={MPV_PALETTE.amber}
              sheenColors={[
                'rgba(245, 158, 11, 0.24)',
                'rgba(244, 63, 94, 0.12)',
              ]}
              onPress={onToggleLock}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 8,
                paddingHorizontal: 18,
                paddingVertical: 10,
                borderRadius: 999,
              }}>
              <Ionicons name="lock-open" size={16} color={MPV_PALETTE.amber} />
              <Text
                style={{
                  color: tokens.textPrimary,
                  fontSize: 13,
                  fontWeight: '800',
                }}>
                Locked · Tap to Unlock
              </Text>
            </WaterDropButton>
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
    'aspect',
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
    'speed',
    'audio',
    'subtitles',
    ...(!isLive && canSeek ? ['skipIntro'] : []),
    ...(hasMultipleSources ? ['source'] : []),
    ...(hasNextEpisode ? ['dockNextEp'] : []),
    ...(onOpenExternalPlayer ? ['external'] : []),
    ...(hasEpisodesList ? ['episodes'] : []),
    ...(hasPreviousEpisode ? ['dockPrevEp'] : []),
    ...(canCast ? ['cast'] : []),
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
  const topLeftDownHandle =
    handles.centerPrevEp ?? handles.rewind ?? handles.playPause ?? null;
  const topRightDownHandle = handles.forward ?? handles.playPause ?? null;
  const topSettingsHandle = handles.settingsGear ?? handles.back ?? null;

  const formattedRate = `${Number(playbackRate.toFixed(2))}x`;
  const hasSecondaryMeta = Boolean(
    titleSecondary || sourceLabel || resolutionLabel,
  );

  const hudBody = (
    <>
      {/* Light airy edge gradient scrims (no heavy slab) */}
      <LinearGradient
        pointerEvents="none"
        colors={tokens.scrimTop}
        locations={[0, 0.5, 1]}
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          height: 136,
        }}
      />
      <LinearGradient
        pointerEvents="none"
        colors={tokens.scrimBottom}
        locations={[0, 0.48, 1]}
        style={{
          position: 'absolute',
          bottom: 0,
          left: 0,
          right: 0,
          height: 196,
        }}
      />

      {/* TOP FLOATING WATER-DROP BAR */}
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
          {/* Top-left: 44x44 Back droplet + separate translucent title/episode/source capsule */}
          <View
            pointerEvents="box-none"
            style={{
              flex: 1,
              flexDirection: 'row',
              alignItems: 'center',
              gap: 10,
            }}>
            <WaterDropButton
              ref={backRef}
              onLayout={() => registerHandle('back', backRef.current)}
              nextFocusRight={topNeighbor('back', 1)}
              nextFocusDown={topLeftDownHandle}
              disabled={isTV && !tvCanFocus}
              onFocus={resetControlTimeout}
              size={44}
              backgroundColor={tokens.surfaceBg}
              rimColor={tokens.border}
              sheenColors={tokens.sheenColors}
              accessibilityLabel="Back"
              onPress={onBack}>
              <Ionicons
                name="chevron-back"
                size={22}
                color={tokens.textPrimary}
              />
            </WaterDropButton>

            <View
              style={{
                flexShrink: 1,
                paddingHorizontal: 14,
                paddingVertical: 8,
                borderRadius: 22,
                overflow: 'hidden',
                backgroundColor: tokens.surfaceBg,
                borderWidth: 1,
                borderColor: tokens.border,
                shadowColor: '#0EA5E9',
                shadowOffset: {width: 0, height: 4},
                shadowOpacity: 0.16,
                shadowRadius: 10,
                elevation: 5,
              }}>
              <LinearGradient
                pointerEvents="none"
                colors={tokens.sheenColors}
                start={{x: 0, y: 0}}
                end={{x: 1, y: 1}}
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
              {hasSecondaryMeta ? (
                <View
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 6,
                    marginTop: 2,
                  }}>
                  {titleSecondary ? (
                    <Text
                      numberOfLines={1}
                      style={{
                        color: tokens.iconSky,
                        fontSize: 11,
                        fontWeight: '700',
                        flexShrink: 1,
                      }}>
                      {titleSecondary}
                    </Text>
                  ) : null}
                  {titleSecondary && sourceLabel ? (
                    <Text
                      style={{
                        color: tokens.textMuted,
                        fontSize: 10,
                        fontWeight: '800',
                      }}>
                      •
                    </Text>
                  ) : null}
                  {sourceLabel ? (
                    <Text
                      numberOfLines={1}
                      style={{
                        color: tokens.iconCyan,
                        fontSize: 11,
                        fontWeight: '700',
                        flexShrink: 1,
                      }}>
                      {sourceLabel}
                    </Text>
                  ) : null}
                  {resolutionLabel ? (
                    <View
                      style={{
                        paddingHorizontal: 6,
                        paddingVertical: 1,
                        borderRadius: 999,
                        backgroundColor: 'rgba(16, 185, 129, 0.22)',
                        borderWidth: 0.75,
                        borderColor: 'rgba(52, 211, 153, 0.55)',
                      }}>
                      <Text
                        style={{
                          color: tokens.iconEmerald,
                          fontSize: 9.5,
                          fontWeight: '800',
                        }}>
                        {resolutionLabel}
                      </Text>
                    </View>
                  ) : null}
                </View>
              ) : null}
            </View>
          </View>

          {/* Top-right: Clock/Battery capsule + properly spaced 42x42 Lock, PiP, Aspect/Fit, Settings droplets */}
          <View
            pointerEvents="box-none"
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 10,
            }}>
            {showClockBattery && (
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 6,
                  paddingHorizontal: 12,
                  height: 42,
                  borderRadius: 21,
                  overflow: 'hidden',
                  backgroundColor: tokens.surfaceBg,
                  borderWidth: 1,
                  borderColor: tokens.border,
                  shadowColor: '#0EA5E9',
                  shadowOffset: {width: 0, height: 4},
                  shadowOpacity: 0.16,
                  shadowRadius: 10,
                  elevation: 5,
                }}>
                <LinearGradient
                  pointerEvents="none"
                  colors={tokens.sheenColors}
                  start={{x: 0, y: 0}}
                  end={{x: 1, y: 1}}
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

            {/* Lock droplet (42x42) */}
            {!isTV && (
              <WaterDropButton
                size={42}
                backgroundColor={tokens.surfaceBg}
                rimColor={tokens.border}
                sheenColors={tokens.sheenColors}
                hapticPreset="bouncySuccess"
                accessibilityLabel="Lock screen"
                onPress={onToggleLock}>
                <Ionicons
                  name="lock-closed-outline"
                  size={18}
                  color={tokens.iconAmber}
                />
              </WaterDropButton>
            )}

            {/* PiP droplet (42x42) */}
            {canPip && Platform.OS === 'android' && (
              <WaterDropButton
                ref={pipRef}
                onLayout={() => registerHandle('pip', pipRef.current)}
                nextFocusLeft={topNeighbor('pip', -1)}
                nextFocusRight={topNeighbor('pip', 1)}
                nextFocusDown={topRightDownHandle}
                disabled={isTV && !tvCanFocus}
                onFocus={resetControlTimeout}
                size={42}
                backgroundColor={tokens.surfaceBg}
                rimColor={tokens.border}
                sheenColors={tokens.sheenColors}
                accessibilityLabel="Picture in Picture"
                onPress={() => {
                  resetControlTimeout();
                  onEnterPip();
                }}>
                <MaterialCommunityIcons
                  name="picture-in-picture-bottom-right"
                  size={18}
                  color={tokens.iconCyan}
                />
              </WaterDropButton>
            )}

            {/* Aspect/Fit droplet pill */}
            <WaterDropButton
              ref={aspectRef}
              onLayout={() => registerHandle('aspect', aspectRef.current)}
              nextFocusLeft={topNeighbor('aspect', -1)}
              nextFocusRight={topNeighbor('aspect', 1)}
              nextFocusDown={topRightDownHandle}
              disabled={isTV && !tvCanFocus}
              onFocus={resetControlTimeout}
              backgroundColor={
                aspectMode !== 'fit' ? tokens.chipActiveBg : tokens.surfaceBg
              }
              rimColor={
                aspectMode !== 'fit' ? tokens.borderStrong : tokens.border
              }
              sheenColors={tokens.sheenColors}
              accessibilityLabel={`Aspect ratio ${getAspectLabel(aspectMode)}`}
              accessibilityHint="Tap to cycle Fit, Fill, Stretch; hold for video studio"
              onPress={() => {
                resetControlTimeout();
                onCycleAspect();
              }}
              onLongPress={() => {
                resetControlTimeout();
                onOpenDrawer('video');
              }}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 5,
                height: 42,
                paddingHorizontal: 12,
                borderRadius: 21,
              }}>
              <Ionicons
                name={aspectMode === 'fill' ? 'contract-outline' : 'expand-outline'}
                size={16}
                color={tokens.iconSky}
              />
              <Text
                style={{
                  color: tokens.textPrimary,
                  fontSize: 11.5,
                  fontWeight: '800',
                }}>
                {getAspectLabel(aspectMode)}
              </Text>
            </WaterDropButton>

            {/* Settings Studio droplet (42x42) */}
            <WaterDropButton
              ref={settingsGearRef}
              onLayout={() =>
                registerHandle('settingsGear', settingsGearRef.current)
              }
              hasTVPreferredFocus={preferSettingsFocus}
              nextFocusLeft={topNeighbor('settingsGear', -1)}
              nextFocusDown={topRightDownHandle}
              disabled={isTV && !tvCanFocus}
              onFocus={resetControlTimeout}
              size={42}
              backgroundColor={tokens.surfaceBg}
              rimColor={tokens.borderStrong}
              sheenColors={[
                'rgba(56, 189, 248, 0.24)',
                'rgba(16, 185, 129, 0.10)',
              ]}
              accessibilityLabel="Open Player Studio"
              onPress={() => {
                resetControlTimeout();
                onOpenDrawer('video');
              }}>
              <Ionicons
                name="options-outline"
                size={19}
                color={tokens.iconSky}
              />
            </WaterDropButton>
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
              borderRadius: 16,
              overflow: 'hidden',
              backgroundColor: tokens.surfaceBg,
              borderWidth: 1,
              borderColor: tokens.border,
              flexDirection: 'row',
              alignItems: 'center',
              gap: 10,
            }}>
            <LinearGradient
              pointerEvents="none"
              colors={tokens.sheenColors}
              style={StyleSheet.absoluteFill}
            />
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

      {/* CENTER PLAYBACK TRANSPORT: Tilting -10s / 76x76 Play-Pause Orb / Tilting +10s */}
      <View
        pointerEvents="box-none"
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 20,
          paddingHorizontal: horizontalPad,
        }}>
        {hasPreviousEpisode && (
          <WaterDropButton
            ref={centerPrevEpRef}
            onLayout={() =>
              registerHandle('centerPrevEp', centerPrevEpRef.current)
            }
            nextFocusRight={centerNeighbor('centerPrevEp', 1)}
            nextFocusUp={handles.back ?? null}
            nextFocusDown={centerDownHandle}
            disabled={isTV && !tvCanFocus}
            onFocus={resetControlTimeout}
            size={44}
            backgroundColor={tokens.surfaceBg}
            rimColor={tokens.border}
            sheenColors={tokens.sheenColors}
            accessibilityLabel="Previous Episode"
            onPress={() => {
              resetControlTimeout();
              onPreviousEpisode();
            }}>
            <Ionicons
              name="play-skip-back"
              size={20}
              color={tokens.textPrimary}
            />
          </WaterDropButton>
        )}

        <WaterDropButton
          ref={rewindRef}
          onLayout={() => registerHandle('rewind', rewindRef.current)}
          nextFocusLeft={centerNeighbor('rewind', -1)}
          nextFocusRight={centerNeighbor('rewind', 1)}
          nextFocusUp={handles.back ?? null}
          nextFocusDown={centerDownHandle}
          disabled={isTV && !tvCanFocus}
          onFocus={resetControlTimeout}
          borderRadius={26}
          tiltOnPressDeg={-15}
          backgroundColor={tokens.surfaceBg}
          rimColor={tokens.border}
          sheenColors={tokens.sheenColors}
          accessibilityLabel={`Rewind ${seekIntervalSec} seconds`}
          onPress={() => {
            resetControlTimeout();
            onRewind();
          }}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 5,
            paddingHorizontal: 16,
            height: 50,
            borderRadius: 26,
          }}>
          <Ionicons name="play-back" size={18} color={tokens.iconAmber} />
          <Text
            style={{
              color: tokens.textPrimary,
              fontSize: 13,
              fontWeight: '800',
              fontVariant: ['tabular-nums'],
            }}>
            -{seekIntervalSec}s
          </Text>
        </WaterDropButton>

        {/* 76x76 Center Water-Drop Play/Pause Orb */}
        <WaterDropButton
          ref={playPauseRef}
          onLayout={() => registerHandle('playPause', playPauseRef.current)}
          nextFocusLeft={centerNeighbor('playPause', -1)}
          nextFocusRight={centerNeighbor('playPause', 1)}
          nextFocusUp={topSettingsHandle}
          nextFocusDown={centerDownHandle}
          disabled={isTV && !tvCanFocus}
          onFocus={resetControlTimeout}
          hasTVPreferredFocus={preferPlayPauseFocus}
          size={76}
          backgroundColor={tokens.surfaceStrongBg}
          rimColor={paused ? tokens.iconSky : tokens.iconEmerald}
          sheenColors={
            paused
              ? ['rgba(56, 189, 248, 0.30)', 'rgba(16, 185, 129, 0.14)']
              : ['rgba(16, 185, 129, 0.28)', 'rgba(56, 189, 248, 0.14)']
          }
          accessibilityLabel={paused ? 'Play' : 'Pause'}
          onPress={() => {
            resetControlTimeout();
            onTogglePlayPause();
          }}
          style={{
            shadowColor: paused ? MPV_PALETTE.sky : MPV_PALETTE.emerald,
            shadowOffset: {width: 0, height: 6},
            shadowOpacity: 0.42,
            shadowRadius: 14,
            elevation: 10,
          }}>
          {loading || buffering ? (
            <LiquidRingSpinner
              size={42}
              accessibilityLabel="Buffering playback"
            />
          ) : (
            <Ionicons
              name={paused ? 'play' : 'pause'}
              size={34}
              color={tokens.textPrimary}
              style={{marginLeft: paused ? 3 : 0}}
            />
          )}
        </WaterDropButton>

        <WaterDropButton
          ref={forwardRef}
          onLayout={() => registerHandle('forward', forwardRef.current)}
          nextFocusLeft={centerNeighbor('forward', -1)}
          nextFocusRight={centerNeighbor('forward', 1)}
          nextFocusUp={topSettingsHandle}
          nextFocusDown={centerDownHandle}
          disabled={isTV && !tvCanFocus}
          onFocus={resetControlTimeout}
          borderRadius={26}
          tiltOnPressDeg={15}
          backgroundColor={tokens.surfaceBg}
          rimColor={tokens.border}
          sheenColors={tokens.sheenColors}
          accessibilityLabel={`Forward ${seekIntervalSec} seconds`}
          onPress={() => {
            resetControlTimeout();
            onForward();
          }}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 5,
            paddingHorizontal: 16,
            height: 50,
            borderRadius: 26,
          }}>
          <Text
            style={{
              color: tokens.textPrimary,
              fontSize: 13,
              fontWeight: '800',
              fontVariant: ['tabular-nums'],
            }}>
            +{seekIntervalSec}s
          </Text>
          <Ionicons name="play-forward" size={18} color={tokens.iconSky} />
        </WaterDropButton>

        {hasNextEpisode && (
          <WaterDropButton
            ref={centerNextEpRef}
            onLayout={() =>
              registerHandle('centerNextEp', centerNextEpRef.current)
            }
            nextFocusLeft={centerNeighbor('centerNextEp', -1)}
            nextFocusUp={topSettingsHandle}
            nextFocusDown={centerDownHandle}
            disabled={isTV && !tvCanFocus}
            onFocus={resetControlTimeout}
            size={44}
            backgroundColor={tokens.surfaceBg}
            rimColor={tokens.border}
            sheenColors={tokens.sheenColors}
            accessibilityLabel="Next Episode"
            onPress={() => {
              resetControlTimeout();
              onNextEpisode();
            }}>
            <Ionicons
              name="play-skip-forward"
              size={20}
              color={tokens.textPrimary}
            />
          </WaterDropButton>
        )}
      </View>

      {/* BOTTOM FLOATING SCRUBBER & SCROLLABLE WATER-DROP PILLS (NO HEAVY DARK SLAB) */}
      <Animated.View
        pointerEvents={visible ? 'box-none' : 'none'}
        style={[
          {
            paddingHorizontal: horizontalPad,
            paddingBottom: Math.max(12, insets.bottom + 8),
            gap: 8,
          },
          bottomSlideStyle,
        ]}>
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

        {/* Horizontally scrollable transparent tactile water-drop action dock + Made By Karan pill */}
        <View
          pointerEvents="box-none"
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 8,
          }}>
          <ScrollView
            horizontal
            focusable={false}
            showsHorizontalScrollIndicator={false}
            style={{flex: 1}}
            contentContainerStyle={{
              alignItems: 'center',
              gap: 8,
              paddingVertical: 4,
              paddingHorizontal: 2,
              paddingRight: 4,
            }}>
            {/* Speed */}
            <WaterDropButton
              ref={speedRef}
              onLayout={() => registerHandle('speed', speedRef.current)}
              nextFocusLeft={dockNeighbor('speed', -1)}
              nextFocusRight={dockNeighbor('speed', 1)}
              nextFocusUp={dockUpHandle}
              disabled={isTV && !tvCanFocus}
              onFocus={resetControlTimeout}
              backgroundColor={
                Math.abs(playbackRate - 1) > 0.01
                  ? tokens.chipActiveBg
                  : tokens.chipBg
              }
              rimColor={
                Math.abs(playbackRate - 1) > 0.01
                  ? tokens.iconEmerald
                  : tokens.border
              }
              sheenColors={tokens.sheenColors}
              accessibilityLabel={`Playback speed ${formattedRate}`}
              onPress={() => {
                resetControlTimeout();
                onOpenDrawer('playback');
              }}
              style={pillStyle}>
              <Ionicons
                name="speedometer-outline"
                size={14}
                color={
                  Math.abs(playbackRate - 1) > 0.01
                    ? tokens.iconEmerald
                    : tokens.iconSky
                }
              />
              <Text style={[pillTextStyle, {color: tokens.textPrimary}]}>
                {formattedRate}
              </Text>
            </WaterDropButton>

            {/* Audio */}
            <WaterDropButton
              ref={audioRef}
              onLayout={() => registerHandle('audio', audioRef.current)}
              nextFocusLeft={dockNeighbor('audio', -1)}
              nextFocusRight={dockNeighbor('audio', 1)}
              nextFocusUp={dockUpHandle}
              disabled={isTV && !tvCanFocus}
              onFocus={resetControlTimeout}
              backgroundColor={tokens.chipBg}
              rimColor={tokens.border}
              sheenColors={tokens.sheenColors}
              accessibilityLabel="Audio tracks"
              onPress={() => {
                resetControlTimeout();
                onOpenDrawer('audio');
              }}
              style={pillStyle}>
              <Ionicons
                name="volume-high-outline"
                size={14}
                color={tokens.iconCoral}
              />
              <Text style={[pillTextStyle, {color: tokens.textPrimary}]}>
                Audio
              </Text>
            </WaterDropButton>

            {/* Subtitles */}
            <WaterDropButton
              ref={subtitlesRef}
              onLayout={() => registerHandle('subtitles', subtitlesRef.current)}
              nextFocusLeft={dockNeighbor('subtitles', -1)}
              nextFocusRight={dockNeighbor('subtitles', 1)}
              nextFocusUp={dockUpHandle}
              disabled={isTV && !tvCanFocus}
              onFocus={resetControlTimeout}
              backgroundColor={tokens.chipBg}
              rimColor={tokens.border}
              sheenColors={tokens.sheenColors}
              accessibilityLabel="Subtitles"
              onPress={() => {
                resetControlTimeout();
                onOpenDrawer('subtitles');
              }}
              style={pillStyle}>
              <Ionicons
                name="chatbox-ellipses-outline"
                size={14}
                color={tokens.iconAmber}
              />
              <Text style={[pillTextStyle, {color: tokens.textPrimary}]}>
                Subtitles
              </Text>
            </WaterDropButton>

            {/* Skip Intro / Interval */}
            {!isLive && canSeek && (
              <WaterDropButton
                ref={skipIntroRef}
                onLayout={() => registerHandle('skipIntro', skipIntroRef.current)}
                hasTVPreferredFocus={preferSkipFocus}
                nextFocusLeft={dockNeighbor('skipIntro', -1)}
                nextFocusRight={dockNeighbor('skipIntro', 1)}
                nextFocusUp={dockUpHandle}
                disabled={isTV && !tvCanFocus}
                onFocus={resetControlTimeout}
                hapticPreset="bouncySuccess"
                backgroundColor={
                  activeSkipInterval
                    ? 'rgba(245, 158, 11, 0.30)'
                    : tokens.chipBg
                }
                rimColor={
                  activeSkipInterval
                    ? 'rgba(251, 191, 36, 0.78)'
                    : 'rgba(251, 191, 36, 0.45)'
                }
                sheenColors={
                  activeSkipInterval
                    ? ['rgba(245, 158, 11, 0.36)', 'rgba(244, 63, 94, 0.20)']
                    : tokens.sheenColors
                }
                accessibilityLabel={skipButtonLabel}
                onPress={handleSkipIntroPress}
                style={pillStyle}>
                <Ionicons
                  name="play-skip-forward"
                  size={13}
                  color={tokens.iconAmber}
                />
                <Text style={[pillTextStyle, {color: tokens.textPrimary}]}>
                  {skipButtonLabel}
                </Text>
              </WaterDropButton>
            )}

            {/* Source */}
            {hasMultipleSources && (
              <WaterDropButton
                ref={sourceRef}
                onLayout={() => registerHandle('source', sourceRef.current)}
                nextFocusLeft={dockNeighbor('source', -1)}
                nextFocusRight={dockNeighbor('source', 1)}
                nextFocusUp={dockUpHandle}
                disabled={isTV && !tvCanFocus}
                onFocus={resetControlTimeout}
                backgroundColor={tokens.chipBg}
                rimColor={tokens.border}
                sheenColors={tokens.sheenColors}
                accessibilityLabel="Source"
                onPress={() => {
                  resetControlTimeout();
                  onOpenSources();
                }}
                style={pillStyle}>
                <Ionicons
                  name="layers-outline"
                  size={14}
                  color={tokens.iconCyan}
                />
                <Text style={[pillTextStyle, {color: tokens.textPrimary}]}>
                  Source
                </Text>
              </WaterDropButton>
            )}

            {/* Episodes drawer */}
            {hasEpisodesList && (
              <WaterDropButton
                ref={episodesRef}
                onLayout={() => registerHandle('episodes', episodesRef.current)}
                nextFocusLeft={dockNeighbor('episodes', -1)}
                nextFocusRight={dockNeighbor('episodes', 1)}
                nextFocusUp={dockUpHandle}
                disabled={isTV && !tvCanFocus}
                onFocus={resetControlTimeout}
                backgroundColor={tokens.chipBg}
                rimColor={tokens.border}
                sheenColors={tokens.sheenColors}
                accessibilityLabel="Episodes"
                onPress={() => {
                  resetControlTimeout();
                  onOpenEpisodes();
                }}
                style={pillStyle}>
                <Ionicons
                  name="albums-outline"
                  size={14}
                  color={tokens.iconSky}
                />
                <Text style={[pillTextStyle, {color: tokens.textPrimary}]}>
                  Episodes
                </Text>
              </WaterDropButton>
            )}

            {/* Next Ep */}
            {hasNextEpisode && (
              <WaterDropButton
                ref={dockNextEpRef}
                onLayout={() => registerHandle('dockNextEp', dockNextEpRef.current)}
                nextFocusLeft={dockNeighbor('dockNextEp', -1)}
                nextFocusRight={dockNeighbor('dockNextEp', 1)}
                nextFocusUp={dockUpHandle}
                disabled={isTV && !tvCanFocus}
                onFocus={resetControlTimeout}
                backgroundColor={tokens.chipBg}
                rimColor="rgba(52, 211, 153, 0.45)"
                sheenColors={tokens.sheenColors}
                accessibilityLabel="Next Episode"
                onPress={() => {
                  resetControlTimeout();
                  onNextEpisode();
                }}
                style={pillStyle}>
                <Ionicons
                  name="play-skip-forward-outline"
                  size={14}
                  color={tokens.iconEmerald}
                />
                <Text style={[pillTextStyle, {color: tokens.textPrimary}]}>
                  Next Ep
                </Text>
              </WaterDropButton>
            )}

            {/* Prev Ep */}
            {hasPreviousEpisode && (
              <WaterDropButton
                ref={dockPrevEpRef}
                onLayout={() => registerHandle('dockPrevEp', dockPrevEpRef.current)}
                nextFocusLeft={dockNeighbor('dockPrevEp', -1)}
                nextFocusRight={dockNeighbor('dockPrevEp', 1)}
                nextFocusUp={dockUpHandle}
                disabled={isTV && !tvCanFocus}
                onFocus={resetControlTimeout}
                backgroundColor={tokens.chipBg}
                rimColor={tokens.border}
                sheenColors={tokens.sheenColors}
                accessibilityLabel="Previous Episode"
                onPress={() => {
                  resetControlTimeout();
                  onPreviousEpisode();
                }}
                style={pillStyle}>
                <Ionicons
                  name="play-skip-back-outline"
                  size={14}
                  color={tokens.iconSky}
                />
                <Text style={[pillTextStyle, {color: tokens.textPrimary}]}>
                  Prev Ep
                </Text>
              </WaterDropButton>
            )}

            {/* Cast */}
            {canCast && (
              <WaterDropButton
                ref={castRef}
                onLayout={() => registerHandle('cast', castRef.current)}
                nextFocusLeft={dockNeighbor('cast', -1)}
                nextFocusRight={dockNeighbor('cast', 1)}
                nextFocusUp={dockUpHandle}
                disabled={isTV && !tvCanFocus}
                onFocus={resetControlTimeout}
                backgroundColor={tokens.chipBg}
                rimColor={tokens.border}
                sheenColors={tokens.sheenColors}
                accessibilityLabel="Cast"
                onPress={() => {
                  resetControlTimeout();
                  onOpenCast();
                }}
                style={pillStyle}>
                <Ionicons name="tv-outline" size={14} color={tokens.iconSky} />
                <Text style={[pillTextStyle, {color: tokens.textPrimary}]}>
                  Cast
                </Text>
              </WaterDropButton>
            )}

            {/* External Player */}
            {onOpenExternalPlayer && (
              <WaterDropButton
                ref={externalRef}
                onLayout={() => registerHandle('external', externalRef.current)}
                nextFocusLeft={dockNeighbor('external', -1)}
                nextFocusRight={dockNeighbor('external', 1)}
                nextFocusUp={dockUpHandle}
                disabled={isTV && !tvCanFocus}
                onFocus={resetControlTimeout}
                backgroundColor={tokens.chipBg}
                rimColor="rgba(56, 189, 248, 0.42)"
                sheenColors={tokens.sheenColors}
                accessibilityLabel="Open in External Player"
                onPress={() => {
                  resetControlTimeout();
                  onOpenExternalPlayer();
                }}
                style={pillStyle}>
                <Ionicons
                  name="open-outline"
                  size={14}
                  color={tokens.iconSky}
                />
                <Text style={[pillTextStyle, {color: tokens.textPrimary}]}>
                  External
                </Text>
              </WaterDropButton>
            )}

            {/* Rotate Orientation (mobile) */}
            {!isTV && (
              <WaterDropButton
                backgroundColor={tokens.chipBg}
                rimColor={tokens.border}
                sheenColors={tokens.sheenColors}
                accessibilityLabel="Toggle orientation"
                onPress={() => {
                  resetControlTimeout();
                  onToggleOrientation();
                }}
                style={pillStyle}>
                <MaterialCommunityIcons
                  name={
                    isFullscreenLandscape
                      ? 'phone-rotate-portrait'
                      : 'phone-rotate-landscape'
                  }
                  size={14}
                  color={tokens.iconCyan}
                />
                <Text style={[pillTextStyle, {color: tokens.textPrimary}]}>
                  {isFullscreenLandscape ? 'Portrait' : 'Landscape'}
                </Text>
              </WaterDropButton>
            )}
          </ScrollView>

          {/* "Made By Karan" glass pill watermark */}
          <View
            pointerEvents="none"
            style={{
              flexShrink: 0,
              flexDirection: 'row',
              alignItems: 'center',
              gap: 5,
              paddingHorizontal: 11,
              height: 34,
              borderRadius: 999,
              overflow: 'hidden',
              backgroundColor: tokens.surfaceBg,
              borderWidth: 1,
              borderColor: tokens.border,
            }}>
            <LinearGradient
              pointerEvents="none"
              colors={tokens.sheenColors}
              start={{x: 0, y: 0}}
              end={{x: 1, y: 1}}
              style={StyleSheet.absoluteFill}
            />
            <Ionicons name="heart" size={11} color={MPV_PALETTE.coral} />
            <Text
              style={{
                color: tokens.textSecondary,
                fontSize: 10.5,
                fontWeight: '700',
                letterSpacing: 0.2,
              }}>
              Made By Karan
            </Text>
          </View>
        </View>
      </Animated.View>
    </>
  );

  if (isTV && !visible) {
    return null;
  }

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
          key={`tv-hud-${preferSettingsFocus ? 'settings' : preferSkipFocus ? 'skip' : 'play'}`}
          autoFocus={true}
          trapFocusUp={true}
          trapFocusDown={true}
          trapFocusLeft={true}
          trapFocusRight={true}
          style={{flex: 1, justifyContent: 'space-between'}}>
          {hudBody}
        </TVFocusGuide>
      ) : (
        hudBody
      )}
    </Animated.View>
  );
};

const pillStyle = {
  flexDirection: 'row' as const,
  alignItems: 'center' as const,
  justifyContent: 'center' as const,
  gap: 6,
  height: 36,
  paddingHorizontal: 13,
  borderRadius: 999,
};

const pillTextStyle = {
  fontSize: 12,
  fontWeight: '700' as const,
  fontVariant: ['tabular-nums'] as ('tabular-nums')[],
};
