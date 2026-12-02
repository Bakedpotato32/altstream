import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import type {NativeStackScreenProps} from '@react-navigation/native-stack';
import {StatusBar} from 'expo-status-bar';
import React, {useCallback, useEffect, useMemo, useState} from 'react';
import {
  ActivityIndicator,
  Image,
  Linking,
  ScrollView,
  View,
} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import type {HomeStackParamList} from '../../App';
import AvailableSourcesSheet from '../../components/discovery/AvailableSourcesSheet';
import {useFloatingTabBarInset} from '../../components/navigation/FloatingTabBarInsetContext';
import {TVFocusable} from '../../components/tv';
import {
  ALTSTREAM_BORDERS,
  ALTSTREAM_COLORS,
  ALTSTREAM_GLASS,
  ALTSTREAM_GRADIENTS,
  ALTSTREAM_SHADOWS,
  AmbientCanvas,
  BouncyPressable,
  GlassSurface,
} from '../../components/ui';
import AppText from '../../components/ui/Text';
import {
  fetchDiscoverySeasonEpisodes,
  getDiscoveryItemDetails,
  type DiscoveryEpisode,
  type DiscoveryItem,
  type MatchedProviderPost,
} from '../../lib/discovery';
import {useVisibleInstalledProviders} from '../../lib/hooks/useVisibleProviders';
import {isTV} from '../../lib/tv';
import {useTVFocusBorderColor} from '../../lib/tv/useTVFocusBorderColor';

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

  const [item, setItem] = useState<DiscoveryItem>(route.params.item);
  const [sheetVisible, setSheetVisible] = useState(false);
  const [selectedSeason, setSelectedSeason] = useState<number | null>(null);
  const [seasonEpisodesMap, setSeasonEpisodesMap] = useState<
    Record<number, DiscoveryEpisode[]>
  >({});
  const [episodesLoading, setEpisodesLoading] = useState(false);

  useEffect(() => {
    setItem(route.params.item);
    setSelectedSeason(null);
    setSeasonEpisodesMap({});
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

  // Fetch season episodes lazily & cache in state when selectedSeason changes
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

  const handleSelectMatch = useCallback(
    (match: MatchedProviderPost) => {
      setSheetVisible(false);
      navigation.navigate('Info', {
        link: match.post.link,
        provider: match.providerValue,
        poster: match.post.image || item.poster,
      });
    },
    [item.poster, navigation],
  );

  const handleOpenTrailer = useCallback(() => {
    const primaryTrailer = item.trailers?.[0];
    if (!primaryTrailer?.url) return;
    Linking.openURL(primaryTrailer.url).catch(() => {});
  }, [item.trailers]);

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

  return (
    <View style={{flex: 1, backgroundColor: ALTSTREAM_COLORS.canvas.alabaster}}>
      <StatusBar style="dark" />
      <AmbientCanvas />

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{
          paddingBottom: 48 + floatingTabBarInset,
        }}>
        {/* Rounded Backdrop Header */}
        <View
          style={{
            height: 310,
            borderBottomLeftRadius: 28,
            borderBottomRightRadius: 28,
            overflow: 'hidden',
            backgroundColor: '#E2E8F0',
          }}>
          {item.backdrop || item.poster ? (
            <Image
              source={{uri: item.backdrop || item.poster}}
              resizeMode="cover"
              style={{width: '100%', height: '100%'}}
            />
          ) : null}
          <LinearGradient
            colors={[
              'rgba(15, 23, 42, 0.16)',
              'rgba(248, 250, 252, 0.25)',
              'rgba(248, 250, 252, 0.96)',
            ]}
            locations={[0, 0.55, 1]}
            style={{position: 'absolute', inset: 0}}
          />

          {/* Floating Back Button & Source Pill */}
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
              <BouncyPressable
                accessibilityRole="button"
                accessibilityLabel="Back"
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
              </BouncyPressable>
            )}

            <View
              style={{
                paddingHorizontal: 12,
                paddingVertical: 6,
                borderRadius: 999,
                backgroundColor: ALTSTREAM_GLASS.surfaceElevated,
                borderWidth: 1,
                borderColor: ALTSTREAM_BORDERS.innerWhite,
              }}>
              <AppText
                role="labelSmall"
                style={{
                  color: ALTSTREAM_COLORS.accents.skyDeep,
                  fontWeight: '800',
                  textTransform: 'uppercase',
                }}>
                {item.source === 'tmdb' ? 'TMDB Discovery' : 'AIOMetadata'}
              </AppText>
            </View>
          </View>
        </View>

        {/* Main Content Block */}
        <View style={{paddingHorizontal: 18, marginTop: -76, gap: 16}}>
          <View style={{flexDirection: 'row', gap: 16, alignItems: 'flex-end'}}>
            {/* Floating Poster Card */}
            <View
              style={{
                width: 112,
                height: 164,
                borderRadius: 18,
                overflow: 'hidden',
                backgroundColor: '#E2E8F0',
                borderWidth: 2,
                borderColor: 'rgba(255, 255, 255, 0.94)',
                ...ALTSTREAM_SHADOWS.sky,
              }}>
              {item.poster ? (
                <Image
                  source={{uri: item.poster}}
                  resizeMode="cover"
                  style={{width: '100%', height: '100%'}}
                />
              ) : null}
            </View>

            {/* Title + Tagline + Meta Badges */}
            <View style={{flex: 1, gap: 7, paddingBottom: 4}}>
              <AppText
                role="headlineSmallEmphasized"
                numberOfLines={3}
                style={{
                  color: ALTSTREAM_COLORS.text.primary,
                  fontWeight: '800',
                }}>
                {item.title}
              </AppText>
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
                {item.rating ? (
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
                      {item.rating}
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
                    style={{color: ALTSTREAM_COLORS.text.secondary}}>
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

          {/* Primary Actions Row */}
          <View style={{gap: 10}}>
            {isTV ? (
              <TVFocusable
                accessibilityRole="button"
                accessibilityLabel="Find Streams Across Sources"
                onPress={() => setSheetVisible(true)}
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
                    Find Streams Across Sources
                  </AppText>
                </LinearGradient>
              </TVFocusable>
            ) : (
              <BouncyPressable
                accessibilityRole="button"
                accessibilityLabel="Find Streams Across Sources"
                onPress={() => setSheetVisible(true)}
                hapticPreset="lightTap"
                style={{
                  borderRadius: 999,
                  overflow: 'hidden',
                  borderWidth: 1,
                  borderColor: 'rgba(255, 255, 255, 0.78)',
                  ...ALTSTREAM_SHADOWS.sky,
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
                    Find Streams Across Sources
                  </AppText>
                </LinearGradient>
              </BouncyPressable>
            )}

            {item.trailers && item.trailers.length > 0 ? (
              <BouncyPressable
                onPress={handleOpenTrailer}
                hapticPreset="softSelect"
                accessibilityRole="button"
                accessibilityLabel="Watch Trailer on YouTube"
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 8,
                  paddingVertical: 11,
                  paddingHorizontal: 18,
                  borderRadius: 999,
                  backgroundColor: ALTSTREAM_COLORS.accents.amberSoft,
                  borderWidth: 1,
                  borderColor: 'rgba(245, 158, 11, 0.4)',
                }}>
                <MaterialCommunityIcons
                  name="youtube"
                  size={20}
                  color={ALTSTREAM_COLORS.accents.coral}
                />
                <AppText
                  role="labelLarge"
                  style={{
                    color: ALTSTREAM_COLORS.accents.amberDeep,
                    fontWeight: '800',
                  }}>
                  Watch {item.trailers[0].name || 'Trailer'}
                </AppText>
              </BouncyPressable>
            ) : null}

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

          {/* Overview & Director */}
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
                <AppText
                  role="bodyMedium"
                  style={{
                    color: ALTSTREAM_COLORS.text.secondary,
                    lineHeight: 21,
                  }}>
                  {item.overview}
                </AppText>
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

          {/* Seasons & Rich Episodes Browser (Series / Anime) */}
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

              {/* Season Switcher Pills */}
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{gap: 8}}>
                {item.seasons.map(season => {
                  const active = selectedSeason === season.seasonNumber;
                  return (
                    <BouncyPressable
                      key={season.seasonNumber}
                      onPress={() => setSelectedSeason(season.seasonNumber)}
                      hapticPreset="softSelect"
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
                    </BouncyPressable>
                  );
                })}
              </ScrollView>

              {/* Episode Cards List */}
              {episodesLoading ? (
                <View style={{paddingVertical: 20, alignItems: 'center', gap: 6}}>
                  <ActivityIndicator
                    size="small"
                    color={ALTSTREAM_COLORS.accents.sky}
                  />
                  <AppText
                    role="labelSmall"
                    style={{color: ALTSTREAM_COLORS.text.muted}}>
                    Loading season episodes...
                  </AppText>
                </View>
              ) : activeEpisodes.length > 0 ? (
                <View style={{gap: 10}}>
                  {activeEpisodes.map(ep => (
                    <BouncyPressable
                      key={`${ep.seasonNumber}:${ep.episodeNumber}`}
                      onPress={() => setSheetVisible(true)}
                      hapticPreset="lightTap"
                      style={{
                        flexDirection: 'row',
                        gap: 12,
                        padding: 10,
                        borderRadius: 16,
                        backgroundColor: 'rgba(248, 250, 252, 0.9)',
                        borderWidth: 1,
                        borderColor: ALTSTREAM_BORDERS.subtleSlate,
                      }}>
                      {/* Landscape Still Thumbnail */}
                      <View
                        style={{
                          width: 118,
                          height: 68,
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
                            top: 5,
                            left: 5,
                            paddingHorizontal: 6,
                            paddingVertical: 2,
                            borderRadius: 999,
                            backgroundColor: 'rgba(15, 23, 42, 0.78)',
                          }}>
                          <AppText
                            role="labelSmall"
                            style={{color: '#FFFFFF', fontWeight: '800'}}>
                            E{String(ep.episodeNumber).padStart(2, '0')}
                          </AppText>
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
                          {ep.name}
                        </AppText>

                        {ep.airDate || ep.runtime || ep.rating ? (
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
                            {ep.rating ? (
                              <AppText
                                role="labelSmall"
                                style={{
                                  color: ALTSTREAM_COLORS.accents.amberDeep,
                                  fontWeight: '700',
                                }}>
                                ★ {ep.rating}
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
                    </BouncyPressable>
                  ))}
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

          {/* Cast Rail */}
          {item.cast && item.cast.length > 0 ? (
            <View style={{gap: 10}}>
              <AppText
                role="titleSmall"
                style={{
                  color: ALTSTREAM_COLORS.text.primary,
                  fontWeight: '800',
                }}>
                Top Cast
              </AppText>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{gap: 10}}>
                {item.cast.map(member => (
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
                    <View
                      style={{
                        width: 64,
                        height: 64,
                        borderRadius: 32,
                        overflow: 'hidden',
                        backgroundColor: '#E2E8F0',
                        alignItems: 'center',
                        justifyContent: 'center',
                        borderWidth: 1.5,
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
                  </View>
                ))}
              </ScrollView>
            </View>
          ) : null}

          {/* Similar / Recommended Titles */}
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
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{gap: 12}}>
                {item.similar.map(sim => (
                  <BouncyPressable
                    key={sim.id}
                    onPress={() => handleOpenSimilar(sim)}
                    hapticPreset="lightTap"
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
                  </BouncyPressable>
                ))}
              </ScrollView>
            </View>
          ) : null}
        </View>
      </ScrollView>

      <AvailableSourcesSheet
        visible={sheetVisible}
        item={item}
        onClose={() => setSheetVisible(false)}
        onSelectMatch={handleSelectMatch}
      />
    </View>
  );
};

export default DiscoveryDetails;
