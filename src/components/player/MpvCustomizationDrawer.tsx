import React, {useEffect, useRef} from 'react';
import {
  findNodeHandle,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  UIManager,
  View,
} from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import LinearGradient from 'react-native-linear-gradient';
import Ionicons from '@expo/vector-icons/Ionicons';
import {SelectedTrackType, type SelectedTrack} from 'react-native-video';
import {
  MPV_ASPECT_MODES,
  MPV_HOLD_SPEED_OPTIONS,
  MPV_HUD_TIMEOUT_OPTIONS,
  MPV_SKIP_INTRO_OPTIONS,
  PLAYBACK_SPEED_MAX,
  PLAYBACK_SPEED_MIN,
  PLAYBACK_SPEED_STEP,
  SEEK_INTERVAL_OPTIONS,
  type MpvAspectMode,
  type MpvHudTheme,
} from '../../lib/storage';
import {ALTSTREAM_SPRING} from '../ui/altstreamTheme';
import {isTV} from '../../lib/tv';
import {TVFocusable, TVFocusGuide} from '../tv';
import {BouncyPressable} from '../ui/BouncyPressable';
import {haptics} from '../ui/haptics';
import SearchSubtitles, {type FoundSubtitle} from '../SearchSubtitles';
import type {SavedSubtitle} from '../../lib/subtitles/savedSubtitles';
import type {SubtitlePreferences} from '../../lib/subtitles/style';
import type {SleepTimerOption} from '../../lib/player/sleepTimer';
import {MpvGlassSlider} from './MpvGlassSlider';
import {MpvSubtitlePreviewCard} from './MpvSubtitleOverlay';
import {MpvSubtitleCustomizer} from './MpvSubtitleCustomizer';
import type {MpvDrawerTab} from './MpvPlayerHud';
import {getMpvGlassTokens, MPV_PALETTE} from './mpvTheme';

export interface MpvTrackItem {
  index: number;
  title?: string;
  language?: string;
  type?: string;
}

export interface MpvCustomizationDrawerProps {
  visible: boolean;
  activeTab: MpvDrawerTab;
  onChangeTab: (tab: MpvDrawerTab) => void;
  onClose: () => void;
  hudTheme: MpvHudTheme;

  // Video tab
  aspectMode: MpvAspectMode;
  onChangeAspectMode: (mode: MpvAspectMode) => void;
  pinchToZoomEnabled: boolean;
  onTogglePinchToZoom: (enabled: boolean) => void;
  showStats: boolean;
  onToggleShowStats: (enabled: boolean) => void;
  decoderMode: 'hardware' | 'software';
  onToggleDecoder: () => void;

  // Playback tab
  playbackRate: number;
  onChangePlaybackRate: (rate: number) => void;
  holdSpeedRate: number;
  onChangeHoldSpeedRate: (rate: number) => void;
  sleepTimer: SleepTimerOption;
  sleepMinutesLeft: number | null;
  onSelectSleepTimer: (opt: SleepTimerOption) => void;
  autoPlayNext: boolean;
  onToggleAutoPlayNext: (enabled: boolean) => void;
  autoSkipIntro: boolean;
  onToggleAutoSkipIntro: (enabled: boolean) => void;
  autoSkipRecap: boolean;
  onToggleAutoSkipRecap: (enabled: boolean) => void;
  autoSkipEnding: boolean;
  onToggleAutoSkipEnding: (enabled: boolean) => void;
  showSmartSkipPill: boolean;
  onToggleShowSmartSkipPill: (enabled: boolean) => void;

  // Subtitles tab
  textTracks: MpvTrackItem[];
  selectedTextTrackIndex: number;
  selectedTextTrackTitle?: string;
  savedSubtitles: SavedSubtitle[];
  findSavedSubtitle: (track: MpvTrackItem, list: SavedSubtitle[]) => SavedSubtitle | undefined;
  savedSubtitleLabel: (id: string) => string;
  languageLabel: (lang?: string, fallback?: string) => string;
  onSelectTextTrack: (track: SelectedTrack, index: number, lang?: string) => void;
  onRemoveSavedSubtitle: (id: string) => void;
  onPickExternalSubtitle: () => void;
  searchQuery: string;
  setSearchQuery: (q: string) => void;
  onAddSearchedSubtitle: (track: FoundSubtitle) => void;
  subtitleDelayMs: number;
  onChangeSubtitleDelayMs: (ms: number) => void;
  subtitlePrefs: SubtitlePreferences;
  onUpdateSubtitlePrefs: (patch: Partial<SubtitlePreferences>) => void;
  onResetSubtitlePrefs: () => void;

  // Audio tab
  audioTracks: MpvTrackItem[];
  selectedAudioTrackIndex: number;
  onSelectAudioTrack: (track: SelectedTrack, index: number, lang?: string) => void;
  audioDelayMs: number;
  onChangeAudioDelayMs: (ms: number) => void;

  // HUD & Gestures tab
  seekIntervalSec: number;
  onChangeSeekIntervalSec: (sec: number) => void;
  skipIntroSeconds: number;
  onChangeSkipIntroSeconds: (sec: number) => void;
  hudTimeoutSec: number;
  onChangeHudTimeoutSec: (sec: number) => void;
  onChangeHudTheme: (theme: MpvHudTheme) => void;
  showClockBattery: boolean;
  onToggleClockBattery: (enabled: boolean) => void;
  brightnessGestureEnabled: boolean;
  onToggleBrightnessGesture: (enabled: boolean) => void;
  volumeGestureEnabled: boolean;
  onToggleVolumeGesture: (enabled: boolean) => void;
  seekGestureEnabled: boolean;
  onToggleSeekGesture: (enabled: boolean) => void;
  holdSpeedGestureEnabled: boolean;
  onToggleHoldSpeedGesture: (enabled: boolean) => void;
}

const TABS: Array<{
  key: MpvDrawerTab;
  label: string;
  icon: React.ComponentProps<typeof Ionicons>['name'];
  accent: string;
}> = [
  {key: 'video', label: 'Video', icon: 'film-outline', accent: MPV_PALETTE.sky},
  {key: 'playback', label: 'Play', icon: 'speedometer-outline', accent: MPV_PALETTE.emerald},
  {key: 'subtitles', label: 'Subs', icon: 'chatbox-ellipses-outline', accent: MPV_PALETTE.amber},
  {key: 'audio', label: 'Audio', icon: 'volume-high-outline', accent: MPV_PALETTE.coral},
  {key: 'hud', label: 'HUD', icon: 'sparkles-outline', accent: MPV_PALETTE.cyan},
];

const SPEED_PRESETS = [0.75, 1.0, 1.25, 1.5, 2.0] as const;

const SLEEP_OPTIONS: Array<{value: SleepTimerOption; label: string}> = [
  {value: 'off', label: 'Off'},
  {value: 15, label: '15m'},
  {value: 30, label: '30m'},
  {value: 45, label: '45m'},
  {value: 60, label: '60m'},
  {value: 'episode', label: 'End Ep'},
];

const DOUBLE_TAP_CHOICES = [5, 10, 15, 30].filter(v =>
  SEEK_INTERVAL_OPTIONS.includes(v),
);

export const MpvCustomizationDrawer = ({
  visible,
  activeTab,
  onChangeTab,
  onClose,
  hudTheme,
  aspectMode,
  onChangeAspectMode,
  pinchToZoomEnabled,
  onTogglePinchToZoom,
  showStats,
  onToggleShowStats,
  decoderMode,
  onToggleDecoder,
  playbackRate,
  onChangePlaybackRate,
  holdSpeedRate,
  onChangeHoldSpeedRate,
  sleepTimer,
  sleepMinutesLeft,
  onSelectSleepTimer,
  autoPlayNext,
  onToggleAutoPlayNext,
  autoSkipIntro,
  onToggleAutoSkipIntro,
  autoSkipRecap,
  onToggleAutoSkipRecap,
  autoSkipEnding,
  onToggleAutoSkipEnding,
  showSmartSkipPill,
  onToggleShowSmartSkipPill,
  textTracks,
  selectedTextTrackIndex,
  selectedTextTrackTitle,
  savedSubtitles,
  findSavedSubtitle,
  savedSubtitleLabel,
  languageLabel,
  onSelectTextTrack,
  onRemoveSavedSubtitle,
  onPickExternalSubtitle,
  searchQuery,
  setSearchQuery,
  onAddSearchedSubtitle,
  subtitleDelayMs,
  onChangeSubtitleDelayMs,
  subtitlePrefs,
  onUpdateSubtitlePrefs,
  onResetSubtitlePrefs,
  audioTracks,
  selectedAudioTrackIndex,
  onSelectAudioTrack,
  audioDelayMs,
  onChangeAudioDelayMs,
  seekIntervalSec,
  onChangeSeekIntervalSec,
  skipIntroSeconds,
  onChangeSkipIntroSeconds,
  hudTimeoutSec,
  onChangeHudTimeoutSec,
  onChangeHudTheme,
  showClockBattery,
  onToggleClockBattery,
  brightnessGestureEnabled,
  onToggleBrightnessGesture,
  volumeGestureEnabled,
  onToggleVolumeGesture,
  seekGestureEnabled,
  onToggleSeekGesture,
  holdSpeedGestureEnabled,
  onToggleHoldSpeedGesture,
}: MpvCustomizationDrawerProps) => {
  const insets = useSafeAreaInsets();
  const tokens = getMpvGlassTokens(hudTheme);

  const translateX = useSharedValue(420);
  const backdropOpacity = useSharedValue(0);
  const activeTabRef = useRef<View>(null);

  useEffect(() => {
    if (visible) {
      backdropOpacity.value = withTiming(1, {duration: 200});
      translateX.value = withSpring(0, ALTSTREAM_SPRING.gentle);
      const timer = setTimeout(() => {
        const node = activeTabRef.current as any;
        node?.focus?.();
        const handle = findNodeHandle(node);
        if (handle) {
          UIManager.dispatchViewManagerCommand(handle, 'requestTVFocus', []);
        }
      }, 70);
      return () => clearTimeout(timer);
    }
    backdropOpacity.value = withTiming(0, {duration: 180});
    translateX.value = withTiming(420, {duration: 200});
  }, [visible, backdropOpacity, translateX]);

  const backdropStyle = useAnimatedStyle(() => ({
    opacity: backdropOpacity.value,
  }));

  const drawerStyle = useAnimatedStyle(() => ({
    transform: [{translateX: translateX.value}],
  }));

  const activeAccent =
    TABS.find(t => t.key === activeTab)?.accent || MPV_PALETTE.sky;

  return !isTV || visible ? (
    <View
      pointerEvents={visible ? 'auto' : 'none'}
      importantForAccessibility={visible ? 'auto' : 'no-hide-descendants'}
      style={[StyleSheet.absoluteFill, {zIndex: 120}]}>
      {/* Scrim Backdrop */}
      <Animated.View
        style={[
          StyleSheet.absoluteFill,
          {backgroundColor: 'rgba(2, 6, 23, 0.44)'},
          backdropStyle,
        ]}>
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={onClose}
          focusable={false}
          isTVSelectable={false}
          importantForAccessibility="no"
        />
      </Animated.View>

      {/* Right-side Slide-over Translucent Frosted Panel */}
      <Animated.View
        style={[
          {
            position: 'absolute',
            top: 0,
            right: 0,
            bottom: 0,
            width: 356,
            maxWidth: '90%',
            paddingTop: Math.max(12, insets.top + 4),
            paddingBottom: Math.max(12, insets.bottom + 6),
            paddingRight: Math.max(12, insets.right + 4),
            paddingLeft: 14,
            backgroundColor: tokens.drawerBg,
            borderLeftWidth: 1,
            borderColor: tokens.border,
            shadowColor: '#000',
            shadowOffset: {width: -8, height: 0},
            shadowOpacity: 0.35,
            shadowRadius: 20,
            elevation: 16,
          },
          drawerStyle,
        ]}>
        <TVFocusGuide
          autoFocus={visible}
          trapFocusLeft={visible}
          trapFocusRight={visible}
          trapFocusUp={visible}
          trapFocusDown={visible}
          style={{flex: 1}}>
        <LinearGradient
          pointerEvents="none"
          colors={tokens.sheenColors}
          style={StyleSheet.absoluteFill}
        />

        {/* Drawer Header */}
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginBottom: 10,
          }}>
          <View style={{flexDirection: 'row', alignItems: 'center', gap: 8}}>
            <View
              style={{
                width: 8,
                height: 20,
                borderRadius: 4,
                backgroundColor: activeAccent,
              }}
            />
            <Text
              style={{
                color: tokens.textPrimary,
                fontSize: 16,
                fontWeight: '800',
              }}>
              Player Studio
            </Text>
          </View>
          {isTV ? (
            <TVFocusable
              registerScreenFocus={false}
              onPress={onClose}
              borderRadius={17}
              accessibilityRole="button"
              accessibilityLabel="Close Player Studio"
              style={{
                width: 34,
                height: 34,
                borderRadius: 17,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: tokens.chipBg,
                borderWidth: 1,
                borderColor: tokens.border,
              }}>
              <Ionicons name="close" size={18} color={tokens.textPrimary} />
            </TVFocusable>
          ) : (
            <BouncyPressable
              onPress={() => {
                haptics.lightTap();
                onClose();
              }}
              style={{
                width: 34,
                height: 34,
                borderRadius: 17,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: tokens.chipBg,
                borderWidth: 1,
                borderColor: tokens.border,
              }}>
              <Ionicons name="close" size={18} color={tokens.textPrimary} />
            </BouncyPressable>
          )}
        </View>

        {/* Segmented Tab Bar */}
        <View
          style={{
            flexDirection: 'row',
            gap: 5,
            padding: 4,
            borderRadius: 16,
            backgroundColor: tokens.chipBg,
            borderWidth: 1,
            borderColor: tokens.border,
            marginBottom: 12,
          }}>
          {TABS.map(tab => {
            const active = activeTab === tab.key;
            if (isTV) {
              return (
                <TVFocusable
                  key={tab.key}
                  ref={active ? activeTabRef : undefined}
                  registerScreenFocus={false}
                  hasTVPreferredFocus={visible && active}
                  onPress={() => onChangeTab(tab.key)}
                  borderRadius={12}
                  accessibilityRole="button"
                  accessibilityLabel={`${tab.label} tab`}
                  style={{
                    flex: 1,
                    alignItems: 'center',
                    justifyContent: 'center',
                    paddingVertical: 7,
                    borderRadius: 12,
                    backgroundColor: active
                      ? tokens.surfaceStrongBg
                      : 'transparent',
                    borderWidth: active ? 1 : 0,
                    borderColor: active ? tab.accent : 'transparent',
                    gap: 2,
                  }}>
                  <Ionicons
                    name={tab.icon}
                    size={15}
                    color={active ? tab.accent : tokens.textMuted}
                  />
                  <Text
                    style={{
                      color: active ? tokens.textPrimary : tokens.textMuted,
                      fontSize: 10,
                      fontWeight: active ? '800' : '600',
                    }}>
                    {tab.label}
                  </Text>
                </TVFocusable>
              );
            }
            return (
              <BouncyPressable
                key={tab.key}
                onPress={() => {
                  haptics.softSelect();
                  onChangeTab(tab.key);
                }}
                containerStyle={{flex: 1}}
                style={{
                  alignItems: 'center',
                  justifyContent: 'center',
                  paddingVertical: 7,
                  borderRadius: 12,
                  backgroundColor: active
                    ? tokens.surfaceStrongBg
                    : 'transparent',
                  borderWidth: active ? 1 : 0,
                  borderColor: active ? tab.accent : 'transparent',
                  gap: 2,
                }}>
                <Ionicons
                  name={tab.icon}
                  size={15}
                  color={active ? tab.accent : tokens.textMuted}
                />
                <Text
                  style={{
                    color: active ? tokens.textPrimary : tokens.textMuted,
                    fontSize: 10,
                    fontWeight: active ? '800' : '600',
                  }}>
                  {tab.label}
                </Text>
              </BouncyPressable>
            );
          })}
        </View>

        {/* Tab Body */}
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{paddingBottom: 20, gap: 14}}>
          {/* VIDEO TAB */}
          {activeTab === 'video' && (
            <>
              <SectionTitle label="ASPECT & ZOOM" accent={MPV_PALETTE.sky} />
              <View style={{flexDirection: 'row', flexWrap: 'wrap', gap: 8}}>
                {MPV_ASPECT_MODES.map(opt => {
                  const selected = aspectMode === opt.mode;
                  return (
                    <ChoiceChip
                      key={opt.mode}
                      label={opt.label}
                      selected={selected}
                      accent={MPV_PALETTE.sky}
                      tokens={tokens}
                      onPress={() => onChangeAspectMode(opt.mode)}
                    />
                  );
                })}
              </View>

              <ToggleRow
                label="Pinch-to-Zoom (Fit / Fill)"
                subtitle="Pinch video to zoom & snap"
                value={pinchToZoomEnabled}
                accent={MPV_PALETTE.sky}
                tokens={tokens}
                onValueChange={onTogglePinchToZoom}
              />

              <ToggleRow
                label="Stream Stats HUD"
                subtitle="Resolution, buffer & bitrate pill"
                value={showStats}
                accent={MPV_PALETTE.emerald}
                tokens={tokens}
                onValueChange={onToggleShowStats}
              />

              {Platform.OS === 'android' && (
                <View
                  style={{
                    borderRadius: 16,
                    padding: 12,
                    backgroundColor: tokens.chipBg,
                    borderWidth: 1,
                    borderColor: tokens.border,
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                  }}>
                  <View style={{flex: 1, paddingRight: 10}}>
                    <Text
                      style={{
                        color: tokens.textPrimary,
                        fontSize: 13,
                        fontWeight: '700',
                      }}>
                      Video Decoder
                    </Text>
                    <Text
                      style={{
                        color: tokens.textMuted,
                        fontSize: 11,
                        marginTop: 2,
                      }}>
                      Switch between Hardware & Software
                    </Text>
                  </View>
                  {isTV ? (
                    <TVFocusable
                      registerScreenFocus={false}
                      onPress={onToggleDecoder}
                      borderRadius={999}
                      accessibilityRole="button"
                      accessibilityLabel="Toggle video decoder"
                      style={{
                        paddingHorizontal: 14,
                        paddingVertical: 7,
                        borderRadius: 999,
                        backgroundColor:
                          decoderMode === 'hardware'
                            ? 'rgba(14, 165, 233, 0.2)'
                            : 'rgba(245, 158, 11, 0.2)',
                        borderWidth: 1,
                        borderColor:
                          decoderMode === 'hardware'
                            ? MPV_PALETTE.sky
                            : MPV_PALETTE.amber,
                      }}>
                      <Text
                        style={{
                          color:
                            decoderMode === 'hardware'
                              ? MPV_PALETTE.sky
                              : MPV_PALETTE.amber,
                          fontSize: 12,
                          fontWeight: '800',
                        }}>
                        {decoderMode === 'hardware' ? 'HW Decoder' : 'SW Decoder'}
                      </Text>
                    </TVFocusable>
                  ) : (
                    <BouncyPressable
                      onPress={onToggleDecoder}
                      style={{
                        paddingHorizontal: 14,
                        paddingVertical: 7,
                        borderRadius: 999,
                        backgroundColor:
                          decoderMode === 'hardware'
                            ? 'rgba(14, 165, 233, 0.2)'
                            : 'rgba(245, 158, 11, 0.2)',
                        borderWidth: 1,
                        borderColor:
                          decoderMode === 'hardware'
                            ? MPV_PALETTE.sky
                            : MPV_PALETTE.amber,
                      }}>
                      <Text
                        style={{
                          color:
                            decoderMode === 'hardware'
                              ? MPV_PALETTE.sky
                              : MPV_PALETTE.amber,
                          fontSize: 12,
                          fontWeight: '800',
                        }}>
                        {decoderMode === 'hardware' ? 'HW Decoder' : 'SW Decoder'}
                      </Text>
                    </BouncyPressable>
                  )}
                </View>
              )}
            </>
          )}

          {/* PLAYBACK TAB */}
          {activeTab === 'playback' && (
            <>
              <View
                style={{
                  borderRadius: 16,
                  padding: 12,
                  backgroundColor: tokens.chipBg,
                  borderWidth: 1,
                  borderColor: tokens.border,
                }}>
                <View
                  style={{
                    flexDirection: 'row',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    marginBottom: 4,
                  }}>
                  <Text
                    style={{
                      color: tokens.textPrimary,
                      fontSize: 13,
                      fontWeight: '700',
                    }}>
                    Playback Speed
                  </Text>
                  <Text
                    style={{
                      color: MPV_PALETTE.emerald,
                      fontSize: 14,
                      fontWeight: '800',
                    }}>
                    {playbackRate.toFixed(2).replace(/\.00$/, '.0')}×
                  </Text>
                </View>
                <MpvGlassSlider
                  value={playbackRate}
                  min={PLAYBACK_SPEED_MIN}
                  max={PLAYBACK_SPEED_MAX}
                  step={PLAYBACK_SPEED_STEP}
                  accentColor={MPV_PALETTE.emerald}
                  secondaryColor={MPV_PALETTE.sky}
                  tokens={tokens}
                  onValueChange={onChangePlaybackRate}
                />
                <View
                  style={{
                    flexDirection: 'row',
                    flexWrap: 'wrap',
                    gap: 6,
                    marginTop: 8,
                  }}>
                  {SPEED_PRESETS.map(rate => (
                    <ChoiceChip
                      key={rate}
                      label={`${rate}×`}
                      selected={Math.abs(playbackRate - rate) < 0.01}
                      accent={MPV_PALETTE.emerald}
                      tokens={tokens}
                      onPress={() => onChangePlaybackRate(rate)}
                    />
                  ))}
                </View>
              </View>

              <SectionTitle
                label="PRESS & HOLD SPEED MULTIPLIER"
                accent={MPV_PALETTE.coral}
              />
              <View style={{flexDirection: 'row', flexWrap: 'wrap', gap: 8}}>
                {MPV_HOLD_SPEED_OPTIONS.map(rate => (
                  <ChoiceChip
                    key={rate}
                    label={`${rate.toFixed(1)}×`}
                    selected={Math.abs(holdSpeedRate - rate) < 0.05}
                    accent={MPV_PALETTE.coral}
                    tokens={tokens}
                    onPress={() => onChangeHoldSpeedRate(rate)}
                  />
                ))}
              </View>

              <SectionTitle
                label={
                  sleepTimer !== 'off' && sleepMinutesLeft && sleepMinutesLeft > 0
                    ? `SLEEP TIMER (${sleepMinutesLeft}M LEFT)`
                    : 'SLEEP TIMER'
                }
                accent={MPV_PALETTE.amber}
              />
              <View style={{flexDirection: 'row', flexWrap: 'wrap', gap: 8}}>
                {SLEEP_OPTIONS.map(opt => (
                  <ChoiceChip
                    key={opt.value}
                    label={opt.label}
                    selected={sleepTimer === opt.value}
                    accent={MPV_PALETTE.amber}
                    tokens={tokens}
                    onPress={() => onSelectSleepTimer(opt.value)}
                  />
                ))}
              </View>

              <ToggleRow
                label="Auto-Play Next Episode"
                subtitle="Countdown automatically at episode end"
                value={autoPlayNext}
                accent={MPV_PALETTE.emerald}
                tokens={tokens}
                onValueChange={onToggleAutoPlayNext}
              />

              <SectionTitle
                label="SMART SKIPPING (ANISKIP & INTRODB)"
                accent={MPV_PALETTE.amber}
              />
              <ToggleRow
                label="Auto-Skip Opening / Intro"
                subtitle="Automatically jump past OP & show intros"
                value={autoSkipIntro}
                accent={MPV_PALETTE.amber}
                tokens={tokens}
                onValueChange={onToggleAutoSkipIntro}
              />
              <ToggleRow
                label="Auto-Skip Recap"
                subtitle="Automatically jump past episode recaps"
                value={autoSkipRecap}
                accent={MPV_PALETTE.cyan}
                tokens={tokens}
                onValueChange={onToggleAutoSkipRecap}
              />
              <ToggleRow
                label="Auto-Skip Ending"
                subtitle="Automatically skip ED & end credits"
                value={autoSkipEnding}
                accent={MPV_PALETTE.coral}
                tokens={tokens}
                onValueChange={onToggleAutoSkipEnding}
              />
              <ToggleRow
                label="Show Smart Skip Prompt Pill"
                subtitle="Floating glass skip pill when inside an interval"
                value={showSmartSkipPill}
                accent={MPV_PALETTE.emerald}
                tokens={tokens}
                onValueChange={onToggleShowSmartSkipPill}
              />
            </>
          )}

          {/* SUBTITLES TAB */}
          {activeTab === 'subtitles' && (
            <>
              <MpvSubtitlePreviewCard prefs={subtitlePrefs} tokens={tokens} />

              <SectionTitle label="SUBTITLE TRACK" accent={MPV_PALETTE.amber} />
              <View style={{gap: 6}}>
                <TrackSelectRow
                  title="Off (Disabled)"
                  selected={selectedTextTrackIndex === 1000}
                  accent={MPV_PALETTE.amber}
                  tokens={tokens}
                  onPress={() =>
                    onSelectTextTrack(
                      {type: SelectedTrackType.DISABLED},
                      1000,
                      '',
                    )
                  }
                />

                {textTracks.map(track => {
                  const saved = findSavedSubtitle(track, savedSubtitles);
                  const selected = selectedTextTrackIndex === track.index;
                  const title = languageLabel(track.language, 'Unknown');
                  const sub = [
                    saved
                      ? saved.origin === 'search'
                        ? 'Saved search'
                        : 'Saved file'
                      : track.type,
                    saved?.title || track.title,
                  ]
                    .filter(Boolean)
                    .join(' · ');

                  return (
                    <TrackSelectRow
                      key={`sub-${track.index}-${track.title || ''}`}
                      title={title}
                      subtitle={sub}
                      selected={selected}
                      accent={MPV_PALETTE.amber}
                      tokens={tokens}
                      onRemove={
                        saved
                          ? () => onRemoveSavedSubtitle(saved.id)
                          : undefined
                      }
                      onPress={() =>
                        onSelectTextTrack(
                          {
                            type: SelectedTrackType.INDEX,
                            value: String(track.index),
                          },
                          track.index,
                          track.language || '',
                        )
                      }
                    />
                  );
                })}

                {savedSubtitles
                  .filter(
                    saved =>
                      !textTracks.some(track =>
                        findSavedSubtitle(track, [saved]),
                      ),
                  )
                  .map(saved => {
                    const label = savedSubtitleLabel(saved.id);
                    const selected = selectedTextTrackTitle === label;
                    return (
                      <TrackSelectRow
                        key={saved.id}
                        title={languageLabel(saved.language, 'Saved Subtitle')}
                        subtitle={saved.title}
                        selected={selected}
                        accent={MPV_PALETTE.amber}
                        tokens={tokens}
                        onRemove={() => onRemoveSavedSubtitle(saved.id)}
                        onPress={() =>
                          onSelectTextTrack(
                            {type: SelectedTrackType.TITLE, value: label},
                            -1,
                            saved.language || '',
                          )
                        }
                      />
                    );
                  })}

                <View style={{flexDirection: 'row', gap: 8, marginTop: 2}}>
                  {isTV ? (
                    <TVFocusable
                      registerScreenFocus={false}
                      onPress={onPickExternalSubtitle}
                      borderRadius={12}
                      accessibilityRole="button"
                      accessibilityLabel="Load external subtitle file"
                      style={{
                        flex: 1,
                        flexDirection: 'row',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: 6,
                        paddingVertical: 9,
                        borderRadius: 12,
                        backgroundColor: tokens.chipBg,
                        borderWidth: 1,
                        borderColor: tokens.border,
                      }}>
                      <Ionicons
                        name="document-attach-outline"
                        size={15}
                        color={MPV_PALETTE.amber}
                      />
                      <Text
                        style={{
                          color: tokens.textPrimary,
                          fontSize: 12,
                          fontWeight: '700',
                        }}>
                        Load File
                      </Text>
                    </TVFocusable>
                  ) : (
                    <BouncyPressable
                      onPress={onPickExternalSubtitle}
                      containerStyle={{flex: 1}}
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: 6,
                        paddingVertical: 9,
                        borderRadius: 12,
                        backgroundColor: tokens.chipBg,
                        borderWidth: 1,
                        borderColor: tokens.border,
                      }}>
                      <Ionicons
                        name="document-attach-outline"
                        size={15}
                        color={MPV_PALETTE.amber}
                      />
                      <Text
                        style={{
                          color: tokens.textPrimary,
                          fontSize: 12,
                          fontWeight: '700',
                        }}>
                        Load File
                      </Text>
                    </BouncyPressable>
                  )}
                </View>

                <SearchSubtitles
                  searchQuery={searchQuery}
                  setSearchQuery={setSearchQuery}
                  onAddSubtitle={onAddSearchedSubtitle}
                />
              </View>

              {/* Subtitle Delay (-10.0s to +10.0s, 0.1s steps) */}
              <SyncDelayCard
                label="Subtitle Timing Delay"
                delayMs={subtitleDelayMs}
                minSec={-10}
                maxSec={10}
                stepMs={500}
                accent={MPV_PALETTE.amber}
                tokens={tokens}
                onChangeDelayMs={onChangeSubtitleDelayMs}
              />

              {/* Full mpvKt Subtitle Customization */}
              <MpvSubtitleCustomizer
                prefs={subtitlePrefs}
                tokens={tokens}
                onUpdatePrefs={onUpdateSubtitlePrefs}
                onResetToMpvDefault={onResetSubtitlePrefs}
              />
            </>
          )}

          {/* AUDIO TAB */}
          {activeTab === 'audio' && (
            <>
              <SyncDelayCard
                label="Audio Sync Delay"
                delayMs={audioDelayMs}
                accent={MPV_PALETTE.coral}
                tokens={tokens}
                onChangeDelayMs={onChangeAudioDelayMs}
              />

              <SectionTitle label="AUDIO TRACKS" accent={MPV_PALETTE.coral} />
              {audioTracks.length === 0 ? (
                <Text
                  style={{
                    color: tokens.textMuted,
                    fontSize: 12,
                    fontWeight: '600',
                  }}>
                  No selectable audio tracks found on this stream.
                </Text>
              ) : (
                <View style={{gap: 6}}>
                  {audioTracks.map((track, idx) => (
                    <TrackSelectRow
                      key={`aud-${idx}-${track.language || ''}`}
                      title={languageLabel(
                        track.language,
                        `Audio track ${idx + 1}`,
                      )}
                      subtitle={[track.type, track.title]
                        .filter(Boolean)
                        .join(' · ')}
                      selected={selectedAudioTrackIndex === idx}
                      accent={MPV_PALETTE.coral}
                      tokens={tokens}
                      onPress={() =>
                        onSelectAudioTrack(
                          {
                            type: SelectedTrackType.LANGUAGE,
                            value: track.language,
                          },
                          idx,
                          track.language || '',
                        )
                      }
                    />
                  ))}
                </View>
              )}
            </>
          )}

          {/* HUD & GESTURES TAB */}
          {activeTab === 'hud' && (
            <>
              <SectionTitle label="GLASS HUD STYLE" accent={MPV_PALETTE.cyan} />
              <View style={{flexDirection: 'row', gap: 8}}>
                <ChoiceChip
                  label="Dark Frosted Glass"
                  selected={hudTheme === 'dark'}
                  accent={MPV_PALETTE.cyan}
                  tokens={tokens}
                  onPress={() => onChangeHudTheme('dark')}
                />
                <ChoiceChip
                  label="Light Frosted Glass"
                  selected={hudTheme === 'light'}
                  accent={MPV_PALETTE.sky}
                  tokens={tokens}
                  onPress={() => onChangeHudTheme('light')}
                />
              </View>

              <SectionTitle label="DOUBLE-TAP SEEK" accent={MPV_PALETTE.sky} />
              <View style={{flexDirection: 'row', flexWrap: 'wrap', gap: 8}}>
                {DOUBLE_TAP_CHOICES.map(sec => (
                  <ChoiceChip
                    key={sec}
                    label={`${sec}s`}
                    selected={seekIntervalSec === sec}
                    accent={MPV_PALETTE.sky}
                    tokens={tokens}
                    onPress={() => onChangeSeekIntervalSec(sec)}
                  />
                ))}
              </View>

              <SectionTitle
                label="SKIP INTRO JUMP"
                accent={MPV_PALETTE.amber}
              />
              <View style={{flexDirection: 'row', flexWrap: 'wrap', gap: 8}}>
                {MPV_SKIP_INTRO_OPTIONS.map(sec => (
                  <ChoiceChip
                    key={sec}
                    label={`+${sec}s`}
                    selected={skipIntroSeconds === sec}
                    accent={MPV_PALETTE.amber}
                    tokens={tokens}
                    onPress={() => onChangeSkipIntroSeconds(sec)}
                  />
                ))}
              </View>

              <SectionTitle
                label="HUD AUTO-HIDE TIMEOUT"
                accent={MPV_PALETTE.emerald}
              />
              <View style={{flexDirection: 'row', flexWrap: 'wrap', gap: 8}}>
                {MPV_HUD_TIMEOUT_OPTIONS.map(sec => (
                  <ChoiceChip
                    key={sec}
                    label={`${sec}s`}
                    selected={hudTimeoutSec === sec}
                    accent={MPV_PALETTE.emerald}
                    tokens={tokens}
                    onPress={() => onChangeHudTimeoutSec(sec)}
                  />
                ))}
              </View>

              <ToggleRow
                label="Show Clock & Battery"
                subtitle="Live time and charge % pill in top bar"
                value={showClockBattery}
                accent={MPV_PALETTE.cyan}
                tokens={tokens}
                onValueChange={onToggleClockBattery}
              />

              <SectionTitle label="GESTURES" accent={MPV_PALETTE.sky} />
              <ToggleRow
                label="Left Swipe Brightness"
                value={brightnessGestureEnabled}
                accent={MPV_PALETTE.amber}
                tokens={tokens}
                onValueChange={onToggleBrightnessGesture}
              />
              <ToggleRow
                label="Right Swipe Volume"
                value={volumeGestureEnabled}
                accent={MPV_PALETTE.sky}
                tokens={tokens}
                onValueChange={onToggleVolumeGesture}
              />
              <ToggleRow
                label="Horizontal Swipe Scrub & Double-Tap"
                value={seekGestureEnabled}
                accent={MPV_PALETTE.emerald}
                tokens={tokens}
                onValueChange={onToggleSeekGesture}
              />
              <ToggleRow
                label="Hold Video for Fast Speed"
                value={holdSpeedGestureEnabled}
                accent={MPV_PALETTE.coral}
                tokens={tokens}
                onValueChange={onToggleHoldSpeedGesture}
              />
              <ToggleRow
                label="Pinch-to-Zoom Fit/Fill"
                value={pinchToZoomEnabled}
                accent={MPV_PALETTE.cyan}
                tokens={tokens}
                onValueChange={onTogglePinchToZoom}
              />
            </>
          )}
        </ScrollView>
        </TVFocusGuide>
      </Animated.View>
    </View>
  ) : null;
};

const SectionTitle = ({label, accent}: {label: string; accent: string}) => (
  <Text
    style={{
      color: accent,
      fontSize: 11,
      fontWeight: '800',
      letterSpacing: 0.7,
    }}>
    {label}
  </Text>
);

const RowHeader = ({
  label,
  value,
  accent,
  tokens,
}: {
  label: string;
  value: string;
  accent: string;
  tokens: ReturnType<typeof getMpvGlassTokens>;
}) => (
  <View
    style={{
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginBottom: 2,
    }}>
    <Text style={{color: tokens.textPrimary, fontSize: 12, fontWeight: '700'}}>
      {label}
    </Text>
    <Text style={{color: accent, fontSize: 12, fontWeight: '800'}}>{value}</Text>
  </View>
);

const ChoiceChip = ({
  label,
  selected,
  accent,
  tokens,
  onPress,
}: {
  label: string;
  selected: boolean;
  accent: string;
  tokens: ReturnType<typeof getMpvGlassTokens>;
  onPress: () => void;
}) => {
  const chipStyle = {
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: selected ? tokens.chipActiveBg : tokens.chipBg,
    borderWidth: 1,
    borderColor: selected ? accent : tokens.border,
  } as const;

  if (isTV) {
    return (
      <TVFocusable
        registerScreenFocus={false}
        onPress={onPress}
        borderRadius={999}
        accessibilityRole="button"
        accessibilityLabel={label}
        style={chipStyle}>
        <Text
          style={{
            color: selected ? accent : tokens.textPrimary,
            fontSize: 12,
            fontWeight: '700',
          }}>
          {label}
        </Text>
      </TVFocusable>
    );
  }

  return (
    <BouncyPressable
      onPress={() => {
        haptics.softSelect();
        onPress();
      }}
      style={chipStyle}>
      <Text
        style={{
          color: selected ? accent : tokens.textPrimary,
          fontSize: 12,
          fontWeight: '700',
        }}>
        {label}
      </Text>
    </BouncyPressable>
  );
};

const ToggleRow = ({
  label,
  subtitle,
  value,
  accent,
  tokens,
  onValueChange,
}: {
  label: string;
  subtitle?: string;
  value: boolean;
  accent: string;
  tokens: ReturnType<typeof getMpvGlassTokens>;
  onValueChange: (val: boolean) => void;
}) => {
  const rowStyle = {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 14,
    backgroundColor: tokens.chipBg,
    borderWidth: 1,
    borderColor: tokens.border,
  } as const;

  if (isTV) {
    return (
      <TVFocusable
        registerScreenFocus={false}
        onPress={() => onValueChange(!value)}
        borderRadius={14}
        accessibilityRole="switch"
        accessibilityLabel={label}
        accessibilityState={{checked: value}}
        style={rowStyle}>
        <View style={{flex: 1, paddingRight: 10}}>
          <Text
            style={{
              color: tokens.textPrimary,
              fontSize: 13,
              fontWeight: '700',
            }}>
            {label}
          </Text>
          {subtitle ? (
            <Text
              style={{
                color: tokens.textMuted,
                fontSize: 11,
                marginTop: 2,
              }}>
              {subtitle}
            </Text>
          ) : null}
        </View>
        <View pointerEvents="none">
          <Switch
            value={value}
            focusable={false}
            trackColor={{false: tokens.trackBg, true: accent}}
            thumbColor="#FFFFFF"
          />
        </View>
      </TVFocusable>
    );
  }

  return (
    <View style={rowStyle}>
      <View style={{flex: 1, paddingRight: 10}}>
        <Text
          style={{
            color: tokens.textPrimary,
            fontSize: 13,
            fontWeight: '700',
          }}>
          {label}
        </Text>
        {subtitle ? (
          <Text
            style={{
              color: tokens.textMuted,
              fontSize: 11,
              marginTop: 2,
            }}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      <Switch
        value={value}
        onValueChange={val => {
          haptics.softSelect();
          onValueChange(val);
        }}
        trackColor={{false: tokens.trackBg, true: accent}}
        thumbColor="#FFFFFF"
      />
    </View>
  );
};

const TrackSelectRow = ({
  title,
  subtitle,
  selected,
  accent,
  tokens,
  onPress,
  onRemove,
}: {
  title: string;
  subtitle?: string;
  selected: boolean;
  accent: string;
  tokens: ReturnType<typeof getMpvGlassTokens>;
  onPress: () => void;
  onRemove?: () => void;
}) => (
  <View
    style={{
      flexDirection: 'row',
      alignItems: 'center',
      borderRadius: 14,
      backgroundColor: selected ? tokens.chipActiveBg : tokens.chipBg,
      borderWidth: 1,
      borderColor: selected ? accent : tokens.border,
      paddingHorizontal: 12,
      paddingVertical: 10,
      gap: 8,
    }}>
    {isTV ? (
      <TVFocusable
        registerScreenFocus={false}
        onPress={onPress}
        borderRadius={10}
        accessibilityRole="button"
        accessibilityLabel={title}
        style={{flex: 1, paddingVertical: 2}}>
        <Text
          numberOfLines={1}
          style={{
            color: selected ? accent : tokens.textPrimary,
            fontSize: 13,
            fontWeight: selected ? '800' : '700',
          }}>
          {title}
        </Text>
        {subtitle ? (
          <Text
            numberOfLines={1}
            style={{color: tokens.textMuted, fontSize: 11, marginTop: 2}}>
            {subtitle}
          </Text>
        ) : null}
      </TVFocusable>
    ) : (
      <Pressable onPress={onPress} style={{flex: 1}}>
        <Text
          numberOfLines={1}
          style={{
            color: selected ? accent : tokens.textPrimary,
            fontSize: 13,
            fontWeight: selected ? '800' : '700',
          }}>
          {title}
        </Text>
        {subtitle ? (
          <Text
            numberOfLines={1}
            style={{color: tokens.textMuted, fontSize: 11, marginTop: 2}}>
            {subtitle}
          </Text>
        ) : null}
      </Pressable>
    )}
    {selected && <Ionicons name="checkmark-circle" size={18} color={accent} />}
    {onRemove &&
      (isTV ? (
        <TVFocusable
          registerScreenFocus={false}
          onPress={onRemove}
          borderRadius={10}
          accessibilityRole="button"
          accessibilityLabel={`Remove ${title}`}
          style={{padding: 4}}>
          <Ionicons name="trash-outline" size={16} color={MPV_PALETTE.coral} />
        </TVFocusable>
      ) : (
        <Pressable onPress={onRemove} hitSlop={8}>
          <Ionicons name="trash-outline" size={16} color={MPV_PALETTE.coral} />
        </Pressable>
      ))}
  </View>
);

const SyncDelayCard = ({
  label,
  delayMs,
  minSec = -5,
  maxSec = 5,
  stepMs = 100,
  accent,
  tokens,
  onChangeDelayMs,
}: {
  label: string;
  delayMs: number;
  minSec?: number;
  maxSec?: number;
  stepMs?: number;
  accent: string;
  tokens: ReturnType<typeof getMpvGlassTokens>;
  onChangeDelayMs: (ms: number) => void;
}) => {
  const sec = delayMs / 1000;
  const formatted = `${sec > 0 ? '+' : ''}${sec.toFixed(1)}s`;
  const minMs = minSec * 1000;
  const maxMs = maxSec * 1000;
  const stepLabel = `${(stepMs / 1000).toFixed(1)}s`;

  const stepBy = (deltaMs: number) => {
    haptics.softSelect();
    const clamped = Math.max(minMs, Math.min(maxMs, delayMs + deltaMs));
    onChangeDelayMs(Math.round(clamped / 100) * 100);
  };

  return (
    <View
      style={{
        borderRadius: 16,
        padding: 12,
        backgroundColor: tokens.chipBg,
        borderWidth: 1,
        borderColor: tokens.border,
      }}>
      <RowHeader label={label} value={formatted} accent={accent} tokens={tokens} />
      <MpvGlassSlider
        value={sec}
        min={minSec}
        max={maxSec}
        step={0.1}
        accentColor={accent}
        secondaryColor={MPV_PALETTE.sky}
        tokens={tokens}
        onValueChange={val => onChangeDelayMs(Math.round(val * 10) * 100)}
      />
      <View
        style={{
          flexDirection: 'row',
          justifyContent: 'space-between',
          gap: 8,
          marginTop: 6,
        }}>
        {isTV ? (
          <>
            <TVFocusable
              registerScreenFocus={false}
              onPress={() => stepBy(-stepMs)}
              borderRadius={10}
              accessibilityRole="button"
              accessibilityLabel={`Decrease ${label} by ${stepLabel}`}
              style={{
                flex: 1,
                paddingVertical: 6,
                borderRadius: 10,
                alignItems: 'center',
                backgroundColor: tokens.surfaceBg,
                borderWidth: 1,
                borderColor: tokens.border,
              }}>
              <Text style={{color: tokens.textPrimary, fontSize: 12, fontWeight: '700'}}>
                -{stepLabel}
              </Text>
            </TVFocusable>
            <TVFocusable
              registerScreenFocus={false}
              onPress={() => onChangeDelayMs(0)}
              borderRadius={10}
              accessibilityRole="button"
              accessibilityLabel={`Reset ${label}`}
              style={{
                flex: 1,
                paddingVertical: 6,
                borderRadius: 10,
                alignItems: 'center',
                backgroundColor: tokens.surfaceBg,
                borderWidth: 1,
                borderColor: tokens.border,
              }}>
              <Text style={{color: accent, fontSize: 12, fontWeight: '800'}}>
                Reset
              </Text>
            </TVFocusable>
            <TVFocusable
              registerScreenFocus={false}
              onPress={() => stepBy(stepMs)}
              borderRadius={10}
              accessibilityRole="button"
              accessibilityLabel={`Increase ${label} by ${stepLabel}`}
              style={{
                flex: 1,
                paddingVertical: 6,
                borderRadius: 10,
                alignItems: 'center',
                backgroundColor: tokens.surfaceBg,
                borderWidth: 1,
                borderColor: tokens.border,
              }}>
              <Text style={{color: tokens.textPrimary, fontSize: 12, fontWeight: '700'}}>
                +{stepLabel}
              </Text>
            </TVFocusable>
          </>
        ) : (
          <>
            <BouncyPressable
              onPress={() => stepBy(-stepMs)}
              containerStyle={{flex: 1}}
              style={{
                paddingVertical: 6,
                borderRadius: 10,
                alignItems: 'center',
                backgroundColor: tokens.surfaceBg,
                borderWidth: 1,
                borderColor: tokens.border,
              }}>
              <Text style={{color: tokens.textPrimary, fontSize: 12, fontWeight: '700'}}>
                -{stepLabel}
              </Text>
            </BouncyPressable>
            <BouncyPressable
              onPress={() => {
                haptics.lightTap();
                onChangeDelayMs(0);
              }}
              containerStyle={{flex: 1}}
              style={{
                paddingVertical: 6,
                borderRadius: 10,
                alignItems: 'center',
                backgroundColor: tokens.surfaceBg,
                borderWidth: 1,
                borderColor: tokens.border,
              }}>
              <Text style={{color: accent, fontSize: 12, fontWeight: '800'}}>
                Reset
              </Text>
            </BouncyPressable>
            <BouncyPressable
              onPress={() => stepBy(stepMs)}
              containerStyle={{flex: 1}}
              style={{
                paddingVertical: 6,
                borderRadius: 10,
                alignItems: 'center',
                backgroundColor: tokens.surfaceBg,
                borderWidth: 1,
                borderColor: tokens.border,
              }}>
              <Text style={{color: tokens.textPrimary, fontSize: 12, fontWeight: '700'}}>
                +{stepLabel}
              </Text>
            </BouncyPressable>
          </>
        )}
      </View>
    </View>
  );
};
