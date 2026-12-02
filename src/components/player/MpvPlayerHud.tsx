import React, {useEffect, useMemo, useState} from 'react';
import {
  ActivityIndicator,
  NativeModules,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Animated, {
  useAnimatedStyle,
  withTiming,
} from 'react-native-reanimated';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import LinearGradient from 'react-native-linear-gradient';
import Ionicons from '@expo/vector-icons/Ionicons';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import type {SkipInterval} from '../../lib/providers/types';
import type {MpvAspectMode, MpvHudTheme} from '../../lib/storage';
import {BouncyPressable} from '../ui/BouncyPressable';
import {haptics} from '../ui/haptics';
import {MpvScrubBar} from './MpvScrubBar';
import {getAspectLabel, getMpvGlassTokens, MPV_PALETTE} from './mpvTheme';

export type MpvDrawerTab = 'video' | 'playback' | 'subtitles' | 'audio' | 'hud';

export interface MpvPlayerHudProps {
  visible: boolean;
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

  skips?: SkipInterval[];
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
    return (
      skips.find(
        s => currentTime >= s.startTime - 1 && currentTime < s.endTime - 1,
      ) || null
    );
  }, [skips, currentTime]);

  const skipButtonLabel = useMemo(() => {
    if (activeSkipInterval) {
      const typeLabel =
        activeSkipInterval.type === 'outro'
          ? 'Skip Outro'
          : activeSkipInterval.type === 'recap'
            ? 'Skip Recap'
            : 'Skip Intro';
      return typeLabel;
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

  const batteryColor =
    battery.isCharging || battery.level >= 50
      ? MPV_PALETTE.emerald
      : battery.level >= 20
        ? MPV_PALETTE.amber
        : MPV_PALETTE.coral;

  const bufferAheadSec = Math.max(0, Math.round(cachedDuration - currentTime));
  const horizontalPad = Math.max(16, insets.left + 8, insets.right + 8);

  return (
    <Animated.View
      pointerEvents={visible ? 'box-none' : 'none'}
      style={[
        StyleSheet.absoluteFill,
        {zIndex: 80, justifyContent: 'space-between'},
        hudOpacityStyle,
      ]}>
      {/* Top & bottom gradient contrast scrims (pointerEvents none) */}
      <LinearGradient
        pointerEvents="none"
        colors={tokens.scrimTop}
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          height: 112,
        }}
      />
      <LinearGradient
        pointerEvents="none"
        colors={tokens.scrimBottom}
        style={{
          position: 'absolute',
          bottom: 0,
          left: 0,
          right: 0,
          height: 170,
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
            <BouncyPressable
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
            </BouncyPressable>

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
            <BouncyPressable
              onPress={() => {
                resetControlTimeout();
                onToggleOrientation();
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
                name={
                  isFullscreenLandscape
                    ? 'phone-rotate-portrait'
                    : 'phone-rotate-landscape'
                }
                size={18}
                color={tokens.textPrimary}
              />
            </BouncyPressable>

            {/* PiP Button */}
            {canPip && Platform.OS === 'android' && (
              <BouncyPressable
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
                  color={MPV_PALETTE.cyan}
                />
              </BouncyPressable>
            )}

            {/* Cast Button */}
            {canCast && (
              <BouncyPressable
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
                <Ionicons name="tv-outline" size={18} color={MPV_PALETTE.sky} />
              </BouncyPressable>
            )}

            {/* Screen Lock Pill */}
            <BouncyPressable
              onPress={() => {
                haptics.bouncySuccess();
                onToggleLock();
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
              <Ionicons
                name="lock-closed-outline"
                size={17}
                color={MPV_PALETTE.amber}
              />
            </BouncyPressable>

            {/* Quick Settings Gear */}
            <BouncyPressable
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
                colors={['rgba(14, 165, 233, 0.22)', 'rgba(6, 182, 212, 0.14)']}
                style={StyleSheet.absoluteFill}
              />
              <Ionicons
                name="settings-sharp"
                size={18}
                color={MPV_PALETTE.sky}
              />
            </BouncyPressable>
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
          <BouncyPressable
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
          </BouncyPressable>
        )}

        <BouncyPressable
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
            color={MPV_PALETTE.amber}
          />
          <Text
            style={{
              color: tokens.textPrimary,
              fontSize: 13,
              fontWeight: '800',
            }}>
            -{seekIntervalSec}s
          </Text>
        </BouncyPressable>

        {/* Center Play / Pause / Buffering Glass Circle */}
        <BouncyPressable
          pressScale={0.9}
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
            borderColor: paused ? MPV_PALETTE.sky : MPV_PALETTE.emerald,
            shadowColor: paused ? MPV_PALETTE.sky : MPV_PALETTE.emerald,
            shadowOffset: {width: 0, height: 6},
            shadowOpacity: 0.35,
            shadowRadius: 12,
            elevation: 8,
          }}>
          <LinearGradient
            colors={
              paused
                ? ['rgba(14, 165, 233, 0.25)', 'rgba(16, 185, 129, 0.14)']
                : ['rgba(16, 185, 129, 0.22)', 'rgba(14, 165, 233, 0.14)']
            }
            style={StyleSheet.absoluteFill}
          />
          {loading || buffering ? (
            <ActivityIndicator size="large" color={MPV_PALETTE.sky} />
          ) : (
            <Ionicons
              name={paused ? 'play' : 'pause'}
              size={32}
              color={tokens.textPrimary}
              style={{marginLeft: paused ? 3 : 0}}
            />
          )}
        </BouncyPressable>

        <BouncyPressable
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
          <Ionicons name="play-forward" size={18} color={MPV_PALETTE.sky} />
        </BouncyPressable>

        {hasNextEpisode && (
          <BouncyPressable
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
          </BouncyPressable>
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
            overflow: 'hidden',
            backgroundColor: tokens.surfaceBg,
            borderWidth: 1,
            borderColor: tokens.border,
            paddingHorizontal: 14,
            paddingTop: 8,
            paddingBottom: 10,
            shadowColor: '#000',
            shadowOffset: {width: 0, height: 8},
            shadowOpacity: 0.28,
            shadowRadius: 16,
            elevation: 10,
          }}>
          <LinearGradient
            colors={tokens.sheenColors}
            style={StyleSheet.absoluteFill}
          />

          <MpvScrubBar
            currentTime={currentTime}
            duration={duration}
            cachedDuration={cachedDuration}
            isLive={isLive}
            canSeek={canSeek}
            showTimeRemaining={showTimeRemaining}
            onToggleTimer={onToggleTimer}
            onSeekCommit={onSeekCommit}
            clearControlTimeout={clearControlTimeout}
            resetControlTimeout={resetControlTimeout}
            skips={skips}
            seekThumbnailUri={seekThumbnailUri}
            tokens={tokens}
          />

          {/* Quick Action Pill Row directly under scrub bar */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{
              alignItems: 'center',
              gap: 8,
              paddingTop: 8,
            }}>
            {/* Skip Intro Pill */}
            {!isLive && canSeek && (
              <BouncyPressable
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
                  borderColor: 'rgba(245, 158, 11, 0.7)',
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
              </BouncyPressable>
            )}

            {/* Speed Pill */}
            <QuickActionPill
              icon="speedometer-outline"
              label={`${Number(playbackRate.toFixed(2))}×`}
              accent={MPV_PALETTE.emerald}
              tokens={tokens}
              onPress={() => {
                resetControlTimeout();
                onOpenDrawer('playback');
              }}
            />

            {/* Audio Tracks Pill */}
            <QuickActionPill
              icon="volume-high-outline"
              label="Audio"
              accent={MPV_PALETTE.coral}
              tokens={tokens}
              onPress={() => {
                resetControlTimeout();
                onOpenDrawer('audio');
              }}
            />

            {/* Subtitles Pill */}
            <QuickActionPill
              icon="chatbox-ellipses-outline"
              label="Subtitles"
              accent={MPV_PALETTE.amber}
              tokens={tokens}
              onPress={() => {
                resetControlTimeout();
                onOpenDrawer('subtitles');
              }}
            />

            {/* Aspect / Zoom Pill */}
            <QuickActionPill
              icon="expand-outline"
              label={getAspectLabel(aspectMode)}
              accent={MPV_PALETTE.sky}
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
                icon="layers-outline"
                label="Source"
                accent={MPV_PALETTE.cyan}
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
                icon="list-outline"
                label="Episodes"
                accent={MPV_PALETTE.sky}
                tokens={tokens}
                onPress={() => {
                  resetControlTimeout();
                  onOpenEpisodes();
                }}
              />
            )}
          </ScrollView>
        </View>
      </Animated.View>
    </Animated.View>
  );
};

interface QuickActionPillProps {
  icon: React.ComponentProps<typeof Ionicons>['name'];
  label: string;
  accent: string;
  tokens: ReturnType<typeof getMpvGlassTokens>;
  onPress: () => void;
  onLongPress?: () => void;
}

const QuickActionPill = ({
  icon,
  label,
  accent,
  tokens,
  onPress,
  onLongPress,
}: QuickActionPillProps) => (
  <BouncyPressable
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
  </BouncyPressable>
);
