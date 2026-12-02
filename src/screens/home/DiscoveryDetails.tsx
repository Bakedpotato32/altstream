import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import type {NativeStackScreenProps} from '@react-navigation/native-stack';
import {StatusBar} from 'expo-status-bar';
import React, {useCallback, useEffect, useState} from 'react';
import {Image, ScrollView, View} from 'react-native';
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
  getDiscoveryItemDetails,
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

  useEffect(() => {
    setItem(route.params.item);
    const controller = new AbortController();
    getDiscoveryItemDetails(route.params.item, controller.signal)
      .then(enriched => {
        if (!controller.signal.aborted) {
          setItem(enriched);
        }
      })
      .catch(() => {});
    return () => controller.abort();
  }, [route.params.item]);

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

          {/* Floating Back Button */}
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

            {/* Title + Rating + Year */}
            <View style={{flex: 1, gap: 8, paddingBottom: 4}}>
              <AppText
                role="headlineSmallEmphasized"
                numberOfLines={3}
                style={{
                  color: ALTSTREAM_COLORS.text.primary,
                  fontWeight: '800',
                }}>
                {item.title}
              </AppText>
              {item.originalTitle ? (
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

          {/* Primary CTA: Find Streams Across Sources */}
          <View style={{gap: 8}}>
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

          {/* Synopsis */}
          {item.overview ? (
            <GlassSurface
              tone="elevated"
              radius={22}
              shadowTone="soft"
              contentStyle={{padding: 16, gap: 6}}>
              <AppText
                role="titleSmall"
                style={{
                  color: ALTSTREAM_COLORS.text.primary,
                  fontWeight: '800',
                }}>
                Overview
              </AppText>
              <AppText
                role="bodyMedium"
                style={{
                  color: ALTSTREAM_COLORS.text.secondary,
                  lineHeight: 21,
                }}>
                {item.overview}
              </AppText>
            </GlassSurface>
          ) : null}

          {/* Seasons Summary (Series / Anime) */}
          {item.seasons && item.seasons.length > 0 ? (
            <GlassSurface
              tone="elevated"
              radius={22}
              shadowTone="soft"
              contentStyle={{padding: 16, gap: 10}}>
              <AppText
                role="titleSmall"
                style={{
                  color: ALTSTREAM_COLORS.text.primary,
                  fontWeight: '800',
                }}>
                Seasons ({item.seasons.length})
              </AppText>
              <View style={{gap: 8}}>
                {item.seasons.map(season => (
                  <View
                    key={season.seasonNumber}
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      paddingHorizontal: 12,
                      paddingVertical: 10,
                      borderRadius: 14,
                      backgroundColor: 'rgba(248, 250, 252, 0.88)',
                      borderWidth: 1,
                      borderColor: ALTSTREAM_BORDERS.subtleSlate,
                    }}>
                    <AppText
                      role="bodyMedium"
                      style={{
                        color: ALTSTREAM_COLORS.text.primary,
                        fontWeight: '700',
                      }}>
                      {season.name}
                    </AppText>
                    <View
                      style={{
                        paddingHorizontal: 10,
                        paddingVertical: 4,
                        borderRadius: 999,
                        backgroundColor: ALTSTREAM_COLORS.accents.emeraldSoft,
                      }}>
                      <AppText
                        role="labelSmall"
                        style={{
                          color: ALTSTREAM_COLORS.accents.emeraldDeep,
                          fontWeight: '700',
                        }}>
                        {season.episodeCount} ep
                        {season.episodeCount === 1 ? '' : 's'}
                      </AppText>
                    </View>
                  </View>
                ))}
              </View>
            </GlassSurface>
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
