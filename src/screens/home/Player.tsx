import {topControlPillStyle} from '../../lib/player/topControlPillStyle';
import {
  clampTimelineSeek,
  liveTimeLabel,
  playbackTimeline,
  type LiveTimelineEvent,
} from '../../lib/player/liveTimeline';
import {findSavedSubtitle, savedSubtitleLabel} from '../../lib/subtitles/savedSubtitles';
import RemovableSubtitleRow from '../../components/RemovableSubtitleRow';
import {getPlaybackQuality} from '../../lib/player/playbackQuality';
import {getStreamDrm} from '../../lib/player/streamDrm';
import {localContentId} from '../../lib/localContent/library';
import useLocalContentStore from '../../lib/zustand/localContentStore';
import PlayerMoreMenu from '../../components/PlayerMoreMenu';
import {PlayerControlStyle} from '../../lib/player/controlStyle';
import {languageLabel, shortLanguageLabel} from '../../lib/player/languageLabel';
import {usePlayerControlAnimations} from '../../components/media-console/hooks/usePlayerControlAnimations';
import {isRemotePlaybackCanceled} from '../../lib/remote/remotePlaybackErrors';
import React, {useEffect, useState, useRef, useCallback, useMemo} from 'react';
import {
  ActivityIndicator,
  Animated as NativeAnimated,
  AppState,
  NativeModules,
  DeviceEventEmitter,
  AppStateStatus,
  BackHandler,
  FlatList,
  findNodeHandle,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  ToastAndroid,
  TouchableOpacity,
  View,
  Platform,
  TouchableNativeFeedback,
  Modal,
  UIManager,
  useWindowDimensions,
  type LayoutChangeEvent,
} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import Animated, {
  FadeIn,
  FadeOut,
  SlideInDown,
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  withRepeat,
  withSequence,
} from 'react-native-reanimated';
import {
  NativeStackNavigationProp,
  NativeStackScreenProps,
} from '@react-navigation/native-stack';
import {RootStackParamList} from '../../App';
import {
  cacheStorage,
  settingsStorage,
  watchProgressStorage,
} from '../../lib/storage';
import Orientation from 'react-native-orientation-locker';
import {getDeviceOrientationGroup, getPlayerOrientation, type ManualPlayerOrientation} from '../../lib/player/playerOrientation';
import {SystemBars} from 'react-native-edge-to-edge';
import VideoPlayer from '../../components/media-console';
import {playPauseRef} from '../../components/media-console/components/PlayPause/PlayPause';
import {Back} from '../../components/media-console/components/Back';
import {useFocusEffect, useIsFocused, useNavigation} from '@react-navigation/native';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import {
  VideoRef,
  SelectedVideoTrackType,
  ResizeMode,
  SelectedTrackType,
  BufferingStrategyType,
} from 'react-native-video';
import useContentStore from '../../lib/zustand/contentStore';
import GoogleCast, {
  useCastDevice,
  useRemoteMediaClient,
} from 'react-native-google-cast';
import {SafeAreaView} from 'react-native-safe-area-context';
import * as DocumentPicker from 'expo-document-picker';
import {FlashList} from '@shopify/flash-list';
import SearchSubtitles, {type FoundSubtitle} from '../../components/SearchSubtitles';
import {
  isLocalPath,
  getCompletedDownloadPathSync,
  useStream,
  useVideoSettings,
} from '../../lib/hooks/useStream';
import {useStreamTrackSelections} from '../../lib/hooks/useStreamTrackSelections';
import {useStreamResumePosition} from '../../lib/hooks/useStreamResumePosition';
import {getNextEpisode, isWatched} from '../../lib/player/upNext';
import {
  usePlayerProgress,
  usePlayerSettings,
} from '../../lib/hooks/usePlayerSettings';
import {torrentManager} from '../../lib/torrentManager';
import {releaseTorrent} from '../../lib/torrentOwnership';
import {splitStreamTags} from '../../lib/streamTags';
import {
  isDummyTorrentLink,
  isTorrentStream,
  pickVideoFileIndex,
  resolveTorrentStream,
} from '../../lib/torrentStream';
import {syncFromSharedFolder} from '../../lib/sync/syncService';
import {useM3Colors} from '../../theme/M3PaletteContext';
import {useTVFocusBorderColor} from '../../lib/tv/useTVFocusBorderColor';
import TVFocusPressable from '../../components/tv/TVFocusPressable';
import {BouncyPressable} from '../../components/ui/BouncyPressable';
import {
  ALTSTREAM_BORDERS,
  ALTSTREAM_COLORS,
  ALTSTREAM_GLASS,
  ALTSTREAM_SHADOWS,
} from '../../components/ui/altstreamTheme';
import {
  MPV_ASPECT_MODES,
  type MpvAspectMode,
  type MpvHudTheme,
} from '../../lib/storage';
import {
  MpvPlayerHud,
  type MpvDrawerTab,
} from '../../components/player/MpvPlayerHud';
import {MpvCustomizationDrawer} from '../../components/player/MpvCustomizationDrawer';
import {
  SmartSkipOverlay,
  type AutoSkipToastState,
} from '../../components/player/SmartSkipOverlay';
import {
  MpvSubtitleOverlay,
  type SubtitleSyncState,
} from '../../components/player/MpvSubtitleOverlay';
import {BingeUpNextCard} from '../../components/player/BingeUpNextCard';
import {
  copyStreamUrlToClipboard,
  openStreamInExternalPlayer,
} from '../../lib/player/externalHandoff';
import {
  maybeAutoScrobbleAtThreshold,
  parseEpisodeAndSeason,
} from '../../lib/trackers';
import {
  loadAndParseSubtitleUri,
  type SubtitleCue,
} from '../../lib/subtitles/parser';
import {
  buildNativeSubtitleStyle,
  type SubtitlePreferences,
} from '../../lib/subtitles/style';
import {
  getSkippedToastLabel,
  getTitleMetadataHint,
  isAutoSkipEnabledForType,
  isEndingSkipType,
  mergeNormalizedSkipIntervals,
  resolveSmartSkipTimes,
  toProviderSkipInterval,
  type AutoSkipPreferences,
  type NormalizedSkipInterval,
} from '../../lib/player/skipTimes';
import type {MobileHudRenderProps} from '../../components/media-console/types';
import useContinueWatchingStore from '../../lib/zustand/continueWatchingStore';
import useLocalVideoStore from '../../lib/zustand/localVideoStore';
import useDownloadsStore, {
  type DownloadItem,
} from '../../lib/zustand/downloadsStore';
import {RemotePlayerScreen} from '../../components/remote-player';
import {useRemoteStore} from '../../lib/remote/remoteStore';
import {remotePlaybackManager} from '../../lib/remote/remotePlaybackManager';
import {vegaCastService} from '../../lib/remote/vegaCastService';
import {remoteDeliveryService} from '../../lib/remote/remoteDeliveryService';
import {
  RemoteAudioTrack,
  RemoteDevice,
  RemoteServer,
  RemoteSubtitleTrack,
} from '../../lib/remote/types';
import {
  getEpisodeIdentity,
  getLocalVideoAssociationKey,
} from '../../lib/utils/episodeIdentity';
import {takePersistableUriPermission} from '../../lib/uriPermission';
import {LiquidRingSpinner} from '../../components/player/LiquidRingSpinner';
import {WaterDropButton} from '../../components/player/WaterDropButton';
import PlayerMenuRow from '../../components/PlayerMenuRow';
import PlayerDelayControl from '../../components/PlayerDelayControl';
import PlayerSpeedControl from '../../components/PlayerSpeedControl';
import PlayerSleepControl from '../../components/PlayerSleepControl';
import PlayerSourceMenu from '../../components/PlayerSourceMenu';
import PlayerControlBar, {PlayerBottomControlBar, PlayerControl} from '../../components/PlayerControlBar';
import HdrBadge from '../../components/media-console/components/HdrBadge';
import PlayerControlEditor from '../../components/PlayerControlEditor';
import {SubtitleQuickStyle} from '../../components/PlayerSubtitleStyleEditor';
import {
  getTopControlLimit,
  normalizePlayerControlLayout,
  PlayerControlLayout,
  PlayerControlId,
} from '../../lib/player/controlLayout';
import {extractImageAccent} from '../../lib/imageAccent';
import {mixHex} from '../../theme/seeds';
import ReactNativeHapticFeedback from 'react-native-haptic-feedback';
import {syncParallelStreaming} from '../../lib/parallelStreaming';
import {EpisodeLink, SkipInterval, Stream} from '../../lib/providers/types';
import {getValidImageUri} from '../../components/EpisodeRowContent';
import {
  isTV,
  useNativeRemoteKeys,
  usePlayerTVControls,
  useTVRemote,
  type AltStreamRemoteKeyEvent,
} from '../../lib/tv';
import {TVFocusable, TVFocusGuide} from '../../components/tv';
import AutoNextOverlay from '../../components/AutoNextOverlay';
import {
  AUTO_NEXT_COUNTDOWN_SECONDS,
  BINGE_UP_NEXT_COUNTDOWN_SECONDS,
  BINGE_UP_NEXT_TRIGGER_WINDOW_SECONDS,
  formatUpNextEpisodeTag,
  isSeekAwayFromEnd,
  shouldAutoPlayNext,
} from '../../lib/player/autoNext';
import {useSleepTimer} from '../../lib/hooks/useSleepTimer';
import {useNextEpisodePrefetch} from '../../lib/hooks/useNextEpisodePrefetch';
import {useVisibleInstalledProviders} from '../../lib/hooks/useVisibleProviders';
import useDiscoveryStore from '../../lib/zustand/discoveryStore';
import {
  getNextDiscoveryEpisodeTarget,
  getShowMemory,
  resolveDiscoveryInstantPlayback,
  saveShowMemory,
} from '../../lib/discovery';

import {
  NO_PLAYBACK_RETRY,
  isContainerParsingError,
  isNetworkPlaybackError,
  formatPlaybackErrorDetails,
  decidePlaybackError,
  getReloadStartMs,
  markPlaybackLoaded,
  type PlaybackErrorDetails,
} from '../../lib/player/playbackErrorRetry';
import PlayerErrorOverlay from '../../components/player/PlayerErrorOverlay';

type Props = NativeStackScreenProps<RootStackParamList, 'Player'>;

const formatSignedDeltaBadge = (deltaSec: number): string => {
  const sign = deltaSec < 0 ? '-' : '+';
  const abs = Math.abs(Math.round(deltaSec));
  const hrs = Math.floor(abs / 3600);
  const mins = Math.floor((abs % 3600) / 60);
  const secs = abs % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return hrs > 0
    ? `${sign}${hrs}:${pad(mins)}:${pad(secs)}`
    : `${sign}${pad(mins)}:${pad(secs)}`;
};

const readCachedProgress = (link?: string) => {
  if (!link) {
    return {position: 0, duration: 0};
  }
  const progress = watchProgressStorage.getProgress(link);
  return {
    position: progress?.position || 0,
    duration: progress?.duration || 0,
  };
};

const getCachedSkips = (keys: (string | undefined)[]): SkipInterval[] => {
  for (const key of keys) {
    if (!key) continue;
    try {
      const cached = cacheStorage.getString(`skips_${key}`);
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed;
        }
      }
    } catch {}
  }
  return [];
};

const cacheSkips = (keys: (string | undefined)[], skips: SkipInterval[]) => {
  if (!skips || skips.length === 0) return;
  const serialized = JSON.stringify(skips);
  for (const key of keys) {
    if (!key) continue;
    try {
      cacheStorage.setString(`skips_${key}`, serialized);
    } catch {}
  }
};

// Download that holds the file or source of the playing episode, if any.
const findDownloadForEpisode = (
  downloads: Record<string, DownloadItem>,
  activeEpisode: any,
  selectedStream: any,
): DownloadItem | undefined =>
  Object.values(downloads).find(
    d =>
      (activeEpisode?.id && d.id === activeEpisode.id) ||
      (activeEpisode?.link &&
        (d.filePath === activeEpisode.link ||
          d.url === activeEpisode.link ||
          d.sourceLink === activeEpisode.link)) ||
      (activeEpisode?.sourceLink &&
        (d.sourceLink === activeEpisode.sourceLink ||
          d.url === activeEpisode.sourceLink ||
          d.filePath === activeEpisode.sourceLink)) ||
      (selectedStream?.link &&
        (d.filePath === selectedStream.link || d.url === selectedStream.link)),
  );

// Everything the screen renders from the playback position: the active skip
// interval and whether the "Next" button shows (past 80% of the video).
const getPlaybackRenderKey = (
  time: number,
  skips: SkipInterval[],
  duration: number,
) => {
  const skipIndex = skips.findIndex(s => time >= s.from && time < s.to);
  const nearEnd = duration > 0 && time / duration > 0.8;
  const inFinal15 =
    duration > 30 &&
    duration - time <= BINGE_UP_NEXT_TRIGGER_WINDOW_SECONDS;
  return `${skipIndex}:${nearEnd}:${inFinal15}`;
};

const getResumePosition = (position: number, duration: number) => {
  if (!Number.isFinite(position) || position <= 5) {
    return 0;
  }

  // Completed episodes (including the 1/1 and legacy 10000/1 "watched"

  if (isWatched(position, duration)) {
    return 0;
  }

  return position;
};

const formatTVTimelineTime = (time: number): string => {
  if (!Number.isFinite(time) || time < 0) return '00:00';
  const seconds = Math.floor(time);
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const remainder = seconds % 60;
  const minuteText = minutes.toString().padStart(2, '0');
  const secondText = remainder.toString().padStart(2, '0');
  return hours > 0
    ? `${hours}:${minuteText}:${secondText}`
    : `${minuteText}:${secondText}`;
};

const BOTTOM_CONTROL_ICON_COLOR = ALTSTREAM_COLORS.text.primary;
const EditControlsButton = isTV ? TVFocusPressable : BouncyPressable;


type QualityIconName = '8k' | '4k' | '2k' | 'hd' | 'sd' | 'video-settings';

const getQualityIconName = (
  height?: number | string,
  fallbackQuality?: string,
): QualityIconName => {
  const normalizedFallback = fallbackQuality?.trim().toLowerCase() || '';
  const parsedHeight =
    Number(height) || Number(normalizedFallback.match(/\d+/)?.[0]);

  if (parsedHeight >= 3000 || /(?:8k|4320)/.test(normalizedFallback)) {
    return '8k';
  }
  if (parsedHeight >= 1500 || /(?:4k|2160)/.test(normalizedFallback)) {
    return '4k';
  }
  if (parsedHeight >= 1200 || normalizedFallback.includes('1440')) {
    return '2k';
  }
  if (parsedHeight >= 500 || /(?:1080|720|\bhd\b)/.test(normalizedFallback)) {
    return 'hd';
  }
  if (
    parsedHeight > 0 ||
    /(?:480|360|240|144|\bsd\b)/.test(normalizedFallback)
  ) {
    return 'sd';
  }

  return 'video-settings';
};

// URL of the phone's torrent stream server, which only listens on loopback.
const TORRENT_STREAM_URL = /^http:\/\/127\.0\.0\.1:\d+\/stream\//i;

const isCastableStreamUrl = (streamUrl: string, streamType?: string) => {
  // The delivery server relays the torrent stream to the receiver.
  if (TORRENT_STREAM_URL.test(streamUrl)) {
    return true;
  }
  if (streamType === 'torrent') {
    return false;
  }
  // Downloaded files are served to the receiver by the phone's delivery server.
  if (/^(content|file):\/\//i.test(streamUrl) || streamUrl.startsWith('/')) {
    return true;
  }
  if (!/^https?:\/\//i.test(streamUrl)) {
    return false;
  }

  try {
    const hostname = new URL(streamUrl).hostname.toLowerCase();
    return !['localhost', '127.0.0.1', '0.0.0.0', '::1'].includes(hostname);
  } catch {
    return false;
  }
};

function PlayerViewport({portrait, children}: {
  portrait: boolean;
  children: React.ReactNode;
}) {
  return (
    <SafeAreaView
      edges={portrait ? ['top', 'right', 'bottom', 'left'] : []}
      className="bg-black flex-1">
      <View className="flex-1 relative">{children}</View>
    </SafeAreaView>
  );
}

const goFullScreen = () => {
  SystemBars.setHidden(true);
};

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

const PlayerSettingsLayer = ({
  children,
  onClose,
}: {
  children: React.ReactNode;
  onClose: () => void;
}) => {
  if (isTV) {
    return (
      <Modal
        transparent={true}
        visible={true}
        animationType="fade"
        statusBarTranslucent={true}
        navigationBarTranslucent={true}
        onRequestClose={onClose}>
        {children}
      </Modal>
    );
  }
  return (
    <Animated.View
      entering={FadeIn.duration(200)}
      exiting={FadeOut.duration(180)}
      style={{
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        zIndex: 50,
        elevation: 50,
      }}>
      {children}
    </Animated.View>
  );
};

const exitFullScreen = () => {
  SystemBars.setHidden(false);
};

const applyFullscreenMode = (isFullScreenEnabled: boolean) => {
  if (isFullScreenEnabled) {
    goFullScreen();
    return;
  }

  exitFullScreen();
};

const reapplyFullscreenMode = (
  isFullScreenEnabled: boolean,
  stillFullscreen: () => boolean = () => true,
) => {
  applyFullscreenMode(isFullScreenEnabled);

  if (Platform.OS === 'android' && isFullScreenEnabled) {
    setTimeout(() => {
      // The remote screen may have taken over during the delay.
      if (stillFullscreen()) applyFullscreenMode(true);
    }, 150);
  }
};

type SidebarEpisodeRowProps = {
  episode: EpisodeLink;
  index: number;
  title: string;
  description?: string;
  imageUri?: string;
  isActive: boolean;
  isFocusable: boolean;
  primaryColor: string;
  onSelect: () => void;
};

const SidebarEpisodeRow = React.memo<SidebarEpisodeRowProps>(
  ({
    index,
    title,
    description,
    imageUri,
    isActive,
    isFocusable,
    primaryColor,
    onSelect,
  }) => {
    const [imageFailed, setImageFailed] = useState(false);
    const [tvFocused, setTvFocused] = useState(false);
    const focusBorderColor = useTVFocusBorderColor(primaryColor);

    useEffect(() => {
      setImageFailed(false);
    }, [imageUri]);

    const content = (
      <>
        {/* Thumbnail */}
        <View
          style={{
            width: 80,
            height: 50,
            borderRadius: 6,
            overflow: 'hidden',
            backgroundColor: '#E2E8F0',
            justifyContent: 'center',
            alignItems: 'center',
            marginRight: 10,
            position: 'relative',
          }}>
          {imageUri && !imageFailed ? (
            <Image
              source={{uri: imageUri}}
              style={{width: '100%', height: '100%'}}
              resizeMode="cover"
              resizeMethod="resize"
              onError={() => setImageFailed(true)}
            />
          ) : (
            <View style={{alignItems: 'center', justifyContent: 'center'}}>
              <MaterialCommunityIcons
                name="movie-outline"
                size={20}
                color={ALTSTREAM_COLORS.text.muted}
              />
              <Text
                style={{
                  color: ALTSTREAM_COLORS.text.secondary,
                  fontSize: 10,
                  fontWeight: '600',
                  marginTop: 2,
                }}>
                EP {index + 1}
              </Text>
            </View>
          )}
          {isActive && (
            <View
              style={{
                position: 'absolute',
                top: 0,
                left: 0,
                right: 0,
                bottom: 0,
                backgroundColor: 'rgba(255, 255, 255, 0.72)',
                justifyContent: 'center',
                alignItems: 'center',
              }}>
              <MaterialCommunityIcons
                name="play-circle"
                size={24}
                color={primaryColor}
              />
            </View>
          )}
        </View>
        <View style={{flex: 1, justifyContent: 'center'}}>
          <Text
            numberOfLines={1}
            style={{
              fontSize: 13,
              fontWeight: isActive ? '700' : '600',
              color: isActive ? primaryColor : ALTSTREAM_COLORS.text.primary,
              marginBottom: description ? 3 : 0,
            }}>
            {title}
          </Text>
          {Boolean(description) && (
            <Text
              numberOfLines={2}
              style={{
                fontSize: 11,
                color: ALTSTREAM_COLORS.text.secondary,
                lineHeight: 14,
              }}>
              {description}
            </Text>
          )}
        </View>
      </>
    );

    if (!isTV) {
      return (
        <BouncyPressable
          hapticPreset="softSelect"
          onPress={onSelect}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            padding: 8,
            marginVertical: 4,
            borderRadius: 12,
            backgroundColor: isActive
              ? ALTSTREAM_COLORS.accents.skySoft
              : ALTSTREAM_GLASS.surface,
            borderWidth: 1,
            borderColor: isActive
              ? primaryColor
              : ALTSTREAM_BORDERS.subtleSlate,
          }}>
          {content}
        </BouncyPressable>
      );
    }

    return (
      <Pressable
        accessibilityRole="button"
        focusable={isFocusable}
        isTVSelectable={isFocusable}
        hasTVPreferredFocus={isFocusable && isActive}
        onFocus={() => setTvFocused(true)}
        onBlur={() => setTvFocused(false)}
        onPress={onSelect}
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          padding: 8,
          marginVertical: 4,
          borderRadius: 12,
          backgroundColor: tvFocused
            ? ALTSTREAM_GLASS.surfaceElevated
            : isActive
              ? ALTSTREAM_COLORS.accents.skySoft
              : ALTSTREAM_GLASS.surface,
          // Fixed width so focus does not shift the row content.
          borderWidth: 2.5,
          borderColor: tvFocused
            ? focusBorderColor
            : isActive
              ? primaryColor
              : ALTSTREAM_BORDERS.subtleSlate,
        }}>
        {content}
      </Pressable>
    );
  },
);

const Player = ({route}: Props): React.JSX.Element => {
  const [syncReady, setSyncReady] = useState(false);

  useEffect(() => {
    if (route.params.localContent || !settingsStorage.isSyncEnabled()) {
      setSyncReady(true);
      return;
    }
    let mounted = true;
    syncFromSharedFolder()
      .catch(error => console.warn('[VegaSync] Player sync failed:', error))
      .finally(() => {
        if (mounted) {
          setSyncReady(true);
        }
      });
    return () => {
      mounted = false;
    };
  }, [route.params.localContent]);

  const colors = useM3Colors();
  const primary = colors.primary;
  const dynamicInfoAccentEnabled = settingsStorage.isDynamicInfoAccentEnabled();
  const hourglassArtwork =
    route.params?.poster?.poster || route.params?.poster?.background;
  const [hourglassSandColor, setHourglassSandColor] = useState(primary);

  useEffect(() => {
    let active = true;
    if (!dynamicInfoAccentEnabled || !hourglassArtwork) {
      setHourglassSandColor(primary);
      return () => {
        active = false;
      };
    }

    extractImageAccent(
      hourglassArtwork,
      `detail-poster-accent-v1:${hourglassArtwork}`,
    ).then(accent => {
      if (active) {
        setHourglassSandColor(
          accent ? mixHex(accent, '#FFFFFF', 0.72) : primary,
        );
      }
    });

    return () => {
      active = false;
    };
  }, [dynamicInfoAccentEnabled, hourglassArtwork, primary]);
  const provider = useContentStore(state => state.provider);
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const isScreenFocused = useIsFocused();
  const [hudInitialFocus, setHudInitialFocus] = useState<'default' | 'settings'>(
    'default',
  );
  const hudPausedRef = useRef(false);
  const lastBackEventRef = useRef(0);
  const visibleInstalledProviders = useVisibleInstalledProviders();
  const priorityProviderKeys = useDiscoveryStore(
    state => state.priorityProviderKeys,
  );
  const [nextDiscoveryStatus, setNextDiscoveryStatus] = useState<string | null>(
    null,
  );
  const [remoteDeltaBadge, setRemoteDeltaBadge] = useState<{
    label: string;
    sublabel?: string;
    icon: React.ComponentProps<typeof MaterialIcons>['name'];
    accent: string;
  } | null>(null);
  const remoteDeltaTimerRef = useRef<ReturnType<typeof setTimeout> | null>(
    null,
  );
  const remoteSeekAccumRef = useRef(0);
  const remoteSeekBaseRef = useRef(0);
  const remoteSeekDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(
    null,
  );
  const lastSurfaceToggleRef = useRef(0);
  const hudResetTimeoutRef = useRef<(() => void) | null>(null);
  const hudTogglePlayPauseRef = useRef<(() => void) | null>(null);
  const nextDiscoveryAbortRef = useRef<AbortController | null>(null);
  useEffect(() => {
    return () => {
      nextDiscoveryAbortRef.current?.abort();
      if (remoteDeltaTimerRef.current) {
        clearTimeout(remoteDeltaTimerRef.current);
      }
      if (remoteSeekDebounceRef.current) {
        clearTimeout(remoteSeekDebounceRef.current);
      }
    };
  }, []);
  const upsertContinueWatching = useContinueWatchingStore(
    state => state.upsertItem,
  );
  const recordLivePlayback = useContinueWatchingStore(state => state.recordLivePlayback);
  const updateContinueWatchingProgress = useContinueWatchingStore(
    state => state.updateProgress,
  );
  const finishContinueWatchingEpisode = useContinueWatchingStore(
    state => state.finishEpisode,
  );
  const setLocalVideoAssociation = useLocalVideoStore(
    state => state.setLocalVideo,
  );
  const clearLocalVideoAssociation = useLocalVideoStore(
    state => state.clearLocalVideo,
  );

  // Player ref
  const playerRef = useRef<VideoRef>(null as unknown as VideoRef);
  const remoteMediaClient = useRemoteMediaClient({
    ignoreSessionUpdatesInBackground: true,
  });
  // The cast button opens the remote screen before any device is connected.
  const [castRequested, setCastRequested] = useState(false);
  const castDevice = useCastDevice({ignoreSessionUpdatesInBackground: true});
  const hasSetInitialAudioRef = useRef(false);
  const hasSetInitialTextRef = useRef(false);
  const videoLoadedRef = useRef(false);
  const resumeAppliedRef = useRef(false);
  const loadedCastMediaRef = useRef('');
  const loadingCastMediaRef = useRef('');
  const remoteCastPositionRef = useRef(0);
  const wasCastingRef = useRef(false);
  const appliedPersistedLocalVideoRef = useRef(false);
  // Episode watched here whose Continue Watching entry moved on to the next.
  const upNextFromRef = useRef('');

  // Custom hooks for player settings
  const {
    showControls,
    setShowControls,
    showSettings,
    setShowSettings,
    activeTab,
    setActiveTab,
    resizeMode,
    playbackRate,
    selectPlaybackRate,
    isPlayerLocked,
    showUnlockButton,
    toastMessage,
    showToast,
    setToast,
    isTextVisible,
    isFullScreen,
    // setIsFullScreen,
    handleResizeMode,
    togglePlayerLock,
    handleLockedScreenTap,
    unlockButtonTimerRef,
  } = usePlayerSettings();

  // MPV player customization states (Mobile HUD + Studio drawer)
  const [mpvAspectMode, setMpvAspectMode] = useState<MpvAspectMode>(() =>
    settingsStorage.getMpvAspectMode(),
  );
  const [hudTimeoutSec, setHudTimeoutSec] = useState<number>(() =>
    settingsStorage.getMpvHudTimeoutSec(),
  );
  const [skipIntroSeconds, setSkipIntroSeconds] = useState<number>(() =>
    settingsStorage.getMpvSkipIntroSeconds(),
  );
  const [holdSpeedRate, setHoldSpeedRate] = useState<number>(() =>
    settingsStorage.getMpvHoldSpeedRate(),
  );
  const [hudTheme, setHudTheme] = useState<MpvHudTheme>(() =>
    settingsStorage.getMpvHudTheme(),
  );
  const [showClockBattery, setShowClockBattery] = useState<boolean>(() =>
    settingsStorage.isMpvClockBatteryEnabled(),
  );
  const [pinchToZoomEnabled, setPinchToZoomEnabled] = useState<boolean>(() =>
    settingsStorage.isMpvPinchToZoomEnabled(),
  );
  const [brightnessGestureEnabled, setBrightnessGestureEnabled] =
    useState<boolean>(() => settingsStorage.isMpvBrightnessGestureEnabled());
  const [volumeGestureEnabled, setVolumeGestureEnabled] = useState<boolean>(
    () => settingsStorage.isMpvVolumeGestureEnabled(),
  );
  const [seekGestureEnabled, setSeekGestureEnabled] = useState<boolean>(() =>
    settingsStorage.isMpvSeekGestureEnabled(),
  );
  const [holdSpeedGestureEnabled, setHoldSpeedGestureEnabled] =
    useState<boolean>(() => settingsStorage.isMpvHoldSpeedGestureEnabled());
  const [showStats, setShowStats] = useState<boolean>(() =>
    settingsStorage.isMpvShowStatsEnabled(),
  );
  const [autoPlayNext, setAutoPlayNext] = useState<boolean>(() =>
    settingsStorage.isAutoPlayNextEpisodeEnabled(),
  );
  const [autoSkipIntro, setAutoSkipIntro] = useState<boolean>(() =>
    settingsStorage.isMpvAutoSkipIntroEnabled(),
  );
  const [autoSkipRecap, setAutoSkipRecap] = useState<boolean>(() =>
    settingsStorage.isMpvAutoSkipRecapEnabled(),
  );
  const [autoSkipEnding, setAutoSkipEnding] = useState<boolean>(() =>
    settingsStorage.isMpvAutoSkipEndingEnabled(),
  );
  const [showSmartSkipPill, setShowSmartSkipPill] = useState<boolean>(() =>
    settingsStorage.isMpvShowSmartSkipPillEnabled(),
  );
  const [seekIntervalSec, setSeekIntervalSec] = useState<number>(() =>
    settingsStorage.getSeekInterval(),
  );
  const [subtitlePrefs, setSubtitlePrefs] = useState<SubtitlePreferences>(() =>
    settingsStorage.getSubtitlePreferences(),
  );
  const updateSubtitlePrefs = useCallback(
    (patch: Partial<SubtitlePreferences>) => {
      const next = settingsStorage.setSubtitlePreferences(patch);
      setSubtitlePrefs(next);
    },
    [],
  );
  const resetSubtitlePrefs = useCallback(() => {
    const next = settingsStorage.resetSubtitlePreferencesToMpvDefault();
    setSubtitlePrefs(next);
  }, []);
  const subtitleSyncRef = useRef<SubtitleSyncState>({
    baseTimeSec: 0,
    capturedAtMs: Date.now(),
    paused: false,
    rate: 1,
  });
  const [parsedSubtitleCues, setParsedSubtitleCues] = useState<SubtitleCue[]>([]);
  const [mpvDrawerOpen, setMpvDrawerOpen] = useState(false);
  const [mpvDrawerTab, setMpvDrawerTab] = useState<MpvDrawerTab>('video');

  // Shared values for animations
  const loadingOpacity = useSharedValue(1);
  const loadingScale = useSharedValue(1);
  const lockButtonTranslateY = useSharedValue(-150);
  const lockButtonOpacity = useSharedValue(0);
  const textVisibility = useSharedValue(0);
  const speedIconOpacity = useSharedValue(1);
  const {
    topStyle: controlsTopStyle,
    bottomStyle: controlsStyle,
    opacityStyle: controlsOpacityStyle,
    animations: sharedControlAnimations,
  } = usePlayerControlAnimations(showControls, 350);
  const useSharedControlAnimations = useCallback(
    () => sharedControlAnimations,
    [sharedControlAnimations],
  );
  const toastOpacity = useSharedValue(0);
  const sidebarTranslateX = useSharedValue(400);
  const sidebarBackdropOpacity = useSharedValue(0);

  const [showEpisodeSidebar, setShowEpisodeSidebar] = useState(false);
  const episodeListRef = useRef<FlatList>(null);
  const hasMultipleEpisodes = useMemo(
    () =>
      Array.isArray(route.params?.episodeList) &&
      route.params.episodeList.length > 1 &&
      route.params?.type !== 'movie',
    [route.params?.episodeList, route.params?.type],
  );

  const loadingContainerStyle = useAnimatedStyle(() => ({
    opacity: loadingOpacity.value,
    transform: [{scale: loadingScale.value}],
  }));

  const LockAnimatedView = isPlayerLocked ? Animated.View : NativeAnimated.View;
  const lockButtonStyle = useAnimatedStyle(() => ({
    transform: [{translateY: lockButtonTranslateY.value}],
    opacity: lockButtonOpacity.value,
  }));

  const toastStyle = useAnimatedStyle(() => ({
    opacity: toastOpacity.value,
  }));

  const sidebarDrawerStyle = useAnimatedStyle(() => ({
    transform: [{translateX: sidebarTranslateX.value}],
  }));

  const sidebarBackdropStyle = useAnimatedStyle(() => ({
    opacity: sidebarBackdropOpacity.value,
  }));

  // Active episode state
  const [activeEpisode, setActiveEpisode] = useState(
    route.params?.episodeList?.[route.params.linkIndex],
  );

  // Search subtitles state
  const [searchQuery, setSearchQuery] = useState('');

  const continueWatchingId = route.params.infoUrl || activeEpisode?.link;
  const activeEpisodeKey = useMemo(
    () =>
      getLocalVideoAssociationKey({
        episode: activeEpisode,
        provider: route.params.providerValue || provider.value,
        infoUrl: continueWatchingId,
      }),
    [
      activeEpisode,
      continueWatchingId,
      provider.value,
      route.params.providerValue,
    ],
  );
  const localVideoForEpisode = useLocalVideoStore(state =>
    activeEpisodeKey ? state.associations[activeEpisodeKey] : undefined,
  );

  // Per-episode choice made on the "play a local file?" prompt.
  //  - pending: waiting for the user, nothing is fetched yet
  //  - local:   a device file is (or will be) playing, online streams stay
  //             unloaded until the Server tab or an error needs them
  //  - online:  stream list is fetched from the provider as before
  const [localDecisions, setLocalDecisions] = useState<
    Record<string, 'local' | 'online'>
  >({});
  const skipLocalPrompt = useMemo(
    () =>
      isTV ||
      Boolean(route.params.externalVideo) ||
      Boolean(route.params.initialStream) ||
      !settingsStorage.isAskLocalFileFirst() ||
      Boolean((route.params as any)?.alwaysCast) ||
      settingsStorage.isAlwaysCastMode() ||
      Boolean(getCompletedDownloadPathSync(activeEpisode, route.params)),
    [activeEpisode, route.params],
  );
  const localDecision: 'pending' | 'local' | 'online' =
    (activeEpisodeKey ? localDecisions[activeEpisodeKey] : undefined) ??
    (localVideoForEpisode?.uri
      ? 'local'
      : skipLocalPrompt || !activeEpisodeKey
        ? 'online'
        : 'pending');
  const localDecisionRef = useRef(localDecision);
  localDecisionRef.current = localDecision;
  const activeEpisodeKeyRef = useRef(activeEpisodeKey);
  activeEpisodeKeyRef.current = activeEpisodeKey;
  const markStreamsOnline = useCallback(() => {
    const key = activeEpisodeKeyRef.current;
    if (key) {
      setLocalDecisions(prev =>
        prev[key] === 'online' ? prev : {...prev, [key]: 'online'},
      );
    }
  }, []);

  // Custom hooks for stream management
  const [loadedLocalEpisodeKey, setLoadedLocalEpisodeKey] = useState<string>();
  const connectedRemoteDevice = useRemoteStore(state => state.connectedDevice);
  const {
    streamData,
    selectedStream,
    setSelectedStream,
    externalSubs,
    savedSubtitles,
    saveSubtitle,
    removeSavedSubtitle,
    isLoading: streamLoading,
    error: streamError,
    refreshLinks,
    switchToNextStream,
  } = useStream({
    activeEpisode,
    routeParams: route.params,
    provider: provider.value,
    enabled: !route.params.localContent && localDecision === 'online',
    // Let the local loading overlay clear before provider work starts.
    // Receivers need online sources without loading a local player first.
    localPlaybackReady:
      loadedLocalEpisodeKey === activeEpisodeKey ||
      (!isTV &&
        (Boolean(remoteMediaClient) ||
          Boolean(connectedRemoteDevice) ||
          castRequested ||
          Boolean((route.params as any)?.alwaysCast) ||
          settingsStorage.isAlwaysCastMode())),
  });

  // Custom hooks for video settings
  const {
    audioTracks,
    textTracks,
    videoTracks,
    loadedVideoSize,
    selectedAudioTrackIndex,
    selectedTextTrackIndex,
    selectedQualityIndex,
    setSelectedAudioTrackIndex,
    setSelectedTextTrackIndex,
    setSelectedQualityIndex,
    setTextTracks,
    processAudioTracks,
    processVideoTracks,
    handleVideoLoad,
    resetVideoTracks,
  } = useVideoSettings();
  const isFullScreenRef = useRef(isFullScreen);
  const playerFocusedRef = useRef(false);
  const syncedContinueWatching = useContinueWatchingStore(state =>
    state.items.find(item => item.id === continueWatchingId),
  );
  const syncedEpisodeMatches =
    Boolean(syncedContinueWatching) &&
    getEpisodeIdentity(syncedContinueWatching?.episode) ===
      getEpisodeIdentity(activeEpisode);
  const syncedPosition = syncedEpisodeMatches
    ? syncedContinueWatching?.position || 0
    : 0;
  const syncedDuration = syncedEpisodeMatches
    ? syncedContinueWatching?.duration || 0
    : 0;
  const syncedUpdatedAt = syncedEpisodeMatches
    ? syncedContinueWatching?.updatedAt || 0
    : 0;

  useEffect(() => {
    if (
      route.params.localContent ||
      !syncReady ||
      !continueWatchingId ||
      !route.params.infoUrl ||
      !route.params.primaryTitle ||
      !route.params.providerValue ||
      !activeEpisode?.link ||
      // Seeding it again would move the entry back to the watched episode.
      upNextFromRef.current === getEpisodeIdentity(activeEpisode)
    ) {
      return;
    }
    const cachedProgress = readCachedProgress(activeEpisode.link);
    const position = syncedEpisodeMatches
      ? syncedPosition
      : cachedProgress.position;
    const duration = syncedEpisodeMatches
      ? syncedDuration
      : cachedProgress.duration;
    upsertContinueWatching({
      id: continueWatchingId,
      title: route.params.primaryTitle,
      episodeTitle: activeEpisode.title || route.params.secondaryTitle,
      seasonTitle: route.params.secondaryTitle,
      episode: activeEpisode,
      type: route.params.type,
      poster: route.params.poster?.poster,
      background: route.params.poster?.background,
      providerValue: route.params.providerValue,
      infoUrl: route.params.infoUrl,
      position,
      duration,
      updatedAt: syncedUpdatedAt || (position > 0 ? Date.now() : 0),
    });
  }, [
    activeEpisode,
    continueWatchingId,
    route.params.infoUrl,
    route.params.localContent,
    route.params.poster?.background,
    route.params.poster?.poster,
    route.params.primaryTitle,
    route.params.providerValue,
    route.params.secondaryTitle,
    route.params.type,
    syncReady,
    syncedDuration,
    syncedEpisodeMatches,
    syncedPosition,
    syncedUpdatedAt,
    upsertContinueWatching,
  ]);

  const saveContinueWatchingProgress = useCallback(
    (position: number, duration: number) => {
      if (route.params.localContent) {
        const id = localContentId(route.params.infoUrl || '');
        if (id && activeEpisode?.link) useLocalContentStore.getState().savePlayback(id, activeEpisode.link, position, duration);
        return;
      }
      if (!route.params.localContent && continueWatchingId) {
        updateContinueWatchingProgress(
          continueWatchingId,
          position,
          duration,
          activeEpisode,
        );
        // Up next: once watched, the entry moves on to the next episode.
        if (activeEpisode && isWatched(position, duration)) {
          const next = getNextEpisode(route.params.episodeList, activeEpisode);
          if (
            finishContinueWatchingEpisode(
              continueWatchingId,
              activeEpisode,
              next,
              readCachedProgress(next?.link),
            )
          ) {
            upNextFromRef.current = getEpisodeIdentity(activeEpisode);
          }
        }
      }
    },
    [
      activeEpisode,
      continueWatchingId,
      finishContinueWatchingEpisode,
      route.params.episodeList,
      route.params.localContent,
      route.params.infoUrl,
      updateContinueWatchingProgress,
    ],
  );

  // currentPlaybackTime is render state. The video reports progress every
  // second, but this screen is large, so the state only changes when a value
  // rendered from it changes (skip button, Next button) or while the TV
  // timeline is visible. playbackTimeRef always holds the latest position.
  const [currentPlaybackTime, setCurrentPlaybackTime] = useState(0);
  const playbackTimeRef = useRef(0);
  const playbackRenderKeyRef = useRef('');
  const combinedSkipsRef = useRef<SkipInterval[]>([]);
  const normalizedSkipsRef = useRef<NormalizedSkipInterval[]>([]);
  const autoSkippedKeysRef = useRef<Set<string>>(new Set());
  const autoSkipPrefsRef = useRef<AutoSkipPreferences>({
    intro: autoSkipIntro,
    recap: autoSkipRecap,
    ending: autoSkipEnding,
  });
  autoSkipPrefsRef.current = {
    intro: autoSkipIntro,
    recap: autoSkipRecap,
    ending: autoSkipEnding,
  };
  const activeEpisodeKeyRef2 = useRef<string | undefined>(activeEpisodeKey);
  activeEpisodeKeyRef2.current = activeEpisodeKey;
  const [undoToast, setUndoToast] = useState<AutoSkipToastState | null>(null);
  const undoToastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [remoteSmartSkips, setRemoteSmartSkips] = useState<
    NormalizedSkipInterval[]
  >([]);
  const liveTimelineRef = useRef(false);
  useEffect(() => {
    playbackTimeRef.current = 0;
    playbackRenderKeyRef.current = '';
    autoSkippedKeysRef.current.clear();
    if (undoToastTimerRef.current) {
      clearTimeout(undoToastTimerRef.current);
      undoToastTimerRef.current = null;
    }
    setUndoToast(null);
    setRemoteSmartSkips([]);
    setCurrentPlaybackTime(0);
  }, [activeEpisodeKey]);
  useEffect(() => {
    return () => {
      if (undoToastTimerRef.current) {
        clearTimeout(undoToastTimerRef.current);
      }
    };
  }, []);
  const [settingsCloseFocused, setSettingsCloseFocused] = useState(false);
  const timelineRef = useRef<View>(null);
  const [timelineFocusHandle, setTimelineFocusHandle] = useState<number | null>(
    null,
  );
  const playPauseTVRef = useRef<View>(null);
  const [playPauseTVHandle, setPlayPauseTVHandle] = useState<number | null>(
    null,
  );
  const videoSurfaceTVRef = useRef<View>(null);
  const [topControlTVHandle, setTopControlTVHandle] = useState<number | null>(null);
  const [bottomControlTVHandle, setBottomControlTVHandle] = useState<number | null>(null);
  const preferredMenuRowRef = useRef<View>(null);
  const [editingControls, setEditingControls] = useState(false);
  const [showMoreControls, setShowMoreControls] = useState(false);
  const nativeVideoViewRef = useRef<View>(null);
  const [hdrWidth, setHdrWidth] = useState(0);
  const [liveBadgeWidth, setLiveBadgeWidth] = useState(0);
  const [decoderMode, setDecoderMode] = useState<'hardware' | 'software'>('hardware');
  const decoderModeRef = useRef<'hardware' | 'software'>(decoderMode);
  decoderModeRef.current = decoderMode;
  const [playbackError, setPlaybackError] = useState<
    (PlaybackErrorDetails & {exhaustedServers?: boolean}) | null
  >(null);
  const decoderRestartRef = useRef(false);
  const decoderSwitchBusyRef = useRef(false);
  const manualDecoderModeRef = useRef<'hardware' | 'software' | null>(null);
  useEffect(() => {
    manualDecoderModeRef.current = null;
    setPlaybackError(null);
  }, [selectedStream?.link, activeEpisodeKey]);
  useEffect(() => {
    const listener = DeviceEventEmitter.addListener(
      'VegaVideoDecoderFallback',
      (event: {viewTags?: number[]; mode?: string}) => {
        const tag = findNodeHandle(nativeVideoViewRef.current);
        if (tag && event.viewTags?.includes(tag)) {
          decoderRestartRef.current = true;
          setPlaybackError(null);
          if (event.mode === 'software' || event.mode === 'hardware') {
            setDecoderMode(event.mode);
          }
          if (manualDecoderModeRef.current) {
            setToast('Decoder failed. Using the fallback decoder.', 2500);
            manualDecoderModeRef.current = null;
          } else if (event.mode === 'software') {
            setToast('Hardware decoder failed. Switched to software decoder.', 2500);
          }
        }
      },
    );
    return () => listener.remove();
  }, [setToast]);

  const refreshDecoderStatus = useCallback(() => {
    const tag = findNodeHandle(nativeVideoViewRef.current);
    if (tag && NativeModules.VideoDecoder) NativeModules.VideoDecoder.getStatus(tag).then((status: {mode?: string} | null) => {
      if (status?.mode === 'software' || status?.mode === 'hardware') {
        setDecoderMode(status.mode);
        if (manualDecoderModeRef.current && status.mode !== manualDecoderModeRef.current) {
          setToast('Selected decoder unavailable. Using the fallback decoder.', 2500);
          manualDecoderModeRef.current = null;
        }
      }
    }).catch(() => {});
  }, [setToast]);
  const [controlStyle, setControlStyle] = useState(() => settingsStorage.getPlayerControlStyle());
  const [editorControls, setEditorControls] = useState<PlayerControl[]>([]);
  const toolbarControlsRef = useRef<PlayerControl[]>([]);
  const [controlLayout, setControlLayout] = useState(() =>
    settingsStorage.getPlayerControlLayout(),
  );
  const [hiddenControls, setHiddenControls] = useState(() => settingsStorage.getHiddenPlayerControls());
  useFocusEffect(useCallback(() => {
    setHiddenControls(settingsStorage.getHiddenPlayerControls());
  }, []));
  const {width: playerWidth, height: playerHeight} = useWindowDimensions();
  const playerIsPortrait = !isTV && playerHeight > playerWidth;
  const [autoRotate, setAutoRotate] = useState(() => settingsStorage.isPlayerAutoRotateEnabled());
  const [manualOrientation, setManualOrientation] = useState<ManualPlayerOrientation | null>(() =>
    autoRotate ? null : settingsStorage.getPlayerManualOrientation(),
  );
  const [portraitToolbarTop, setPortraitToolbarTop] = useState(80);
  const measurePortraitHeader = useCallback((event: LayoutChangeEvent) => {
    const {y, height} = event.nativeEvent.layout;
    setPortraitToolbarTop(Math.ceil(y + height + 8));
  }, []);
  useFocusEffect(useCallback(() => {
    const enabled = settingsStorage.isPlayerAutoRotateEnabled();
    setAutoRotate(enabled);
    setManualOrientation(enabled ? null : settingsStorage.getPlayerManualOrientation());
  }, []));
  const fittedControlLayout = useMemo(
    () => normalizePlayerControlLayout(
      controlLayout,
      getTopControlLimit(playerWidth / controlStyle.scale),
    ),
    [controlLayout, playerWidth, controlStyle.scale],
  );


  useEffect(() => {
    if (!isTV || !showSettings || editingControls) return;
    const timer = setTimeout(() => {
      const handle = findNodeHandle(preferredMenuRowRef.current);
      if (handle)
        UIManager.dispatchViewManagerCommand(handle, 'requestTVFocus', []);
    }, 400);
    return () => clearTimeout(timer);
  }, [
    showSettings,
    editingControls,
    activeTab,
    audioTracks.length,
    textTracks.length,
    videoTracks.length,
  ]);

  useEffect(() => {
    if (
      !isTV ||
      showControls ||
      showSettings ||
      showEpisodeSidebar ||
      editingControls ||
      streamLoading ||
      isPlayerLocked
    )
      return;
    const timer = setTimeout(() => {
      const handle = findNodeHandle(videoSurfaceTVRef.current);
      if (handle)
        UIManager.dispatchViewManagerCommand(handle, 'requestTVFocus', []);
    }, 100);
    return () => clearTimeout(timer);
  }, [
    showControls,
    showSettings,
    editingControls,
    showEpisodeSidebar,
    streamLoading,
    isPlayerLocked,
  ]);

  const [playbackWindow, setPlaybackWindow] = useState(() => playbackTimeline({}));
  const playbackWindowRef = useRef(playbackWindow);
  playbackWindowRef.current = playbackWindow;
  useEffect(() => {
    const next = playbackTimeline({});
    playbackWindowRef.current = next;
    setPlaybackWindow(next);
  }, [selectedStream?.link]);

  const {videoPositionRef, handleProgress, flushProgress, hasProgressRef} =
    usePlayerProgress({
      activeEpisode,
      onProgressSaved: saveContinueWatchingProgress,
    });

  const [isPaused, setIsPaused] = useState(false);
  const [autoNextVisible, setAutoNextVisible] = useState(false);
  const autoNextVisibleRef = useRef(false);
  autoNextVisibleRef.current = autoNextVisible;
  const autoNextDismissedRef = useRef(false);
  const autoPlayNextRef = useRef(autoPlayNext);
  autoPlayNextRef.current = autoPlayNext;
  const showSleepTimer = !hiddenControls.includes('sleep');
  const {
    sleepTimer,
    sleepMinutesLeft,
    selectSleepOption,
    adjustSleepMinutes,
    checkSleepTimer,
    consumeEpisodeEnd,
  } = useSleepTimer(reason => {
    if (reason === 'deadline') {
      setAutoNextVisible(false);
      if (isCasting) remotePlaybackManager.pause().catch(() => {});
      else if (isTV) setIsPaused(true);
      else playerRef.current?.pause();
    }
    setToast(
      reason === 'episode'
        ? 'Sleep timer: stopped at end of episode'
        : 'Sleep timer: playback paused',
      3000,
    );
  });
  const handleTogglePlayPause = useCallback(() => {
    if (isTV) {
      setIsPaused(prev => !prev);
      return;
    }
    if (playPauseRef.current?.props?.onPress) {
      playPauseRef.current.props.onPress();
    } else {
      setIsPaused(prev => !prev);
    }
  }, []);

  const handleSeekNotification = useCallback(
    (text: string) => setToast(text, 1500),
    [setToast],
  );

  const {
    getTVFocusProps,
    showTVControls,
    scrubPosition,
    confirmScrub,
    cancelScrub,
    hideTVControls,
  } = usePlayerTVControls({
    playerRef,
    videoPositionRef,
    timelineRef: playbackWindowRef,
    showSettings,
    setShowSettings,
    showControls,
    setShowControls,
    showEpisodeSidebar,
    setShowEpisodeSidebar,
    primaryColor: primary,
    onTogglePlayPause: handleTogglePlayPause,
    onSeekNotification: handleSeekNotification,
    remoteSuspended: true,
  });

  const showRemoteDeltaBadge = useCallback(
    (
      label: string,
      icon: React.ComponentProps<typeof MaterialIcons>['name'],
      accent: string,
      sublabel?: string,
      durationMs = 1100,
    ) => {
      setRemoteDeltaBadge({label, sublabel, icon, accent});
      if (remoteDeltaTimerRef.current) {
        clearTimeout(remoteDeltaTimerRef.current);
      }
      remoteDeltaTimerRef.current = setTimeout(() => {
        setRemoteDeltaBadge(null);
        remoteSeekAccumRef.current = 0;
      }, durationMs);
    },
    [],
  );

  const performRemoteSeek = useCallback(
    (deltaSec: number) => {
      const timeline = playbackWindowRef.current;
      if (timeline.isLive && !timeline.canSeek) {
        return;
      }
      if (remoteSeekAccumRef.current === 0) {
        remoteSeekBaseRef.current = videoPositionRef.current.position || 0;
      }
      const rawNextAccum = remoteSeekAccumRef.current + deltaSec;
      const unclampedTarget = remoteSeekBaseRef.current + rawNextAccum;
      const clampedTarget = clampTimelineSeek(unclampedTarget, timeline);
      if (clampedTarget === undefined) {
        return;
      }
      remoteSeekAccumRef.current = clampedTarget - remoteSeekBaseRef.current;
      const isBack = deltaSec < 0;
      showRemoteDeltaBadge(
        formatSignedDeltaBadge(remoteSeekAccumRef.current),
        isBack ? 'replay-10' : 'forward-10',
        isBack
          ? ALTSTREAM_COLORS.accents.cyan
          : ALTSTREAM_COLORS.accents.skyDeep,
        formatTVTimelineTime(clampedTarget),
      );
      if (remoteSeekDebounceRef.current) {
        clearTimeout(remoteSeekDebounceRef.current);
      }
      remoteSeekDebounceRef.current = setTimeout(() => {
        playerRef.current?.seek?.(clampedTarget);
      }, 150);
    },
    [showRemoteDeltaBadge],
  );

  const togglePlayPauseViaRemote = useCallback(
    (showBadge = true, forcedPaused?: boolean) => {
      const now = Date.now();
      if (now - lastSurfaceToggleRef.current < 160) {
        return;
      }
      lastSurfaceToggleRef.current = now;
      if (isTV) {
        setIsPaused(prev => {
          const nextPaused =
            forcedPaused !== undefined ? forcedPaused : !prev;
          if (showBadge) {
            showRemoteDeltaBadge(
              nextPaused ? 'Paused' : 'Playing',
              nextPaused ? 'pause' : 'play-arrow',
              nextPaused
                ? ALTSTREAM_COLORS.accents.amber
                : ALTSTREAM_COLORS.accents.emerald,
              undefined,
              850,
            );
          }
          return nextPaused;
        });
      } else {
        const nextPaused =
          forcedPaused !== undefined ? forcedPaused : !hudPausedRef.current;
        if (forcedPaused === true) {
          playerRef.current?.pause?.();
        } else if (forcedPaused === false) {
          playerRef.current?.resume?.();
        } else {
          hudTogglePlayPauseRef.current?.();
        }
        if (showBadge) {
          showRemoteDeltaBadge(
            nextPaused ? 'Paused' : 'Playing',
            nextPaused ? 'pause' : 'play-arrow',
            nextPaused
              ? ALTSTREAM_COLORS.accents.amber
              : ALTSTREAM_COLORS.accents.emerald,
            undefined,
            850,
          );
        }
      }
      if (showControls) {
        hudResetTimeoutRef.current?.();
      }
    },
    [showControls, showRemoteDeltaBadge],
  );

  const handleVideoSurfaceSelect = useCallback(() => {
    togglePlayPauseViaRemote(true);
  }, [togglePlayPauseViaRemote]);

  useTVRemote(
    evt => {
      if (evt?.eventKeyAction !== undefined && evt.eventKeyAction !== 0) {
        return;
      }
      const key = evt?.eventType;
      if (!key) return;
      if (
        isCasting ||
        isPlayerLocked ||
        editingControls ||
        showMoreControls ||
        autoNextVisible
      ) {
        return;
      }

      if (key === 'menu') {
        if (showSettings) setShowSettings(false);
        if (showEpisodeSidebar) setShowEpisodeSidebar(false);
        setMpvDrawerOpen(prev => !prev);
        return;
      }

      if (key === 'playPause') {
        togglePlayPauseViaRemote(true);
        return;
      }
      if (key === 'play') {
        if (isTV) {
          setIsPaused(false);
        } else {
          playerRef.current?.resume?.();
        }
        showRemoteDeltaBadge(
          'Playing',
          'play-arrow',
          ALTSTREAM_COLORS.accents.emerald,
          undefined,
          850,
        );
        return;
      }
      if (key === 'pause') {
        if (isTV) {
          setIsPaused(true);
        } else {
          playerRef.current?.pause?.();
        }
        showRemoteDeltaBadge(
          'Paused',
          'pause',
          ALTSTREAM_COLORS.accents.amber,
          undefined,
          850,
        );
        return;
      }

      if (key === 'rewind') {
        if (mpvDrawerOpen || showSettings || showEpisodeSidebar) return;
        performRemoteSeek(-10);
        return;
      }
      if (key === 'fastForward') {
        if (mpvDrawerOpen || showSettings || showEpisodeSidebar) return;
        performRemoteSeek(10);
        return;
      }

      if (mpvDrawerOpen || showSettings || showEpisodeSidebar) {
        return;
      }

      if (key === 'select') {
        if (!showControls) {
          togglePlayPauseViaRemote(true);
        } else {
          hudResetTimeoutRef.current?.();
        }
        return;
      }

      if (key === 'left' || key === 'longLeft') {
        if (!showControls) {
          performRemoteSeek(-Math.max(1, seekIntervalSec || 10));
        } else {
          hudResetTimeoutRef.current?.();
        }
        return;
      }

      if (key === 'right' || key === 'longRight') {
        if (!showControls) {
          performRemoteSeek(Math.max(1, seekIntervalSec || 10));
        } else {
          hudResetTimeoutRef.current?.();
        }
        return;
      }

      if (key === 'up' || key === 'down') {
        if (!showControls) {
          setShowControls(true);
        } else {
          hudResetTimeoutRef.current?.();
        }
      }
    },
    isTV &&
      Platform.OS !== 'android' &&
      isScreenFocused &&
      !streamLoading &&
      localDecision !== 'pending',
  );

  const [showTimeRemaining, setShowTimeRemaining] = useState<boolean>(() =>
    settingsStorage.isShowTimeRemaining(),
  );

  const handleTimelinePress = useCallback(() => {
    if (scrubPosition !== null) {
      confirmScrub();
    } else if (playbackWindowRef.current.isLive) {
      if (playbackWindowRef.current.canSeek) {
        playerRef.current?.seek(playbackWindowRef.current.liveEdge);
        setIsPaused(false);
      }
    } else {
      setShowTimeRemaining(prev => {
        const next = !prev;
        settingsStorage.setShowTimeRemaining(next);
        return next;
      });
    }
  }, [scrubPosition, confirmScrub]);

  const currentEpisodeIndex = useMemo(() => {
    if (!route.params?.episodeList?.length || !activeEpisode) return -1;
    return route.params.episodeList.findIndex(
      ep =>
        (activeEpisode?.id && ep?.id && activeEpisode.id === ep.id) ||
        (activeEpisode?.link && ep?.link && activeEpisode.link === ep.link) ||
        (activeEpisode?.sourceLink &&
          ep?.sourceLink &&
          activeEpisode.sourceLink === ep.sourceLink) ||
        activeEpisode === ep,
    );
  }, [activeEpisode, route.params?.episodeList]);

  const discoveryContext = route.params.discoveryContext;
  const currentDiscoveryPos = useMemo(() => {
    if (!discoveryContext) return undefined;
    const baseSeason = discoveryContext.seasonNumber;
    const baseEpisode = discoveryContext.episodeNumber;
    if (baseSeason === undefined || baseEpisode === undefined) {
      return undefined;
    }
    const delta =
      currentEpisodeIndex >= 0 && typeof route.params.linkIndex === 'number'
        ? currentEpisodeIndex - route.params.linkIndex
        : 0;
    return {
      seasonNumber: baseSeason,
      episodeNumber: Math.max(1, baseEpisode + delta),
    };
  }, [currentEpisodeIndex, discoveryContext, route.params.linkIndex]);

  const nextDiscoveryTarget = useMemo(() => {
    if (!discoveryContext || !currentDiscoveryPos) return undefined;
    return getNextDiscoveryEpisodeTarget(
      discoveryContext.item,
      currentDiscoveryPos.seasonNumber,
      currentDiscoveryPos.episodeNumber,
    );
  }, [currentDiscoveryPos, discoveryContext]);

  const hasNextInList =
    currentEpisodeIndex >= 0 &&
    currentEpisodeIndex < (route.params?.episodeList?.length || 0) - 1;

  const hasNextEpisode = useMemo(() => {
    return hasNextInList || Boolean(nextDiscoveryTarget);
  }, [hasNextInList, nextDiscoveryTarget]);

  const nextEpisodeTag = useMemo(() => {
    if (nextDiscoveryTarget) {
      return `E${nextDiscoveryTarget.episodeNumber}`;
    }
    if (hasNextInList) {
      const nextEp = route.params.episodeList[currentEpisodeIndex + 1];
      const fallback = currentDiscoveryPos
        ? currentDiscoveryPos.episodeNumber + 1
        : currentEpisodeIndex + 2;
      return formatUpNextEpisodeTag(nextEp?.title, fallback);
    }
    return 'Next';
  }, [
    currentDiscoveryPos,
    currentEpisodeIndex,
    hasNextInList,
    nextDiscoveryTarget,
    route.params?.episodeList,
  ]);

  const isMoviePlayback =
    route.params?.type === 'movie' || route.params?.mediaType === 'movie';
  const hasNextEpisodeRef = useRef(hasNextEpisode);
  hasNextEpisodeRef.current = hasNextEpisode;
  const isMoviePlaybackRef = useRef(isMoviePlayback);
  isMoviePlaybackRef.current = isMoviePlayback;

  const parsedEpInfo = parseEpisodeAndSeason(
    activeEpisode?.title,
    currentDiscoveryPos?.seasonNumber,
    currentDiscoveryPos?.episodeNumber,
  );
  const scrobbleContextRef = useRef({
    title:
      discoveryContext?.item.title ||
      route.params?.primaryTitle ||
      activeEpisode?.title ||
      'Title',
    mediaType: (discoveryContext?.item.mediaType ||
      (isMoviePlayback
        ? 'movie'
        : route.params?.malId
          ? 'anime'
          : 'series')) as 'movie' | 'series' | 'anime',
    seasonNumber: parsedEpInfo.seasonNumber,
    episodeNumber: parsedEpInfo.episodeNumber,
    tmdbId: discoveryContext?.item.tmdbId ?? route.params?.tmdbId,
    imdbId: discoveryContext?.item.imdbId ?? route.params?.imdbId,
    malId: discoveryContext?.item.malId ?? route.params?.malId,
  });
  scrobbleContextRef.current = {
    title:
      discoveryContext?.item.title ||
      route.params?.primaryTitle ||
      activeEpisode?.title ||
      'Title',
    mediaType: (discoveryContext?.item.mediaType ||
      (isMoviePlayback
        ? 'movie'
        : route.params?.malId
          ? 'anime'
          : 'series')) as 'movie' | 'series' | 'anime',
    seasonNumber: parsedEpInfo.seasonNumber,
    episodeNumber: parsedEpInfo.episodeNumber,
    tmdbId: discoveryContext?.item.tmdbId ?? route.params?.tmdbId,
    imdbId: discoveryContext?.item.imdbId ?? route.params?.imdbId,
    malId: discoveryContext?.item.malId ?? route.params?.malId,
  };

  const hasPreviousEpisode = currentEpisodeIndex > 0;

  const prefetchNextEpisode = useNextEpisodePrefetch({
    activeEpisode,
    nextEpisode: hasNextInList
      ? route.params.episodeList[currentEpisodeIndex + 1]
      : undefined,
    routeParams: route.params,
    provider: provider.value,
    enabled: localDecision === 'online',
  });

  const handleProgressWithTime = useCallback(
    (e: {currentTime: number; seekableDuration: number} & LiveTimelineEvent) => {
      const next = playbackTimeline(e, e.seekableDuration);
      playbackWindowRef.current = next;
      setPlaybackWindow(previous => previous.isLive === next.isLive && previous.canSeek === next.canSeek && previous.duration === next.duration && previous.liveEdge === next.liveEdge ? previous : next);
      if (next.isLive) {
        // Live window positions are not resumable episode progress.
        if (!isPaused && !route.params.localContent && continueWatchingId && activeEpisode) {
          recordLivePlayback(continueWatchingId, activeEpisode);
        }
        videoPositionRef.current = {position: e.currentTime, duration: next.duration};
        playbackTimeRef.current = e.currentTime;
        setCurrentPlaybackTime(e.currentTime);
        checkSleepTimer();
        return;
      }
      handleProgress(e);
      checkSleepTimer();
      prefetchNextEpisode(e.currentTime, e.seekableDuration);
      playbackTimeRef.current = e.currentTime;
      subtitleSyncRef.current = {
        baseTimeSec: e.currentTime,
        capturedAtMs: Date.now(),
        paused: isPaused,
        rate: playbackRate,
      };

      if (!Platform.isTV && !isRemoteActiveRef.current) {
        const matchedSmartSkip = normalizedSkipsRef.current.find(
          s => e.currentTime >= s.startTime && e.currentTime < s.endTime - 2,
        );
        if (
          matchedSmartSkip &&
          isAutoSkipEnabledForType(
            matchedSmartSkip.type,
            autoSkipPrefsRef.current,
          )
        ) {
          const epId = activeEpisodeKeyRef2.current || 'ep';
          const skipKey = `${epId}:${matchedSmartSkip.type}:${Math.round(matchedSmartSkip.startTime)}:${Math.round(matchedSmartSkip.endTime)}`;
          if (!autoSkippedKeysRef.current.has(skipKey)) {
            autoSkippedKeysRef.current.add(skipKey);
            const returnToSec = Math.max(0, e.currentTime);
            const dur = next.duration || videoPositionRef.current.duration || 0;
            const jumpTarget =
              dur > 0
                ? Math.min(Math.max(0, dur - 1), matchedSmartSkip.endTime)
                : matchedSmartSkip.endTime;

            if (jumpTarget > e.currentTime + 1) {
              playerRef.current?.seek(jumpTarget);
              playbackTimeRef.current = jumpTarget;
              if (settingsStorage.isHapticFeedbackEnabled()) {
                ReactNativeHapticFeedback.trigger('effectTick', {
                  enableVibrateFallback: true,
                  ignoreAndroidSystemSettings: false,
                });
              }
              if (undoToastTimerRef.current) {
                clearTimeout(undoToastTimerRef.current);
              }
              setUndoToast({
                label: getSkippedToastLabel(matchedSmartSkip.type),
                returnToSec,
              });
              undoToastTimerRef.current = setTimeout(() => {
                undoToastTimerRef.current = null;
                setUndoToast(null);
              }, 2500);
              playbackRenderKeyRef.current = getPlaybackRenderKey(
                jumpTarget,
                combinedSkipsRef.current,
                videoPositionRef.current.duration,
              );
              setCurrentPlaybackTime(jumpTarget);
              return;
            }
          }
        }
      }

      const dur = next.duration || videoPositionRef.current.duration || 0;
      if (dur > 30 && e.currentTime / dur >= 0.85 && !route.params.localContent) {
        void maybeAutoScrobbleAtThreshold(
          scrobbleContextRef.current,
          e.currentTime / dur,
        );
      }
      const inOutro = normalizedSkipsRef.current.some(
        s =>
          isEndingSkipType(s.type) &&
          e.currentTime >= s.startTime &&
          e.currentTime < s.endTime,
      );
      const inFinal15 =
        dur > 30 &&
        dur - e.currentTime <= BINGE_UP_NEXT_TRIGGER_WINDOW_SECONDS &&
        e.currentTime < dur;
      if (
        (inOutro || inFinal15) &&
        !autoNextDismissedRef.current &&
        !autoNextVisibleRef.current &&
        shouldAutoPlayNext({
          enabled: autoPlayNextRef.current,
          hasNext: hasNextEpisodeRef.current,
          isCasting: isRemoteActiveRef.current,
          isMovie: isMoviePlaybackRef.current,
        })
      ) {
        setAutoNextVisible(true);
      }

      if (liveTimelineRef.current) {
        setCurrentPlaybackTime(e.currentTime);
        return;
      }
      const renderKey = getPlaybackRenderKey(
        e.currentTime,
        combinedSkipsRef.current,
        videoPositionRef.current.duration,
      );
      if (renderKey !== playbackRenderKeyRef.current) {
        playbackRenderKeyRef.current = renderKey;
        setCurrentPlaybackTime(e.currentTime);
      }
    },
    [handleProgress, videoPositionRef, checkSleepTimer, prefetchNextEpisode, isPaused,
      route.params.localContent, continueWatchingId, activeEpisode, recordLivePlayback],
  );

  // The TV timeline shows the running time, so it needs every progress tick.
  useEffect(() => {
    liveTimelineRef.current = isTV && showControls;
    if (liveTimelineRef.current) {
      setCurrentPlaybackTime(playbackTimeRef.current);
    }
  }, [showControls]);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', state => {
      if (state !== 'active') flushProgress();
    });
    return () => subscription.remove();
  }, [flushProgress]);

  // Select only the matching download's skip list. Subscribing to all
  // downloads re-rendered the player on every download progress update.
  const matchedDownloadSkip = useDownloadsStore(
    state =>
      findDownloadForEpisode(state.downloads, activeEpisode, selectedStream)
        ?.skip,
  );

  // Combined skip intervals from episode, direct links, stream, downloads, and cache
  const combinedSkips: SkipInterval[] = useMemo(() => {
    const list: SkipInterval[] = [];
    const addSkips = (items?: SkipInterval[]) => {
      if (!items || !Array.isArray(items)) return;
      for (const item of items) {
        if (
          item &&
          typeof item.from === 'number' &&
          typeof item.to === 'number' &&
          item.to > item.from &&
          item.from >= 0
        ) {
          const exists = list.some(
            s =>
              Math.abs(s.from - item.from) < 1 && Math.abs(s.to - item.to) < 1,
          );
          if (!exists) {
            list.push({
              title: item.title || 'Intro',
              from: item.from,
              to: item.to,
            });
          }
        }
      }
    };

    addSkips(activeEpisode?.skip);
    addSkips((activeEpisode as any)?.skips);
    addSkips(selectedStream?.skip);
    addSkips((selectedStream as any)?.skips);

    const rawLinkList = (route.params as any)?.linkList;
    if (Array.isArray(rawLinkList)) {
      for (const linkGroup of rawLinkList) {
        if (Array.isArray(linkGroup?.directLinks)) {
          const match = linkGroup.directLinks.find(
            (d: any) => d?.link === activeEpisode?.link,
          );
          if (match) {
            addSkips(match.skip);
          }
        }
      }
    }

    // Check downloadsStore for matching download item with skip intervals
    if (matchedDownloadSkip) {
      addSkips(matchedDownloadSkip);
    }

    // Check cacheStorage if no skips found yet
    if (list.length === 0) {
      const episodeKey = getEpisodeIdentity(activeEpisode);
      const cached = getCachedSkips([
        activeEpisode?.link,
        activeEpisode?.sourceLink,
        activeEpisodeKey,
        episodeKey ? `${continueWatchingId}:${episodeKey}` : undefined,
      ]);
      addSkips(cached);
    }

    const sorted = list.sort((a, b) => a.from - b.from);

    // Save to cache for future offline / download playback if skips exist
    if (sorted.length > 0) {
      const episodeKey = getEpisodeIdentity(activeEpisode);
      cacheSkips(
        [
          activeEpisode?.link,
          activeEpisode?.sourceLink,
          activeEpisodeKey,
          episodeKey ? `${continueWatchingId}:${episodeKey}` : undefined,
        ],
        sorted,
      );
    }

    return sorted;
  }, [
    activeEpisode,
    activeEpisodeKey,
    continueWatchingId,
    matchedDownloadSkip,
    selectedStream,
    (route.params as any)?.linkList,
  ]);

  // Silently resolve smart skip intervals (AniSkip / IntroDB / TheIntroDB)
  useEffect(() => {
    if (playbackWindow.isLive) return;
    const hint = getTitleMetadataHint([
      route.params.infoUrl,
      route.params.primaryTitle,
    ]);
    const title = route.params.primaryTitle?.trim();
    const malId = (route.params as any)?.malId ?? hint?.malId;
    const imdbId = (route.params as any)?.imdbId ?? hint?.imdbId;
    const tmdbId = (route.params as any)?.tmdbId ?? hint?.tmdbId;
    if (!title && !malId && !imdbId && !tmdbId) return;

    const controller = new AbortController();
    resolveSmartSkipTimes({
      title,
      episodeTitle: activeEpisode?.title,
      seasonTitle: route.params.secondaryTitle,
      mediaType:
        (route.params as any)?.mediaType || hint?.mediaType || route.params.type,
      provider: route.params.providerValue,
      genres: (route.params as any)?.genres ?? hint?.genres,
      malId,
      imdbId,
      tmdbId,
      durationSec:
        playbackWindow.duration > 30 ? playbackWindow.duration : undefined,
      signal: controller.signal,
    })
      .then(intervals => {
        if (!controller.signal.aborted && intervals.length > 0) {
          setRemoteSmartSkips(intervals);
        }
      })
      .catch(() => {});

    return () => controller.abort();
  }, [
    activeEpisode?.title,
    activeEpisodeKey,
    playbackWindow.duration,
    playbackWindow.isLive,
    route.params,
  ]);

  const allSmartSkips: NormalizedSkipInterval[] = useMemo(
    () => mergeNormalizedSkipIntervals([combinedSkips, remoteSmartSkips]),
    [combinedSkips, remoteSmartSkips],
  );

  const allProviderSkips: SkipInterval[] = useMemo(
    () => allSmartSkips.map(toProviderSkipInterval),
    [allSmartSkips],
  );

  // New skip intervals change what the current position renders.
  useEffect(() => {
    normalizedSkipsRef.current = allSmartSkips;
    combinedSkipsRef.current = allProviderSkips;
    playbackRenderKeyRef.current = getPlaybackRenderKey(
      playbackTimeRef.current,
      allProviderSkips,
      videoPositionRef.current.duration,
    );
    setCurrentPlaybackTime(playbackTimeRef.current);

    const pos = playbackTimeRef.current;
    const dur =
      videoPositionRef.current.duration ||
      playbackWindowRef.current.duration ||
      0;
    const inOutro = allSmartSkips.some(
      s => isEndingSkipType(s.type) && pos >= s.startTime && pos < s.endTime,
    );
    const inFinal15 =
      dur > 30 &&
      dur - pos <= BINGE_UP_NEXT_TRIGGER_WINDOW_SECONDS &&
      pos < dur;
    if (
      (inOutro || inFinal15) &&
      !autoNextDismissedRef.current &&
      !autoNextVisibleRef.current &&
      shouldAutoPlayNext({
        enabled: autoPlayNextRef.current,
        hasNext: hasNextEpisodeRef.current,
        isCasting: isRemoteActiveRef.current,
        isMovie: isMoviePlaybackRef.current,
      })
    ) {
      setAutoNextVisible(true);
    }
  }, [allProviderSkips, allSmartSkips, videoPositionRef]);

  // Currently active skip interval based on playback position
  const activeSkip = useMemo(() => {
    if (!allProviderSkips || allProviderSkips.length === 0) return null;
    return (
      allProviderSkips.find(
        s => currentPlaybackTime >= s.from && currentPlaybackTime < s.to,
      ) || null
    );
  }, [allProviderSkips, currentPlaybackTime]);

  const activeFloatingSkip: NormalizedSkipInterval | null = useMemo(() => {
    if (playbackWindow.isLive || !playbackWindow.canSeek) return null;
    return (
      allSmartSkips.find(
        s =>
          currentPlaybackTime >= s.startTime &&
          currentPlaybackTime < s.endTime - 1,
      ) || null
    );
  }, [allSmartSkips, currentPlaybackTime, playbackWindow.canSeek, playbackWindow.isLive]);

  const seekSmartPosition = useCallback(
    (targetSec: number) => {
      const dur = videoPositionRef.current.duration || playbackWindowRef.current.duration || 0;
      const clamped = dur > 0 ? Math.min(Math.max(0, dur - 1), Math.max(0, targetSec)) : Math.max(0, targetSec);
      playerRef.current?.seek(clamped);
      playbackTimeRef.current = clamped;
      subtitleSyncRef.current = {
        ...subtitleSyncRef.current,
        baseTimeSec: clamped,
        capturedAtMs: Date.now(),
      };
      playbackRenderKeyRef.current = getPlaybackRenderKey(
        clamped,
        combinedSkipsRef.current,
        videoPositionRef.current.duration,
      );
      setCurrentPlaybackTime(clamped);
    },
    [videoPositionRef],
  );

  const handleSmartSkipPress = useCallback(
    (interval: NormalizedSkipInterval) => {
      if (settingsStorage.isHapticFeedbackEnabled()) {
        ReactNativeHapticFeedback.trigger('effectTick', {
          enableVibrateFallback: true,
          ignoreAndroidSystemSettings: false,
        });
      }
      seekSmartPosition(interval.endTime);
    },
    [seekSmartPosition],
  );

  const handleSmartSkipUndo = useCallback(
    (returnToSec: number) => {
      if (undoToastTimerRef.current) {
        clearTimeout(undoToastTimerRef.current);
        undoToastTimerRef.current = null;
      }
      setUndoToast(null);
      if (settingsStorage.isHapticFeedbackEnabled()) {
        ReactNativeHapticFeedback.trigger('effectTick', {
          enableVibrateFallback: true,
          ignoreAndroidSystemSettings: false,
        });
      }
      seekSmartPosition(returnToSec);
    },
    [seekSmartPosition],
  );

  const handleSkip = useCallback(() => {
    if (!activeSkip) return;
    if (settingsStorage.isHapticFeedbackEnabled()) {
      ReactNativeHapticFeedback.trigger('effectTick', {
        enableVibrateFallback: true,
        ignoreAndroidSystemSettings: false,
      });
    }
    playerRef.current?.seek(activeSkip.to);
    playbackTimeRef.current = activeSkip.to;
    setCurrentPlaybackTime(activeSkip.to);
  }, [activeSkip]);

  const handleRemoteSkip = useCallback((seconds: number) => {
    if (settingsStorage.isHapticFeedbackEnabled()) {
      ReactNativeHapticFeedback.trigger('effectTick', {
        enableVibrateFallback: true,
        ignoreAndroidSystemSettings: false,
      });
    }
    remotePlaybackManager.seek(seconds).catch(() => {});
  }, []);

  // Memoized values
  const hideSeekButtons = useMemo(
    () => settingsStorage.hideSeekButtons() || false,
    [],
  );

  const enableSwipeGesture = useMemo(
    () => settingsStorage.isSwipeGestureEnabled(),
    [],
  );
  const forwardBufferMB = useMemo(
    () => settingsStorage.getForwardBufferMB(),
    [],
  );
  // Sent again before the video loads, in case the setting changed since startup.
  useMemo(() => syncParallelStreaming(), []);
  const backBufferMB = useMemo(() => settingsStorage.getBackBufferMB(), []);
  const showMediaControls = useMemo(
    () => settingsStorage.showMediaControls(),
    [],
  );

  // Memoized watched duration
  const watchedDuration = useMemo(() => {
    if (syncedEpisodeMatches) {
      return getResumePosition(syncedPosition, syncedDuration);
    }
    const cachedProgress = readCachedProgress(activeEpisode?.link);
    return getResumePosition(cachedProgress.position, cachedProgress.duration);
  }, [
    activeEpisode?.link,
    syncedDuration,
    syncedEpisodeMatches,
    syncedPosition,
  ]);

  useEffect(() => {
    hasSetInitialAudioRef.current = false;
    hasSetInitialTextRef.current = false;
    resumeAppliedRef.current = false;
    decoderRestartRef.current = false;
    videoLoadedRef.current = false;
    appliedPersistedLocalVideoRef.current = false;
    remoteCastPositionRef.current = 0;
    upNextFromRef.current = '';
  }, [activeEpisode?.id, activeEpisode?.link, activeEpisode?.sourceLink]);

  // Auto-resume a remembered local video file for this episode (e.g. when
  // opening this title again from Continue Watching) instead of forcing the
  // user to pick the file again. Only applied once per episode so it never
  // fights a manual server switch made later in the same session. Looked up
  // directly by the current episode's identity, so it can never carry over
  // a different episode's file.
  useEffect(() => {
    if (appliedPersistedLocalVideoRef.current) {
      return;
    }
    if (!localVideoForEpisode?.uri) {
      return;
    }
    appliedPersistedLocalVideoRef.current = true;
    setSelectedStream({
      server: 'Local Video',
      link: localVideoForEpisode.uri,
      type: 'local',
    });
  }, [localVideoForEpisode, setSelectedStream]);

  useEffect(() => {
    if (
      videoLoadedRef.current &&
      !resumeAppliedRef.current &&
      watchedDuration > 5 &&
      videoPositionRef.current.position < 5
    ) {
      playerRef.current?.seek(watchedDuration);
      resumeAppliedRef.current = true;
    }
  }, [videoPositionRef, watchedDuration]);

  // A server switch continues from the live position, not the saved one.
  const {getStartPosition, markStreamLoaded, keepPosition} =
    useStreamResumePosition({
      episodeKey: getEpisodeIdentity(activeEpisode),
      stream: selectedStream,
      savedPosition: watchedDuration,
      videoPositionRef,
    });

  // Selected tracks, reset to the defaults whenever the stream changes
  const {
    selectedAudioTrack,
    setSelectedAudioTrack,
    selectedTextTrack,
    setSelectedTextTrack,
    selectedVideoTrack,
    setSelectedVideoTrack,
  } = useStreamTrackSelections(selectedStream);

  // Sync fixes for the current video. Each source can be off by a different
  // amount, so both reset when the stream changes.
  const [bottomControlHeight, setBottomControlHeight] = useState(44);
  useFocusEffect(
    useCallback(() => {
      const next = settingsStorage.getSubtitlePreferences();
      setSubtitlePrefs(previous =>
        JSON.stringify(previous) === JSON.stringify(next) ? previous : next,
      );
    }, []),
  );
  const [subtitleDelayMs, setSubtitleDelayMs] = useState(0);
  const [audioDelayMs, setAudioDelayMs] = useState(0);
  useEffect(() => {
    setSubtitleDelayMs(0);
    setAudioDelayMs(0);
  }, [selectedStream.link]);

  // Resolve active external/saved SRT or VTT URI for the custom RN subtitle overlay
  const activeExternalSubtitleUri = useMemo(() => {
    if (!selectedTextTrack || selectedTextTrack.type === SelectedTrackType.DISABLED) {
      return null;
    }
    if (selectedTextTrack.type === SelectedTrackType.TITLE && selectedTextTrack.value) {
      const savedByTitle = savedSubtitles.find(
        s => savedSubtitleLabel(s.id) === selectedTextTrack.value,
      );
      if (savedByTitle?.uri) return savedByTitle.uri;
      const extByTitle = (externalSubs || []).find(
        (s: any) => s?.title === selectedTextTrack.value,
      );
      if (extByTitle?.uri) return extByTitle.uri;
    }
    if (selectedTextTrackIndex >= 0 && selectedTextTrackIndex < 1000) {
      const track =
        textTracks.find(t => t.index === selectedTextTrackIndex) ??
        textTracks[selectedTextTrackIndex];
      if (track) {
        const saved = findSavedSubtitle(track, savedSubtitles);
        if (saved?.uri) return saved.uri;
        if (typeof track.uri === 'string' && track.uri.trim()) {
          return track.uri.trim();
        }
        const matchedExt = (externalSubs || []).find(
          (s: any) =>
            (s?.title && track.title && s.title === track.title) ||
            (s?.language &&
              track.language &&
              s.language.toLowerCase() === track.language.toLowerCase() &&
              (externalSubs?.length || 0) === 1),
        );
        if (matchedExt?.uri) return matchedExt.uri;
      }
    }
    return null;
  }, [externalSubs, savedSubtitles, selectedTextTrack, selectedTextTrackIndex, textTracks]);

  useEffect(() => {
    if (!activeExternalSubtitleUri) {
      setParsedSubtitleCues([]);
      return;
    }
    const controller = new AbortController();
    loadAndParseSubtitleUri(activeExternalSubtitleUri, controller.signal)
      .then(cues => {
        if (!controller.signal.aborted) {
          setParsedSubtitleCues(cues);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setParsedSubtitleCues([]);
        }
      });
    return () => controller.abort();
  }, [activeExternalSubtitleUri]);

  const isLocalOrDownloadedStream = useMemo(
    () =>
      selectedStream?.type === 'local' ||
      selectedStream?.server === 'Downloaded' ||
      Boolean(selectedStream?.link && isLocalPath(selectedStream.link)),
    [selectedStream?.link, selectedStream?.server, selectedStream?.type],
  );
  const isRemoteActive =
    !Platform.isTV &&
    !selectedStream?.drm &&
    (Boolean(remoteMediaClient) ||
      Boolean(connectedRemoteDevice) ||
      castRequested ||
      Boolean((route.params as any)?.alwaysCast) ||
      settingsStorage.isAlwaysCastMode());
  const isCasting =
    !Platform.isTV && !selectedStream?.drm && (Boolean(remoteMediaClient) || isRemoteActive);
  const isRemoteActiveRef = useRef(isRemoteActive);
  isRemoteActiveRef.current = isRemoteActive;

  const customSubtitleOverlayActive =
    !isTV &&
    !isCasting &&
    parsedSubtitleCues.length > 0 &&
    selectedTextTrack?.type !== SelectedTrackType.DISABLED;

  const effectiveSelectedTextTrack = useMemo(
    () =>
      customSubtitleOverlayActive
        ? {type: SelectedTrackType.DISABLED}
        : selectedTextTrack,
    [customSubtitleOverlayActive, selectedTextTrack],
  );

  const subtitleStyle = useMemo(
    () => buildNativeSubtitleStyle(subtitlePrefs, playerHeight),
    [subtitlePrefs, playerHeight],
  );

  const [processedStreamUrl, setProcessedStreamUrl] = useState<string>(() =>
    isTorrentStream(selectedStream) ? '' : selectedStream.link,
  );
  // Resume point handed to the player with a torrent source, fixed per stream so
  // progress updates never reload it. Starting there skips buffering the opening
  // seconds, which on a torrent means downloading pieces that are then skipped.
  const [torrentStartMs, setTorrentStartMs] = useState<number | undefined>();
  const canCastStream = useMemo(
    () =>
      !Platform.isTV &&
      !selectedStream?.drm &&
      isCastableStreamUrl(processedStreamUrl, selectedStream?.type),
    [processedStreamUrl, selectedStream?.type, selectedStream?.drm],
  );

  const screenOrientation = getPlayerOrientation({
    isTV,
    remote: isRemoteActive,
    autoRotate,
    manual: manualOrientation,
  });
  useFocusEffect(useCallback(() => {
    navigation.setOptions({
      orientation: screenOrientation,
      statusBarHidden: !isRemoteActive,
      navigationBarHidden: !isRemoteActive,
      autoHideHomeIndicator: !isRemoteActive,
    });
  }, [isRemoteActive, navigation, screenOrientation]));

  useFocusEffect(useCallback(() => {
    if (isTV || isRemoteActive || !autoRotate) return;

    let active = true;
    let previous: ManualPlayerOrientation | null = null;
    const onDeviceOrientation = (orientation: string) => {
      const next = getDeviceOrientationGroup(orientation);
      if (!next) return;
      // Auto-rotate resumes when the device is physically turned after a manual rotation.
      if (previous && previous !== next) setManualOrientation(null);
      previous = next;
    };
    Orientation.addDeviceOrientationListener(onDeviceOrientation);
    Orientation.getDeviceOrientation(orientation => {
      if (active && previous === null) onDeviceOrientation(orientation);
    });
    return () => {
      active = false;
      Orientation.removeDeviceOrientationListener(onDeviceOrientation);
    };
  }, [autoRotate, isRemoteActive]));

  const [isResolvingStream, setIsResolvingStream] = useState(false);
  const progressIntervalRef = useRef<any>(null);
  const [torrentState, setTorrentState] = useState<string>('');
  const [torrentDownloaded, setTorrentDownloaded] = useState<number>(0);
  const [torrentDownloadSpeed, setTorrentDownloadSpeed] = useState<number>(0);
  const findVideoFileIndex = async (infoHash: string): Promise<number> =>
    pickVideoFileIndex(await torrentManager.getFiles(infoHash));

  const activeTorrentRef = useRef<string | null>(null);

  // Download progress for the cast screen, which has no torrent overlay.
  const torrentCastDetail = useMemo(() => {
    const isTorrent =
      selectedStream?.type === 'torrent' ||
      Boolean(selectedStream?.link?.startsWith('magnet:'));
    if (!isTorrent || !torrentState) return null;
    if (torrentState === 'Fetching Metadata...')
      return 'Fetching torrent info…';
    if (torrentState === 'seeding' || torrentState === 'finished') {
      // Without full download, 'finished' only means the buffer is filled.
      return settingsStorage.isTorrentFullDownload()
        ? 'Torrent fully downloaded'
        : `${torrentDownloaded.toFixed(1)} MB downloaded · buffer full`;
    }
    const speed =
      torrentDownloadSpeed > 0
        ? ` · ${(torrentDownloadSpeed / 1024 / 1024).toFixed(1)} MB/s`
        : '';
    return `${torrentDownloaded.toFixed(1)} MB downloaded${speed}`;
  }, [
    selectedStream?.link,
    selectedStream?.type,
    torrentDownloaded,
    torrentDownloadSpeed,
    torrentState,
  ]);

  const torrentHeaderStatus =
    selectedStream?.type === 'torrent' && !streamLoading &&
    torrentState !== 'seeding' && torrentState !== 'finished'
      ? torrentState === 'Fetching Metadata...'
        ? 'Fetching Metadata'
        : [
            torrentDownloaded > 0 ? `${torrentDownloaded.toFixed(1)} MB` : '',
            torrentDownloadSpeed > 0
              ? `${(torrentDownloadSpeed / 1024 / 1024).toFixed(1)} MB/s`
              : '',
          ].filter(Boolean).join(' @ ')
      : undefined;

  // Handle torrent proxy resolution
  useEffect(() => {
    let isMounted = true;

    const cleanupPreviousTorrent = async () => {
      const prevHash = activeTorrentRef.current;
      if (prevHash) {
        activeTorrentRef.current = null;
        try {
          await releaseTorrent(prevHash);
        } catch {}
      }
    };

    const resolveStream = async () => {
      if (!selectedStream?.link) {
        setProcessedStreamUrl('');
        setIsResolvingStream(false);
        return;
      }

      setProcessedStreamUrl('');
      setTorrentStartMs(undefined);
      setIsResolvingStream(true);

      if (isTorrentStream(selectedStream)) {
        try {
          if (isDummyTorrentLink(selectedStream.link)) {
            console.warn(
              'Ignoring empty or dummy torrent hash:',
              selectedStream.link,
            );
            if (!switchToNextStream()) {
              setIsResolvingStream(false);
              ToastAndroid.show('Failed to load torrent', ToastAndroid.SHORT);
            }
            return;
          }
          console.log('Adding torrent link:', selectedStream.link);
          setTorrentState('Fetching Metadata...');
          setTorrentDownloaded(0);
          setTorrentDownloadSpeed(0);
          const resolved = await resolveTorrentStream(selectedStream.link, {
            addTorrent: link => torrentManager.addTorrent(link),
            deleteTorrent: hash => releaseTorrent(hash),
            findVideoFileIndex,
            prepareVideoFile: (hash, fileIndex) =>
              torrentManager.prepareVideoFile(
                hash,
                fileIndex,
                getStartPosition() > 0,
                settingsStorage.isTorrentFullDownload(),
              ),
            getStreamUrl: (hash, fileIndex) =>
              torrentManager.getStreamUrl(hash, fileIndex),
            onAdded: infoHash => {
              activeTorrentRef.current = infoHash;

              if (progressIntervalRef.current) {
                clearInterval(progressIntervalRef.current);
              }
              progressIntervalRef.current = setInterval(async () => {
                try {
                  const stats = await torrentManager.getStats(infoHash);
                  if (isMounted) {
                    setTorrentState(stats.state || '');
                    setTorrentDownloaded((stats.totalDone || 0) / 1024 / 1024);
                    setTorrentDownloadSpeed(stats.downloadRate || 0);
                  }
                } catch {}
              }, 1000);
            },
            isCancelled: () => !isMounted,
          });

          if (resolved) {
            const {streamUrl, preparation} = resolved;
            console.log('Torrent stream URL:', streamUrl);
            setTorrentStartMs(
              getStartPosition() > 5
                ? Math.floor(getStartPosition() * 1000)
                : undefined,
            );
            setProcessedStreamUrl(streamUrl);
            setIsResolvingStream(false);
            await preparation;
          }
        } catch (error) {
          console.error('Failed to start torrent stream:', error);
          if (isMounted) {
            setIsResolvingStream(false);
            if (!switchToNextStream()) {
              ToastAndroid.show('Failed to load torrent', ToastAndroid.SHORT);
            }
          }
        }
      } else {
        setProcessedStreamUrl(selectedStream.link);
        setIsResolvingStream(false);
      }
    };

    cleanupPreviousTorrent().then(() => {
      if (isMounted) resolveStream();
    });

    return () => {
      isMounted = false;
      if (progressIntervalRef.current) {
        clearInterval(progressIntervalRef.current);
        progressIntervalRef.current = null;
      }
      const hash = activeTorrentRef.current;
      if (hash) {
        activeTorrentRef.current = null;
        // A cast session or a download may still need this torrent.
        releaseTorrent(hash).catch(e => {
          console.warn('Failed to delete active torrent on unmount', e);
        });
      }
    };
  }, [selectedStream]);

  const selectedPlayerQuality = useMemo(() => {
    const quality = getPlaybackQuality(videoTracks, loadedVideoSize, selectedStream?.quality);
    return {
      icon: getQualityIconName(quality.height),
      label: quality.label,
      height: quality.height,
    };
  }, [loadedVideoSize, selectedStream?.quality, videoTracks]);

  const handleCancelNextDiscovery = useCallback(() => {
    nextDiscoveryAbortRef.current?.abort();
    nextDiscoveryAbortRef.current = null;
    setNextDiscoveryStatus(null);
  }, []);

  // Memoized next episode handler
  const handleNextEpisode = useCallback(() => {
    if (!route.params?.episodeList?.length || !activeEpisode) {
      ToastAndroid.show('No more episodes', ToastAndroid.SHORT);
      return;
    }
    const currentIndex = route.params.episodeList.findIndex(
      ep =>
        (activeEpisode?.id && ep?.id && activeEpisode.id === ep.id) ||
        (activeEpisode?.link && ep?.link && activeEpisode.link === ep.link) ||
        (activeEpisode?.sourceLink &&
          ep?.sourceLink &&
          activeEpisode.sourceLink === ep.sourceLink) ||
        activeEpisode === ep,
    );
    if (
      currentIndex >= 0 &&
      currentIndex < route.params.episodeList.length - 1
    ) {
      const nextEpisode = route.params.episodeList[currentIndex + 1];
      // Binge-watching online: don't re-ask on every next episode.
      if (localDecisionRef.current === 'online') {
        const nextKey = getLocalVideoAssociationKey({
          episode: nextEpisode,
          provider: route.params.providerValue || provider.value,
          infoUrl: continueWatchingId,
        });
        if (nextKey) {
          setLocalDecisions(prev => ({...prev, [nextKey]: 'online'}));
        }
      }
      if (discoveryContext?.item?.id) {
        const existingMem = getShowMemory(discoveryContext.item.id);
        if (existingMem) {
          saveShowMemory(discoveryContext.item.id, {
            providerValue: existingMem.providerValue,
            providerName: existingMem.providerName,
            dubLabel: discoveryContext.dubLabel ?? existingMem.dubLabel,
            matchedItemUrl: existingMem.matchedItemUrl,
            matchedTitle: existingMem.matchedTitle,
            matchedPoster: existingMem.matchedPoster,
          });
        }
      }
      setActiveEpisode(nextEpisode);
      hasSetInitialAudioRef.current = false;
      hasSetInitialTextRef.current = false;
      setShowControls(true);
    } else if (discoveryContext && nextDiscoveryTarget) {
      if (nextDiscoveryAbortRef.current) {
        return;
      }
      const controller = new AbortController();
      nextDiscoveryAbortRef.current = controller;
      setNextDiscoveryStatus(
        `Loading S${nextDiscoveryTarget.seasonNumber} E${nextDiscoveryTarget.episodeNumber}...`,
      );

      resolveDiscoveryInstantPlayback({
        discoveryItem: discoveryContext.item,
        installedProviders: visibleInstalledProviders,
        priorityProviderKeys,
        seasonNumber: nextDiscoveryTarget.seasonNumber,
        episodeNumber: nextDiscoveryTarget.episodeNumber,
        preferredDubLabel: discoveryContext.dubLabel,
        signal: controller.signal,
        onStatus: message => {
          if (!controller.signal.aborted) {
            setNextDiscoveryStatus(message);
          }
        },
      })
        .then(result => {
          if (controller.signal.aborted) {
            return;
          }
          nextDiscoveryAbortRef.current = null;
          setNextDiscoveryStatus(null);
          if (result.status === 'ready') {
            navigation.replace('Player', result.streamParams);
            return;
          }
          if (result.status === 'needs_dub_choice') {
            ToastAndroid.show(
              `Choose audio track for S${nextDiscoveryTarget.seasonNumber} E${nextDiscoveryTarget.episodeNumber} from Discovery Details`,
              ToastAndroid.SHORT,
            );
            return;
          }
          if (result.status === 'not_found') {
            ToastAndroid.show(result.reason, ToastAndroid.SHORT);
          }
        })
        .catch(() => {
          if (controller.signal.aborted) return;
          nextDiscoveryAbortRef.current = null;
          setNextDiscoveryStatus(null);
          ToastAndroid.show('Unable to load next episode', ToastAndroid.SHORT);
        });
    } else {
      ToastAndroid.show('No more episodes', ToastAndroid.SHORT);
    }
  }, [
    activeEpisode,
    continueWatchingId,
    discoveryContext,
    navigation,
    nextDiscoveryTarget,
    priorityProviderKeys,
    provider.value,
    route.params?.episodeList,
    route.params?.providerValue,
    setShowControls,
    visibleInstalledProviders,
  ]);

  const handlePreviousEpisode = useCallback(() => {
    if (!route.params?.episodeList?.length || currentEpisodeIndex <= 0) {
      ToastAndroid.show('No previous episode', ToastAndroid.SHORT);
      return;
    }
    const prevEpisode = route.params.episodeList[currentEpisodeIndex - 1];
    if (localDecisionRef.current === 'online') {
      const prevKey = getLocalVideoAssociationKey({
        episode: prevEpisode,
        provider: route.params.providerValue || provider.value,
        infoUrl: continueWatchingId,
      });
      if (prevKey) {
        setLocalDecisions(prev => ({...prev, [prevKey]: 'online'}));
      }
    }
    setActiveEpisode(prevEpisode);
    hasSetInitialAudioRef.current = false;
    hasSetInitialTextRef.current = false;
    setShowControls(true);
  }, [
    currentEpisodeIndex,
    continueWatchingId,
    provider.value,
    route.params?.episodeList,
    route.params?.providerValue,
    setShowControls,
  ]);

  const handleVideoEnd = useCallback(() => {
    if (consumeEpisodeEnd()) return;
    if (autoNextDismissedRef.current) return;
    const allowed = shouldAutoPlayNext({
      enabled: settingsStorage.isAutoPlayNextEpisodeEnabled(),
      hasNext: hasNextEpisode,
      isCasting,
      isMovie: isMoviePlayback,
    });
    if (allowed) setAutoNextVisible(true);
  }, [hasNextEpisode, isCasting, isMoviePlayback, consumeEpisodeEnd]);

  // Going back in the video means the viewer is not done with it yet.
  const handleVideoSeek = useCallback(
    (e: {currentTime: number; seekTime: number}) => {
      const target = e.seekTime ?? e.currentTime;
      if (Number.isFinite(target)) {
        subtitleSyncRef.current = {
          ...subtitleSyncRef.current,
          baseTimeSec: target,
          capturedAtMs: Date.now(),
        };
      }
      const dur =
        videoPositionRef.current.duration ||
        playbackWindowRef.current.duration ||
        0;
      const inOutroAfterSeek = normalizedSkipsRef.current.some(
        s =>
          isEndingSkipType(s.type) &&
          target >= s.startTime &&
          target < s.endTime,
      );
      const inFinal15AfterSeek =
        dur > 30 && dur - target <= BINGE_UP_NEXT_TRIGGER_WINDOW_SECONDS;
      if (
        !inOutroAfterSeek &&
        !inFinal15AfterSeek &&
        isSeekAwayFromEnd(target, dur)
      ) {
        setAutoNextVisible(false);
      }
    },
    [videoPositionRef],
  );

  useEffect(() => {
    autoNextDismissedRef.current = false;
    setAutoNextVisible(false);
  }, [activeEpisode]);

  // Memoized error handler
  const selectedStreamRef = useRef(selectedStream);
  selectedStreamRef.current = selectedStream;
  const streamDataRef = useRef(streamData);
  streamDataRef.current = streamData;
  // A server that already played is reloaded where it stopped once before an
  // error moves playback to the next server.
  const playbackRetryRef = useRef(NO_PLAYBACK_RETRY);
  const [reloadStart, setReloadStart] = useState<{
    stream: unknown;
    ms: number;
  } | null>(null);
  const reloadStartMs =
    reloadStart?.stream === selectedStream ? reloadStart.ms : undefined;
  // Stream whose links were last refreshed after its reload failed.
  const linkRefreshRef = useRef<unknown>(null);
  const pendingLinkRefreshRef = useRef<{stream: unknown; episodeKey: string} | null>(null);
  const switchToNextStreamRef = useRef(switchToNextStream);
  switchToNextStreamRef.current = switchToNextStream;

  const handleVideoError = useCallback(
    (e: any) => {
      console.log('PlayerError', e);

      if (route.params.localContent) {
        ToastAndroid.show(isContainerParsingError(e)
          ? 'Unable to read the video container.'
          : 'Cannot play this local file. Check the file and reselect its folder if access was lost.', ToastAndroid.LONG);
        navigation.goBack();
        return;
      }

      if ((selectedStreamRef.current?.type === 'local' || isLocalPath(selectedStreamRef.current?.link)) && isContainerParsingError(e)) {
        ToastAndroid.show('Unable to read the video container. Your saved file was kept.', ToastAndroid.LONG);
        return;
      }

      if (selectedStreamRef.current?.type === 'local') {
        if (activeEpisodeKey) {
          clearLocalVideoAssociation(activeEpisodeKey);
        }
        appliedPersistedLocalVideoRef.current = true;
        ToastAndroid.show(
          'Local video not found. Trying online sources...',
          ToastAndroid.SHORT,
        );
        markStreamsOnline();
        const sd = streamDataRef.current;
        setSelectedStream(
          sd && sd.length > 0 ? sd[0] : {server: '', link: '', type: ''},
        );
        setShowControls(true);
        return;
      }

      const stream = selectedStreamRef.current;
      // Native playback may report another error while extraction is pending.
      // Let that request finish before deciding whether to switch or close.
      if (pendingLinkRefreshRef.current?.stream === stream &&
          pendingLinkRefreshRef.current.episodeKey === activeEpisodeKeyRef.current) {
        return;
      }
      if (!isNetworkPlaybackError(e)) {
        setPlaybackError(
          formatPlaybackErrorDetails(e, {
            decoderMode: decoderModeRef.current,
            streamTitle: stream?.server,
          }),
        );
        setShowControls(true);
        return;
      }
      if (!isTorrentStream(stream) && !isLocalPath(stream?.link)) {
        const {action, state} = decidePlaybackError(
          playbackRetryRef.current,
          stream,
          e,
          Date.now(),
        );
        playbackRetryRef.current = state;
        if (action === 'retry') {
          const position = videoPositionRef.current.position;
          keepPosition(position);
          setReloadStart(prev => ({
            stream,
            ms: getReloadStartMs(
              position,
              prev?.stream === stream ? prev.ms : undefined,
            ),
          }));
          ToastAndroid.show('Playback interrupted, retrying', ToastAndroid.SHORT);
          return;
        }
        // The reload failed too, so the link has likely expired. Ask the
        // provider for new links once; the same server then continues from
        // where it stopped.
        if (state.retried && linkRefreshRef.current !== stream) {
          linkRefreshRef.current = stream;
          const episodeKey = activeEpisodeKeyRef.current;
          const pending = {stream, episodeKey};
          pendingLinkRefreshRef.current = pending;
          ToastAndroid.show('Getting a new link', ToastAndroid.SHORT);
          refreshLinks()
            .catch(() => false)
            .then(refreshed => {
              if (
                refreshed ||
                activeEpisodeKeyRef.current !== episodeKey ||
                selectedStreamRef.current !== stream ||
                !navigation.isFocused()
              ) {
                return;
              }
              if (!switchToNextStreamRef.current()) {
                setPlaybackError({
                  ...formatPlaybackErrorDetails(e, {
                    decoderMode: decoderModeRef.current,
                    streamTitle: stream?.server,
                    exhaustedServers: true,
                  }),
                  exhaustedServers: true,
                });
              }
            })
            .finally(() => {
              // An older request must not clear a new episode's pending guard.
              if (pendingLinkRefreshRef.current === pending) {
                pendingLinkRefreshRef.current = null;
              }
            });
          setShowControls(true);
          return;
        }
      }

      if (!switchToNextStream()) {
        setPlaybackError({
          ...formatPlaybackErrorDetails(e, {
            decoderMode: decoderModeRef.current,
            streamTitle: stream?.server,
            exhaustedServers: true,
          }),
          exhaustedServers: true,
        });
      }
      setShowControls(true);
    },
    [
      activeEpisodeKey,
      clearLocalVideoAssociation,
      keepPosition,
      markStreamsOnline,
      navigation,
      refreshLinks,
      route.params.localContent,
      setSelectedStream,
      setShowControls,
      switchToNextStream,
      videoPositionRef,
    ],
  );

  // Playing a device file skips the stream fetch. Opening the Server tab is the
  // moment the user wants alternatives, so load them then.
  useEffect(() => {
    if (localDecision === 'local' && showSettings && activeTab === 'server') {
      markStreamsOnline();
    }
  }, [activeTab, localDecision, markStreamsOnline, showSettings]);

  const handleSelectLocalVideo = useCallback(async (): Promise<boolean> => {
    try {
      const res = await DocumentPicker.getDocumentAsync({
        type: [
          'video/*',
          'video/mp4',
          'video/x-matroska',
          'video/quicktime',
          'video/x-msvideo',
          'video/webm',
          'video/x-m4v',
        ],
        multiple: false,

        copyToCacheDirectory: false,
      });

      if (!res.canceled && res.assets?.[0]) {
        const asset = res.assets[0];
        setSelectedStream({
          server: 'Local Video',
          link: asset.uri,
          type: 'local',
        });
        setShowSettings(false);
        // Answering the pre-stream prompt with a file: keep online streams
        // unloaded. If streams are already loading/loaded, leave them be.
        const decisionKey = activeEpisodeKeyRef.current;
        if (decisionKey && localDecisionRef.current === 'pending') {
          setLocalDecisions(prev => ({...prev, [decisionKey]: 'local'}));
        }
        // Remember this file against the current episode so reopening it
        // later (e.g. from Continue Watching) resumes it automatically
        // instead of prompting the picker again.
        appliedPersistedLocalVideoRef.current = true;
        if (activeEpisodeKey) {
          setLocalVideoAssociation(
            activeEpisodeKey,
            asset.uri,
            asset.name || undefined,
            continueWatchingId,
          );
        }

        const persisted = await takePersistableUriPermission(asset.uri);

        ToastAndroid.show(
          persisted
            ? `Playing local file: ${asset.name || 'video'}`
            : `Playing local file: ${asset.name || 'video'} (may need to be re-selected after closing the app)`,
          ToastAndroid.LONG,
        );
        return true;
      }
    } catch (err) {
      console.log(err);
      ToastAndroid.show('Could not open the selected file', ToastAndroid.SHORT);
    }
    return false;
  }, [
    activeEpisodeKey,
    continueWatchingId,
    setLocalVideoAssociation,
    setSelectedStream,
    setShowSettings,
  ]);

  useEffect(() => {
    if (isTV || !remoteMediaClient) {
      return;
    }

    const subProgress = remoteMediaClient.onMediaProgressUpdated(
      (progress, duration) => {
        if (
          remotePlaybackManager.isEnding() ||
          remotePlaybackManager.isReloading()
        )
          return;
        const timeline = remotePlaybackManager.mapTimeline(progress, duration);
        if (timeline.duration > 0) {
          useRemoteStore
            .getState()
            .setTimeline(timeline.position, timeline.duration);
        }
      },
      1,
    );

    const subStatus = remoteMediaClient.onMediaStatusUpdated(status =>
      remotePlaybackManager.handleCastStatus(status, selectedStream?.type),
    );

    return () => {
      subProgress.remove();
      subStatus.remove();
    };
  }, [handleProgress, remoteMediaClient, selectedStream?.type]);

  // Cast and DLNA use the same confirmed timeline and persistence as local playback.
  useEffect(() => {
    if (isTV || !isRemoteActive || !processedStreamUrl) return;
    const mediaSuffix = `:${getEpisodeIdentity(activeEpisode)}:${processedStreamUrl}`;
    const unsubscribe = useRemoteStore.subscribe((state, previous) => {
      if (!loadedCastMediaRef.current.endsWith(mediaSuffix)) return;
      if (!state.connectedDevice && previous.connectedDevice) {
        flushProgress();
        return;
      }
      if (state.pendingSeek || state.duration <= 0) return;
      if (
        state.status !== 'playing' &&
        state.status !== 'paused' &&
        state.status !== 'stopped'
      )
        return;
      // A disconnect resets the timeline; retain the final receiver position instead.
      if (!state.connectedDevice) return;
      if (
        state.currentTime === previous.currentTime &&
        state.duration === previous.duration &&
        state.status === previous.status
      )
        return;
      remoteCastPositionRef.current = state.currentTime;
      handleProgressWithTime({
        currentTime: state.currentTime,
        seekableDuration: state.duration,
      });
      if (state.status === 'paused' || state.status === 'stopped')
        flushProgress();
    });
    return () => {
      unsubscribe();
      flushProgress();
    };
  }, [
    activeEpisode,
    processedStreamUrl,
    isRemoteActive,
    handleProgressWithTime,
    flushProgress,
  ]);

  useEffect(() => {
    if (isTV) return;
    if (remoteMediaClient) {
      wasCastingRef.current = true;
      // A newly connected session is a fresh start after any earlier stop.
      remotePlaybackManager.clearEnding();
    }
    // A missing client can mean a suspended connection while the TV still
    // requests our stream. Only a real session-ended event tears delivery down.
  }, [remoteMediaClient]);

  useEffect(() => {
    if (isTV) return;
    const subscription = GoogleCast.getSessionManager().onSessionEnded(() => {
      if (!wasCastingRef.current || remotePlaybackManager.isEnding()) return;
      wasCastingRef.current = false;
      flushProgress();
      loadedCastMediaRef.current = '';
      loadingCastMediaRef.current = '';
      if (useRemoteStore.getState().connectedDevice?.type === 'cast') {
        remotePlaybackManager.stop().catch(() => {});
      }
      const resumePosition = remoteCastPositionRef.current;
      if (resumePosition > 0) playerRef.current?.seek(resumePosition);
      playerRef.current?.resume();
    });
    return () => subscription.remove();
  }, [flushProgress]);

  // Leaving the remote screen ends casting, whichever way the user leaves.
  useEffect(() => {
    if (isTV) return;
    remotePlaybackManager.clearEnding();
    return navigation.addListener('beforeRemove', () => {
      if (!isRemoteActiveRef.current) return;
      flushProgress();
      if (AppState.currentState !== 'active') return;
      loadingCastMediaRef.current = '';
      remotePlaybackManager.stop().catch(() => {});
    });
  }, [navigation, flushProgress]);

  // Synchronize stream data, audio tracks, and subtitles to Remote Store
  useEffect(() => {
    if (Platform.isTV || !isRemoteActive) return;

    // 1. Servers (from streamData provider sources)
    const servers: RemoteServer[] = (streamData || []).map(
      (s: any, idx: number) => {
        const {quality, tags} = splitStreamTags(s);
        return {
          id: s.link || String(idx),
          name: s.server || `Server ${idx + 1}`,
          quality,
          tags,
          link: s.link,
        };
      },
    );
    useRemoteStore.getState().setServers(servers, selectedStream?.link);

    // 2. Quality is a video variant of the selected server, never a server.
    // Only real variants are listed; the receiver path fills them in.

    // 3. Audio tracks (strictly from media source, never fake default 'en')
    const remoteAudio: RemoteAudioTrack[] = (audioTracks || []).map(
      (t: any, idx: number) => {
        const lang = t.language && t.language !== 'und' ? t.language : '';
        const title =
          t.title || (lang ? lang.toUpperCase() : `Audio Track ${idx + 1}`);
        return {
          id: String(t.index ?? idx),
          index: typeof t.index === 'number' ? t.index : idx,
          language: lang || (t.title ? t.title : `Track ${idx + 1}`),
          title: title,
          codec: t.type || t.codec,
          isSelected: selectedAudioTrackIndex === idx,
        };
      },
    );

    const currentAudio = useRemoteStore.getState().audioTracks;
    if (
      remoteAudio.length > 0 &&
      (currentAudio.length === 0 || remoteAudio.length >= currentAudio.length)
    ) {
      useRemoteStore
        .getState()
        .setAudioTracks(
          remoteAudio,
          remoteAudio[selectedAudioTrackIndex]?.id || remoteAudio[0]?.id,
        );
    }

    // 4. Subtitles (embedded tracks + external + stream subs)
    const allSubs: RemoteSubtitleTrack[] = [];
    (externalSubs || []).forEach((sub: any, i: number) => {
      if (sub?.uri) {
        allSubs.push({
          id: sub.savedSubtitleId ? `saved_${sub.savedSubtitleId}` : `ext_${i}_${sub.uri}`,
          savedSubtitleId: sub.savedSubtitleId,
          language: sub.language || 'und',
          title: savedSubtitles.find(saved => saved.id === sub.savedSubtitleId)?.title || sub.title || sub.language || `Subtitle ${i + 1}`,
          uri: sub.uri,
          isEmbedded: false,
        });
      }
    });

    if (Array.isArray(selectedStream?.subtitles)) {
      selectedStream.subtitles.forEach((sub: any, i: number) => {
        const uri = sub.url || sub.link;
        if (uri) {
          allSubs.push({
            id: `stream_${i}_${uri}`,
            language: sub.lang || sub.language || 'und',
            title:
              sub.label || sub.title || sub.language || `Subtitle ${i + 1}`,
            uri,
            isEmbedded: false,
          });
        }
      });
    }

    if (Array.isArray(textTracks)) {
      let embeddedOrdinal = 0;
      textTracks.forEach((t: any, i: number) => {
        if (findSavedSubtitle(t, savedSubtitles)) return;
        const lang = t.language && t.language !== 'und' ? t.language : '';
        allSubs.push({
          id: `track_${t.index ?? i}`,
          index: embeddedOrdinal++,
          language: lang || 'und',
          title: t.title || (lang ? lang.toUpperCase() : `Track ${i + 1}`),
          isEmbedded: true,
        });
      });
    }

    const currentSubs = useRemoteStore.getState().subtitleTracks;
    if (currentSubs.length > 0 && (allSubs.some(sub => sub.savedSubtitleId) || currentSubs.some(sub => sub.savedSubtitleId))) {
      // Receivers keep track ordinals in already-issued URLs. Add cached tracks
      // at the end and retain the active session's ordering when one is removed.
      const additions = allSubs.filter(sub => sub.savedSubtitleId && !currentSubs.some(current => current.uri === sub.uri));
      if (additions.length) useRemoteStore.getState().setSubtitleTracks([...currentSubs, ...additions]);
    } else if (
      allSubs.length > 0 &&
      (currentSubs.length === 0 || allSubs.length >= currentSubs.length)
    ) {
      const activeSubTrack = allSubs.find(
        (s, idx) => idx === selectedTextTrackIndex,
      );
      useRemoteStore.getState().setSubtitleTracks(allSubs, activeSubTrack?.id);
    }
  }, [
    isRemoteActive,
    streamData,
    selectedStream,
    audioTracks,
    selectedAudioTrackIndex,
    externalSubs,
    savedSubtitles,
    textTracks,
    selectedTextTrackIndex,
  ]);

  // Inspect media tracks directly via native module / direct EBML parser when remote player is active
  useEffect(() => {
    if (
      Platform.isTV ||
      !isRemoteActive ||
      !processedStreamUrl ||
      connectedRemoteDevice ||
      remoteMediaClient
    )
      return;

    let cancelled = false;
    remoteDeliveryService
      .inspectTracks(
        processedStreamUrl,
        Boolean(isLocalOrDownloadedStream),
        selectedStream?.headers,
        selectedStream?.type,
      )
      .then(inspected => {
        if (cancelled) return;
        const store = useRemoteStore.getState();
        if (inspected.audioTracks && inspected.audioTracks.length > 0) {
          const keptAudioId =
            store.activeAudioTrackId &&
            inspected.audioTracks.some(t => t.id === store.activeAudioTrackId)
              ? store.activeAudioTrackId
              : inspected.audioTracks[0]?.id;
          store.setAudioTracks(inspected.audioTracks, keptAudioId);
        }
        if (inspected.subtitleTracks && inspected.subtitleTracks.length > 0) {
          const existingExternal = store.subtitleTracks.filter(
            sub => !sub.isEmbedded,
          );
          const merged: RemoteSubtitleTrack[] = [];
          const seen = new Set<string>();
          for (const sub of [...inspected.subtitleTracks, ...existingExternal]) {
            const dedupeKey = sub.uri ? `uri:${sub.uri}` : `id:${sub.id}`;
            if (!seen.has(dedupeKey) && !seen.has(`id:${sub.id}`)) {
              seen.add(dedupeKey);
              seen.add(`id:${sub.id}`);
              merged.push(sub);
            }
          }
          store.setSubtitleTracks(merged);
        }
        if (inspected.videoQualities && inspected.videoQualities.length > 0) {
          const keptQualityId =
            store.activeQualityId &&
            inspected.videoQualities.some(q => q.id === store.activeQualityId)
              ? store.activeQualityId
              : inspected.videoQualities[0]?.id;
          store.setQualities(inspected.videoQualities, keptQualityId);
        }
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [
    isRemoteActive,
    processedStreamUrl,
    isLocalOrDownloadedStream,
    selectedStream?.headers,
    selectedStream?.type,
    connectedRemoteDevice,
    remoteMediaClient,
  ]);

  useEffect(() => {
    // stop() resets the store, which re-runs this effect; that must not reload.
    if (
      isTV ||
      !canCastStream ||
      !processedStreamUrl ||
      remotePlaybackManager.isEnding()
    ) {
      return;
    }
    // Wait until the server list has loaded and the chosen stream is resolved;
    // otherwise a stale or placeholder URL gets sent to the receiver.
    if (streamLoading || isResolvingStream || !selectedStream?.link) {
      return;
    }

    // Ensure processedStreamUrl is synchronized with selectedStream.link for non-torrent streams
    if (
      !selectedStream.link.startsWith('magnet:') &&
      selectedStream.type !== 'torrent' &&
      processedStreamUrl !== selectedStream.link
    ) {
      return;
    }

    // DLNA comes from the store; Cast comes from the live session, so switching
    // Cast devices reloads and the placeholder-then-real-id double load cannot happen.
    const targetDevice: RemoteDevice | null =
      (connectedRemoteDevice?.type === 'dlna' || connectedRemoteDevice?.type === 'vega-cast')
        ? connectedRemoteDevice
        : remoteMediaClient && castDevice
          ? {
              id: castDevice.deviceId,
              name: castDevice.friendlyName || 'Cast device',
              type: 'cast',
              model: castDevice.modelName,
            }
          : null;

    if (!targetDevice) {
      return;
    }

    const canonicalStreamUrl = isTorrentStream(selectedStream)
      ? processedStreamUrl
      : selectedStream.link;
    const mediaKey = `${targetDevice.id}:${getEpisodeIdentity(activeEpisode)}:${canonicalStreamUrl}`;
    if (
      loadedCastMediaRef.current === mediaKey ||
      loadingCastMediaRef.current === mediaKey
    ) {
      return;
    }
    loadingCastMediaRef.current = mediaKey;

    let cancelled = false;
    const loadRemoteMedia = async () => {
      try {
        if (targetDevice.type === 'cast' && remoteMediaClient) {
          remotePlaybackManager.initCastClient(remoteMediaClient);
        }

        const remoteSubtitles: RemoteSubtitleTrack[] = [];
        externalSubs.forEach((sub: any, i: number) => {
          if (sub?.uri) {
            remoteSubtitles.push({
              id: sub.savedSubtitleId ? `saved_${sub.savedSubtitleId}` : `ext_${i}_${sub.uri}`,
              savedSubtitleId: sub.savedSubtitleId,
              language: sub.language || 'und',
              title: savedSubtitles.find(saved => saved.id === sub.savedSubtitleId)?.title || sub.title || sub.language || `Subtitle ${i + 1}`,
              uri: sub.uri,
              isEmbedded: false,
            });
          }
        });
        if (Array.isArray(selectedStream?.subtitles)) {
          selectedStream.subtitles.forEach((sub: any, i: number) => {
            const uri = sub.url || sub.link;
            if (uri) {
              remoteSubtitles.push({
                id: `stream_${i}_${uri}`,
                language: sub.lang || sub.language || 'und',
                title:
                  sub.label || sub.title || sub.language || `Subtitle ${i + 1}`,
                uri,
                isEmbedded: false,
              });
            }
          });
        }
        if (Array.isArray(textTracks)) {
          let embeddedOrdinal = 0;
          textTracks.forEach((t: any, i: number) => {
            if (findSavedSubtitle(t, savedSubtitles)) return;
            remoteSubtitles.push({
              id: `track_${t.index ?? i}`,
              index: embeddedOrdinal++,
              language: t.language || 'und',
              title: t.title || t.language || `Track ${i + 1}`,
              isEmbedded: true,
            });
          });
        }

        const remoteAudio: RemoteAudioTrack[] = (audioTracks || []).map(
          (t: any, idx: number) => ({
            id: String(t.index ?? idx),
            index: typeof t.index === 'number' ? t.index : idx,
            language: t.language || 'und',
            title: t.title || t.language || `Audio Track ${idx + 1}`,
            codec: t.type,
            isSelected: selectedAudioTrackIndex === idx,
          }),
        );

        const candidateDuration =
          Number.isFinite(videoPositionRef.current?.duration) &&
          videoPositionRef.current.duration > 0
            ? videoPositionRef.current.duration
            : Number.isFinite(syncedDuration) && syncedDuration > 0
              ? syncedDuration
              : readCachedProgress(activeEpisode?.link).duration > 0
                ? readCachedProgress(activeEpisode?.link).duration
                : undefined;

        await remotePlaybackManager.startRemotePlayback(targetDevice, {
          servers:useRemoteStore.getState().servers,
          serverId:selectedStream?.link,
          providerStream:selectedStream||undefined,
          sourceUrl: processedStreamUrl,
          sourceType: selectedStream?.type,
          isLocal: Boolean(isLocalOrDownloadedStream),
          title: route.params?.primaryTitle || 'AltStream Media',
          subtitle: activeEpisode?.title || route.params?.secondaryTitle,
          artwork:
            route.params?.poster?.background || route.params?.poster?.poster,
          headers:
            selectedStream?.headers || selectedStreamRef.current?.headers,
          duration: candidateDuration,
          audioTracks:
            useRemoteStore.getState().audioTracks.length > remoteAudio.length
              ? useRemoteStore.getState().audioTracks
              : remoteAudio,
          subtitles:
            useRemoteStore.getState().subtitleTracks.length >
            remoteSubtitles.length
              ? useRemoteStore.getState().subtitleTracks
              : remoteSubtitles,
          initialPosition: Math.max(
            0,
            hasProgressRef.current
              ? videoPositionRef.current.position
              : Number.isFinite(watchedDuration)
                ? watchedDuration
                : 0,
          ),
        });

        if (loadingCastMediaRef.current === mediaKey) {
          loadedCastMediaRef.current = mediaKey;
          wasCastingRef.current = true;
          playerRef.current?.pause();
          if (!cancelled) setToast(`Playing on ${targetDevice.name}`, 2000);
        }
      } catch (error) {
        if (isRemotePlaybackCanceled(error)) return;
        console.warn('Failed to load media on remote device:', error);
        if (!cancelled && loadingCastMediaRef.current === mediaKey) {
          loadedCastMediaRef.current = '';
          setToast(
            'This stream could not be played on the remote device',
            3000,
          );
        }
      } finally {
        if (loadingCastMediaRef.current === mediaKey)
          loadingCastMediaRef.current = '';
      }
    };

    loadRemoteMedia().catch(e => {
      if (isRemotePlaybackCanceled(e)) return;
      console.warn('Unhandled loadRemoteMedia error:', e);
    });
    return () => {
      cancelled = true;
    };
  }, [
    activeEpisode,
    canCastStream,
    castDevice,
    isResolvingStream,
    selectedStream?.link,
    streamLoading,
    connectedRemoteDevice,
    externalSubs,
    isLocalOrDownloadedStream,
    playbackRate,
    processedStreamUrl,
    remoteMediaClient,
    route.params?.poster?.background,
    route.params?.poster?.poster,
    route.params?.primaryTitle,
    route.params?.secondaryTitle,
    selectedStream?.headers,
    selectedStream?.subtitles,
    audioTracks,
    selectedAudioTrackIndex,
    textTracks,
    videoPositionRef,
    watchedDuration,
    setToast,
  ]);

  useFocusEffect(useCallback(() => {
    playerFocusedRef.current = true;
    if (isRemoteActive) {
      exitFullScreen();
    } else {
      reapplyFullscreenMode(
        isFullScreenRef.current,
        () => playerFocusedRef.current && !isRemoteActiveRef.current && isFullScreenRef.current,
      );
    }

    return () => {
      playerFocusedRef.current = false;
      if (isTV) {
        Orientation.unlockAllOrientations();
      } else {
        Orientation.lockToPortrait();
      }
      exitFullScreen();
    };
  }, [isRemoteActive]));

  useEffect(() => {
    isFullScreenRef.current = isFullScreen;
  }, [isFullScreen]);

  // The portrait remote screen keeps the system bars; only local playback is immersive.
  const applyPlayerSystemBars = useCallback(() => {
    if (!playerFocusedRef.current) return;
    if (isRemoteActiveRef.current) {
      exitFullScreen();
      return;
    }
    reapplyFullscreenMode(
      isFullScreenRef.current,
      () => playerFocusedRef.current && !isRemoteActiveRef.current && isFullScreenRef.current,
    );
  }, []);

  useEffect(() => {
    const subscription = AppState.addEventListener(
      'change',
      (nextAppState: AppStateStatus) => {
        if (nextAppState === 'active') {
          applyPlayerSystemBars();
        }
      },
    );

    return () => {
      subscription.remove();
    };
  }, [isFullScreen]);

  const exitPlaybackCleanly = useCallback(() => {
    if (remoteDeltaTimerRef.current) {
      clearTimeout(remoteDeltaTimerRef.current);
      remoteDeltaTimerRef.current = null;
    }
    if (remoteSeekDebounceRef.current) {
      clearTimeout(remoteSeekDebounceRef.current);
      remoteSeekDebounceRef.current = null;
    }
    setIsPaused(true);
    try {
      playerRef.current?.pause?.();
    } catch {}
    flushProgress();
    exitFullScreen();
    navigation.goBack();
  }, [exitFullScreen, flushProgress, navigation]);

  const handleRemoteBack = useCallback(() => {
    const now = Date.now();
    if (now - lastBackEventRef.current < 120) {
      return true;
    }
    lastBackEventRef.current = now;
    if (mpvDrawerOpen) {
      setHudInitialFocus('settings');
      setMpvDrawerOpen(false);
      setShowControls(true);
      return true;
    }
    if (editingControls) {
      setEditingControls(false);
      setShowControls(true);
      return true;
    }
    if (showMoreControls) {
      setShowMoreControls(false);
      setShowControls(true);
      return true;
    }
    if (isTV && scrubPosition !== null) {
      cancelScrub();
      return true;
    }
    if (showEpisodeSidebar) {
      setShowEpisodeSidebar(false);
      return true;
    }
    if (showSettings) {
      setShowSettings(false);
      return true;
    }
    if (showControls) {
      setShowControls(false);
      return true;
    }
    exitPlaybackCleanly();
    return true;
  }, [
    cancelScrub,
    editingControls,
    exitPlaybackCleanly,
    mpvDrawerOpen,
    scrubPosition,
    setShowControls,
    showControls,
    showEpisodeSidebar,
    showMoreControls,
    showSettings,
  ]);

  const playerRemoteActive =
    isTV &&
    isScreenFocused &&
    !isCasting &&
    !streamLoading &&
    !streamError &&
    !playbackError &&
    localDecision !== 'pending';
  const interceptDpadWhenHidden =
    playerRemoteActive &&
    !showControls &&
    !mpvDrawerOpen &&
    !showSettings &&
    !showEpisodeSidebar &&
    !autoNextVisible &&
    !editingControls &&
    !showMoreControls &&
    !isPlayerLocked;

  const handleNativeRemoteKey = useCallback(
    (evt: AltStreamRemoteKeyEvent) => {
      const key = evt.key;
      if (key === 'BACK') {
        handleRemoteBack();
        return;
      }
      if (
        isCasting ||
        isPlayerLocked ||
        editingControls ||
        showMoreControls ||
        autoNextVisible ||
        showSettings ||
        showEpisodeSidebar
      ) {
        return;
      }
      if (key === 'MENU') {
        if (mpvDrawerOpen) {
          setHudInitialFocus('settings');
          setMpvDrawerOpen(false);
          setShowControls(true);
        } else {
          setHudInitialFocus('default');
          setMpvDrawerOpen(true);
        }
        return;
      }
      if (mpvDrawerOpen) {
        return;
      }
      const step = Math.max(1, seekIntervalSec || 10);
      if (key === 'MEDIA_PLAY_PAUSE') {
        if (evt.mediaAction === 'play') {
          togglePlayPauseViaRemote(true, false);
        } else if (evt.mediaAction === 'pause') {
          togglePlayPauseViaRemote(true, true);
        } else {
          togglePlayPauseViaRemote(true);
        }
        return;
      }
      if (key === 'MEDIA_REWIND') {
        performRemoteSeek(-step);
        return;
      }
      if (key === 'MEDIA_FAST_FORWARD') {
        performRemoteSeek(step);
        return;
      }

      // When HUD is hidden, handle D-pad shortcuts directly
      if (!showControls) {
        if (key === 'DPAD_CENTER') {
          togglePlayPauseViaRemote(true);
        } else if (key === 'DPAD_LEFT') {
          performRemoteSeek(-step);
        } else if (key === 'DPAD_RIGHT') {
          performRemoteSeek(step);
        } else if (key === 'DPAD_UP' || key === 'DPAD_DOWN') {
          setHudInitialFocus('default');
          setShowControls(true);
        }
      }
    },
    [
      autoNextVisible,
      editingControls,
      handleRemoteBack,
      isCasting,
      isPlayerLocked,
      mpvDrawerOpen,
      performRemoteSeek,
      seekIntervalSec,
      setShowControls,
      showControls,
      showEpisodeSidebar,
      showMoreControls,
      showSettings,
      togglePlayPauseViaRemote,
    ],
  );

  useNativeRemoteKeys(
    handleNativeRemoteKey,
    playerRemoteActive,
    interceptDpadWhenHidden,
  );

  useEffect(() => {
    const subscription = BackHandler.addEventListener(
      'hardwareBackPress',
      handleRemoteBack,
    );

    return () => {
      subscription.remove();
    };
  }, [handleRemoteBack]);

  // Reset track selections when stream changes
  useEffect(() => {
    hasSetInitialAudioRef.current = false;
    hasSetInitialTextRef.current = false;
    setSelectedAudioTrackIndex(0);
    setSelectedTextTrackIndex(1000);
    setSelectedQualityIndex(1000);
    resetVideoTracks();
  }, [
    selectedStream,
    setSelectedAudioTrackIndex,
    setSelectedTextTrackIndex,
    setSelectedQualityIndex,
    resetVideoTracks,
  ]);

  // Initialize search query
  useEffect(() => {
    setSearchQuery(route.params?.primaryTitle || '');
  }, [route.params?.primaryTitle]);

  // Set last selected audio and subtitle tracks
  useEffect(() => {
    const lastAudioTrack = cacheStorage.getString('lastAudioTrack') || 'auto';
    const lastTextTrack = cacheStorage.getString('lastTextTrack') || 'auto';

    if (!hasSetInitialAudioRef.current && audioTracks.length > 0) {
      hasSetInitialAudioRef.current = true;
      const audioTrackIndex = audioTracks.findIndex(
        track => track.language === lastAudioTrack,
      );
      if (audioTrackIndex !== -1) {
        setSelectedAudioTrack({
          type: SelectedTrackType.INDEX,
          value: audioTrackIndex,
        });
        setSelectedAudioTrackIndex(audioTrackIndex);
      }
    }

    if (!hasSetInitialTextRef.current && textTracks.length > 0) {
      hasSetInitialTextRef.current = true;
      let textTrackIndex = textTracks.findIndex(
        track =>
          track.language === lastTextTrack ||
          track.title === lastTextTrack ||
          track.language?.toLowerCase() === lastTextTrack?.toLowerCase(),
      );

      if (textTrackIndex === -1 && textTracks.length > 0) {
        const downloadedIndex = textTracks.findIndex(
          track =>
            track.title?.includes('(Downloaded)') ||
            track.uri?.startsWith('file://') ||
            track.uri?.startsWith('content://'),
        );
        if (downloadedIndex !== -1) {
          textTrackIndex = downloadedIndex;
        }
      }

      if (textTrackIndex !== -1) {
        setSelectedTextTrack({
          type: SelectedTrackType.INDEX,
          value: textTrackIndex,
        });
        setSelectedTextTrackIndex(textTrackIndex);
      }
    }
  }, [
    textTracks,
    audioTracks,
    setSelectedAudioTrackIndex,
    setSelectedTextTrackIndex,
  ]);

  // Cleanup timer on unmount
  useEffect(() => {
    return () => {
      if (unlockButtonTimerRef.current) {
        clearTimeout(unlockButtonTimerRef.current);
      }
    };
  }, [unlockButtonTimerRef]);

  // Animation effects
  useEffect(() => {
    // Loading animations
    if (streamLoading || isResolvingStream || !processedStreamUrl) {
      loadingOpacity.value = withTiming(1, {duration: 250});
      loadingScale.value = withTiming(1, {duration: 250});
    }
  }, [isResolvingStream, streamLoading, processedStreamUrl]);

  useEffect(() => {
    // Lock button animations
    const shouldShow =
      (isPlayerLocked && showUnlockButton) || (!isPlayerLocked && showControls);
    lockButtonTranslateY.value = withTiming(shouldShow ? 0 : -150, {
      duration: 250,
    });
    lockButtonOpacity.value = withTiming(shouldShow ? 1 : 0, {
      duration: 250,
    });
  }, [isPlayerLocked, showUnlockButton, showControls]);

  useEffect(() => {
    // 2x speed text visibility
    textVisibility.value = withTiming(isTextVisible ? 1 : 0, {duration: 250});

    // Speed icon blinking animation
    if (isTextVisible) {
      speedIconOpacity.value = withRepeat(
        withSequence(
          withTiming(1, {duration: 250}),
          withTiming(0, {duration: 150}),
          withTiming(1, {duration: 150}),
        ),
        -1,
      );
    } else {
      speedIconOpacity.value = withTiming(1, {duration: 150});
    }
  }, [isTextVisible]);

  useEffect(() => {
    // Toast visibility
    toastOpacity.value = withTiming(showToast ? 1 : 0, {duration: 250});
  }, [showToast]);

  // The settings sheet hides the HUD but only renders in normal playback.
  // Close it when it cannot render, so the HUD never stays hidden.
  useEffect(() => {
    if (showSettings && (isCasting || streamLoading || isPlayerLocked)) {
      setShowSettings(false);
    }
  }, [isCasting, isPlayerLocked, setShowSettings, showSettings, streamLoading]);

  useEffect(() => {
    // Episode sidebar visibility
    sidebarTranslateX.value = withTiming(showEpisodeSidebar ? 0 : 400, {
      duration: 250,
    });
    sidebarBackdropOpacity.value = withTiming(showEpisodeSidebar ? 1 : 0, {
      duration: 250,
    });
  }, [showEpisodeSidebar]);

  useEffect(() => {
    if (showEpisodeSidebar && route.params?.episodeList?.length) {
      const activeIdx = route.params.episodeList.findIndex(
        ep =>
          (activeEpisode?.id && ep?.id && activeEpisode.id === ep.id) ||
          (activeEpisode?.link && ep?.link && activeEpisode.link === ep.link) ||
          (activeEpisode?.sourceLink &&
            ep?.sourceLink &&
            activeEpisode.sourceLink === ep.sourceLink) ||
          activeEpisode === ep,
      );
      if (activeIdx >= 0) {
        const timer = setTimeout(() => {
          try {
            episodeListRef.current?.scrollToIndex({
              index: activeIdx,
              animated: true,
              viewPosition: 0.3,
            });
          } catch {
            episodeListRef.current?.scrollToOffset({
              offset: Math.max(0, activeIdx * 70 - 40),
              animated: true,
            });
          }
        }, 120);
        return () => clearTimeout(timer);
      }
    }
  }, [showEpisodeSidebar, activeEpisode, route.params?.episodeList]);

  useEffect(() => {
    // Handle fullscreen toggle
    applyPlayerSystemBars();
  }, [applyPlayerSystemBars, isFullScreen, isRemoteActive]);

  const handleShowControls = useCallback(() => {
    if (!isTV) setShowControls(true);
  }, [setShowControls]);
  const handleHideControls = useCallback(() => {
    if (!isTV) setShowControls(false);
  }, [setShowControls]);
  const handleAudioTracks = useCallback(
    (e: any) => {
      if (e?.audioTracks) processAudioTracks(e.audioTracks);
    },
    [processAudioTracks],
  );
  const selectedTextTrackIndexRef = useRef(selectedTextTrackIndex);
  selectedTextTrackIndexRef.current = selectedTextTrackIndex;

  const handleTextTracks = useCallback(
    (e: any) => {
      const tracks = e?.textTracks || [];
      setTextTracks(tracks);
      const selectedSaved = tracks.find((track: any) => track.selected && track.title?.startsWith('vega-saved-subtitle:'));
      if (selectedSaved) {setSelectedTextTrackIndex(selectedSaved.index); return;}
      if (selectedTextTrackIndexRef.current === 1000 && tracks.length > 0) {
        const downloadedTrack = tracks.find(
          (t: any) =>
            t.title?.toLowerCase().includes('downloaded') ||
            t.title?.toLowerCase().includes('local'),
        );
        if (downloadedTrack) {
          setSelectedTextTrack({
            type: SelectedTrackType.INDEX,
            value: String(downloadedTrack.index),
          });
          setSelectedTextTrackIndex(downloadedTrack.index);
        }
      }
    },
    [setTextTracks, setSelectedTextTrackIndex],
  );
  const handleVideoTracks = useCallback(
    (e: any) => {
      if (e?.videoTracks) processVideoTracks(e.videoTracks);
    },
    [processVideoTracks],
  );
  const handleSeekSnap = useCallback(() => {
    if (settingsStorage.isHapticFeedbackEnabled()) {
      ReactNativeHapticFeedback.trigger('effectTick', {
        enableVibrateFallback: true,
        ignoreAndroidSystemSettings: false,
      });
    }
  }, []);

  const handleVideoLoadCallback = useCallback(
    (e: any) => {
      setPlaybackError(null);
      const decoderRestart = decoderRestartRef.current;
      decoderRestartRef.current = false;
      refreshDecoderStatus();
      if (isLocalOrDownloadedStream) {
        setLoadedLocalEpisodeKey(activeEpisodeKey);
      }
      handleVideoLoad(e?.naturalSize);
      // ExoPlayer drops a video track this device cannot decode (for example
      // 10-bit HEVC) and plays the audio over a black screen. It reports a
      // 0x0 size in that case; tell the user instead of showing black video.
      if (
        Platform.OS === 'android' &&
        e?.naturalSize &&
        !e.naturalSize.width &&
        !e.naturalSize.height
      ) {
        ToastAndroid.show(
          "This device can't play this video format. Try another server.",
          ToastAndroid.LONG,
        );
      }
      if (e?.videoTracks && e.videoTracks.length > 0) {
        processVideoTracks(e.videoTracks);
      }
      if (e?.audioTracks && e.audioTracks.length > 0) {
        processAudioTracks(e.audioTracks);
      }
      if (e?.textTracks && e.textTracks.length > 0) {
        setTextTracks(e.textTracks);
      }
      videoLoadedRef.current = true;
      playbackRetryRef.current = markPlaybackLoaded(
        playbackRetryRef.current,
        selectedStreamRef.current,
        Date.now(),
      );
      const torrentHash = activeTorrentRef.current;
      if (torrentHash && Number(e?.duration) > 0) {
        torrentManager
          .setStreamDuration(torrentHash, Number(e.duration))
          .catch(() => {});
      }
      const nextWindow = playbackTimeline(e as LiveTimelineEvent, Number(e?.duration));
      playbackWindowRef.current = nextWindow;
      setPlaybackWindow(nextWindow);
      const wd = nextWindow.isLive ? 0 : getStartPosition();
      markStreamLoaded();
      // A source opened at its start position is already there.
      const loadedAt = Number(e?.currentTime) || 0;
      if (nextWindow.isLive && nextWindow.canSeek && !decoderRestart) {
        playerRef.current?.seek(nextWindow.duration);
      }
      if (!decoderRestart && wd > 5 && Math.abs(loadedAt - wd) > 2) {
        playerRef.current?.seek(wd);
        resumeAppliedRef.current = true;
      }
      if (!decoderRestart) playerRef?.current?.resume();
    },
    [
      refreshDecoderStatus,
      handleVideoLoad,
      activeEpisodeKey,
      isLocalOrDownloadedStream,
      processVideoTracks,
      processAudioTracks,
      setTextTracks,
      getStartPosition,
      markStreamLoaded,
    ],
  );

  const mpvComputedResizeMode = useMemo(() => {
    switch (mpvAspectMode) {
      case 'fill':
        return ResizeMode.COVER;
      case 'stretch':
      case '16:9':
      case '4:3':
        return ResizeMode.STRETCH;
      default:
        return ResizeMode.CONTAIN;
    }
  }, [mpvAspectMode]);

  const mpvComputedVideoStyle = useMemo(() => {
    if (mpvAspectMode !== '16:9' && mpvAspectMode !== '4:3') {
      return undefined;
    }
    const ratio = mpvAspectMode === '16:9' ? 16 / 9 : 4 / 3;
    if (!playerWidth || !playerHeight) return undefined;
    if (playerWidth / playerHeight > ratio) {
      const boxW = Math.round(playerHeight * ratio);
      const left = Math.round((playerWidth - boxW) / 2);
      return {
        position: 'absolute' as const,
        top: 0,
        bottom: 0,
        left,
        width: boxW,
        right: undefined,
      };
    }
    const boxH = Math.round(playerWidth / ratio);
    const top = Math.round((playerHeight - boxH) / 2);
    return {
      position: 'absolute' as const,
      left: 0,
      right: 0,
      top,
      height: boxH,
      bottom: undefined,
    };
  }, [mpvAspectMode, playerWidth, playerHeight]);

  // Memoized video player props
  const videoPlayerProps = useMemo(
    () => ({
      disableGesture: isPlayerLocked || !enableSwipeGesture,
      doubleTapTime: 200,
      disableSeekButtons: isPlayerLocked || hideSeekButtons,
      showControls,
      showOnStart: showControls,
      alwaysShowControls: false,
      source: {
        textTracks: externalSubs,
        uri:
          (isTorrentStream(selectedStream)
            ? processedStreamUrl
            : selectedStream.link) || '',
        startPosition: torrentStartMs ?? reloadStartMs,
        bufferConfig: {
          // Sizes decide how much is buffered (patched native load control);
          // the long time limits only stop low-bitrate video buffering forever.
          minBufferMs: 8000,
          maxBufferMs: 10 * 60 * 1000,
          bufferForPlaybackMs: 1500,
          bufferForPlaybackAfterRebufferMs: 3000,
          backBufferDurationMs: backBufferMB > 0 ? 10 * 60 * 1000 : 0,
          forwardBufferMB,
          backBufferMB,
          maxHeapAllocationPercent: 0.18,
          minBufferMemoryReservePercent: 0.2,
          minBackBufferMemoryReservePercent: 0.25,
          cacheSizeMB: 0,
        },
        shouldCache: !selectedStream?.drm,
        ...(selectedStream?.type === 'm3u8' && {type: 'm3u8'}),
        ...(selectedStream?.type === 'mpd' && {type: 'mpd'}),
        headers: selectedStream?.headers,
        drm: getStreamDrm(selectedStream?.drm),
        metadata: {
          title: route.params?.primaryTitle,
          subtitle: activeEpisode?.title,
          artist: activeEpisode?.title,
          description: activeEpisode?.title,
          imageUri: route.params?.poster?.poster,
        },
      },
      onProgress: handleProgressWithTime,
      skips: allProviderSkips,
      onLoad: handleVideoLoadCallback,
      videoRef: playerRef,
      rate: playbackRate,
      subtitleDelayMs,
      audioDelayMs,
      subtitleStyle,
      title: {
        primary:
          route.params?.primaryTitle && route.params?.primaryTitle?.length > 70
            ? route.params?.primaryTitle.slice(0, 70) + '...'
            : route.params?.primaryTitle || '',
        secondary: activeEpisode?.title,
      },
      navigator: navigation,
      seekColor: primary,
      showDuration: true,
      toggleResizeModeOnFullscreen: false,
      onShowControls: handleShowControls,
      onHideControls: handleHideControls,
      rewindTime: seekIntervalSec,
      isFullscreen: true,
      disableFullscreen: true,
      disableVolume: true,
      showHours: true,
      progressUpdateInterval: 1000,
      bufferingStrategy: BufferingStrategyType.DEPENDING_ON_MEMORY,
      showNotificationControls: showMediaControls,
      // debug: {enable: true, thread: false},
      onError: handleVideoError,
      resizeMode: mpvComputedResizeMode,
      selectedAudioTrack,
      onAudioTracks: handleAudioTracks,
      selectedTextTrack: effectiveSelectedTextTrack,
      onTextTracks: handleTextTracks,
      onVideoTracks: handleVideoTracks,
      selectedVideoTrack,
      style: {flex: 1, zIndex: 100},
      controlAnimationTiming: 350,
      useAnimations: useSharedControlAnimations,
      controlTimeoutDelay: hudTimeoutSec * 1000,
      hideAllControlls:
        isPlayerLocked ||
        mpvDrawerOpen ||
        showSettings ||
        showEpisodeSidebar,
      onSeekSnap: handleSeekSnap,
      onEnd: handleVideoEnd,
      onSeek: handleVideoSeek,
      ...(isTV
        ? {
            paused: isPaused,
          }
        : {}),
    }),
    [
      isPlayerLocked,
      mpvDrawerOpen,
      showSettings,
      showEpisodeSidebar,
      externalSubs,
      selectedStream.link,
      selectedStream.type,
      selectedStream.headers,
      selectedStream.drm,
      activeEpisode?.title,
      handleProgressWithTime,
      allProviderSkips,
      handleVideoLoadCallback,
      playbackRate,
      subtitleDelayMs,
      subtitleStyle,
      audioDelayMs,
      primary,
      navigation,
      handleShowControls,
      handleHideControls,
      isPaused,
      showMediaControls,
      handleVideoError,
      resizeMode,
      mpvComputedResizeMode,
      seekIntervalSec,
      hudTimeoutSec,
      selectedAudioTrack,
      handleAudioTracks,
      effectiveSelectedTextTrack,
      handleTextTracks,
      handleVideoTracks,
      selectedVideoTrack,
      handleSeekSnap,
      handleVideoEnd,
      handleVideoSeek,
      processedStreamUrl,
      torrentStartMs,
      reloadStartMs,
      enableSwipeGesture,
      hideSeekButtons,
      showControls,
      useSharedControlAnimations,
      forwardBufferMB,
      backBufferMB,
    ],
  );

  const handleSettingsMenuFocus = useCallback(
    () => setSettingsCloseFocused(false),
    [],
  );
  const handleSelectMenuStream = useCallback(
    (stream: Stream) => {
      setSelectedStream(stream);
      appliedPersistedLocalVideoRef.current = true;
      if (activeEpisodeKey) clearLocalVideoAssociation(activeEpisodeKey);
      setShowSettings(false);
      playerRef.current?.resume();
    },
    [setSelectedStream, activeEpisodeKey, clearLocalVideoAssociation],
  );
  useEffect(()=>vegaCastService.setServerSelector((server,position)=>{
    if(useRemoteStore.getState().connectedDevice?.type!=='vega-cast')throw new Error('Vega Cast is not connected');
    const stream=streamData?.find((item:any)=>item.link===server.id||item.link===server.link);
    if(!stream)throw new Error('This server is no longer available');
    videoPositionRef.current={...videoPositionRef.current,position};hasProgressRef.current=true;
    remoteCastPositionRef.current=position;
    setSelectedStream(stream);appliedPersistedLocalVideoRef.current=true;
    if(activeEpisodeKey)clearLocalVideoAssociation(activeEpisodeKey);
  }),[streamData,setSelectedStream,activeEpisodeKey,clearLocalVideoAssociation,videoPositionRef,hasProgressRef]);
  const handleSelectMenuQuality = useCallback(
    (index: number) => {
      if (index === 1000) {
        setSelectedVideoTrack({type: SelectedVideoTrackType.AUTO, value: ''});
      } else {
        const track = videoTracks[index];
        if (!track) return;
        if (typeof track.index === 'number' && track.index >= 0) {
          setSelectedVideoTrack({
            type: SelectedVideoTrackType.INDEX,
            value: String(track.index),
          });
        } else if (track.height) {
          setSelectedVideoTrack({
            type: SelectedVideoTrackType.RESOLUTION,
            value: String(track.height),
          });
        }
      }
      setSelectedQualityIndex(index);
    },
    [videoTracks, setSelectedVideoTrack, setSelectedQualityIndex],
  );

  const handleControlHaptic = useCallback(() => {
    if (!isTV && settingsStorage.isHapticFeedbackEnabled()) {
      ReactNativeHapticFeedback.trigger('effectTick', {
        enableVibrateFallback: true,
        ignoreAndroidSystemSettings: false,
      });
    }
  }, []);
  const openControlEditor = useCallback(() => {
    handleControlHaptic();
    setShowSettings(false);
    setEditorControls(toolbarControlsRef.current);
    setShowMoreControls(false);
    setEditingControls(true);
  }, [handleControlHaptic]);
  const closeControlEditor = useCallback(() => {
    setEditingControls(false);
    setShowControls(true);
  }, []);
  const saveControlLayout = useCallback(
    (layout: PlayerControlLayout, hidden: PlayerControlId[], appearance: PlayerControlStyle, ambient?: {enabled: boolean; intensity: number; spread: number; responseMs: number}, subtitle?: SubtitleQuickStyle) => {
      if (subtitle) {
        const next = settingsStorage.setSubtitlePreferences({
          fontSize: subtitle.fontSize,
          textOpacity: subtitle.textOpacity,
          backgroundOpacity: subtitle.opacity,
          bottomMarginPct: Math.max(0, Math.min(35, Math.round(subtitle.paddingBottom / 3))),
        });
        setSubtitlePrefs(next);
      }
      if (ambient) {
        settingsStorage.setAmbientVideoEnabled(ambient.enabled);
        settingsStorage.setAmbientIntensity(ambient.intensity);
        settingsStorage.setAmbientSpread(ambient.spread);
        settingsStorage.setAmbientResponseMs(ambient.responseMs);
      }
      settingsStorage.setPlayerControlLayout(layout);
      settingsStorage.setHiddenPlayerControls(hidden);
      setHiddenControls(hidden);
      setControlLayout(layout);
      settingsStorage.setPlayerControlStyle(appearance);
      setControlStyle(appearance);
    },
    [],
  );
  const openToolbarTab = (
    tab: 'audio' | 'subtitle' | 'speed' | 'server' | 'sleep',
  ) => {
    setActiveTab(tab);
    setShowSettings(true);
  };
  const changeVideoDecoder = async () => {
    if (decoderSwitchBusyRef.current) return;
    const tag = findNodeHandle(nativeVideoViewRef.current);
    if (!tag || !NativeModules.VideoDecoder) return;
    decoderSwitchBusyRef.current = true;
    decoderRestartRef.current = true;
    handleControlHaptic();
    setShowControls(true);
    try {
      const next = decoderMode === 'hardware' ? 'software' : 'hardware';
      manualDecoderModeRef.current = next;
      setToast(`Switching to ${next === 'software' ? 'software' : 'hardware'} decoder`, 1500);
      const status = await NativeModules.VideoDecoder.setMode(tag, next);
      if (status?.restarting) {
        setPlaybackError(null);
      } else {
        decoderRestartRef.current = false;
        if (status?.mode !== next) setToast('Selected decoder unavailable. Keeping the current decoder.', 2500);
        manualDecoderModeRef.current = null;
      }
      setDecoderMode(status?.mode === 'software' ? 'software' : 'hardware');
    } catch (error) {
      manualDecoderModeRef.current = null;
      decoderRestartRef.current = false;
      setToast(error instanceof Error ? error.message : 'Could not change the video decoder', 2500);
    } finally { decoderSwitchBusyRef.current = false; }
  };
  const toolbarControls: PlayerControl[] = [
    {
      id: 'decoder', title: 'Video decoder', icon: 'memory',
      iconText: decoderMode === 'hardware' ? 'HW' : 'SW',
      label: 'Decoder',
      shortLabel: 'Decoder',
      visible: Platform.OS === 'android', onPress: changeVideoDecoder,
    },
    {
      id: 'sleep',
      title: 'Sleep timer',
      label:
        sleepTimer.option === 'off'
          ? 'Sleep'
          : sleepTimer.option === 'episode'
            ? 'Ep end'
            : `${sleepMinutesLeft ?? sleepTimer.option}m`,
      icon: 'power-sleep',
      visible: showSleepTimer,
      onPress: () => openToolbarTab('sleep'),
    },
    {
      id: 'lock',
      title: 'Lock player',
      label: 'Lock',
      icon: 'lock-open-outline',
      visible: !isTV,
      onPress: togglePlayerLock,
    },
    {
      id: 'cast',
      title: 'Cast video',
      label: 'Cast',
      icon: 'cast',
      visible: !isTV && canCastStream,
      onPress: () => {
        flushProgress();
        setCastRequested(true);
      },
    },
    {
      id: 'audio',
      title: 'Audio',
      label: languageLabel(audioTracks[selectedAudioTrackIndex]?.language, 'Auto'),
      shortLabel: shortLanguageLabel(audioTracks[selectedAudioTrackIndex]?.language, 'Auto'),
      icon: 'waveform',
      visible: true,
      onPress: () => openToolbarTab('audio'),
    },
    {
      id: 'subtitle',
      title: 'Subtitles',
      label:
        selectedTextTrackIndex === 1000
          ? 'None'
          : languageLabel(textTracks[selectedTextTrackIndex]?.language, 'None'),
      shortLabel: selectedTextTrackIndex === 1000 ? 'None' : shortLanguageLabel(textTracks[selectedTextTrackIndex]?.language, 'None'),
      icon: 'subtitles-outline',
      visible: true,
      onPress: () => openToolbarTab('subtitle'),
    },
    {
      id: 'speed',
      title: 'Playback speed',
      label: `${playbackRate === 1 ? '1.0' : playbackRate}x`,
      icon: 'speedometer',
      visible: true,
      onPress: () => openToolbarTab('speed'),
    },
    {
      id: 'pip',
      title: 'Picture in picture',
      label: 'PIP',
      icon: 'picture-in-picture-bottom-right-outline',
      visible: !isTV,
      onPress: () => playerRef.current?.enterPictureInPicture(),
    },
    {
      id: 'server',
      title: 'Server and quality',
      label: selectedPlayerQuality.label,
      icon: selectedPlayerQuality.icon,
      materialIcon: true,
      visible: true,
      onPress: () => openToolbarTab('server'),
    },
    {
      id: 'resize',
      title: 'Video fit',
      label:
        resizeMode === ResizeMode.NONE
          ? 'Fit'
          : resizeMode === ResizeMode.COVER
            ? 'Cover'
            : resizeMode === ResizeMode.STRETCH
              ? 'Stretch'
              : 'Contain',
      icon: 'fit-to-screen-outline',
      visible: true,
      onPress: handleResizeMode,
    },
    {
      id: 'rotate',
      title: playerIsPortrait ? 'Rotate to landscape' : 'Rotate to portrait',
      label: 'Rotate',
      icon: 'screen-rotation',
      visible: !isTV,
      onPress: () => {
        const next = playerIsPortrait ? 'landscape' : 'portrait_up';
        settingsStorage.setPlayerManualOrientation(next);
        setManualOrientation(next);
        setShowControls(true);
      },
    },
    {
      id: 'episodes',
      title: 'Episodes',
      label: 'Episodes',
      icon: 'playlist-play',
      visible: hasMultipleEpisodes,
      onPress: () => setShowEpisodeSidebar(true),
    },
    {
      id: 'next',
      title: 'Next episode',
      label: 'Next',
      icon: 'skip-next-outline',
      visible:
        hasNextEpisode &&
        hasProgressRef.current &&
        videoPositionRef.current.duration > 0 &&
        videoPositionRef.current.position / videoPositionRef.current.duration > 0.8,
      onPress: handleNextEpisode,
    },
    {
      id: 'settings', title: 'Settings', label: 'Settings', icon: 'cog-outline',
      visible: true, onPress: () => setShowMoreControls(true),
    },
  ];
  for (const control of toolbarControls) {
    control.visible = control.visible && (control.id === 'settings' || !hiddenControls.includes(control.id));
  }
  const moreControls = fittedControlLayout.more.map(id => toolbarControls.find(control => control.id === id)).filter((control): control is PlayerControl => Boolean(control?.visible));
  const settingsControl = toolbarControls.find(control => control.id === 'settings')!;
  settingsControl.visible = moreControls.length > 0;
  toolbarControlsRef.current = toolbarControls;
  const topControlCount = fittedControlLayout.top.filter(id =>
    toolbarControls.some(control => control.id === id && control.visible),
  ).length;
  const toolbarHeaderInset = topControlCount * (24 * controlStyle.scale + 8) +
    Math.max(0, topControlCount - 1) * 20 * controlStyle.scale + 24 +
    20 + hdrWidth + (playbackWindow.isLive ? liveBadgeWidth || 64 * controlStyle.scale : 0);

  const subtitleControlsVisible =
    showControls &&
    !isCasting &&
    !isPlayerLocked &&
    !mpvDrawerOpen &&
    !showSettings &&
    !showEpisodeSidebar &&
    !editingControls;
  const playbackSubtitleStyle = useMemo(
    () =>
      buildNativeSubtitleStyle(
        subtitlePrefs,
        playerHeight,
        subtitleControlsVisible
          ? !isTV
            ? 118
            : Math.ceil(10 + bottomControlHeight + 40 * controlStyle.scale)
          : 0,
      ),
    [
      subtitlePrefs,
      playerHeight,
      subtitleControlsVisible,
      bottomControlHeight,
      controlStyle.scale,
    ],
  );

  const handleMpvAspectChange = useCallback((mode: MpvAspectMode) => {
    setMpvAspectMode(mode);
    settingsStorage.setMpvAspectMode(mode);
  }, []);

  const handleCycleMpvAspect = useCallback(() => {
    const currentIndex = MPV_ASPECT_MODES.findIndex(
      m => m.mode === mpvAspectMode,
    );
    const nextOption =
      MPV_ASPECT_MODES[(currentIndex + 1) % MPV_ASPECT_MODES.length];
    handleMpvAspectChange(nextOption.mode);
    setToast(`Aspect: ${nextOption.label}`, 1200);
  }, [mpvAspectMode, handleMpvAspectChange, setToast]);

  const handlePinchZoomSnap = useCallback(
    (snapMode: 'fit' | 'fill') => {
      handleMpvAspectChange(snapMode);
    },
    [handleMpvAspectChange],
  );

  const handlePickExternalSubtitle = useCallback(() => {
    DocumentPicker.getDocumentAsync({
      type: [
        'text/vtt',
        'application/x-subrip',
        'text/srt',
        'application/ttml+xml',
      ],
      multiple: false,
      copyToCacheDirectory: true,
    })
      .then(res => {
        if (res.canceled || !res.assets?.[0]) return;
        const asset = res.assets[0];
        let trackType = asset.mimeType as any;
        const fileName = (asset.name || '').toLowerCase();
        if (
          !trackType ||
          trackType === 'application/octet-stream' ||
          trackType === 'text/plain'
        ) {
          if (fileName.endsWith('.vtt')) {
            trackType = 'text/vtt';
          } else if (
            fileName.endsWith('.ttml') ||
            fileName.endsWith('.xml') ||
            fileName.endsWith('.dfxp')
          ) {
            trackType = 'application/ttml+xml';
          } else {
            trackType = 'application/x-subrip';
          }
        }
        return saveSubtitle(
          {
            type: trackType,
            title: asset.name || 'External Subtitle',
            language: 'und',
            uri: asset.uri,
          },
          'file',
        );
      })
      .catch(err => {
        setToast(
          err instanceof Error ? err.message : 'Could not save subtitle',
          4000,
        );
      });
  }, [saveSubtitle, setToast]);

  const handleToggleOrientation = useCallback(() => {
    const next = playerIsPortrait ? 'landscape' : 'portrait_up';
    settingsStorage.setPlayerManualOrientation(next);
    setManualOrientation(next);
    setShowControls(true);
  }, [playerIsPortrait, setShowControls]);

  const handleMpvBack = useCallback(() => {
    exitPlaybackCleanly();
  }, [exitPlaybackCleanly]);

  const openMpvDrawerTab = useCallback(
    (tab: MpvDrawerTab = 'video') => {
      setHudInitialFocus('default');
      setMpvDrawerTab(tab);
      setMpvDrawerOpen(true);
    },
    [],
  );

  const activeStreamUrl = processedStreamUrl || selectedStream?.link || '';

  const handleOpenExternalPlayer = useCallback(() => {
    if (!activeStreamUrl) {
      setToast('No stream URL available yet', 2000);
      return;
    }
    flushProgress();
    if (isTV) {
      setIsPaused(true);
    } else {
      playerRef.current?.pause?.();
    }
    const title = activeEpisode?.title || route.params?.primaryTitle;
    openStreamInExternalPlayer({
      url: activeStreamUrl,
      headers: selectedStream?.headers,
      title,
    }).catch(err => {
      setToast(
        err instanceof Error
          ? err.message
          : 'Could not open external player',
        3000,
      );
    });
  }, [
    activeEpisode?.title,
    activeStreamUrl,
    flushProgress,
    route.params?.primaryTitle,
    selectedStream?.headers,
    setToast,
  ]);

  const handleCopyStreamUrl = useCallback(() => {
    if (!activeStreamUrl) {
      setToast('No stream URL available yet', 2000);
      return;
    }
    copyStreamUrlToClipboard(activeStreamUrl, false);
    setToast('Stream URL copied', 2200);
  }, [activeStreamUrl, setToast]);

  const renderMpvMobileHud = useCallback(
    (hud: MobileHudRenderProps) => {
      subtitleSyncRef.current.paused =
        hud.paused || hud.buffering || hud.loading;
      subtitleSyncRef.current.rate = playbackRate;
      hudResetTimeoutRef.current = hud.resetControlTimeout;
      hudTogglePlayPauseRef.current = hud.togglePlayPause;
      hudPausedRef.current = hud.paused;
      const resolvedTitle =
        route.params?.primaryTitle && route.params.primaryTitle.length > 52
          ? route.params.primaryTitle.slice(0, 52) + '...'
          : route.params?.primaryTitle || 'Playing Video';

      return (
        <MpvPlayerHud
          visible={
            hud.showControls &&
            !mpvDrawerOpen &&
            !showSettings &&
            !showEpisodeSidebar
          }
          initialFocusTarget={hudInitialFocus}
          isLocked={isPlayerLocked}
          showUnlockButton={showUnlockButton}
          onLockedTap={handleLockedScreenTap}
          onToggleLock={togglePlayerLock}
          titlePrimary={resolvedTitle}
          titleSecondary={activeEpisode?.title}
          sourceLabel={selectedStream?.server || undefined}
          resolutionLabel={
            selectedPlayerQuality.height
              ? selectedPlayerQuality.label
              : loadedVideoSize?.height
                ? `${loadedVideoSize.height}p`
                : undefined
          }
          decoderLabel={decoderMode === 'hardware' ? 'HW' : 'SW'}
          paused={isTV ? isPaused : hud.paused}
          loading={hud.loading}
          buffering={hud.buffering}
          currentTime={hud.currentTime}
          duration={hud.duration}
          cachedDuration={hud.cachedDuration}
          isLive={hud.timeline.isLive}
          canSeek={hud.timeline.canSeek}
          showTimeRemaining={hud.showTimeRemaining}
          playbackRate={playbackRate}
          aspectMode={mpvAspectMode}
          seekIntervalSec={seekIntervalSec}
          skipIntroSeconds={skipIntroSeconds}
          hudTheme={hudTheme}
          showClockBattery={showClockBattery}
          showStats={showStats}
          skips={allSmartSkips}
          seekThumbnailUri={hud.seekThumbnailUri}
          hasPreviousEpisode={hasPreviousEpisode}
          hasNextEpisode={hasNextEpisode}
          hasEpisodesList={hasMultipleEpisodes}
          hasMultipleSources={Boolean(
            activeStreamUrl ||
              (streamData && streamData.length > 0) ||
              (videoTracks && videoTracks.length > 0),
          )}
          canCast={canCastStream}
          canPip={Platform.OS === 'android'}
          isFullscreenLandscape={!playerIsPortrait}
          onBack={handleMpvBack}
          onTogglePlayPause={
            isTV
              ? () => {
                  setIsPaused(prev => !prev);
                  hud.resetControlTimeout();
                }
              : hud.togglePlayPause
          }
          onRewind={() => hud.rewind(seekIntervalSec)}
          onForward={() => hud.forward(seekIntervalSec)}
          onPreviousEpisode={handlePreviousEpisode}
          onNextEpisode={handleNextEpisode}
          onSeekCommit={hud.seekVideo}
          onToggleTimer={hud.toggleTimer}
          onToggleOrientation={handleToggleOrientation}
          onEnterPip={() => playerRef.current?.enterPictureInPicture()}
          onOpenCast={() => {
            flushProgress();
            setCastRequested(true);
          }}
          onCycleAspect={handleCycleMpvAspect}
          onOpenSources={() => {
            setActiveTab('server');
            setShowSettings(true);
          }}
          onOpenEpisodes={() => setShowEpisodeSidebar(true)}
          onOpenExternalPlayer={handleOpenExternalPlayer}
          onOpenDrawer={openMpvDrawerTab}
          onSkipIntro={targetSec => hud.seekVideo(targetSec)}
          clearControlTimeout={hud.clearControlTimeout}
          resetControlTimeout={hud.resetControlTimeout}
        />
      );
    },
    [
      isPaused,
      hudInitialFocus,
      route.params?.primaryTitle,
      mpvDrawerOpen,
      showSettings,
      showEpisodeSidebar,
      isPlayerLocked,
      showUnlockButton,
      handleLockedScreenTap,
      togglePlayerLock,
      activeEpisode?.title,
      selectedStream?.server,
      selectedPlayerQuality.height,
      selectedPlayerQuality.label,
      loadedVideoSize?.height,
      decoderMode,
      playbackRate,
      mpvAspectMode,
      seekIntervalSec,
      skipIntroSeconds,
      hudTheme,
      showClockBattery,
      showStats,
      allSmartSkips,
      hasPreviousEpisode,
      hasNextEpisode,
      hasMultipleEpisodes,
      activeStreamUrl,
      streamData,
      videoTracks,
      canCastStream,
      playerIsPortrait,
      handleMpvBack,
      handlePreviousEpisode,
      handleNextEpisode,
      handleToggleOrientation,
      flushProgress,
      handleCycleMpvAspect,
      setActiveTab,
      setShowSettings,
      setShowEpisodeSidebar,
      handleOpenExternalPlayer,
      openMpvDrawerTab,
    ],
  );


  // Ask for a local file before touching the network.
  if (localDecision === 'pending') {
    return (
      <SafeAreaView
        edges={{right: 'off', top: 'off', left: 'off', bottom: 'off'}}
        className="bg-black flex-1 justify-center items-center">
        <SystemBars hidden={true} />
        {/* Same back arrow as the main player's top-left control */}
        <SafeAreaView
          style={{position: 'absolute', top: 0, left: 0, padding: 8}}>
          <Back
            showControls={true}
            onBack={() => {
              exitFullScreen();
              navigation.goBack();
            }}
          />
        </SafeAreaView>
        <View className="w-full max-w-md px-6 items-center">
          <MaterialIcons name="folder-open" size={44} color={primary} />
          <Text className="text-white text-xl font-bold mt-3 text-center">
            Play a file from this device?
          </Text>
          <Text
            className="text-white/70 text-sm mt-1 mb-6 text-center"
            numberOfLines={2}>
            {activeEpisode?.title || route.params?.primaryTitle}
          </Text>
          <Pressable
            onPress={handleSelectLocalVideo}
            android_ripple={{color: 'rgba(255,255,255,0.2)'}}
            style={{
              backgroundColor: primary,
              borderRadius: 24,
              paddingHorizontal: 24,
              paddingVertical: 12,
              width: '100%',
              alignItems: 'center',
            }}>
            <Text className="text-black font-bold text-base">
              Choose local file
            </Text>
          </Pressable>
          <Pressable
            onPress={markStreamsOnline}
            android_ripple={{color: 'rgba(255,255,255,0.2)'}}
            style={{
              borderColor: 'rgba(255,255,255,0.4)',
              borderWidth: 1,
              borderRadius: 24,
              paddingHorizontal: 24,
              paddingVertical: 12,
              width: '100%',
              alignItems: 'center',
              marginTop: 12,
            }}>
            <Text className="text-white font-semibold text-base">
              No, stream online
            </Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  // Show loading state
  if (
    streamLoading &&
    !isRemoteActive &&
    !isCasting &&
    !isLocalOrDownloadedStream
  ) {
    return (
      <SafeAreaView
        edges={{right: 'off', top: 'off', left: 'off', bottom: 'off'}}
        className="bg-black flex-1 justify-center items-center">
        <SystemBars hidden={true} />
        {/* create ripple effect */}
        <TouchableNativeFeedback
          background={TouchableNativeFeedback.Ripple(
            'rgba(255,255,255,0.15)',
            false, // ripple shows at tap location
          )}>
          <View className="w-full h-full justify-center items-center">
            <Animated.View
              style={[loadingContainerStyle]}
              className="justify-center items-center">
              <View
                style={{
                  marginBottom: 4,
                  shadowColor: hourglassSandColor,
                  shadowOffset: {width: 0, height: 0},
                  shadowOpacity: 0.35,
                  shadowRadius: 18,
                }}>
                <LiquidRingSpinner
                  size={86}
                  accessibilityLabel="Loading stream"
                />
              </View>
              <View
                style={{
                  marginTop: 14,
                  paddingHorizontal: 18,
                  paddingVertical: 8,
                  borderRadius: 999,
                  overflow: 'hidden',
                  backgroundColor: 'rgba(15, 23, 42, 0.44)',
                  borderWidth: 1,
                  borderColor: 'rgba(255, 255, 255, 0.32)',
                }}>
                <LinearGradient
                  pointerEvents="none"
                  colors={['rgba(255, 255, 255, 0.22)', 'rgba(255, 255, 255, 0.03)']}
                  start={{x: 0, y: 0}}
                  end={{x: 1, y: 1}}
                  style={StyleSheet.absoluteFill}
                />
                <Text
                  style={{
                    color: '#F8FAFC',
                    fontSize: 14,
                    fontWeight: '700',
                  }}>
                  Loading stream...
                </Text>
              </View>
            </Animated.View>
          </View>
        </TouchableNativeFeedback>
      </SafeAreaView>
    );
  }

  // Show error state
  if (
    streamError &&
    !isRemoteActive &&
    !isCasting &&
    !isLocalOrDownloadedStream
  ) {
    return (
      <SafeAreaView className="bg-black flex-1 justify-center items-center">
        <SystemBars hidden={true} />
        <Text className="text-red-500 text-lg text-center mb-4">
          Failed to load stream. Please try again.
        </Text>
        <TVFocusable
          hasTVPreferredFocus={true}
          focusBorderColor="#ffffff"
          focusScale={1.08}
          borderRadius={12}
          style={{
            backgroundColor: '#DC2626',
            paddingHorizontal: 24,
            paddingVertical: 12,
            borderRadius: 12,
          }}
          onPress={() => {
            exitFullScreen();
            navigation.goBack();
          }}>
          <Text style={{color: '#ffffff', fontWeight: 'bold', fontSize: 16}}>
            Go Back
          </Text>
        </TVFocusable>
      </SafeAreaView>
    );
  }

  const portraitPlayback = playerIsPortrait && !isRemoteActive;
  const currentStreamIndex = Array.isArray(streamData)
    ? streamData.findIndex(
        (s: any) =>
          s === selectedStream || (s?.link && s.link === selectedStream?.link),
      )
    : -1;
  const hasNextServer =
    !playbackError?.exhaustedServers &&
    !route.params.localContent &&
    Array.isArray(streamData) &&
    streamData.length > 0 &&
    (selectedStream?.type === 'local'
      ? true
      : currentStreamIndex >= 0
        ? currentStreamIndex < streamData.length - 1
        : streamData.length > 1);
  const actionBottom = portraitPlayback
    ? Math.max(95, Math.ceil(10 + bottomControlHeight + 40 * controlStyle.scale))
    : 95;
  const compactSettingsTab = activeTab === 'speed' || activeTab === 'sleep';
  return (
    <PlayerViewport portrait={portraitPlayback}>
      <SystemBars hidden={{statusBar: !isRemoteActive, navigationBar: !isRemoteActive && isFullScreen}} />

      {/* Local or Remote player */}
      {isRemoteActive ? (
        <RemotePlayerScreen
          savedSubtitles={savedSubtitles}
          onAddSavedSubtitle={saveSubtitle}
          onRemoveSavedSubtitle={removeSavedSubtitle}
          title={route.params?.primaryTitle}
          subtitle={activeEpisode?.title || route.params?.secondaryTitle}
          poster={route.params?.poster?.poster}
          backdrop={route.params?.poster?.background}
          onBack={() => {
            // Opened from the cast button with nothing connected: back returns to
            // the local player instead of leaving.
            if (
              castRequested &&
              !connectedRemoteDevice &&
              !remoteMediaClient &&
              !(route.params as any)?.alwaysCast &&
              !settingsStorage.isAlwaysCastMode()
            ) {
              setCastRequested(false);
              return;
            }
            navigation.goBack();
          }}
          preparingText={
            streamLoading
              ? 'Finding servers…'
              : isResolvingStream
                ? 'Preparing stream…'
                : null
          }
          detailText={torrentCastDetail}
          episodes={route.params?.episodeList}
          activeEpisodeIndex={
            currentEpisodeIndex >= 0 ? currentEpisodeIndex : undefined
          }
          onSelectEpisode={index => {
            const ep = route.params?.episodeList?.[index];
            if (ep && ep !== activeEpisode) {
              setActiveEpisode(ep);
              hasSetInitialAudioRef.current = false;
              hasSetInitialTextRef.current = false;
              setShowControls(true);
            }
          }}
          onSelectServer={server => {
            const matchedStream = streamData?.find(
              (s: any) => s.link === server.id || s.link === server.link,
            );
            if (matchedStream) {
              setSelectedStream(matchedStream);
              appliedPersistedLocalVideoRef.current = true;
              if (activeEpisodeKey) {
                clearLocalVideoAssociation(activeEpisodeKey);
              }
            }
          }}
          onSelectAudio={track => {
            remotePlaybackManager
              .switchAudioTrack(track)
              .then(() => {
                setSelectedAudioTrackIndex(track.index);
                setSelectedAudioTrack({
                  type: SelectedTrackType.INDEX,
                  value: String(track.index),
                });
              })
              .catch((error: Error) => {
                if (isRemotePlaybackCanceled(error)) return;
                setToast(error.message || 'Unable to switch audio track', 4000);
              });
          }}
          onSelectSubtitle={sub => {
            remotePlaybackManager
              .setActiveSubtitleTrack(sub?.id)
              .then(() => {
                if (!sub) {
                  setSelectedTextTrackIndex(1000);
                  setSelectedTextTrack({
                    type: SelectedTrackType.INDEX,
                    value: '1000',
                  });
                }
              })
              .catch((error: Error) => {
                if (isRemotePlaybackCanceled(error)) return;
                setToast(
                  error.message || 'Unable to switch subtitle track',
                  4000,
                );
              });
          }}
          onSelectQuality={q => {
            const sourceUrl = /^(https?:|content:|file:|\/)/i.test(q.id)
              ? q.id
              : undefined;
            remotePlaybackManager
              .switchQuality(q, sourceUrl)
              .catch((error: Error) => {
                if (isRemotePlaybackCanceled(error)) return;
                setToast(
                  error.message || 'Unable to change remote quality',
                  4000,
                );
              });
          }}
          skipIntervals={allProviderSkips}
          onSkipPress={handleRemoteSkip}
        />
      ) : processedStreamUrl ? (
        <VideoPlayer
          {...videoPlayerProps}
          videoStyle={mpvComputedVideoStyle}
          controlAppearance={controlStyle}
          subtitleStyle={playbackSubtitleStyle}
          nativeVideoViewRef={nativeVideoViewRef}
          headerStatus={torrentHeaderStatus}
          headerRightInset={portraitPlayback ? 0 : toolbarHeaderInset}
          onHeaderLayout={portraitPlayback ? measurePortraitHeader : undefined}
          playbackSuspended={editingControls}
          controlScale={controlStyle.scale}
          seekbarScale={controlStyle.seekbarScale}
          ambientVideoSize={loadedVideoSize}
          ambientDisabled={isCasting}
          holdSpeedRate={holdSpeedRate}
          enableBrightnessGesture={brightnessGestureEnabled}
          enableVolumeGesture={volumeGestureEnabled}
          enableSeekGesture={seekGestureEnabled}
          enableHoldSpeedGesture={holdSpeedGestureEnabled}
          enablePinchToZoom={pinchToZoomEnabled}
          onPinchZoomSnap={handlePinchZoomSnap}
          aspectMode={mpvAspectMode}
          hudTheme={hudTheme}
          renderMobileHud={renderMpvMobileHud}
        />
      ) : (
        <View className="flex-1 justify-center items-center">
          <Animated.View
            style={[
              loadingContainerStyle,
              {
                shadowColor: hourglassSandColor,
                shadowOffset: {width: 0, height: 0},
                shadowOpacity: 0.35,
                shadowRadius: 18,
              },
            ]}>
            <LiquidRingSpinner
              size={86}
              accessibilityLabel="Preparing stream"
            />
          </Animated.View>
          <WaterDropButton
            containerStyle={{marginTop: 20}}
            backgroundColor="rgba(15, 23, 42, 0.44)"
            rimColor="rgba(255, 255, 255, 0.32)"
            accessibilityLabel={selectedStream?.server || 'Change server'}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 8,
              paddingHorizontal: 18,
              paddingVertical: 10,
              borderRadius: 999,
            }}
            onPress={() => {
              setActiveTab('server');
              setShowSettings(true);
            }}>
            <MaterialIcons
              name={selectedPlayerQuality.icon}
              size={20}
              color="#38BDF8"
            />
            <Text
              style={{
                color: '#F8FAFC',
                fontSize: 13,
                fontWeight: '700',
                textTransform: 'capitalize',
              }}>
              {selectedStream?.server || 'Change server'}
            </Text>
          </WaterDropButton>
        </View>
      )}

      {isTV &&
        !isCasting &&
        !streamLoading &&
        !isPlayerLocked &&
        !mpvDrawerOpen &&
        !showSettings &&
        !showEpisodeSidebar &&
        !autoNextVisible &&
        !showControls && (
          <Pressable
            ref={videoSurfaceTVRef}
            accessible={false}
            focusable={false}
            isTVSelectable={false}
            importantForAccessibility="no"
            onPress={handleVideoSurfaceSelect}
            style={{
              position: 'absolute',
              top: 0,
              bottom: 0,
              left: 0,
              right: 0,
              zIndex: 40,
            }}
          />
        )}

      {/* Centered floating frosted glass timestamp delta / Play-Pause badge */}
      {remoteDeltaBadge && !isCasting && !streamLoading && (
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            top: 0,
            bottom: 0,
            left: 0,
            right: 0,
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 95,
          }}>
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 10,
              paddingHorizontal: 20,
              paddingVertical: 12,
              borderRadius: 999,
              overflow: 'hidden',
              backgroundColor: 'rgba(15, 23, 42, 0.46)',
              borderWidth: 1,
              borderColor: 'rgba(255, 255, 255, 0.34)',
              ...ALTSTREAM_SHADOWS.sky,
            }}>
            <LinearGradient
              pointerEvents="none"
              colors={['rgba(255, 255, 255, 0.24)', 'rgba(255, 255, 255, 0.03)']}
              start={{x: 0, y: 0}}
              end={{x: 1, y: 1}}
              style={StyleSheet.absoluteFill}
            />
            <MaterialIcons
              name={remoteDeltaBadge.icon}
              size={24}
              color={remoteDeltaBadge.accent}
            />
            <View>
              <Text
                style={{
                  color: '#FFFFFF',
                  fontSize: 18,
                  fontWeight: '800',
                  letterSpacing: 0.4,
                }}>
                {remoteDeltaBadge.label}
              </Text>
              {remoteDeltaBadge.sublabel ? (
                <Text
                  style={{
                    color: 'rgba(255, 255, 255, 0.78)',
                    fontSize: 12,
                    fontWeight: '600',
                    marginTop: 1,
                  }}>
                  {remoteDeltaBadge.sublabel}
                </Text>
              ) : null}
            </View>
          </View>
        </View>
      )}

      {showMoreControls && !editingControls && (
        <PlayerMoreMenu
          controls={moreControls}
          extraActions={
            activeStreamUrl
              ? [
                  {
                    id: 'external-player',
                    title: 'Open in External Player (VLC / mpvKt / MX)',
                    subtitle: 'Hand off stream to an external player app',
                    icon: 'open-in-new',
                    onPress: handleOpenExternalPlayer,
                  },
                  {
                    id: 'copy-stream-url',
                    title: 'Copy Stream URL',
                    subtitle: 'Copy direct video link to clipboard',
                    icon: 'content-copy',
                    onPress: handleCopyStreamUrl,
                  },
                ]
              : undefined
          }
          appearance={controlStyle}
          color={primary}
          onClose={() => {
            setShowMoreControls(false);
            setShowControls(true);
          }}
        />
      )}
      {editingControls && (
        <PlayerControlEditor layout={controlLayout} controls={editorControls} color={primary} hiddenControls={hiddenControls} appearance={controlStyle}
          onHaptic={handleControlHaptic}
          onClose={closeControlEditor} onSave={saveControlLayout} />
      )}

      {customSubtitleOverlayActive && !streamLoading && (
        <MpvSubtitleOverlay
          cues={parsedSubtitleCues}
          enabled={true}
          syncRef={subtitleSyncRef}
          delayMs={subtitleDelayMs}
          prefs={subtitlePrefs}
          hudVisible={subtitleControlsVisible}
          viewportHeight={playerHeight}
        />
      )}

      {!isTV &&
        !isCasting &&
        !streamLoading &&
        !isPlayerLocked &&
        !autoNextVisible && (
          <SmartSkipOverlay
            activeInterval={activeFloatingSkip}
            showSkipPill={Boolean(
              showSmartSkipPill &&
                activeFloatingSkip &&
                !isAutoSkipEnabledForType(activeFloatingSkip.type, {
                  intro: autoSkipIntro,
                  recap: autoSkipRecap,
                  ending: autoSkipEnding,
                }),
            )}
            undoToast={undoToast}
            hudVisible={
              showControls &&
              !mpvDrawerOpen &&
              !showSettings &&
              !showEpisodeSidebar
            }
            hudTheme={hudTheme}
            onSkipPress={handleSmartSkipPress}
            onUndoPress={handleSmartSkipUndo}
          />
        )}

      {!isTV ? (
        <BingeUpNextCard
          visible={
            autoNextVisible &&
            !isCasting &&
            !streamLoading &&
            !isPlayerLocked
          }
          seconds={BINGE_UP_NEXT_COUNTDOWN_SECONDS}
          nextEpisodeTag={nextEpisodeTag}
          hudVisible={
            showControls &&
            !mpvDrawerOpen &&
            !showSettings &&
            !showEpisodeSidebar
          }
          hudTheme={hudTheme}
          onPlayNow={() => {
            setAutoNextVisible(false);
            handleNextEpisode();
          }}
          onCancel={() => {
            autoNextDismissedRef.current = true;
            setAutoNextVisible(false);
          }}
        />
      ) : (
        autoNextVisible &&
        !isCasting &&
        !streamLoading && (
          <View style={{position: 'absolute', bottom: actionBottom, right: 28, zIndex: 70}}>
            <AutoNextOverlay
              seconds={BINGE_UP_NEXT_COUNTDOWN_SECONDS}
              focusColor={primary}
              onPlayNow={() => {
                setAutoNextVisible(false);
                handleNextEpisode();
              }}
              onCancel={() => {
                autoNextDismissedRef.current = true;
                setAutoNextVisible(false);
              }}
            />
          </View>
        )
      )}

      {nextDiscoveryStatus ? (
        <View
          pointerEvents="box-none"
          style={{
            position: 'absolute',
            bottom: actionBottom,
            left: 20,
            right: 20,
            alignItems: 'center',
            zIndex: 75,
          }}>
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 10,
              paddingHorizontal: 15,
              paddingVertical: 10,
              borderRadius: 999,
              overflow: 'hidden',
              backgroundColor: 'rgba(15, 23, 42, 0.48)',
              borderWidth: 1,
              borderColor: 'rgba(255, 255, 255, 0.32)',
              ...ALTSTREAM_SHADOWS.sky,
            }}>
            <LinearGradient
              pointerEvents="none"
              colors={['rgba(255, 255, 255, 0.22)', 'rgba(255, 255, 255, 0.03)']}
              start={{x: 0, y: 0}}
              end={{x: 1, y: 1}}
              style={StyleSheet.absoluteFill}
            />
            <LiquidRingSpinner size={20} strokeWidth={2.5} />
            <Text
              numberOfLines={1}
              style={{
                color: '#F8FAFC',
                fontSize: 13,
                fontWeight: '700',
                maxWidth: 260,
              }}>
              {nextDiscoveryStatus}
            </Text>
            <BouncyPressable
              onPress={handleCancelNextDiscovery}
              hapticPreset="lightTap"
              accessibilityRole="button"
              accessibilityLabel="Cancel next episode lookup"
              style={{
                paddingHorizontal: 10,
                paddingVertical: 4,
                borderRadius: 999,
                backgroundColor: ALTSTREAM_COLORS.accents.coralSoft,
                borderWidth: 1,
                borderColor: ALTSTREAM_BORDERS.coral,
              }}>
              <Text
                style={{
                  color: ALTSTREAM_COLORS.accents.coralDeep,
                  fontSize: 12,
                  fontWeight: '800',
                }}>
                Cancel
              </Text>
            </BouncyPressable>
          </View>
        </View>
      ) : null}

      {/* Toast message */}
      <Animated.View
        style={[toastStyle]}
        pointerEvents="none"
        className="absolute w-full top-12 justify-center items-center px-2">
        <Text
          className="px-4 py-2 rounded-full text-base font-semibold"
          style={{
            color: '#F8FAFC',
            backgroundColor: 'rgba(15, 23, 42, 0.46)',
            borderColor: 'rgba(255, 255, 255, 0.34)',
            borderWidth: 1,
            overflow: 'hidden',
          }}>
          {toastMessage}
        </Text>
      </Animated.View>

      {/* Settings Modal */}
      {!isCasting && !streamLoading && !isPlayerLocked && showSettings && (
        <PlayerSettingsLayer onClose={() => setShowSettings(false)}>
          <TVFocusGuide
            trapFocusLeft
            trapFocusRight
            trapFocusUp
            trapFocusDown
            style={{flex: 1}}>
            <Pressable
              focusable={false}
              isTVSelectable={false}
              style={{
                flex: 1,
                backgroundColor: 'rgba(15, 23, 42, 0.36)',
                justifyContent: 'flex-end',
                alignItems: 'center',
              }}
              onPress={() => setShowSettings(false)}>
              {/* The sheet slides up while the layer behind it fades in. */}
              <AnimatedPressable
                entering={SlideInDown.duration(260)}
                focusable={false}
                isTVSelectable={false}
                style={{
                  padding: 12,
                  width: compactSettingsTab ? 520 : isTV ? 760 : 640,
                  maxWidth: portraitPlayback ? '96%' : '92%',
                  maxHeight: '90%',
                  height: compactSettingsTab
                    ? 250
                    : isTV
                      ? 430
                      : portraitPlayback
                        ? Math.min(520, playerHeight * 0.65)
                        : 350,
                  borderTopLeftRadius: 24,
                  borderTopRightRadius: 24,
                  flexDirection: 'column',
                  justifyContent: 'flex-start',
                  alignItems: 'stretch',
                  backgroundColor: 'rgba(248, 250, 252, 0.96)',
                  borderColor: ALTSTREAM_BORDERS.hairlineWhite,
                  borderWidth: 1,
                  borderBottomWidth: 0,
                  ...ALTSTREAM_SHADOWS.sky,
                }}
                onPress={e => e.stopPropagation()}>
                {isTV && (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Close player settings"
                    focusable
                    isTVSelectable
                    hasTVPreferredFocus={
                      activeTab === 'audio' && audioTracks.length === 0
                    }
                    onPress={() => setShowSettings(false)}
                    onFocus={() => setSettingsCloseFocused(true)}
                    onBlur={() => setSettingsCloseFocused(false)}
                    style={{
                      position: 'absolute',
                      top: 12,
                      right: 12,
                      zIndex: 2,
                      padding: 5,
                      borderWidth: settingsCloseFocused ? 2 : 0,
                      borderColor: primary,
                      borderRadius: 20,
                      backgroundColor: ALTSTREAM_COLORS.accents.skySoft,
                    }}>
                    <MaterialIcons name="close" size={22} color={ALTSTREAM_COLORS.text.primary} />
                  </Pressable>
                )}
                {/* Audio Tab */}
                {activeTab === 'audio' && (
                  <ScrollView style={{flex: 1, width: '100%', padding: 4, paddingHorizontal: 16}}>
                    <Text
                      className="mb-2 text-lg font-bold text-center"
                      style={{color: ALTSTREAM_COLORS.text.primary}}>
                      Audio
                    </Text>
                    <PlayerDelayControl
                      title="Audio delay"
                      icon="av-timer"
                      laterLabel="Sound plays later"
                      earlierLabel="Sound plays earlier"
                      delayMs={audioDelayMs}
                      accentColor={primary}
                      onChange={setAudioDelayMs}
                      onTVFocus={() => setSettingsCloseFocused(false)}
                    />
                    {audioTracks.length === 0 && (
                      <View className="flex justify-center items-center py-2">
                        <Text
                          className="text-xs font-medium"
                          style={{color: ALTSTREAM_COLORS.text.secondary}}>
                          Loading audio tracks...
                        </Text>
                      </View>
                    )}
                    {audioTracks.map((track, i) => (
                      <PlayerMenuRow
                        onTVFocus={() => setSettingsCloseFocused(false)}
                        key={i}
                        ref={
                          i ===
                          (selectedAudioTrackIndex >= 0
                            ? selectedAudioTrackIndex
                            : 0)
                            ? preferredMenuRowRef
                            : undefined
                        }
                        title={languageLabel(track.language, `Audio track ${i + 1}`)}
                        detail={[track.type, track.title]
                          .filter(Boolean)
                          .join(' · ')}
                        selected={selectedAudioTrackIndex === i}
                        hasTVPreferredFocus={
                          selectedAudioTrackIndex === i ||
                          (selectedAudioTrackIndex < 0 && i === 0)
                        }
                        accentColor={primary}
                        icon="multitrack-audio"
                        onPress={() => {
                          setSelectedAudioTrack({
                            type: SelectedTrackType.LANGUAGE,
                            value: track.language,
                          });
                          cacheStorage.setString(
                            'lastAudioTrack',
                            track.language || '',
                          );
                          setSelectedAudioTrackIndex(i);
                          setShowSettings(false);
                        }}
                      />
                    ))}
                  </ScrollView>
                )}

                {/* Subtitle Tab */}
                {activeTab === 'subtitle' && (
                  <FlashList
                    data={textTracks}
                    ListHeaderComponent={
                      <View>
                        <Text
                          className="mb-2 text-lg font-bold text-center"
                          style={{color: ALTSTREAM_COLORS.text.primary}}>
                          Subtitle
                        </Text>
                        {selectedTextTrackIndex !== 1000 ? (
                          <PlayerDelayControl
                            title="Subtitle delay"
                            icon="closed-caption"
                            laterLabel="Text shows later"
                            earlierLabel="Text shows earlier"
                            delayMs={subtitleDelayMs}
                            accentColor={primary}
                            onChange={setSubtitleDelayMs}
                            onTVFocus={() => setSettingsCloseFocused(false)}
                          />
                        ) : null}
                        <PlayerMenuRow
                          onTVFocus={() => setSettingsCloseFocused(false)}
                          ref={
                            selectedTextTrackIndex === 1000
                              ? preferredMenuRowRef
                              : undefined
                          }
                          title="Disabled"
                          selected={selectedTextTrackIndex === 1000}
                          hasTVPreferredFocus={selectedTextTrackIndex === 1000}
                          accentColor={primary}
                          icon="subtitles-off"
                          onPress={() => {
                            setSelectedTextTrack({
                              type: SelectedTrackType.DISABLED,
                            });
                            setSelectedTextTrackIndex(1000);
                            cacheStorage.setString('lastTextTrack', '');
                            setShowSettings(false);
                          }}
                        />
                      </View>
                    }
                    ListFooterComponent={
                      <>
                        {savedSubtitles.filter(saved => !textTracks.some(track => findSavedSubtitle(track, [saved]))).map(saved => (
                          <RemovableSubtitleRow key={saved.id} title={saved.title}
                            onTVFocus={() => setSettingsCloseFocused(false)}
                            onRemove={() => {void removeSavedSubtitle(saved.id).catch(error => setToast(error.message, 4000));}}>
                            <PlayerMenuRow title={languageLabel(saved.language, 'Unknown')} detail={`${saved.title} · Saved`}
                              icon="subtitles" accentColor={primary} onTVFocus={() => setSettingsCloseFocused(false)}
                              onPress={() => {
                                setSelectedTextTrack({type: SelectedTrackType.TITLE, value: savedSubtitleLabel(saved.id)});
                                setShowSettings(false);
                              }} />
                          </RemovableSubtitleRow>
                        ))}
                        <PlayerMenuRow
                          onTVFocus={() => setSettingsCloseFocused(false)}
                          title="Add external file"
                          accentColor={primary}
                          icon="add"
                          onPress={async () => {
                            try {
                              const res = await DocumentPicker.getDocumentAsync(
                                {
                                  type: [
                                    'text/vtt',
                                    'application/x-subrip',
                                    'text/srt',
                                    'application/ttml+xml',
                                  ],
                                  multiple: false,
                                  copyToCacheDirectory: true,
                                },
                              );

                              if (!res.canceled && res.assets?.[0]) {
                                const asset = res.assets[0];
                                let trackType = asset.mimeType as any;
                                const fileName = (
                                  asset.name || ''
                                ).toLowerCase();
                                if (
                                  !trackType ||
                                  trackType === 'application/octet-stream' ||
                                  trackType === 'text/plain'
                                ) {
                                  if (fileName.endsWith('.vtt')) {
                                    trackType = 'text/vtt';
                                  } else if (
                                    fileName.endsWith('.ttml') ||
                                    fileName.endsWith('.xml') ||
                                    fileName.endsWith('.dfxp')
                                  ) {
                                    trackType = 'application/ttml+xml';
                                  } else {
                                    trackType = 'application/x-subrip';
                                  }
                                }

                                const track = {
                                  type: trackType,
                                  title: asset.name || 'External Subtitle',
                                  language: 'und',
                                  uri: asset.uri,
                                };
                                await saveSubtitle(track, 'file');
                              }
                            } catch (err) {
                              setToast(err instanceof Error ? err.message : 'Could not save subtitle', 4000);
                            }
                          }}
                        />
                        <SearchSubtitles
                          searchQuery={searchQuery}
                          setSearchQuery={setSearchQuery}
                          onAddSubtitle={track => {
                            void saveSubtitle(track, 'search').catch(error => setToast(error.message || 'Could not save subtitle', 4000));
                          }}
                        />
                      </>
                    }
                    renderItem={({item: track}) => {
                      const saved = findSavedSubtitle(track, savedSubtitles);
                      return <RemovableSubtitleRow title={saved?.title || ''}
                        onTVFocus={() => setSettingsCloseFocused(false)}
                        onRemove={saved ? () => {
                          if (selectedTextTrackIndex === track.index) {
                            setSelectedTextTrack({type: SelectedTrackType.DISABLED});
                            setSelectedTextTrackIndex(1000);
                          } else if (selectedTextTrackIndex !== 1000) {
                            const current = textTracks.find(item => item.index === selectedTextTrackIndex);
                            if (current?.title) setSelectedTextTrack({type: SelectedTrackType.TITLE, value: current.title});
                            if (track.index < selectedTextTrackIndex) setSelectedTextTrackIndex(selectedTextTrackIndex - 1);
                          }
                          void removeSavedSubtitle(saved.id).catch(error => setToast(error.message, 4000));
                        } : undefined}>
                      <PlayerMenuRow
                        onTVFocus={() => setSettingsCloseFocused(false)}
                        ref={
                          selectedTextTrackIndex === track.index
                            ? preferredMenuRowRef
                            : undefined
                        }
                        title={languageLabel(track.language, 'Unknown')}
                        detail={[saved ? (saved.origin === 'search' ? 'Saved search' : 'Saved file') : track.type, saved?.title || track.title]
                          .filter(Boolean)
                          .join(' · ')}
                        selected={selectedTextTrackIndex === track.index}
                        hasTVPreferredFocus={
                          selectedTextTrackIndex === track.index
                        }
                        accentColor={primary}
                        icon="subtitles"
                        onPress={() => {
                          setSelectedTextTrack({
                            type: SelectedTrackType.INDEX,
                            value: String(track.index),
                          });
                          setSelectedTextTrackIndex(track.index);
                          cacheStorage.setString(
                            'lastTextTrack',
                            track.language || '',
                          );
                          setShowSettings(false);
                        }}
                      />
                      </RemovableSubtitleRow>;
                    }}
                  />
                )}

                {/* Server Tab */}
                {activeTab === 'server' && (
                  <PlayerSourceMenu
                    streams={streamData}
                    selectedUrl={selectedStream.link}
                    isLocal={selectedStream.type === 'local'}
                    videoTracks={videoTracks}
                    selectedQualityIndex={selectedQualityIndex}
                    activeResolution={selectedPlayerQuality.height ? selectedPlayerQuality.label : undefined}
                    videoLoaded={Boolean(loadedVideoSize)}
                    loading={streamLoading}
                    accentColor={primary}
                    preferredRef={preferredMenuRowRef}
                    getQualityIcon={getQualityIconName}
                    onSelectStream={handleSelectMenuStream}
                    onSelectQuality={handleSelectMenuQuality}
                    onSelectLocal={handleSelectLocalVideo}
                    onTVFocus={handleSettingsMenuFocus}
                    streamUrl={activeStreamUrl}
                    onOpenExternalPlayer={() => {
                      setShowSettings(false);
                      handleOpenExternalPlayer();
                    }}
                    onCopyStreamUrl={handleCopyStreamUrl}
                  />
                )}

                {/* Speed Tab */}
                {activeTab === 'speed' && (
                  <PlayerSpeedControl
                    ref={preferredMenuRowRef}
                    value={playbackRate}
                    accentColor={primary}
                    onChange={selectPlaybackRate}
                    onTVFocus={() => setSettingsCloseFocused(false)}
                  />
                )}

                {/* Sleep Tab */}
                {activeTab === 'sleep' && (
                  <PlayerSleepControl
                    ref={preferredMenuRowRef}
                    timer={sleepTimer}
                    minutesLeft={sleepMinutesLeft}
                    accentColor={primary}
                    onSelect={selectSleepOption}
                    onAdjust={adjustSleepMinutes}
                    onTVFocus={() => setSettingsCloseFocused(false)}
                  />
                )}
              </AnimatedPressable>
            </Pressable>
          </TVFocusGuide>
        </PlayerSettingsLayer>
      )}

      {/* Slide-Over MPV Studio Customization Drawer */}
      {!isCasting && !streamLoading && !isPlayerLocked && (
        <MpvCustomizationDrawer
          visible={mpvDrawerOpen}
          activeTab={mpvDrawerTab}
          onChangeTab={setMpvDrawerTab}
          onClose={() => {
            setHudInitialFocus('settings');
            setMpvDrawerOpen(false);
            setShowControls(true);
          }}
          hudTheme={hudTheme}
          aspectMode={mpvAspectMode}
          onChangeAspectMode={handleMpvAspectChange}
          pinchToZoomEnabled={pinchToZoomEnabled}
          onTogglePinchToZoom={val => {
            setPinchToZoomEnabled(val);
            settingsStorage.setMpvPinchToZoomEnabled(val);
          }}
          showStats={showStats}
          onToggleShowStats={val => {
            setShowStats(val);
            settingsStorage.setMpvShowStatsEnabled(val);
          }}
          decoderMode={decoderMode}
          onToggleDecoder={changeVideoDecoder}
          streamUrl={activeStreamUrl}
          onOpenExternalPlayer={handleOpenExternalPlayer}
          onCopyStreamUrl={handleCopyStreamUrl}
          playbackRate={playbackRate}
          onChangePlaybackRate={selectPlaybackRate}
          holdSpeedRate={holdSpeedRate}
          onChangeHoldSpeedRate={val => {
            setHoldSpeedRate(val);
            settingsStorage.setMpvHoldSpeedRate(val);
          }}
          sleepTimer={sleepTimer.option}
          sleepMinutesLeft={sleepMinutesLeft}
          onSelectSleepTimer={selectSleepOption}
          autoPlayNext={autoPlayNext}
          onToggleAutoPlayNext={val => {
            setAutoPlayNext(val);
            settingsStorage.setAutoPlayNextEpisode(val);
          }}
          autoSkipIntro={autoSkipIntro}
          onToggleAutoSkipIntro={val => {
            setAutoSkipIntro(val);
            settingsStorage.setMpvAutoSkipIntroEnabled(val);
          }}
          autoSkipRecap={autoSkipRecap}
          onToggleAutoSkipRecap={val => {
            setAutoSkipRecap(val);
            settingsStorage.setMpvAutoSkipRecapEnabled(val);
          }}
          autoSkipEnding={autoSkipEnding}
          onToggleAutoSkipEnding={val => {
            setAutoSkipEnding(val);
            settingsStorage.setMpvAutoSkipEndingEnabled(val);
          }}
          showSmartSkipPill={showSmartSkipPill}
          onToggleShowSmartSkipPill={val => {
            setShowSmartSkipPill(val);
            settingsStorage.setMpvShowSmartSkipPillEnabled(val);
          }}
          textTracks={textTracks}
          selectedTextTrackIndex={selectedTextTrackIndex}
          selectedTextTrackTitle={
            selectedTextTrack?.type === SelectedTrackType.TITLE &&
            selectedTextTrack.value !== undefined
              ? String(selectedTextTrack.value)
              : undefined
          }
          savedSubtitles={savedSubtitles}
          findSavedSubtitle={findSavedSubtitle}
          savedSubtitleLabel={savedSubtitleLabel}
          languageLabel={languageLabel}
          onSelectTextTrack={(track, idx, lang) => {
            setSelectedTextTrack(track);
            if (idx >= 0) {
              setSelectedTextTrackIndex(idx);
            }
            cacheStorage.setString('lastTextTrack', lang || '');
          }}
          onRemoveSavedSubtitle={id => {
            void removeSavedSubtitle(id).catch(error =>
              setToast(error.message, 4000),
            );
          }}
          onPickExternalSubtitle={handlePickExternalSubtitle}
          searchQuery={searchQuery}
          setSearchQuery={setSearchQuery}
          onAddSearchedSubtitle={(track: FoundSubtitle) => {
            void saveSubtitle(track, 'search').catch(error =>
              setToast(error.message || 'Could not save subtitle', 4000),
            );
          }}
          subtitleDelayMs={subtitleDelayMs}
          onChangeSubtitleDelayMs={setSubtitleDelayMs}
          subtitlePrefs={subtitlePrefs}
          onUpdateSubtitlePrefs={updateSubtitlePrefs}
          onResetSubtitlePrefs={resetSubtitlePrefs}
          audioTracks={audioTracks}
          selectedAudioTrackIndex={selectedAudioTrackIndex}
          onSelectAudioTrack={(track, idx, lang) => {
            setSelectedAudioTrack(track);
            setSelectedAudioTrackIndex(idx);
            cacheStorage.setString('lastAudioTrack', lang || '');
          }}
          audioDelayMs={audioDelayMs}
          onChangeAudioDelayMs={setAudioDelayMs}
          seekIntervalSec={seekIntervalSec}
          onChangeSeekIntervalSec={val => {
            setSeekIntervalSec(val);
            settingsStorage.setSeekInterval(val);
          }}
          skipIntroSeconds={skipIntroSeconds}
          onChangeSkipIntroSeconds={val => {
            setSkipIntroSeconds(val);
            settingsStorage.setMpvSkipIntroSeconds(val);
          }}
          hudTimeoutSec={hudTimeoutSec}
          onChangeHudTimeoutSec={val => {
            setHudTimeoutSec(val);
            settingsStorage.setMpvHudTimeoutSec(val);
          }}
          onChangeHudTheme={theme => {
            setHudTheme(theme);
            settingsStorage.setMpvHudTheme(theme);
          }}
          showClockBattery={showClockBattery}
          onToggleClockBattery={val => {
            setShowClockBattery(val);
            settingsStorage.setMpvClockBatteryEnabled(val);
          }}
          brightnessGestureEnabled={brightnessGestureEnabled}
          onToggleBrightnessGesture={val => {
            setBrightnessGestureEnabled(val);
            settingsStorage.setMpvBrightnessGestureEnabled(val);
          }}
          volumeGestureEnabled={volumeGestureEnabled}
          onToggleVolumeGesture={val => {
            setVolumeGestureEnabled(val);
            settingsStorage.setMpvVolumeGestureEnabled(val);
          }}
          seekGestureEnabled={seekGestureEnabled}
          onToggleSeekGesture={val => {
            setSeekGestureEnabled(val);
            settingsStorage.setMpvSeekGestureEnabled(val);
          }}
          holdSpeedGestureEnabled={holdSpeedGestureEnabled}
          onToggleHoldSpeedGesture={val => {
            setHoldSpeedGestureEnabled(val);
            settingsStorage.setMpvHoldSpeedGestureEnabled(val);
          }}
        />
      )}

      {/* Episode Sidebar Drawer */}
      {!isCasting &&
        !streamLoading &&
        !isPlayerLocked &&
        hasMultipleEpisodes && (
          <>
            {/* Backdrop */}
            <Animated.View
              style={[
                sidebarBackdropStyle,
                {
                  position: 'absolute',
                  top: 0,
                  left: 0,
                  right: 0,
                  bottom: 0,
                  backgroundColor: 'rgba(15, 23, 42, 0.36)',
                  zIndex: 90,
                },
              ]}
              pointerEvents={showEpisodeSidebar ? 'auto' : 'none'}
              onTouchEnd={() => setShowEpisodeSidebar(false)}
            />

            {/* Drawer Container */}
            <Animated.View
              style={[
                sidebarDrawerStyle,
                {
                  position: 'absolute',
                  top: 0,
                  right: 0,
                  bottom: 0,
                  width: 360,
                  maxWidth: portraitPlayback ? '94%' : '80%',
                  backgroundColor: 'rgba(248, 250, 252, 0.96)',
                  borderLeftWidth: 1,
                  borderColor: ALTSTREAM_BORDERS.hairlineWhite,
                  zIndex: 100,
                  ...ALTSTREAM_SHADOWS.sky,
                },
              ]}
              pointerEvents={showEpisodeSidebar ? 'auto' : 'none'}>
              <TVFocusGuide
                key={showEpisodeSidebar ? 'episode-open' : 'episode-closed'}
                autoFocus={showEpisodeSidebar}
                trapFocusLeft={showEpisodeSidebar}
                trapFocusRight={showEpisodeSidebar}
                trapFocusUp={showEpisodeSidebar}
                trapFocusDown={showEpisodeSidebar}
                style={{flex: 1}}>
                {/* Header */}
                <View
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    paddingHorizontal: 16,
                    paddingVertical: 14,
                    borderBottomWidth: 1,
                    borderBottomColor: ALTSTREAM_BORDERS.subtleSlate,
                  }}>
                  <View
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 8,
                    }}>
                    <MaterialCommunityIcons
                      name="playlist-play"
                      size={24}
                      color={primary}
                    />
                    <Text
                      style={{
                        color: ALTSTREAM_COLORS.text.primary,
                        fontSize: 16,
                        fontWeight: '700',
                      }}>
                      Episodes
                    </Text>
                    <View
                      style={{
                        backgroundColor: ALTSTREAM_COLORS.accents.skySoft,
                        paddingHorizontal: 8,
                        paddingVertical: 2,
                        borderRadius: 12,
                      }}>
                      <Text
                        style={{
                          color: ALTSTREAM_COLORS.accents.skyDeep,
                          fontSize: 12,
                          fontWeight: '700',
                        }}>
                        {route.params?.episodeList?.length || 0}
                      </Text>
                    </View>
                  </View>
                  {isTV ? (
                    <TVFocusable
                      accessibilityRole="button"
                      accessibilityLabel="Close episodes"
                      disabled={!showEpisodeSidebar}
                      onPress={() => setShowEpisodeSidebar(false)}
                      focusScale={1}
                      borderRadius={20}
                      style={{
                        padding: 8,
                        borderRadius: 20,
                        backgroundColor: ALTSTREAM_COLORS.accents.skySoft,
                      }}>
                      <MaterialIcons name="close" size={20} color={ALTSTREAM_COLORS.text.primary} />
                    </TVFocusable>
                  ) : (
                    <WaterDropButton
                      size={36}
                      backgroundColor={ALTSTREAM_COLORS.accents.skySoft}
                      rimColor={ALTSTREAM_BORDERS.hairlineWhite}
                      sheenColors={[
                        'rgba(255, 255, 255, 0.78)',
                        'rgba(224, 242, 254, 0.28)',
                      ]}
                      accessibilityLabel="Close episodes"
                      onPress={() => setShowEpisodeSidebar(false)}
                      hitSlop={{top: 10, bottom: 10, left: 10, right: 10}}>
                      <MaterialIcons name="close" size={20} color={ALTSTREAM_COLORS.text.primary} />
                    </WaterDropButton>
                  )}
                </View>

                {/* Episode List */}
                <FlatList
                  ref={episodeListRef}
                  data={route.params?.episodeList || []}
                  keyExtractor={(item, index) =>
                    item?.id || item?.link || item?.sourceLink || String(index)
                  }
                  initialNumToRender={10}
                  maxToRenderPerBatch={10}
                  windowSize={5}
                  contentContainerStyle={{
                    paddingVertical: 8,
                    paddingHorizontal: 12,
                  }}
                  getItemLayout={(_data, index) => ({
                    length: 70,
                    offset: 70 * index,
                    index,
                  })}
                  renderItem={({item: ep, index}) => {
                    const isActive =
                      (activeEpisode?.id &&
                        ep?.id &&
                        activeEpisode.id === ep.id) ||
                      (activeEpisode?.link &&
                        ep?.link &&
                        activeEpisode.link === ep.link) ||
                      (activeEpisode?.sourceLink &&
                        ep?.sourceLink &&
                        activeEpisode.sourceLink === ep.sourceLink) ||
                      activeEpisode === ep;
                    const epNum = index + 1;
                    const epTitle = ep?.title || `Episode ${epNum}`;
                    const epDesc = ep?.description?.trim();
                    const rawImage =
                      ep?.image || ep?.poster || (ep as any)?.still_path;
                    const imageUri = getValidImageUri(rawImage);

                    return (
                      <SidebarEpisodeRow
                        episode={ep}
                        index={index}
                        title={epTitle}
                        description={epDesc}
                        imageUri={imageUri}
                        isActive={isActive}
                        isFocusable={showEpisodeSidebar}
                        primaryColor={primary}
                        onSelect={() => {
                          if (!isActive) {
                            setActiveEpisode(ep);
                            hasSetInitialAudioRef.current = false;
                            hasSetInitialTextRef.current = false;
                            setShowControls(true);
                          }
                          setShowEpisodeSidebar(false);
                        }}
                      />
                    );
                  }}
                />
              </TVFocusGuide>
            </Animated.View>
          </>
        )}
      {!isRemoteActive && playbackError ? (
        <PlayerErrorOverlay
          error={playbackError}
          primaryColor={primary}
          hasNextServer={hasNextServer}
          isTV={isTV}
          onTryNextServer={() => {
            setPlaybackError(null);
            if (!switchToNextStream()) {
              ToastAndroid.show('No next server available', ToastAndroid.SHORT);
            }
          }}
          onRetry={() => {
            const stream = selectedStreamRef.current;
            const position = videoPositionRef.current.position;
            keepPosition(position);
            setPlaybackError(null);
            setReloadStart(prev => ({
              stream,
              ms: getReloadStartMs(
                position,
                prev?.stream === stream ? prev.ms : undefined,
              ),
            }));
          }}
          onGoBack={() => {
            setPlaybackError(null);
            exitFullScreen();
            navigation.goBack();
          }}
        />
      ) : null}
    </PlayerViewport>
  );
};

export default Player;
