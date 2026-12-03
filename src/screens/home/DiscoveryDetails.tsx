import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import {
  useFocusEffect,
  useNavigation,
  type CompositeNavigationProp,
} from '@react-navigation/native';
import type {
  NativeStackNavigationProp,
  NativeStackScreenProps,
} from '@react-navigation/native-stack';
import {StatusBar} from 'expo-status-bar';
import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  ActivityIndicator,
  findNodeHandle,
  Image,
  Linking,
  ScrollView,
  Share,
  View,
} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import type {HomeStackParamList, RootStackParamList} from '../../App';
import {sanitizeRating} from '../../components/MediaPosterCard';
import AvailableSourcesSheet from '../../components/discovery/AvailableSourcesSheet';
import {InlineTrailerModal} from '../../components/discovery/InlineTrailerModal';
import {useFloatingTabBarInset} from '../../components/navigation/FloatingTabBarInsetContext';
import {TVFocusable, TVFocusGuide} from '../../components/tv';
import {
  ALTSTREAM_BORDERS,
  ALTSTREAM_COLORS,
  ALTSTREAM_GLASS,
  ALTSTREAM_GRADIENTS,
  ALTSTREAM_SHADOWS,
  AmbientMeshBackground,
  FluidPressable,
  GlassSurface,
  PrismGlassCard,
  PrismEpisodeRowSkeleton,
  haptics,
} from '../../components/ui';
import AppText from '../../components/ui/Text';
import {showPrismToast} from '../../lib/zustand/prismToastStore';
import useTitlePreviewStore from '../../lib/zustand/titlePreviewStore';
import {
  deriveAmbientTint,
  fetchDiscoverySeasonEpisodes,
  getDiscoveryItemDetails,
  openProviderInfoFallback,
  resolveDiscoveryInstantPlayback,
  type DiscoveryEpisode,
  type DiscoveryItem,
  type DubBucketOption,
  type MatchedProviderPost,
} from '../../lib/discovery';
import {useVisibleInstalledProviders} from '../../lib/hooks/useVisibleProviders';
import {isTV} from '../../lib/tv';
import {useTVFocusBorderColor} from '../../lib/tv/useTVFocusBorderColor';
import useDiscoveryStore from '../../lib/zustand/discoveryStore';
import useTVNavigationStore from '../../lib/zustand/tvNavigationStore';
import useWatchListStore from '../../lib/zustand/watchListStore';

type Props = NativeStackScreenProps<HomeStackParamList, 'DiscoveryDetails'>;

const GENRE_TONES = [
  {
    bg: ALTSTREAM_COLORS.accents.skySoft,
    border: 'rgba(14, 165, 233, 0.28)',
    text: ALTSTREAM_COLORS.accents.skyDeep,
  },
  {
    bg: ALTSTREAM_COLORS.accents.emeraldSoft,
    border: 'rgba(16, 185, 129, 0.28)',
    text: ALTSTREAM_COLORS.accents.emeraldDeep,
  },
  {
    bg: ALTSTREAM_COLORS.accents.amberSoft,
    border: 'rgba(245, 158, 11, 0.28)',
    text: ALTSTREAM_COLORS.accents.amberDeep,
  },
  {
    bg: ALTSTREAM_COLORS.accents.coralSoft,
    border: 'rgba(244, 63, 94, 0.28)',
    text: ALTSTREAM_COLORS.accents.coralDeep,
  },
] as const;

const DiscoveryDetails = ({route, navigation}: Props) => {
  const insets = useSafeAreaInsets();
  const floatingTabBarInset = useFloatingTabBarInset();
  const focusBorderColor = useTVFocusBorderColor();
  const installedProviders = useVisibleInstalledProviders();
  const priorityProviderKeys = useDiscoveryStore(
    state => state.priorityProviderKeys,
  );
  const rootNavigation =
    useNavigation<
      CompositeNavigationProp<
        NativeStackNavigationProp<HomeStackParamList>,
        NativeStackNavigationProp<RootStackParamList>
      >
    >();

  const [item, setItem] = useState<DiscoveryItem>(route.params.item);
  const [logoFailed, setLogoFailed] = useState(false);
  const [sheetVisible, setSheetVisible] = useState(false);
  const [episodeHint, setEpisodeHint] = useState<string | undefined>(undefined);
  const [targetEpisode, setTargetEpisode] = useState<
    {seasonNumber: number; episodeNumber: number} | undefined
  >(undefined);
  const [sheetMessage, setSheetMessage] = useState<string | undefined>(
    undefined,
  );
  const [initialDubPrompt, setInitialDubPrompt] = useState<
    | {matchedPost: MatchedProviderPost; dubBuckets: DubBucketOption[]}
    | undefined
  >(undefined);
  const [instantPlayState, setInstantPlayState] = useState<{
    episodeKey: string;
    message: string;
  } | null>(null);
  const instantPlayAbortRef = useRef<AbortController | null>(null);
  const primaryActionRef = useRef<View>(null);
  const seasonScrollRef = useRef<ScrollView>(null);
  const castScrollRef = useRef<ScrollView>(null);
  const similarScrollRef = useRef<ScrollView>(null);
  const [synopsisExpanded, setSynopsisExpanded] = useState(false);
  const [trailerModalVisible, setTrailerModalVisible] = useState(false);
  const handledAutoIntentRef = useRef<string>('');

  const registerPrimaryFocus = useCallback(() => {
    if (!isTV) return;
    const handle = findNodeHandle(primaryActionRef.current);
    if (handle) {
      useTVNavigationStore.getState().setActiveScreenFocusHandle(handle);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      if (!isTV) return;
      registerPrimaryFocus();
      return () => {
        const handle = findNodeHandle(primaryActionRef.current);
        const store = useTVNavigationStore.getState();
        if (handle && store.activeScreenFocusHandle === handle) {
          store.setActiveScreenFocusHandle(null);
        }
      };
    }, [registerPrimaryFocus]),
  );
  const [selectedSeason, setSelectedSeason] = useState<number | null>(null);
  const [seasonEpisodesMap, setSeasonEpisodesMap] = useState<
    Record<number, DiscoveryEpisode[]>
  >({});
  const [episodesLoading, setEpisodesLoading] = useState(false);

  const watchList = useWatchListStore(state => state.watchList);
  const inWatchlist = useMemo(
    () => watchList.some(w => w.link === item.id),
    [item.id, watchList],
  );

  useEffect(() => {
    return () => {
      instantPlayAbortRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    instantPlayAbortRef.current?.abort();
    instantPlayAbortRef.current = null;
    setInstantPlayState(null);
    setItem(route.params.item);
    setLogoFailed(false);
    setSelectedSeason(null);
    setSeasonEpisodesMap({});
    setSynopsisExpanded(false);
    setEpisodeHint(undefined);
    setTargetEpisode(undefined);
    setSheetMessage(undefined);
    setInitialDubPrompt(undefined);

    const controller = new AbortController();
    getDiscoveryItemDetails(route.params.item, controller.signal)
      .then(enriched => {
        if (!controller.signal.aborted) {
          setItem(enriched);
          if (enriched.aioVideosBySeason) {
            setSeasonEpisodesMap(enriched.aioVideosBySeason);
          }
          if (enriched.seasons && enriched.seasons.length > 0) {
            const firstRegular =
              enriched.seasons.find(s => s.seasonNumber > 0) ??
              enriched.seasons[0];
            setSelectedSeason(firstRegular.seasonNumber);
          }
        }
      })
      .catch(() => {});
    return () => controller.abort();
  }, [route.params.item]);

  useEffect(() => {
    if (selectedSeason === null || item.mediaType === 'movie') return;
    const existing = seasonEpisodesMap[selectedSeason];
    const hasRichAio =
      existing && existing.length > 0 && existing.every(ep => ep.stillUrl);
    if (hasRichAio) return;

    let cancelled = false;
    const controller = new AbortController();
    setEpisodesLoading(!existing || existing.length === 0);

    fetchDiscoverySeasonEpisodes(item, selectedSeason, controller.signal)
      .then(episodes => {
        if (!cancelled && episodes.length > 0) {
          setSeasonEpisodesMap(prev => ({
            ...prev,
            [selectedSeason]: episodes,
          }));
        }
      })
      .catch(() => {})
      .then(() => {
        if (!cancelled) {
          setEpisodesLoading(false);
        }
      });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [item, seasonEpisodesMap, selectedSeason]);

  const handleToggleWatchlist = useCallback(() => {
    haptics.softSelect();
    const {collections, removeItem, setItemCollections} =
      useWatchListStore.getState();
    if (inWatchlist) {
      removeItem(item.id);
      showPrismToast({
        title: `Removed "${item.title}" from Watchlist`,
        variant: 'orange',
        icon: 'bookmark-minus-outline',
      });
    } else if (collections.length > 0) {
      setItemCollections(
        {
          title: item.title,
          poster: item.poster || item.backdrop || '',
          link: item.id,
          provider: item.source,
        },
        [collections[0].id],
      );
      showPrismToast({
        title: `Saved "${item.title}" to Watchlist`,
        variant: 'emerald',
        icon: 'bookmark-check',
      });
    }
  }, [inWatchlist, item.backdrop, item.id, item.poster, item.source, item.title]);

  const handleShare = useCallback(() => {
    haptics.lightTap();
    const tmdbLink =
      item.tmdbId && item.source === 'tmdb'
        ? `\nhttps://www.themoviedb.org/${item.mediaType === 'movie' ? 'movie' : 'tv'}/${item.tmdbId}`
        : item.imdbId
          ? `\nhttps://www.imdb.com/title/${item.imdbId}`
          : '';
    Share.share({
      message: `${item.title}${item.year ? ` (${item.year})` : ''}${tmdbLink}`,
    }).catch(() => {});
  }, [item.imdbId, item.mediaType, item.source, item.title, item.tmdbId, item.year]);

  const handleSelectMatch = useCallback(
    (match: MatchedProviderPost) => {
      setSheetVisible(false);
      openProviderInfoFallback(navigation, item, match);
    },
    [item, navigation],
  );

  const handlePlayResolved = useCallback(
    (streamParams: RootStackParamList['Player']) => {
      setSheetVisible(false);
      rootNavigation.navigate('Player', streamParams);
    },
    [rootNavigation],
  );

  const handleCancelInstantPlay = useCallback(() => {
    haptics.lightTap();
    instantPlayAbortRef.current?.abort();
    instantPlayAbortRef.current = null;
    setInstantPlayState(null);
  }, []);

  const handleOpenStreamsForTitle = useCallback(() => {
    setTargetEpisode(undefined);
    setEpisodeHint(undefined);
    setSheetMessage(undefined);
    setInitialDubPrompt(undefined);
    setSheetVisible(true);
  }, []);

  const handleFindEpisodeStreams = useCallback((ep: DiscoveryEpisode) => {
    haptics.lightTap();
    instantPlayAbortRef.current?.abort();
    instantPlayAbortRef.current = null;
    setInstantPlayState(null);
    setTargetEpisode({
      seasonNumber: ep.seasonNumber,
      episodeNumber: ep.episodeNumber,
    });
    setEpisodeHint(`S${ep.seasonNumber} E${ep.episodeNumber} · ${ep.name}`);
    setSheetMessage(undefined);
    setInitialDubPrompt(undefined);
    setSheetVisible(true);
  }, []);

  const handlePlayEpisode = useCallback(
    (ep: DiscoveryEpisode) => {
      haptics.lightTap();
      instantPlayAbortRef.current?.abort();
      const controller = new AbortController();
      instantPlayAbortRef.current = controller;

      const episodeKey = `${ep.seasonNumber}:${ep.episodeNumber}`;
      setInstantPlayState({
        episodeKey,
        message: `Finding S${ep.seasonNumber} E${ep.episodeNumber}...`,
      });

      resolveDiscoveryInstantPlayback({
        discoveryItem: item,
        installedProviders,
        priorityProviderKeys,
        seasonNumber: ep.seasonNumber,
        episodeNumber: ep.episodeNumber,
        signal: controller.signal,
        onStatus: message => {
          if (!controller.signal.aborted) {
            setInstantPlayState({episodeKey, message});
          }
        },
      })
        .then(result => {
          if (controller.signal.aborted || result.status === 'cancelled') {
            return;
          }
          setInstantPlayState(null);

          if (result.status === 'ready') {
            rootNavigation.navigate('Player', result.streamParams);
            return;
          }

          setTargetEpisode({
            seasonNumber: ep.seasonNumber,
            episodeNumber: ep.episodeNumber,
          });
          setEpisodeHint(`S${ep.seasonNumber} E${ep.episodeNumber} · ${ep.name}`);

          if (result.status === 'needs_dub_choice') {
            setSheetMessage(
              `Choose an audio track on ${result.matchedPost.providerName} to start playback.`,
            );
            setInitialDubPrompt({
              matchedPost: result.matchedPost,
              dubBuckets: result.dubBuckets,
            });
            setSheetVisible(true);
            return;
          }

          setInitialDubPrompt(undefined);
          setSheetMessage(result.reason);
          setSheetVisible(true);
        })
        .catch(() => {
          if (controller.signal.aborted) return;
          setInstantPlayState(null);
          setTargetEpisode({
            seasonNumber: ep.seasonNumber,
            episodeNumber: ep.episodeNumber,
          });
          setEpisodeHint(`S${ep.seasonNumber} E${ep.episodeNumber} · ${ep.name}`);
          setInitialDubPrompt(undefined);
          setSheetMessage(
            `Could not auto-play S${ep.seasonNumber} E${ep.episodeNumber}. Pick a source below.`,
          );
          setSheetVisible(true);
        });
    },
    [installedProviders, item, priorityProviderKeys, rootNavigation],
  );

  const handleOpenTrailer = useCallback(() => {
    haptics.lightTap();
    if (item.trailers && item.trailers.length > 0) {
      setTrailerModalVisible(true);
      return;
    }
    const ytFallback = `https://www.youtube.com/results?search_query=${encodeURIComponent(
      `${item.title} ${item.year || ''} official trailer`.trim(),
    )}`;
    Linking.openURL(ytFallback).catch(() => {});
  }, [item.title, item.trailers, item.year]);

  const handleOpenSimilar = useCallback(
    (sim: DiscoveryItem) => {
      navigation.push('DiscoveryDetails', {item: sim});
    },
    [navigation],
  );

  const activeEpisodes = useMemo(() => {
    if (selectedSeason === null) return [];
    return seasonEpisodesMap[selectedSeason] ?? [];
  }, [seasonEpisodesMap, selectedSeason]);

  useEffect(() => {
    const intentKey = `${route.params.item.id}:${Boolean(route.params.autoPlay)}:${Boolean(route.params.openTrailer)}:${route.params.targetEpisode ?? ''}`;
    if (handledAutoIntentRef.current === intentKey) return;
    if (route.params.openTrailer && item.trailers && item.trailers.length > 0) {
      handledAutoIntentRef.current = intentKey;
      setTrailerModalVisible(true);
      return;
    }
    if (route.params.autoPlay) {
      handledAutoIntentRef.current = intentKey;
      if (item.mediaType === 'movie') {
        setSheetVisible(true);
      } else if (route.params.targetEpisode) {
        const matched = activeEpisodes.find(
          ep => ep.episodeNumber === route.params.targetEpisode,
        );
        if (matched) {
          handlePlayEpisode(matched);
        } else {
          handlePlayEpisode({
            episodeNumber: route.params.targetEpisode,
            seasonNumber: selectedSeason ?? 1,
            name: `Episode ${route.params.targetEpisode}`,
          });
        }
      } else if (activeEpisodes.length > 0) {
        handlePlayEpisode(activeEpisodes[0]);
      }
    }
  }, [
    activeEpisodes,
    handlePlayEpisode,
    item.mediaType,
    item.trailers,
    route.params.autoPlay,
    route.params.item.id,
    route.params.openTrailer,
    route.params.targetEpisode,
    selectedSeason,
  ]);

  const validRating = sanitizeRating(item.rating);
  const yearNum = item.year ? Number(item.year) : NaN;
  const isUpcoming =
    !validRating &&
    Number.isFinite(yearNum) &&
    yearNum > new Date().getFullYear();

  const typeBadgeColor =
    item.mediaType === 'anime'
      ? ALTSTREAM_COLORS.accents.coralSoft
      : item.mediaType === 'series'
        ? ALTSTREAM_COLORS.accents.emeraldSoft
        : ALTSTREAM_COLORS.accents.skySoft;
  const typeBadgeText =
    item.mediaType === 'anime'
      ? ALTSTREAM_COLORS.accents.coralDeep
      : item.mediaType === 'series'
        ? ALTSTREAM_COLORS.accents.emeraldDeep
        : ALTSTREAM_COLORS.accents.skyDeep;

  const ambientTint = useMemo(
    () =>
      deriveAmbientTint({
        title: item.title,
        genres: item.genres,
        mediaType: item.mediaType,
      }),
    [item.genres, item.mediaType, item.title],
  );
  const resolvedLogoUrl = item.logoUrl || item.logo;

  const hasLongSynopsis = Boolean(item.overview && item.overview.length > 190);

  return (
    <TVFocusGuide
      autoFocus={true}
      trapFocusRight={true}
      trapFocusDown={true}
      style={{flex: 1, backgroundColor: ALTSTREAM_COLORS.canvas.alabaster}}>
      <StatusBar style="dark" />
      <AmbientMeshBackground
        washColors={ambientTint.washColors}
        orbTopColor={ambientTint.orbTopColor}
        orbMidColor={ambientTint.orbMidColor}
      />

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{
          paddingBottom: 48 + floatingTabBarInset,
        }}>
        {/* Rounded Full-Bleed Backdrop Header */}
        <View
          style={{
            height: isTV ? 390 : 316,
            borderBottomLeftRadius: 30,
            borderBottomRightRadius: 30,
            overflow: 'hidden',
            backgroundColor: ambientTint.accentSoft,
          }}>
          {item.backdrop || item.poster ? (
            <Image
              source={{uri: item.backdrop || item.poster}}
              resizeMode="cover"
              style={{width: '100%', height: '100%'}}
            />
          ) : null}
          <LinearGradient
            colors={ambientTint.backdropFade}
            locations={[0, 0.54, 1]}
            style={{position: 'absolute', inset: 0}}
          />

          {/* Floating Back, Watchlist, and Share Glass Circles */}
          <View
            style={{
              position: 'absolute',
              top: isTV ? 28 : insets.top + 10,
              left: 16,
              right: 16,
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
            }}>
            {isTV ? (
              <TVFocusable
                accessibilityRole="button"
                accessibilityLabel="Back"
                onPress={() => navigation.goBack()}
                focusBorderColor={focusBorderColor}
                borderRadius={22}
                style={{
                  width: 44,
                  height: 44,
                  borderRadius: 22,
                  backgroundColor: ALTSTREAM_GLASS.surfaceElevated,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}>
                <MaterialCommunityIcons
                  name="arrow-left"
                  size={22}
                  color={ALTSTREAM_COLORS.text.primary}
                />
              </TVFocusable>
            ) : (
              <FluidPressable
                accessibilityRole="button"
                accessibilityLabel="Back"
                sheenBorderRadius={22}
                onPress={() => navigation.goBack()}
                hapticPreset="lightTap"
                style={{
                  width: 44,
                  height: 44,
                  borderRadius: 22,
                  backgroundColor: ALTSTREAM_GLASS.surfaceElevated,
                  borderWidth: 1,
                  borderColor: ALTSTREAM_BORDERS.innerWhite,
                  alignItems: 'center',
                  justifyContent: 'center',
                  ...ALTSTREAM_SHADOWS.soft,
                }}>
                <MaterialCommunityIcons
                  name="arrow-left"
                  size={22}
                  color={ALTSTREAM_COLORS.text.primary}
                />
              </FluidPressable>
            )}

            <View style={{flexDirection: 'row', alignItems: 'center', gap: 8}}>
              {isTV ? (
                <>
                  <TVFocusable
                    registerScreenFocus={false}
                    onPress={handleToggleWatchlist}
                    focusBorderColor={focusBorderColor}
                    borderRadius={21}
                    accessibilityRole="button"
                    accessibilityLabel={inWatchlist ? 'Remove from Watchlist' : 'Add to Watchlist'}
                    style={{
                      width: 42,
                      height: 42,
                      borderRadius: 21,
                      backgroundColor: inWatchlist
                        ? ALTSTREAM_COLORS.accents.emeraldSoft
                        : ALTSTREAM_GLASS.surfaceElevated,
                      borderWidth: 1,
                      borderColor: inWatchlist
                        ? ALTSTREAM_COLORS.accents.emerald
                        : ALTSTREAM_BORDERS.innerWhite,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}>
                    <MaterialCommunityIcons
                      name={inWatchlist ? 'bookmark-check' : 'bookmark-plus-outline'}
                      size={20}
                      color={
                        inWatchlist
                          ? ALTSTREAM_COLORS.accents.emeraldDeep
                          : ALTSTREAM_COLORS.text.primary
                      }
                    />
                  </TVFocusable>
                  <TVFocusable
                    registerScreenFocus={false}
                    onPress={handleShare}
                    focusBorderColor={focusBorderColor}
                    borderRadius={21}
                    accessibilityRole="button"
                    accessibilityLabel="Share title"
                    style={{
                      width: 42,
                      height: 42,
                      borderRadius: 21,
                      backgroundColor: ALTSTREAM_GLASS.surfaceElevated,
                      borderWidth: 1,
                      borderColor: ALTSTREAM_BORDERS.innerWhite,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}>
                    <MaterialCommunityIcons
                      name="share-variant-outline"
                      size={19}
                      color={ALTSTREAM_COLORS.accents.skyDeep}
                    />
                  </TVFocusable>
                </>
              ) : (
                <>
                  <FluidPressable
                    onPress={handleToggleWatchlist}
                    hapticPreset="softSelect"
                    sheenBorderRadius={21}
                    accessibilityRole="button"
                    accessibilityLabel={inWatchlist ? 'Remove from Watchlist' : 'Add to Watchlist'}
                    style={{
                      width: 42,
                      height: 42,
                      borderRadius: 21,
                      backgroundColor: inWatchlist
                        ? ALTSTREAM_COLORS.accents.emeraldSoft
                        : ALTSTREAM_GLASS.surfaceElevated,
                      borderWidth: 1,
                      borderColor: inWatchlist
                        ? ALTSTREAM_COLORS.accents.emerald
                        : ALTSTREAM_BORDERS.innerWhite,
                      alignItems: 'center',
                      justifyContent: 'center',
                      ...ALTSTREAM_SHADOWS.soft,
                    }}>
                    <MaterialCommunityIcons
                      name={inWatchlist ? 'bookmark-check' : 'bookmark-plus-outline'}
                      size={20}
                      color={
                        inWatchlist
                          ? ALTSTREAM_COLORS.accents.emeraldDeep
                          : ALTSTREAM_COLORS.text.primary
                      }
                    />
                  </FluidPressable>

                  <FluidPressable
                    onPress={handleShare}
                    hapticPreset="lightTap"
                    sheenBorderRadius={21}
                    accessibilityRole="button"
                    accessibilityLabel="Share title"
                    style={{
                      width: 42,
                      height: 42,
                      borderRadius: 21,
                      backgroundColor: ALTSTREAM_GLASS.surfaceElevated,
                      borderWidth: 1,
                      borderColor: ALTSTREAM_BORDERS.innerWhite,
                      alignItems: 'center',
                      justifyContent: 'center',
                      ...ALTSTREAM_SHADOWS.soft,
                    }}>
                    <MaterialCommunityIcons
                      name="share-variant-outline"
                      size={19}
                      color={ALTSTREAM_COLORS.accents.skyDeep}
                    />
                  </FluidPressable>
                </>
              )}
            </View>
          </View>
        </View>

        {/* Main Content Block */}
        <View style={{paddingHorizontal: isTV ? 36 : 18, marginTop: isTV ? -104 : -78, gap: isTV ? 20 : 16, maxWidth: isTV ? 1140 : undefined, width: '100%', alignSelf: 'center'}}>
          <View style={{flexDirection: 'row', gap: isTV ? 24 : 16, alignItems: 'flex-end'}}>
            {/* Floating Poster Card */}
            <View
              style={{
                width: isTV ? 156 : 114,
                height: isTV ? 230 : 168,
                borderRadius: 20,
                overflow: 'hidden',
                backgroundColor: ambientTint.accentSoft,
                borderWidth: 2,
                borderColor: 'rgba(255, 255, 255, 0.96)',
                shadowColor: ambientTint.accent,
                shadowOffset: {width: 0, height: 10},
                shadowOpacity: 0.25,
                shadowRadius: 18,
                elevation: 10,
              }}>
              {item.poster ? (
                <Image
                  source={{uri: item.poster}}
                  resizeMode="cover"
                  style={{width: '100%', height: '100%'}}
                />
              ) : null}
            </View>

            {/* Transparent PNG Title Logo or Bold Typography + Tagline */}
            <View style={{flex: 1, gap: 7, paddingBottom: 4}}>
              {resolvedLogoUrl && !logoFailed ? (
                <View
                  style={{
                    alignSelf: 'flex-start',
                    maxWidth: '100%',
                    paddingHorizontal: 14,
                    paddingVertical: 10,
                    justifyContent: 'center',
                    alignItems: 'center',
                    position: 'relative',
                  }}>
                  {/* Feathered dark-slate radial scrim so white logos stay crisp against light glass */}
                  <View
                    pointerEvents="none"
                    style={{
                      position: 'absolute',
                      top: -5,
                      left: -8,
                      right: -8,
                      bottom: -5,
                      borderRadius: 999,
                      backgroundColor: 'rgba(15, 23, 42, 0.14)',
                    }}
                  />
                  <View
                    pointerEvents="none"
                    style={{
                      position: 'absolute',
                      top: 0,
                      left: -2,
                      right: -2,
                      bottom: 0,
                      borderRadius: 999,
                      backgroundColor: 'rgba(15, 23, 42, 0.24)',
                    }}
                  />
                  <View
                    pointerEvents="none"
                    style={{
                      position: 'absolute',
                      top: 5,
                      left: 6,
                      right: 6,
                      bottom: 5,
                      borderRadius: 999,
                      backgroundColor: 'rgba(15, 23, 42, 0.42)',
                    }}
                  />
                  <Image
                    source={{uri: resolvedLogoUrl}}
                    onError={() => setLogoFailed(true)}
                    resizeMode="contain"
                    style={{
                      width: 176,
                      maxWidth: '100%',
                      height: 54,
                      maxHeight: 60,
                    }}
                  />
                </View>
              ) : (
                <AppText
                  role="headlineSmallEmphasized"
                  numberOfLines={3}
                  style={{
                    color: ALTSTREAM_COLORS.text.primary,
                    fontWeight: '800',
                  }}>
                  {item.title}
                </AppText>
              )}
              {item.tagline ? (
                <AppText
                  role="labelMedium"
                  numberOfLines={2}
                  style={{
                    color: ALTSTREAM_COLORS.accents.skyDeep,
                    fontStyle: 'italic',
                    fontWeight: '600',
                  }}>
                  "{item.tagline}"
                </AppText>
              ) : item.originalTitle ? (
                <AppText
                  role="labelMedium"
                  numberOfLines={1}
                  style={{color: ALTSTREAM_COLORS.text.secondary}}>
                  {item.originalTitle}
                </AppText>
              ) : null}

              <View
                style={{
                  flexDirection: 'row',
                  flexWrap: 'wrap',
                  alignItems: 'center',
                  gap: 6,
                }}>
                {validRating ? (
                  <View
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 4,
                      backgroundColor: ALTSTREAM_COLORS.accents.amberSoft,
                      borderColor: 'rgba(245, 158, 11, 0.36)',
                      borderWidth: 1,
                      borderRadius: 999,
                      paddingHorizontal: 9,
                      paddingVertical: 4,
                    }}>
                    <MaterialCommunityIcons
                      name="star"
                      size={14}
                      color={ALTSTREAM_COLORS.accents.amber}
                    />
                    <AppText
                      role="labelSmall"
                      style={{
                        color: ALTSTREAM_COLORS.accents.amberDeep,
                        fontWeight: '800',
                      }}>
                      {validRating}
                    </AppText>
                  </View>
                ) : isUpcoming ? (
                  <View
                    style={{
                      backgroundColor: ALTSTREAM_COLORS.accents.coralSoft,
                      borderColor: 'rgba(244, 63, 94, 0.36)',
                      borderWidth: 1,
                      borderRadius: 999,
                      paddingHorizontal: 9,
                      paddingVertical: 4,
                    }}>
                    <AppText
                      role="labelSmall"
                      style={{
                        color: ALTSTREAM_COLORS.accents.coralDeep,
                        fontWeight: '800',
                      }}>
                      Upcoming
                    </AppText>
                  </View>
                ) : null}

                <View
                  style={{
                    backgroundColor: typeBadgeColor,
                    borderRadius: 999,
                    paddingHorizontal: 9,
                    paddingVertical: 4,
                  }}>
                  <AppText
                    role="labelSmall"
                    style={{
                      color: typeBadgeText,
                      fontWeight: '800',
                      textTransform: 'uppercase',
                    }}>
                    {item.mediaType}
                  </AppText>
                </View>

                {item.certification ? (
                  <View
                    style={{
                      backgroundColor: ALTSTREAM_COLORS.accents.coralSoft,
                      borderWidth: 1,
                      borderColor: 'rgba(244, 63, 94, 0.3)',
                      borderRadius: 999,
                      paddingHorizontal: 8,
                      paddingVertical: 4,
                    }}>
                    <AppText
                      role="labelSmall"
                      style={{
                        color: ALTSTREAM_COLORS.accents.coralDeep,
                        fontWeight: '800',
                      }}>
                      {item.certification}
                    </AppText>
                  </View>
                ) : null}

                {item.year ? (
                  <View
                    style={{
                      backgroundColor: ALTSTREAM_GLASS.surfaceElevated,
                      borderWidth: 1,
                      borderColor: ALTSTREAM_BORDERS.subtleSlate,
                      borderRadius: 999,
                      paddingHorizontal: 9,
                      paddingVertical: 4,
                    }}>
                    <AppText
                      role="labelSmall"
                      style={{
                        color: ALTSTREAM_COLORS.text.primary,
                        fontWeight: '700',
                      }}>
                      {item.year}
                    </AppText>
                  </View>
                ) : null}

                {item.runtime ? (
                  <AppText
                    role="labelSmall"
                    style={{color: ALTSTREAM_COLORS.text.secondary, fontWeight: '700'}}>
                    • {item.runtime}
                  </AppText>
                ) : null}
              </View>
            </View>
          </View>

          {/* Genre Chips */}
          {item.genres && item.genres.length > 0 ? (
            <View style={{flexDirection: 'row', flexWrap: 'wrap', gap: 7}}>
              {item.genres.slice(0, 6).map((genre, index) => {
                const tone = GENRE_TONES[index % GENRE_TONES.length];
                return (
                  <View
                    key={genre}
                    style={{
                      backgroundColor: tone.bg,
                      borderColor: tone.border,
                      borderWidth: 1,
                      borderRadius: 999,
                      paddingHorizontal: 11,
                      paddingVertical: 5,
                    }}>
                    <AppText
                      role="labelSmall"
                      style={{color: tone.text, fontWeight: '700'}}>
                      {genre}
                    </AppText>
                  </View>
                );
              })}
            </View>
          ) : null}

          {/* Action Row: Find Streams + Trailer + Watchlist */}
          <View style={{gap: 10}}>
            {isTV ? (
              <TVFocusable
                ref={primaryActionRef}
                onLayout={registerPrimaryFocus}
                hasTVPreferredFocus={true}
                registerScreenFocus={true}
                accessibilityRole="button"
                accessibilityLabel="Find Streams"
                onPress={handleOpenStreamsForTitle}
                focusBorderColor={focusBorderColor}
                borderRadius={999}
                style={{
                  borderRadius: 999,
                  overflow: 'hidden',
                }}>
                <LinearGradient
                  colors={[...ALTSTREAM_GRADIENTS.ocean.colors]}
                  start={{x: 0, y: 0}}
                  end={{x: 1, y: 0}}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 10,
                    paddingVertical: 15,
                    paddingHorizontal: 22,
                  }}>
                  <MaterialCommunityIcons
                    name="radar"
                    size={22}
                    color="#FFFFFF"
                  />
                  <AppText
                    role="titleSmall"
                    style={{color: '#FFFFFF', fontWeight: '800'}}>
                    Find Streams
                  </AppText>
                </LinearGradient>
              </TVFocusable>
            ) : (
              <FluidPressable
                accessibilityRole="button"
                accessibilityLabel="Find Streams"
                onPress={handleOpenStreamsForTitle}
                hapticPreset="lightTap"
                sheenBorderRadius={999}
                style={{
                  borderRadius: 999,
                  overflow: 'hidden',
                  borderWidth: 1,
                  borderColor: 'rgba(255, 255, 255, 0.78)',
                  ...ALTSTREAM_SHADOWS.sky,
                }}>
                <LinearGradient
                  colors={['#0EA5E9', '#10B981']}
                  start={{x: 0, y: 0}}
                  end={{x: 1, y: 0}}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 10,
                    paddingVertical: 15,
                    paddingHorizontal: 22,
                  }}>
                  <MaterialCommunityIcons
                    name="radar"
                    size={22}
                    color="#FFFFFF"
                  />
                  <AppText
                    role="titleSmall"
                    style={{color: '#FFFFFF', fontWeight: '800'}}>
                    Find Streams
                  </AppText>
                </LinearGradient>
              </FluidPressable>
            )}

            <View style={{flexDirection: 'row', gap: 10}}>
              {item.trailers && item.trailers.length > 0 ? (
                isTV ? (
                  <TVFocusable
                    registerScreenFocus={false}
                    onPress={handleOpenTrailer}
                    focusBorderColor={focusBorderColor}
                    borderRadius={999}
                    accessibilityRole="button"
                    accessibilityLabel="Watch Trailer"
                    style={{
                      flex: 1,
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 7,
                      paddingVertical: 11,
                      paddingHorizontal: 14,
                      borderRadius: 999,
                      backgroundColor: ALTSTREAM_COLORS.accents.amberSoft,
                      borderWidth: 1,
                      borderColor: 'rgba(245, 158, 11, 0.4)',
                    }}>
                    <MaterialCommunityIcons
                      name="youtube"
                      size={19}
                      color={ALTSTREAM_COLORS.accents.coral}
                    />
                    <AppText
                      role="labelLarge"
                      style={{
                        color: ALTSTREAM_COLORS.accents.amberDeep,
                        fontWeight: '800',
                      }}>
                      Trailer
                    </AppText>
                  </TVFocusable>
                ) : (
                  <FluidPressable
                    onPress={handleOpenTrailer}
                    hapticPreset="softSelect"
                    sheenBorderRadius={999}
                    containerStyle={{flex: 1}}
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 7,
                      paddingVertical: 11,
                      paddingHorizontal: 14,
                      borderRadius: 999,
                      backgroundColor: ALTSTREAM_COLORS.accents.amberSoft,
                      borderWidth: 1,
                      borderColor: 'rgba(245, 158, 11, 0.4)',
                    }}>
                    <MaterialCommunityIcons
                      name="youtube"
                      size={19}
                      color={ALTSTREAM_COLORS.accents.coral}
                    />
                    <AppText
                      role="labelLarge"
                      style={{
                        color: ALTSTREAM_COLORS.accents.amberDeep,
                        fontWeight: '800',
                      }}>
                      Trailer
                    </AppText>
                  </FluidPressable>
                )
              ) : null}

              {isTV ? (
                <TVFocusable
                  registerScreenFocus={false}
                  onPress={handleToggleWatchlist}
                  focusBorderColor={focusBorderColor}
                  borderRadius={999}
                  accessibilityRole="button"
                  accessibilityLabel={inWatchlist ? 'Remove from Watchlist' : 'Add to Watchlist'}
                  style={{
                    flex: 1,
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 7,
                    paddingVertical: 11,
                    paddingHorizontal: 14,
                    borderRadius: 999,
                    backgroundColor: inWatchlist
                      ? ALTSTREAM_COLORS.accents.emeraldSoft
                      : ALTSTREAM_GLASS.surfaceElevated,
                    borderWidth: 1,
                    borderColor: inWatchlist
                      ? ALTSTREAM_COLORS.accents.emerald
                      : ALTSTREAM_BORDERS.subtleSlate,
                  }}>
                  <MaterialCommunityIcons
                    name={inWatchlist ? 'check-circle' : 'plus-circle-outline'}
                    size={18}
                    color={
                      inWatchlist
                        ? ALTSTREAM_COLORS.accents.emeraldDeep
                        : ALTSTREAM_COLORS.text.primary
                    }
                  />
                  <AppText
                    role="labelLarge"
                    style={{
                      color: inWatchlist
                        ? ALTSTREAM_COLORS.accents.emeraldDeep
                        : ALTSTREAM_COLORS.text.primary,
                      fontWeight: '800',
                    }}>
                    {inWatchlist ? 'In Watchlist' : 'Watchlist'}
                  </AppText>
                </TVFocusable>
              ) : (
                <FluidPressable
                  onPress={handleToggleWatchlist}
                  hapticPreset="softSelect"
                  sheenBorderRadius={999}
                  containerStyle={{flex: 1}}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 7,
                    paddingVertical: 11,
                    paddingHorizontal: 14,
                    borderRadius: 999,
                    backgroundColor: inWatchlist
                      ? ALTSTREAM_COLORS.accents.emeraldSoft
                      : ALTSTREAM_GLASS.surfaceElevated,
                    borderWidth: 1,
                    borderColor: inWatchlist
                      ? ALTSTREAM_COLORS.accents.emerald
                      : ALTSTREAM_BORDERS.subtleSlate,
                  }}>
                  <MaterialCommunityIcons
                    name={inWatchlist ? 'check-circle' : 'plus-circle-outline'}
                    size={18}
                    color={
                      inWatchlist
                        ? ALTSTREAM_COLORS.accents.emeraldDeep
                        : ALTSTREAM_COLORS.text.primary
                    }
                  />
                  <AppText
                    role="labelLarge"
                    style={{
                      color: inWatchlist
                        ? ALTSTREAM_COLORS.accents.emeraldDeep
                        : ALTSTREAM_COLORS.text.primary,
                      fontWeight: '800',
                    }}>
                    {inWatchlist ? 'In Watchlist' : 'Watchlist'}
                  </AppText>
                </FluidPressable>
              )}
            </View>

            <AppText
              role="labelSmall"
              style={{
                color: ALTSTREAM_COLORS.text.secondary,
                textAlign: 'center',
              }}>
              Searches {installedProviders.length} installed provider
              {installedProviders.length === 1 ? '' : 's'} in parallel (priority
              providers first)
            </AppText>
          </View>

          {/* Expandable Synopsis Card */}
          {item.overview || item.director ? (
            <GlassSurface
              tone="elevated"
              radius={22}
              shadowTone="soft"
              contentStyle={{padding: 16, gap: 8}}>
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                }}>
                <AppText
                  role="titleSmall"
                  style={{
                    color: ALTSTREAM_COLORS.text.primary,
                    fontWeight: '800',
                  }}>
                  Overview
                </AppText>
                {item.status ? (
                  <View
                    style={{
                      paddingHorizontal: 9,
                      paddingVertical: 3,
                      borderRadius: 999,
                      backgroundColor: ALTSTREAM_COLORS.accents.emeraldSoft,
                    }}>
                    <AppText
                      role="labelSmall"
                      style={{
                        color: ALTSTREAM_COLORS.accents.emeraldDeep,
                        fontWeight: '700',
                      }}>
                      {item.status}
                    </AppText>
                  </View>
                ) : null}
              </View>
              {item.overview ? (
                <>
                  <AppText
                    role="bodyMedium"
                    numberOfLines={synopsisExpanded ? undefined : 4}
                    style={{
                      color: ALTSTREAM_COLORS.text.secondary,
                      lineHeight: 21,
                    }}>
                    {item.overview}
                  </AppText>
                  {hasLongSynopsis ? (
                    isTV ? (
                      <TVFocusable
                        registerScreenFocus={false}
                        onPress={() => setSynopsisExpanded(prev => !prev)}
                        focusBorderColor={focusBorderColor}
                        borderRadius={999}
                        accessibilityRole="button"
                        accessibilityLabel={synopsisExpanded ? 'Show less synopsis' : 'Read more synopsis'}
                        style={{alignSelf: 'flex-start', paddingHorizontal: 8, paddingVertical: 4}}>
                        <AppText
                          role="labelMedium"
                          style={{
                            color: ALTSTREAM_COLORS.accents.skyDeep,
                            fontWeight: '800',
                          }}>
                          {synopsisExpanded ? 'Show less' : 'Read more'}
                        </AppText>
                      </TVFocusable>
                    ) : (
                      <FluidPressable
                        onPress={() => setSynopsisExpanded(prev => !prev)}
                        hapticPreset="lightTap"
                        style={{alignSelf: 'flex-start', paddingVertical: 2}}>
                        <AppText
                          role="labelMedium"
                          style={{
                            color: ALTSTREAM_COLORS.accents.skyDeep,
                            fontWeight: '800',
                          }}>
                          {synopsisExpanded ? 'Show less' : 'Read more'}
                        </AppText>
                      </FluidPressable>
                    )
                  ) : null}
                </>
              ) : null}
              {item.director ? (
                <AppText
                  role="labelMedium"
                  style={{color: ALTSTREAM_COLORS.text.secondary, marginTop: 2}}>
                  {item.mediaType === 'movie' ? 'Directed by ' : 'Created by '}
                  <AppText
                    role="labelMedium"
                    style={{
                      color: ALTSTREAM_COLORS.text.primary,
                      fontWeight: '800',
                    }}>
                    {item.director}
                  </AppText>
                </AppText>
              ) : null}
            </GlassSurface>
          ) : null}

          {/* Seasons & Rich Episodes Section (Series / Anime) */}
          {item.seasons && item.seasons.length > 0 ? (
            <GlassSurface
              tone="elevated"
              radius={22}
              shadowTone="soft"
              contentStyle={{padding: 16, gap: 12}}>
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                }}>
                <AppText
                  role="titleSmall"
                  style={{
                    color: ALTSTREAM_COLORS.text.primary,
                    fontWeight: '800',
                  }}>
                  Episodes
                </AppText>
                <AppText
                  role="labelSmall"
                  style={{
                    color: ALTSTREAM_COLORS.accents.emeraldDeep,
                    fontWeight: '700',
                  }}>
                  {item.seasons.length} Season
                  {item.seasons.length === 1 ? '' : 's'}
                </AppText>
              </View>

              <ScrollView
                ref={seasonScrollRef}
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{gap: 8}}>
                {item.seasons.map((season, sIdx) => {
                  const active = selectedSeason === season.seasonNumber;
                  if (isTV) {
                    return (
                      <TVFocusable
                        key={season.seasonNumber}
                        registerScreenFocus={false}
                        onPress={() => setSelectedSeason(season.seasonNumber)}
                        onFocus={() => {
                          seasonScrollRef.current?.scrollTo({
                            x: Math.max(0, sIdx * 124 - 140),
                            animated: true,
                          });
                        }}
                        focusBorderColor={focusBorderColor}
                        borderRadius={999}
                        accessibilityRole="button"
                        accessibilityLabel={`Select ${season.name}`}
                        style={{
                          paddingHorizontal: 14,
                          paddingVertical: 8,
                          borderRadius: 999,
                          backgroundColor: active
                            ? ALTSTREAM_COLORS.accents.skySoft
                            : 'rgba(248, 250, 252, 0.9)',
                          borderWidth: 1,
                          borderColor: active
                            ? ALTSTREAM_COLORS.accents.sky
                            : ALTSTREAM_BORDERS.subtleSlate,
                        }}>
                        <AppText
                          role="labelMedium"
                          style={{
                            color: active
                              ? ALTSTREAM_COLORS.accents.skyDeep
                              : ALTSTREAM_COLORS.text.secondary,
                            fontWeight: active ? '800' : '600',
                          }}>
                          {season.name} ({season.episodeCount})
                        </AppText>
                      </TVFocusable>
                    );
                  }
                  return (
                    <FluidPressable
                      key={season.seasonNumber}
                      onPress={() => setSelectedSeason(season.seasonNumber)}
                      hapticPreset="softSelect"
                      sheenBorderRadius={999}
                      style={{
                        paddingHorizontal: 14,
                        paddingVertical: 8,
                        borderRadius: 999,
                        backgroundColor: active
                          ? ALTSTREAM_COLORS.accents.skySoft
                          : 'rgba(248, 250, 252, 0.9)',
                        borderWidth: 1,
                        borderColor: active
                          ? ALTSTREAM_COLORS.accents.sky
                          : ALTSTREAM_BORDERS.subtleSlate,
                      }}>
                      <AppText
                        role="labelMedium"
                        style={{
                          color: active
                            ? ALTSTREAM_COLORS.accents.skyDeep
                            : ALTSTREAM_COLORS.text.secondary,
                          fontWeight: active ? '800' : '600',
                        }}>
                        {season.name} ({season.episodeCount})
                      </AppText>
                    </FluidPressable>
                  );
                })}
              </ScrollView>

              {episodesLoading ? (
                <PrismEpisodeRowSkeleton count={4} />
              ) : activeEpisodes.length > 0 ? (
                <View style={{gap: 10}}>
                  {activeEpisodes.map(ep => {
                    const epKey = `${ep.seasonNumber}:${ep.episodeNumber}`;
                    const isInstantResolving =
                      instantPlayState?.episodeKey === epKey;
                    const episodeInnerContent = (
                      <>
                        {/* 16:9 Landscape Thumbnail + Play Overlay */}
                        <View
                          style={{
                            width: 118,
                            aspectRatio: 16 / 9,
                            borderRadius: 12,
                            overflow: 'hidden',
                            backgroundColor: '#E2E8F0',
                            alignItems: 'center',
                            justifyContent: 'center',
                          }}>
                          {ep.stillUrl ? (
                            <Image
                              source={{uri: ep.stillUrl}}
                              resizeMode="cover"
                              style={{width: '100%', height: '100%'}}
                            />
                          ) : (
                            <MaterialCommunityIcons
                              name="filmstrip"
                              size={24}
                              color={ALTSTREAM_COLORS.text.muted}
                            />
                          )}
                          <View
                            style={{
                              position: 'absolute',
                              width: 30,
                              height: 30,
                              borderRadius: 15,
                              backgroundColor: 'rgba(15, 23, 42, 0.68)',
                              borderWidth: 1,
                              borderColor: 'rgba(255, 255, 255, 0.6)',
                              alignItems: 'center',
                              justifyContent: 'center',
                            }}>
                            {isInstantResolving ? (
                              <ActivityIndicator size="small" color="#FFFFFF" />
                            ) : (
                              <MaterialCommunityIcons
                                name="play"
                                size={17}
                                color="#FFFFFF"
                              />
                            )}
                          </View>
                        </View>

                        <View style={{flex: 1, gap: 4}}>
                          <AppText
                            role="labelLarge"
                            numberOfLines={2}
                            style={{
                              color: ALTSTREAM_COLORS.text.primary,
                              fontWeight: '800',
                            }}>
                            E{ep.episodeNumber} • {ep.name}
                          </AppText>

                          {ep.runtime || ep.airDate || ep.rating ? (
                            <View
                              style={{
                                flexDirection: 'row',
                                flexWrap: 'wrap',
                                alignItems: 'center',
                                gap: 6,
                              }}>
                              {ep.runtime ? (
                                <AppText
                                  role="labelSmall"
                                  style={{
                                    color: ALTSTREAM_COLORS.accents.skyDeep,
                                    fontWeight: '700',
                                  }}>
                                  {ep.runtime}
                                </AppText>
                              ) : null}
                              {sanitizeRating(ep.rating) ? (
                                <AppText
                                  role="labelSmall"
                                  style={{
                                    color: ALTSTREAM_COLORS.accents.amberDeep,
                                    fontWeight: '700',
                                  }}>
                                  ★ {sanitizeRating(ep.rating)}
                                </AppText>
                              ) : null}
                              {ep.airDate ? (
                                <AppText
                                  role="labelSmall"
                                  style={{color: ALTSTREAM_COLORS.text.muted}}>
                                  {ep.airDate}
                                </AppText>
                              ) : null}
                            </View>
                          ) : null}

                          {ep.overview ? (
                            <AppText
                              role="bodySmall"
                              numberOfLines={3}
                              style={{
                                color: ALTSTREAM_COLORS.text.secondary,
                                lineHeight: 16,
                              }}>
                              {ep.overview}
                            </AppText>
                          ) : null}
                        </View>
                      </>
                    );

                    if (isTV) {
                      return (
                        <View
                          key={epKey}
                          style={{
                            flexDirection: 'row',
                            gap: 10,
                            alignItems: 'center',
                          }}>
                          <TVFocusable
                            registerScreenFocus={false}
                            onPress={() => handlePlayEpisode(ep)}
                            focusBorderColor={focusBorderColor}
                            borderRadius={18}
                            accessibilityRole="button"
                            accessibilityLabel={`Play S${ep.seasonNumber} E${ep.episodeNumber} ${ep.name}`}
                            style={{
                              flex: 1,
                              flexDirection: 'row',
                              gap: 12,
                              padding: 10,
                              borderRadius: 18,
                              backgroundColor: isInstantResolving
                                ? ALTSTREAM_COLORS.accents.skySoft
                                : 'rgba(248, 250, 252, 0.92)',
                              borderWidth: 1,
                              borderColor: isInstantResolving
                                ? ALTSTREAM_COLORS.accents.sky
                                : ALTSTREAM_BORDERS.subtleSlate,
                              alignItems: 'center',
                            }}>
                            {episodeInnerContent}
                          </TVFocusable>
                          <TVFocusable
                            registerScreenFocus={false}
                            onPress={() => handleFindEpisodeStreams(ep)}
                            focusBorderColor={focusBorderColor}
                            borderRadius={999}
                            accessibilityRole="button"
                            accessibilityLabel={`Open sources for S${ep.seasonNumber} E${ep.episodeNumber}`}
                            style={{
                              flexDirection: 'row',
                              alignItems: 'center',
                              gap: 4,
                              paddingHorizontal: 12,
                              paddingVertical: 10,
                              borderRadius: 999,
                              backgroundColor: ALTSTREAM_GLASS.surfaceElevated,
                              borderWidth: 1,
                              borderColor: ALTSTREAM_BORDERS.sky,
                            }}>
                            <MaterialCommunityIcons
                              name="tune-variant"
                              size={14}
                              color={ALTSTREAM_COLORS.accents.skyDeep}
                            />
                            <AppText
                              role="labelSmall"
                              style={{
                                color: ALTSTREAM_COLORS.accents.skyDeep,
                                fontWeight: '800',
                              }}>
                              Sources
                            </AppText>
                          </TVFocusable>
                        </View>
                      );
                    }

                    return (
                      <FluidPressable
                        key={epKey}
                        onPress={() => handlePlayEpisode(ep)}
                        hapticPreset="lightTap"
                        pressScale={0.985}
                        sheenBorderRadius={18}
                        accessibilityRole="button"
                        accessibilityLabel={`Play S${ep.seasonNumber} E${ep.episodeNumber} ${ep.name}`}
                        style={{
                          flexDirection: 'row',
                          gap: 12,
                          padding: 10,
                          borderRadius: 18,
                          backgroundColor: isInstantResolving
                            ? ALTSTREAM_COLORS.accents.skySoft
                            : 'rgba(248, 250, 252, 0.92)',
                          borderWidth: 1,
                          borderColor: isInstantResolving
                            ? ALTSTREAM_COLORS.accents.sky
                            : ALTSTREAM_BORDERS.subtleSlate,
                          alignItems: 'center',
                        }}>
                        {episodeInnerContent}

                        {/* Frosted-Glass Sources Pill */}
                        <FluidPressable
                          onPress={event => {
                            event?.stopPropagation?.();
                            handleFindEpisodeStreams(ep);
                          }}
                          hapticPreset="lightTap"
                          sheenBorderRadius={999}
                          accessibilityRole="button"
                          accessibilityLabel={`Open sources for S${ep.seasonNumber} E${ep.episodeNumber}`}
                          style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            gap: 4,
                            paddingHorizontal: 10,
                            paddingVertical: 7,
                            borderRadius: 999,
                            backgroundColor: ALTSTREAM_GLASS.surfaceElevated,
                            borderWidth: 1,
                            borderColor: ALTSTREAM_BORDERS.sky,
                            ...ALTSTREAM_SHADOWS.soft,
                          }}>
                          <MaterialCommunityIcons
                            name="tune-variant"
                            size={13}
                            color={ALTSTREAM_COLORS.accents.skyDeep}
                          />
                          <AppText
                            role="labelSmall"
                            style={{
                              color: ALTSTREAM_COLORS.accents.skyDeep,
                              fontWeight: '800',
                            }}>
                            Sources
                          </AppText>
                        </FluidPressable>
                      </FluidPressable>
                    );
                  })}
                </View>
              ) : (
                <AppText
                  role="bodySmall"
                  style={{color: ALTSTREAM_COLORS.text.muted}}>
                  Episode details are not listed for this season yet.
                </AppText>
              )}
            </GlassSurface>
          ) : null}

          {/* Cast & Crew Rail */}
          {item.cast && item.cast.length > 0 ? (
            <View style={{gap: 10}}>
              <AppText
                role="titleSmall"
                style={{
                  color: ALTSTREAM_COLORS.text.primary,
                  fontWeight: '800',
                }}>
                Cast & Crew
              </AppText>
              <ScrollView
                ref={castScrollRef}
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{gap: 10}}>
                {item.cast.map((member, cIdx) => {
                  const castCardContent = (
                    <>
                      <View
                        style={{
                          width: 64,
                          height: 64,
                          borderRadius: 32,
                          overflow: 'hidden',
                          backgroundColor: '#E2E8F0',
                          alignItems: 'center',
                          justifyContent: 'center',
                          borderWidth: 2,
                          borderColor: ALTSTREAM_BORDERS.sky,
                        }}>
                        {member.profileUrl ? (
                          <Image
                            source={{uri: member.profileUrl}}
                            resizeMode="cover"
                            style={{width: '100%', height: '100%'}}
                          />
                        ) : (
                          <MaterialCommunityIcons
                            name="account"
                            size={28}
                            color={ALTSTREAM_COLORS.text.muted}
                          />
                        )}
                      </View>
                      <AppText
                        role="labelSmall"
                        numberOfLines={2}
                        style={{
                          color: ALTSTREAM_COLORS.text.primary,
                          fontWeight: '800',
                          textAlign: 'center',
                        }}>
                        {member.name}
                      </AppText>
                      {member.character ? (
                        <AppText
                          role="labelSmall"
                          numberOfLines={1}
                          style={{
                            color: ALTSTREAM_COLORS.text.muted,
                            textAlign: 'center',
                          }}>
                          {member.character}
                        </AppText>
                      ) : null}
                    </>
                  );

                  if (isTV) {
                    return (
                      <TVFocusable
                        key={member.id}
                        registerScreenFocus={false}
                        onPress={() => {}}
                        onFocus={() => {
                          castScrollRef.current?.scrollTo({
                            x: Math.max(0, cIdx * 106 - 140),
                            animated: true,
                          });
                        }}
                        focusBorderColor={focusBorderColor}
                        borderRadius={18}
                        accessibilityRole="button"
                        accessibilityLabel={member.character ? `${member.name} as ${member.character}` : member.name}
                        style={{
                          width: 96,
                          padding: 8,
                          borderRadius: 18,
                          backgroundColor: ALTSTREAM_GLASS.surfaceElevated,
                          borderWidth: 1,
                          borderColor: ALTSTREAM_BORDERS.hairlineWhite,
                          alignItems: 'center',
                          gap: 6,
                        }}>
                        {castCardContent}
                      </TVFocusable>
                    );
                  }

                  return (
                    <View
                      key={member.id}
                      style={{
                        width: 96,
                        padding: 8,
                        borderRadius: 18,
                        backgroundColor: ALTSTREAM_GLASS.surfaceElevated,
                        borderWidth: 1,
                        borderColor: ALTSTREAM_BORDERS.hairlineWhite,
                        alignItems: 'center',
                        gap: 6,
                        ...ALTSTREAM_SHADOWS.soft,
                      }}>
                      {castCardContent}
                    </View>
                  );
                })}
              </ScrollView>
            </View>
          ) : null}

          {/* More Like This Rail */}
          {item.similar && item.similar.length > 0 ? (
            <View style={{gap: 10}}>
              <AppText
                role="titleSmall"
                style={{
                  color: ALTSTREAM_COLORS.text.primary,
                  fontWeight: '800',
                }}>
                More Like This
              </AppText>
              <ScrollView
                ref={similarScrollRef}
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{gap: 12}}>
                {item.similar.map((sim, simIdx) =>
                  isTV ? (
                    <TVFocusable
                      key={sim.id}
                      registerScreenFocus={false}
                      onPress={() => handleOpenSimilar(sim)}
                      onFocus={() => {
                        similarScrollRef.current?.scrollTo({
                          x: Math.max(0, simIdx * 128 - 140),
                          animated: true,
                        });
                      }}
                      focusBorderColor={focusBorderColor}
                      borderRadius={18}
                      accessibilityRole="button"
                      accessibilityLabel={`Open ${sim.title}`}
                      style={{
                        width: 116,
                        gap: 6,
                      }}>
                      <View
                        style={{
                          width: 116,
                          height: 168,
                          borderRadius: 18,
                          overflow: 'hidden',
                          backgroundColor: '#E2E8F0',
                          borderWidth: 1,
                          borderColor: ALTSTREAM_BORDERS.hairlineWhite,
                        }}>
                        {sim.poster ? (
                          <Image
                            source={{uri: sim.poster}}
                            resizeMode="cover"
                            style={{width: '100%', height: '100%'}}
                          />
                        ) : null}
                      </View>
                      <AppText
                        role="labelMedium"
                        numberOfLines={2}
                        style={{
                          color: ALTSTREAM_COLORS.text.primary,
                          fontWeight: '700',
                        }}>
                        {sim.title}
                      </AppText>
                    </TVFocusable>
                  ) : (
                    <FluidPressable
                      key={sim.id}
                      onPress={() => handleOpenSimilar(sim)}
                      onLongPress={() => {
                        haptics.mediumImpact();
                        useTitlePreviewStore.getState().showPreview({
                          peek: {
                            title: sim.title,
                            poster: sim.poster,
                            backdrop: sim.backdrop || sim.poster,
                            year: sim.year,
                            rating: sim.rating,
                            mediaType: sim.mediaType,
                            overview: sim.overview,
                            link: sim.id,
                            provider: sim.source,
                            discoveryItem: sim,
                          },
                          dismissOnRelease: false,
                          onOpenDetails: () => handleOpenSimilar(sim),
                        });
                      }}
                      hapticPreset="lightTap"
                      sheenBorderRadius={18}
                      style={{
                        width: 116,
                        gap: 6,
                      }}>
                      <View
                        style={{
                          width: 116,
                          height: 168,
                          borderRadius: 18,
                          overflow: 'hidden',
                          backgroundColor: '#E2E8F0',
                          borderWidth: 1,
                          borderColor: ALTSTREAM_BORDERS.hairlineWhite,
                          ...ALTSTREAM_SHADOWS.soft,
                        }}>
                        {sim.poster ? (
                          <Image
                            source={{uri: sim.poster}}
                            resizeMode="cover"
                            style={{width: '100%', height: '100%'}}
                          />
                        ) : null}
                      </View>
                      <AppText
                        role="labelMedium"
                        numberOfLines={2}
                        style={{
                          color: ALTSTREAM_COLORS.text.primary,
                          fontWeight: '700',
                        }}>
                        {sim.title}
                      </AppText>
                    </FluidPressable>
                  ),
                )}
              </ScrollView>
            </View>
          ) : null}
        </View>
      </ScrollView>

      {instantPlayState ? (
        <View
          pointerEvents="box-none"
          style={{
            position: 'absolute',
            left: 16,
            right: 16,
            bottom: Math.max(16, floatingTabBarInset + 14),
            zIndex: 30,
          }}>
          <GlassSurface
            tone="elevated"
            radius={22}
            shadowTone="sky"
            style={{
              borderWidth: 1.5,
              borderColor: ALTSTREAM_BORDERS.innerWhite,
            }}
            contentStyle={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 12,
              paddingHorizontal: 14,
              paddingVertical: 12,
            }}>
            <View
              style={{
                width: 34,
                height: 34,
                borderRadius: 17,
                backgroundColor: ALTSTREAM_COLORS.accents.skySoft,
                borderWidth: 1,
                borderColor: ALTSTREAM_BORDERS.sky,
                alignItems: 'center',
                justifyContent: 'center',
              }}>
              <ActivityIndicator
                size="small"
                color={ALTSTREAM_COLORS.accents.sky}
              />
            </View>
            <View style={{flex: 1}}>
              <AppText
                role="labelLarge"
                numberOfLines={1}
                style={{
                  color: ALTSTREAM_COLORS.text.primary,
                  fontWeight: '800',
                }}>
                {instantPlayState.message}
              </AppText>
              <AppText
                role="labelSmall"
                numberOfLines={1}
                style={{color: ALTSTREAM_COLORS.text.secondary}}>
                Connecting straight to player
              </AppText>
            </View>
            {isTV ? (
              <TVFocusable
                registerScreenFocus={false}
                hasTVPreferredFocus={true}
                onPress={handleCancelInstantPlay}
                focusBorderColor={focusBorderColor}
                borderRadius={999}
                accessibilityRole="button"
                accessibilityLabel="Cancel instant play"
                style={{
                  paddingHorizontal: 12,
                  paddingVertical: 7,
                  borderRadius: 999,
                  backgroundColor: ALTSTREAM_COLORS.accents.coralSoft,
                  borderWidth: 1,
                  borderColor: ALTSTREAM_BORDERS.coral,
                }}>
                <AppText
                  role="labelSmall"
                  style={{
                    color: ALTSTREAM_COLORS.accents.coralDeep,
                    fontWeight: '800',
                  }}>
                  Cancel
                </AppText>
              </TVFocusable>
            ) : (
              <FluidPressable
                onPress={handleCancelInstantPlay}
                hapticPreset="lightTap"
                sheenBorderRadius={999}
                accessibilityRole="button"
                accessibilityLabel="Cancel instant play"
                style={{
                  paddingHorizontal: 12,
                  paddingVertical: 7,
                  borderRadius: 999,
                  backgroundColor: ALTSTREAM_COLORS.accents.coralSoft,
                  borderWidth: 1,
                  borderColor: ALTSTREAM_BORDERS.coral,
                }}>
                <AppText
                  role="labelSmall"
                  style={{
                    color: ALTSTREAM_COLORS.accents.coralDeep,
                    fontWeight: '800',
                  }}>
                  Cancel
                </AppText>
              </FluidPressable>
            )}
          </GlassSurface>
        </View>
      ) : null}

      <AvailableSourcesSheet
        visible={sheetVisible}
        item={item}
        subtitleHint={episodeHint}
        seasonNumber={targetEpisode?.seasonNumber}
        episodeNumber={targetEpisode?.episodeNumber}
        statusMessage={sheetMessage}
        initialDubPrompt={initialDubPrompt}
        onClose={() => setSheetVisible(false)}
        onPlayStream={handlePlayResolved}
        onOpenProviderInfo={handleSelectMatch}
      />

      <InlineTrailerModal
        visible={trailerModalVisible}
        title={item.title}
        trailers={item.trailers || []}
        onClose={() => setTrailerModalVisible(false)}
      />
    </TVFocusGuide>
  );
};

export default DiscoveryDetails;
