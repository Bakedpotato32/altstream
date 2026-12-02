import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  AppState,
  BackHandler,
  Image,
  Linking,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import LinearGradient from 'react-native-linear-gradient';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import Video, {ResizeMode, ViewType, type VideoRef} from 'react-native-video';
import {openDiscoveryDetailsScreen, openInfoScreen} from '../App';
import {getDiscoveryItemDetails} from '../lib/discovery';
import {watchProgressStorage} from '../lib/storage/WatchProgressStorage';
import {isTV} from '../lib/tv';
import {showPrismToast} from '../lib/zustand/prismToastStore';
import useTitlePreviewStore, {
  type ActiveTitlePreview,
} from '../lib/zustand/titlePreviewStore';
import useWatchListStore from '../lib/zustand/watchListStore';
import {PRISM_SPRINGS, PRISM_TEXT} from '../theme/prismTheme';
import {TVFocusable} from './tv';
import {FluidPressable} from './ui/FluidPressable';
import {haptics} from './ui/haptics';
import {PrismGlassCard, PrismPill} from './ui/PrismGlassCard';
import AppText from './ui/Text';

const DEFAULT_PREVIEW_ASPECT_RATIO = 16 / 9;

function TitlePreviewOverlay({
  activePreview,
  onDismiss,
}: {
  activePreview: ActiveTitlePreview;
  onDismiss: () => void;
}) {
  const {height: windowHeight} = useWindowDimensions();
  const [hasAudio, setHasAudio] = useState(false);
  const [muted, setMuted] = useState(true);
  const [useGifFallback, setUseGifFallback] = useState(false);
  const [aspectRatio, setAspectRatio] = useState(DEFAULT_PREVIEW_ASPECT_RATIO);
  const [duration, setDuration] = useState(0);
  const [position, setPosition] = useState(0);
  const [trailerBusy, setTrailerBusy] = useState(false);

  const watchList = useWatchListStore(state => state.watchList);
  const addItem = useWatchListStore(state => state.addItem);
  const removeItem = useWatchListStore(state => state.removeItem);

  const scaleAnim = useSharedValue(0.88);
  const opacityAnim = useSharedValue(0);

  const videoRef = useRef<VideoRef>(null);
  const seekWidth = useRef(0);
  const isScrubbing = useRef(false);

  useEffect(() => {
    scaleAnim.value = 0.88;
    opacityAnim.value = 0;
    scaleAnim.value = withSpring(1, PRISM_SPRINGS.bouncy);
    opacityAnim.value = withTiming(1, {
      duration: 180,
      easing: Easing.out(Easing.cubic),
    });
  }, [activePreview.sessionId, opacityAnim, scaleAnim]);

  useEffect(() => {
    const backSub = BackHandler.addEventListener('hardwareBackPress', () => {
      onDismiss();
      return true;
    });
    const appStateSub = AppState.addEventListener('change', nextState => {
      if (nextState !== 'active') {
        onDismiss();
      }
    });
    return () => {
      backSub.remove();
      appStateSub.remove();
    };
  }, [onDismiss]);

  const cardAnimStyle = useAnimatedStyle(() => ({
    opacity: opacityAnim.value,
    transform: [{scale: scaleAnim.value}],
  }));

  const peek = activePreview.peek;
  const targetLink = peek?.link || peek?.discoveryItem?.id || '';
  const initialWatched = useMemo(() => {
    if (!targetLink) return false;
    const progress = watchProgressStorage.getProgress(targetLink);
    return Boolean(
      progress && progress.duration > 0 && progress.position / progress.duration >= 0.9,
    );
  }, [targetLink]);
  const [markedWatched, setMarkedWatched] = useState(initialWatched);

  useEffect(() => {
    setMarkedWatched(initialWatched);
  }, [initialWatched]);

  const isInWatchlist = useMemo(() => {
    if (!targetLink) return false;
    return watchList.some(entry => entry.link === targetLink);
  }, [targetLink, watchList]);

  const seek = (seconds: number) => {
    const target = Math.max(0, Math.min(duration, seconds));
    setPosition(target);
    videoRef.current?.seek(target);
  };
  const timeAt = (x: number) =>
    Math.max(0, Math.min(1, x / Math.max(seekWidth.current, 1))) * duration;

  const previewMedia = activePreview.preview;
  const effectiveMediaType = previewMedia
    ? useGifFallback
      ? 'gif'
      : previewMedia.mediaType
    : null;
  const maxStageHeight = Math.max(180, Math.round(windowHeight * 0.34));
  const heroArtUri = peek?.backdrop || peek?.poster;

  const handleOpen = useCallback(() => {
    const openDetails = activePreview.onOpenDetails;
    onDismiss();
    if (openDetails) {
      openDetails();
    } else if (peek?.discoveryItem) {
      openDiscoveryDetailsScreen({item: peek.discoveryItem});
    } else if (peek?.link) {
      openInfoScreen({
        link: peek.link,
        provider: peek.provider,
        poster: peek.poster,
      });
    }
  }, [activePreview.onOpenDetails, onDismiss, peek]);

  const handlePlayNow = useCallback(() => {
    haptics.mediumImpact();
    const customPlay = activePreview.onPlayNow;
    onDismiss();
    if (customPlay) {
      customPlay();
      return;
    }
    if (peek?.discoveryItem) {
      openDiscoveryDetailsScreen({item: peek.discoveryItem, autoPlay: true});
      return;
    }
    if (peek?.link) {
      openInfoScreen({
        link: peek.link,
        provider: peek.provider,
        poster: peek.poster,
      });
      return;
    }
    activePreview.onOpenDetails?.();
  }, [activePreview, onDismiss, peek]);

  const handleToggleWatchlist = useCallback(() => {
    if (!targetLink || !peek) return;
    haptics.softSelect();
    if (isInWatchlist) {
      removeItem(targetLink);
      showPrismToast({
        title: `Removed "${peek.title}" from Watchlist`,
        variant: 'orange',
        icon: 'bookmark-minus-outline',
      });
    } else {
      addItem({
        link: targetLink,
        title: peek.title,
        poster: peek.poster || peek.backdrop || '',
        provider:
          peek.provider ||
          (peek.discoveryItem?.source === 'aiometadata'
            ? 'aiometadata'
            : peek.discoveryItem
              ? 'tmdb'
              : ''),
      });
      showPrismToast({
        title: `Saved "${peek.title}" to Watchlist`,
        variant: 'emerald',
        icon: 'bookmark-check',
      });
    }
  }, [addItem, isInWatchlist, peek, removeItem, targetLink]);

  const handleWatchTrailer = useCallback(async () => {
    haptics.lightTap();
    if (activePreview.onWatchTrailer) {
      const cb = activePreview.onWatchTrailer;
      onDismiss();
      cb();
      return;
    }
    if (peek?.discoveryItem) {
      const item = peek.discoveryItem;
      onDismiss();
      openDiscoveryDetailsScreen({item, openTrailer: true});
      return;
    }
    if (!peek?.title) return;
    setTrailerBusy(true);
    try {
      const details = peek.discoveryItem
        ? await getDiscoveryItemDetails(peek.discoveryItem)
        : null;
      const trailerUrl =
        details?.trailers?.[0]?.url ||
        `https://www.youtube.com/results?search_query=${encodeURIComponent(
          `${peek.title} ${peek.year || ''} official trailer`.trim(),
        )}`;
      onDismiss();
      Linking.openURL(trailerUrl).catch(() => {});
    } finally {
      setTrailerBusy(false);
    }
  }, [activePreview.onWatchTrailer, onDismiss, peek]);

  const handleMarkWatched = useCallback(() => {
    if (!targetLink) return;
    haptics.success();
    if (markedWatched) {
      watchProgressStorage.setProgress(targetLink, 0, 100);
      setMarkedWatched(false);
      showPrismToast({
        title: 'Marked as unwatched',
        variant: 'sky',
        icon: 'eye-off-outline',
      });
    } else {
      watchProgressStorage.setProgress(targetLink, 100, 100);
      setMarkedWatched(true);
      showPrismToast({
        title: 'Marked as watched',
        variant: 'emerald',
        icon: 'check-decagram',
      });
    }
  }, [markedWatched, targetLink]);

  return (
    <View
      pointerEvents={activePreview.dismissOnRelease ? 'none' : 'auto'}
      accessibilityViewIsModal={!activePreview.dismissOnRelease}
      style={[
        StyleSheet.absoluteFill,
        {
          zIndex: 1200,
          justifyContent: 'center',
          alignItems: 'center',
          padding: 18,
          backgroundColor: 'rgba(15, 23, 42, 0.36)',
        },
      ]}>
      {!activePreview.dismissOnRelease ? (
        <Pressable
          accessibilityLabel="Dismiss preview"
          focusable={false}
          accessible={false}
          onPress={onDismiss}
          style={StyleSheet.absoluteFill}
        />
      ) : null}

      <Animated.View style={[{width: '100%', maxWidth: 420}, cardAnimStyle]}>
        <PrismGlassCard
          accent="sky"
          radius={28}
          elevation="floating"
          style={{overflow: 'hidden'}}>
          {/* Top media stage (Video/GIF preview or crisp blurred Backdrop) */}
          <View
            style={{
              width: '100%',
              aspectRatio: effectiveMediaType ? aspectRatio : 16 / 9,
              maxHeight: maxStageHeight,
              backgroundColor: '#E0F2FE',
              overflow: 'hidden',
              justifyContent: 'center',
              alignItems: 'center',
            }}>
            {heroArtUri && !effectiveMediaType ? (
              <Image
                source={{uri: heroArtUri}}
                resizeMode="cover"
                style={StyleSheet.absoluteFill}
              />
            ) : null}

            {effectiveMediaType === 'gif' && previewMedia ? (
              <Image
                source={{
                  uri: previewMedia.url,
                  headers: previewMedia.headers,
                }}
                resizeMode="cover"
                style={StyleSheet.absoluteFill}
                onError={() => {
                  if (!peek) onDismiss();
                }}
              />
            ) : null}

            {effectiveMediaType === 'video' && previewMedia ? (
              <Video
                ref={videoRef}
                source={{
                  uri: previewMedia.url,
                  headers: previewMedia.headers,
                }}
                viewType={ViewType.TEXTURE}
                resizeMode={ResizeMode.COVER}
                repeat
                muted={muted}
                disableFocus={muted}
                controls={false}
                hideShutterView
                playInBackground={false}
                playWhenInactive={false}
                style={StyleSheet.absoluteFill}
                onLoad={data => {
                  setDuration(
                    Number.isFinite(data.duration) && data.duration > 0
                      ? data.duration
                      : 0,
                  );
                  const width = data.naturalSize?.width;
                  const height = data.naturalSize?.height;
                  if (
                    typeof width === 'number' &&
                    typeof height === 'number' &&
                    width > 0 &&
                    height > 0
                  ) {
                    setAspectRatio(
                      Math.min(16 / 9, Math.max(0.85, width / height)),
                    );
                  }
                  if (data.audioTracks?.length) setHasAudio(true);
                }}
                onAudioTracks={({audioTracks}) => {
                  if (audioTracks.length) setHasAudio(true);
                }}
                onProgress={({currentTime}) => {
                  if (!isScrubbing.current) setPosition(currentTime);
                }}
                onError={() => {
                  if (!previewMedia.explicitType && !useGifFallback) {
                    setUseGifFallback(true);
                  } else if (!peek) {
                    onDismiss();
                  }
                }}
              />
            ) : null}

            <LinearGradient
              colors={[
                'rgba(248, 250, 252, 0.04)',
                'rgba(248, 250, 252, 0.35)',
                'rgba(255, 255, 255, 0.92)',
              ]}
              locations={[0, 0.6, 1]}
              style={StyleSheet.absoluteFill}
              pointerEvents="none"
            />

            {/* Top quick close / open details button */}
            {!activePreview.dismissOnRelease ? (
              <View
                style={{
                  position: 'absolute',
                  top: 10,
                  left: 12,
                  right: 12,
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                }}>
                <View
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 6,
                    paddingHorizontal: 10,
                    paddingVertical: 5,
                    borderRadius: 999,
                    backgroundColor: 'rgba(255, 255, 255, 0.84)',
                    borderWidth: 1,
                    borderColor: 'rgba(255, 255, 255, 0.96)',
                  }}>
                  <MaterialCommunityIcons
                    name="sparkles"
                    size={13}
                    color="#0EA5E9"
                  />
                  <AppText
                    role="labelSmall"
                    style={{color: PRISM_TEXT.primary, fontWeight: '800'}}>
                    Peek & Play
                  </AppText>
                </View>

                <View style={{flexDirection: 'row', gap: 8}}>
                  {!activePreview.dismissOnRelease &&
                  effectiveMediaType === 'video' &&
                  hasAudio ? (
                    <TVFocusable
                      registerScreenFocus={false}
                      accessibilityRole="button"
                      accessibilityLabel={
                        muted ? 'Unmute preview' : 'Mute preview'
                      }
                      onPress={() => setMuted(value => !value)}
                      borderRadius={18}
                      style={{
                        width: 34,
                        height: 34,
                        borderRadius: 17,
                        backgroundColor: 'rgba(255, 255, 255, 0.86)',
                        borderWidth: 1,
                        borderColor: 'rgba(255, 255, 255, 0.96)',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}>
                      <MaterialCommunityIcons
                        name={muted ? 'volume-off' : 'volume-high'}
                        size={17}
                        color={PRISM_TEXT.primary}
                      />
                    </TVFocusable>
                  ) : null}

                  <TVFocusable
                    registerScreenFocus={false}
                    accessibilityRole="button"
                    accessibilityLabel="Close preview"
                    onPress={onDismiss}
                    borderRadius={18}
                    style={{
                      width: 34,
                      height: 34,
                      borderRadius: 17,
                      backgroundColor: 'rgba(255, 255, 255, 0.86)',
                      borderWidth: 1,
                      borderColor: 'rgba(255, 255, 255, 0.96)',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}>
                    <MaterialCommunityIcons
                      name="close"
                      size={18}
                      color={PRISM_TEXT.primary}
                    />
                  </TVFocusable>
                </View>
              </View>
            ) : null}

            {/* Interactive video scrub bar if video stream */}
            {!activePreview.dismissOnRelease &&
            effectiveMediaType === 'video' &&
            duration > 0 ? (
              <View
                accessible
                accessibilityRole="adjustable"
                accessibilityLabel="Preview position"
                accessibilityValue={{
                  min: 0,
                  max: Math.ceil(duration),
                  now: Math.floor(Math.min(position, duration)),
                }}
                accessibilityActions={[
                  {name: 'increment'},
                  {name: 'decrement'},
                ]}
                onAccessibilityAction={({nativeEvent}) =>
                  seek(
                    position +
                      (nativeEvent.actionName === 'increment' ? 5 : -5),
                  )
                }
                onLayout={({nativeEvent}) => {
                  seekWidth.current = nativeEvent.layout.width;
                }}
                onStartShouldSetResponder={() => true}
                onResponderGrant={({nativeEvent}) => {
                  isScrubbing.current = true;
                  setPosition(timeAt(nativeEvent.locationX));
                }}
                onResponderMove={({nativeEvent}) =>
                  setPosition(timeAt(nativeEvent.locationX))
                }
                onResponderRelease={({nativeEvent}) => {
                  isScrubbing.current = false;
                  seek(timeAt(nativeEvent.locationX));
                }}
                onResponderTerminate={() => {
                  isScrubbing.current = false;
                }}
                style={{
                  position: 'absolute',
                  left: 14,
                  right: 14,
                  bottom: 6,
                  height: 28,
                  justifyContent: 'center',
                }}>
                <View
                  pointerEvents="none"
                  style={{
                    height: 4,
                    borderRadius: 2,
                    backgroundColor: 'rgba(15, 23, 42, 0.16)',
                  }}>
                  <View
                    style={{
                      width: `${Math.min(100, (position / duration) * 100)}%`,
                      height: 4,
                      borderRadius: 2,
                      backgroundColor: '#0EA5E9',
                    }}
                  />
                </View>
              </View>
            ) : null}
          </View>

          {/* Info + Quick Action Pills */}
          <View style={{paddingHorizontal: 18, paddingBottom: 18, marginTop: -22}}>
            <FluidPressable
              onPress={handleOpen}
              accessibilityRole="button"
              accessibilityLabel={`Open details for ${peek?.title || 'title'}`}
              style={{
                flexDirection: 'row',
                alignItems: 'flex-end',
                gap: 12,
              }}>
              {peek?.poster ? (
                <Image
                  source={{uri: peek.poster}}
                  resizeMode="cover"
                  style={{
                    width: 68,
                    height: 100,
                    borderRadius: 14,
                    borderWidth: 2,
                    borderColor: '#FFFFFF',
                    backgroundColor: '#E2E8F0',
                  }}
                />
              ) : null}
              <View style={{flex: 1, paddingBottom: 2}}>
                <AppText
                  role="titleMediumEmphasized"
                  numberOfLines={2}
                  style={{
                    color: PRISM_TEXT.primary,
                    fontWeight: '800',
                    lineHeight: 22,
                  }}>
                  {peek?.title || 'Title Preview'}
                </AppText>
                <View
                  style={{
                    flexDirection: 'row',
                    flexWrap: 'wrap',
                    gap: 6,
                    marginTop: 6,
                  }}>
                  {peek?.rating ? (
                    <PrismPill
                      label={`★ ${peek.rating}`}
                      accent="orange"
                      style={{paddingVertical: 3, paddingHorizontal: 8}}
                    />
                  ) : null}
                  {peek?.year ? (
                    <PrismPill
                      label={peek.year}
                      accent="sky"
                      style={{paddingVertical: 3, paddingHorizontal: 8}}
                    />
                  ) : null}
                  {peek?.mediaType ? (
                    <PrismPill
                      label={String(peek.mediaType).toUpperCase()}
                      accent="emerald"
                      style={{paddingVertical: 3, paddingHorizontal: 8}}
                    />
                  ) : null}
                </View>
              </View>
            </FluidPressable>

            {peek?.overview ? (
              <AppText
                role="bodySmall"
                numberOfLines={2}
                style={{
                  color: PRISM_TEXT.secondary,
                  marginTop: 10,
                  lineHeight: 18,
                }}>
                {peek.overview}
              </AppText>
            ) : null}

            {/* Primary 1-Tap Play + Quick Action Row */}
            {!activePreview.dismissOnRelease ? (
              <View style={{marginTop: 14, gap: 10}}>
                <FluidPressable
                  onPress={handlePlayNow}
                  sheenBorderRadius={16}
                  accessibilityRole="button"
                  accessibilityLabel="1-Tap Play"
                  style={{borderRadius: 16, overflow: 'hidden'}}>
                  <LinearGradient
                    colors={['#0EA5E9', '#10B981']}
                    start={{x: 0, y: 0}}
                    end={{x: 1, y: 0}}
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 8,
                      paddingVertical: 12,
                      paddingHorizontal: 16,
                    }}>
                    <MaterialCommunityIcons
                      name="play-circle"
                      size={20}
                      color="#FFFFFF"
                    />
                    <AppText
                      role="labelLargeEmphasized"
                      style={{color: '#FFFFFF', fontWeight: '800'}}>
                      1-Tap Play
                    </AppText>
                  </LinearGradient>
                </FluidPressable>

                <View
                  style={{
                    flexDirection: 'row',
                    flexWrap: 'wrap',
                    gap: 8,
                    justifyContent: 'space-between',
                  }}>
                  <PrismPill
                    label={isInWatchlist ? 'In List' : '+ Watchlist'}
                    icon={isInWatchlist ? 'bookmark-check' : 'bookmark-plus-outline'}
                    accent="emerald"
                    active={isInWatchlist}
                    onPress={handleToggleWatchlist}
                    containerStyle={{flexGrow: 1}}
                    style={{justifyContent: 'center'}}
                  />
                  <PrismPill
                    label={trailerBusy ? 'Loading...' : 'Trailer'}
                    icon="play-box-outline"
                    accent="orange"
                    onPress={handleWatchTrailer}
                    containerStyle={{flexGrow: 1}}
                    style={{justifyContent: 'center'}}
                  />
                  <PrismPill
                    label={markedWatched ? 'Watched' : 'Mark Watched'}
                    icon={markedWatched ? 'check-circle' : 'eye-check-outline'}
                    accent="cyan"
                    active={markedWatched}
                    onPress={handleMarkWatched}
                    containerStyle={{flexGrow: 1}}
                    style={{justifyContent: 'center'}}
                  />
                </View>

                <FluidPressable
                  onPress={handleOpen}
                  accessibilityRole="button"
                  accessibilityLabel="Open full details"
                  style={{
                    alignSelf: 'center',
                    paddingVertical: 4,
                    paddingHorizontal: 12,
                  }}>
                  <AppText
                    role="labelMedium"
                    style={{color: '#0284C7', fontWeight: '700'}}>
                    Open Full Details →
                  </AppText>
                </FluidPressable>
              </View>
            ) : null}
          </View>
        </PrismGlassCard>
      </Animated.View>
    </View>
  );
}

const TitlePreviewHost = () => {
  const activePreview = useTitlePreviewStore(state => state.activePreview);
  const dismissPreview = useTitlePreviewStore(state => state.dismissPreview);

  const handleDismiss = useCallback(() => {
    dismissPreview();
  }, [dismissPreview]);

  if (!activePreview) {
    return null;
  }

  return (
    <TitlePreviewOverlay
      activePreview={activePreview}
      onDismiss={handleDismiss}
    />
  );
};

export default TitlePreviewHost;
