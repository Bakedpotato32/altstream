import {normalizeContentTags} from '../../../lib/contentTags';
import {fitArtworkSize} from '../../../lib/artworkLayout';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import React, {useEffect, useMemo, useState} from 'react';
import {Image, Linking, View, findNodeHandle, useWindowDimensions} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import {useM3Colors} from '../../../theme/M3PaletteContext';
import SkeletonLoader from '../../../components/Skeleton';
import AppText from '../../../components/ui/Text';
import {sanitizeRating} from '../../../components/MediaPosterCard';
import SynopsisText from './SynopsisText';
import {isTV} from '../../../lib/tv';
import useTVNavigationStore from '../../../lib/zustand/tvNavigationStore';

export const shouldShowSearchInOverview = ({
  hasFollow,
  hasWeb,
  hasExploreOrTrailer,
}: {
  hasFollow: boolean;
  hasWeb: boolean;
  hasExploreOrTrailer: boolean;
}): boolean => {
  // Save is always shown; move Search to the menu only when 3+ other actions fit on the page.
  const nonSearchActionCount =
    1 +
    (hasFollow ? 1 : 0) +
    (hasWeb ? 1 : 0) +
    (hasExploreOrTrailer ? 1 : 0);
  return nonSearchActionCount < 3;
};

interface ContentOverviewProps {
  backgroundImage?: string;
  /** Sharp artwork fitted at its original ratio over the blurred backdrop. */
  headerPoster?: string;
  headerPosterAspectRatio?: number;
  genres?: string[];
  inLibrary: boolean;
  isFollowing?: boolean;
  isLoading: boolean;
  logo?: string;
  onBack: () => void;
  onFollowShow?: () => void;
  onOpenMenu?: () => void;
  backButtonRef?: React.RefObject<View | null>;
  onBackButtonLayout?: () => void;
  onOpenStory?: () => void;
  exploreRef?: React.RefObject<View | null>;
  onOpenWeb?: () => void;
  onSearchTitle?: () => void;
  onToggleLibrary: () => void;
  onToggleSynopsis: () => void;
  providerName: string;
  rating?: string;
  readMore: boolean;
  runtime?: string;
  synopsis: string;
  synopsisLoading: boolean;
  tags?: string[];
  title?: string;
  trailerUrl?: string;
  year?: string;
  backdropFadeColors?: [string, string, string];
}

import {TVFocusable} from '../../../components/tv';
import {
  ALTSTREAM_BORDERS,
  ALTSTREAM_COLORS,
  ALTSTREAM_GLASS,
  ALTSTREAM_SHADOWS,
} from '../../../components/ui/altstreamTheme';
import BouncyPressable from '../../../components/ui/BouncyPressable';
import {
  PrismGlassCard,
  type PrismAccent,
} from '../../../components/ui/PrismGlassCard';

const HeaderIconButton = ({
  icon,
  label,
  onPress,
  focusRef,
  onLayout,
  preferredFocus = true,
}: {
  icon: React.ComponentProps<typeof MaterialCommunityIcons>['name'];
  label: string;
  onPress: () => void;
  focusRef?: React.RefObject<View | null>;
  onLayout?: () => void;
  preferredFocus?: boolean;
}) => {
  const colors = useM3Colors();

  if (!isTV) {
    return (
      <BouncyPressable
        onLayout={onLayout}
        accessibilityRole="button"
        accessibilityLabel={label}
        onPress={onPress}
        pressScale={0.92}
        style={{
          alignItems: 'center',
          backgroundColor: ALTSTREAM_GLASS.surfaceElevated,
          borderColor: ALTSTREAM_BORDERS.innerWhite,
          borderRadius: 22,
          borderWidth: 1,
          height: 44,
          justifyContent: 'center',
          width: 44,
        }}>
        <MaterialCommunityIcons name={icon} size={24} color={colors.primary} />
      </BouncyPressable>
    );
  }

  return (
    <TVFocusable
      ref={focusRef}
      onLayout={onLayout}
      onFocus={() => {
        if (isTV && focusRef?.current) {
          const handle = findNodeHandle(focusRef.current);
          if (handle) useTVNavigationStore.getState().setActiveScreenFocusHandle(handle);
        }
      }}
      hasTVPreferredFocus={isTV && preferredFocus}
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={{
        alignItems: 'center',
        height: 44,
        justifyContent: 'center',
        width: 44,
      }}>
      <MaterialCommunityIcons name={icon} size={28} color={colors.primary} />
    </TVFocusable>
  );
};

const InfoAction = ({
  icon,
  label,
  onPress,
  focusRef,
  active = false,
  accentColor = ALTSTREAM_COLORS.accents.sky,
  accentSoft = ALTSTREAM_COLORS.accents.skySoft,
  prismAccent = 'sky',
}: {
  icon: React.ComponentProps<typeof MaterialCommunityIcons>['name'];
  label: string;
  onPress: () => void;
  focusRef?: React.RefObject<View | null>;
  active?: boolean;
  accentColor?: string;
  accentSoft?: string;
  prismAccent?: PrismAccent;
}) => {
  const colors = useM3Colors();

  if (!isTV) {
    return (
      <BouncyPressable
        accessibilityRole="button"
        accessibilityLabel={label}
        onPress={onPress}
        hapticPreset="lightTap"
        pressScale={0.93}
        containerStyle={{flex: 1}}>
        <PrismGlassCard
          accent={prismAccent}
          elevated={active}
          radius={18}
          padding={0}
          borderColor={active ? accentColor : undefined}
          contentStyle={{
            alignItems: 'center',
            justifyContent: 'center',
            minHeight: 66,
            paddingHorizontal: 8,
            paddingVertical: 10,
          }}>
          <View
            style={{
              width: 34,
              height: 34,
              borderRadius: 17,
              backgroundColor: active ? accentColor : accentSoft,
              borderWidth: 1,
              borderColor: active
                ? 'rgba(255, 255, 255, 0.55)'
                : 'rgba(255, 255, 255, 0.65)',
              alignItems: 'center',
              justifyContent: 'center',
            }}>
            <MaterialCommunityIcons
              name={icon}
              size={19}
              color={active ? '#FFFFFF' : accentColor}
            />
          </View>
          <AppText
            role="labelMediumEmphasized"
            numberOfLines={1}
            style={{
              color: active ? accentColor : ALTSTREAM_COLORS.text.primary,
              fontWeight: active ? '800' : '700',
              marginTop: 6,
              textAlign: 'center',
            }}>
            {label}
          </AppText>
        </PrismGlassCard>
      </BouncyPressable>
    );
  }

  return (
    <TVFocusable
      ref={focusRef}
      onFocus={() => {
        if (isTV && focusRef?.current) {
          const handle = findNodeHandle(focusRef.current);
          if (handle) {
            useTVNavigationStore.getState().setActiveScreenFocusHandle(handle);
          }
        }
      }}
      accessibilityLabel={label}
      onPress={onPress}
      style={{
        alignItems: 'center',
        flex: 1,
        justifyContent: 'flex-start',
        minHeight: 76,
        paddingHorizontal: 4,
        paddingVertical: 8,
      }}>
      <MaterialCommunityIcons name={icon} size={30} color={colors.primary} />
      <AppText
        role="labelMediumEmphasized"
        numberOfLines={2}
        style={{
          color: colors.onSurfaceVariant,
          marginTop: 9,
          textAlign: 'center',
        }}>
        {label}
      </AppText>
    </TVFocusable>
  );
};

const CompactChip = ({label}: {label: string}) => {
  const colors = useM3Colors();

  return (
    <View
      style={{
        backgroundColor: ALTSTREAM_GLASS.surfaceElevated,
        borderColor: ALTSTREAM_BORDERS.sky,
        borderRadius: 10,
        borderWidth: 1,
        paddingHorizontal: 10,
        paddingVertical: 5,
      }}>
      <AppText role="labelMediumEmphasized" style={{color: ALTSTREAM_COLORS.text.primary}}>
        {label}
      </AppText>
    </View>
  );
};

const ContentOverview = ({
  headerPoster,
  headerPosterAspectRatio,
  genres,
  inLibrary,
  isFollowing = false,
  isLoading,
  logo,
  onBack,
  onFollowShow,
  onOpenMenu,
  backButtonRef,
  onBackButtonLayout,
  onOpenStory,
  exploreRef,
  onOpenWeb,
  onSearchTitle,
  onToggleLibrary,
  onToggleSynopsis,
  providerName,
  rating,
  readMore,
  runtime,
  synopsis,
  synopsisLoading,
  tags,
  title,
  trailerUrl,
  year,
  backdropFadeColors,
}: ContentOverviewProps) => {
  const insets = useSafeAreaInsets();
  const {width: screenWidth} = useWindowDimensions();
  const artworkTop = (isTV ? 42 : insets.top + 12) + 8;
  const artworkSize = fitArtworkSize(headerPosterAspectRatio ?? 2 / 3, screenWidth - 48, 340 - artworkTop - 20);
  const colors = useM3Colors();
  const [logoFailed, setLogoFailed] = useState(false);
  const metadata = useMemo(
    () =>
      normalizeContentTags([year, runtime, ...(genres ?? []), ...(tags ?? [])])
        .map(tag => tag.replace(/[\[\]]/g, '').trim())
        .filter(Boolean)
        .slice(0, 6),
    [genres, runtime, tags, year],
  );
  const normalizedRating = sanitizeRating(
    rating?.replace(/\s*\/\s*10$/i, '').trim(),
  );
  const trimmedTrailerUrl = trailerUrl?.trim();
  const showSearchInline =
    Boolean(onSearchTitle) &&
    shouldShowSearchInOverview({
      hasFollow: Boolean(onFollowShow),
      hasWeb: Boolean(onOpenWeb),
      hasExploreOrTrailer: Boolean(onOpenStory || trimmedTrailerUrl),
    });

  useEffect(() => {
    setLogoFailed(false);
  }, [logo]);

  return (
    <View>
      <View
        style={{
          height: 340,
          overflow: 'hidden',
          width: '100%',
        }}>
        <LinearGradient
          colors={
            backdropFadeColors ?? [
              'rgba(15, 23, 42, 0.14)',
              'rgba(248, 250, 252, 0.24)',
              'rgba(248, 250, 252, 0.92)',
            ]
          }
          locations={[0, 0.55, 1]}
          style={{
            borderBottomLeftRadius: isTV ? 0 : 28,
            borderBottomRightRadius: isTV ? 0 : 28,
            height: 340,
            left: 0,
            position: 'absolute',
            right: 0,
            top: 0,
          }}
        />

        {headerPoster ? (
          <View
            pointerEvents="none"
            style={{
              alignItems: 'center',
              justifyContent: 'center',
              bottom: 20,
              left: 0,
              position: 'absolute',
              right: 0,
              top: artworkTop,
            }}>
            <View
              style={{
                width: artworkSize.width,
                height: artworkSize.height,
                borderRadius: 18,
                borderWidth: 1.5,
                borderColor: 'rgba(255, 255, 255, 0.92)',
                elevation: 12,
                overflow: 'hidden',
                ...ALTSTREAM_SHADOWS.sky,
              }}>
              <Image
                source={{uri: headerPoster}}
                resizeMode="contain"
                resizeMethod="resize"
                style={{height: '100%', width: '100%'}}
              />
            </View>
          </View>
        ) : null}

        {onOpenMenu && (
          <View style={{position: 'absolute', right: 18, top: isTV ? 42 : insets.top + 12, zIndex: 2}}>
            <HeaderIconButton icon="dots-vertical" label="More options" onPress={onOpenMenu} preferredFocus={false} />
          </View>
        )}
        <View
          style={{
            alignItems: 'center',
            flexDirection: 'row',
            left: 12,
            position: 'absolute',
            top: isTV ? 42 : insets.top + 12,
          }}>
          <HeaderIconButton
            focusRef={backButtonRef}
            onLayout={onBackButtonLayout}
            icon="arrow-left"
            label="Go back"
            onPress={onBack}
          />
        </View>
      </View>

      <View style={{backgroundColor: 'transparent', paddingHorizontal: 20, paddingTop: 14}}>
        <View
          style={{
            alignItems: 'flex-end',
            flexDirection: 'row',
            gap: 14,
            justifyContent: 'space-between',
          }}>
          <View style={{flex: 1, minWidth: 0}}>
            {isLoading ? (
              <SkeletonLoader show height={38} width={190} marginVertical={0} />
            ) : logo && !logoFailed ? (
              <View
                style={{
                  alignSelf: 'flex-start',
                  maxWidth: 236,
                  paddingHorizontal: 14,
                  paddingVertical: 10,
                  justifyContent: 'center',
                  alignItems: 'center',
                  position: 'relative',
                }}>
                {/* Feathered dark-slate radial scrim so white movie/series logos stay crisp on light glass */}
                <View
                  pointerEvents="none"
                  style={{
                    position: 'absolute',
                    top: -6,
                    left: -10,
                    right: -10,
                    bottom: -6,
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
                    top: 6,
                    left: 6,
                    right: 6,
                    bottom: 6,
                    borderRadius: 999,
                    backgroundColor: 'rgba(15, 23, 42, 0.42)',
                  }}
                />
                <Image
                  source={{uri: logo}}
                  onError={() => setLogoFailed(true)}
                  resizeMode="contain"
                  resizeMethod="resize"
                  style={{height: 64, width: 208}}
                />
              </View>
            ) : (
              <AppText
                role="headlineMediumEmphasized"
                numberOfLines={2}
                style={{color: colors.onBackground}}>
                {title || 'Unknown title'}
              </AppText>
            )}
          </View>
          {normalizedRating ? (
            <View
              style={{
                alignItems: 'center',
                flexDirection: 'row',
                gap: 5,
                backgroundColor: ALTSTREAM_COLORS.accents.amberSoft,
                borderColor: 'rgba(245, 158, 11, 0.36)',
                borderWidth: 1,
                borderRadius: 999,
                paddingHorizontal: 11,
                paddingVertical: 6,
                marginBottom: 4,
              }}>
              <MaterialCommunityIcons
                name="star"
                size={16}
                color={ALTSTREAM_COLORS.accents.amber}
              />
              <AppText
                role="titleMediumEmphasized"
                style={{color: ALTSTREAM_COLORS.accents.amberDeep, fontWeight: '800'}}>
                {normalizedRating}
              </AppText>
              <AppText
                role="labelSmall"
                style={{color: ALTSTREAM_COLORS.accents.amberDeep, opacity: 0.78, fontWeight: '700'}}>
                /10
              </AppText>
            </View>
          ) : null}
        </View>

        {metadata.length > 0 ? (
          <View
            style={{
              flexDirection: 'row',
              flexWrap: 'wrap',
              gap: 7,
              marginTop: 16,
            }}>
            {metadata.map((item, idx) => (
              <CompactChip key={item} label={item} index={idx} />
            ))}
          </View>
        ) : null}

        <View
          style={{
            alignItems: 'center',
            flexDirection: 'row',
            justifyContent: 'space-between',
            marginTop: 20,
          }}>
          <View style={{alignItems: 'center', flexDirection: 'row', flex: 1}}>
            <AppText
              role="titleLargeEmphasized"
              style={{color: colors.onBackground, marginRight: 12}}>
              Synopsis
            </AppText>
            <AppText
              role="labelLargeEmphasized"
              numberOfLines={1}
              style={{color: colors.primary}}>
              {providerName}
            </AppText>
          </View>
        </View>

        {synopsisLoading ? (
          <View style={{gap: 7, marginTop: 12}}>
            <SkeletonLoader show height={18} width="100%" marginVertical={0} />
            <SkeletonLoader show height={18} width="94%" marginVertical={0} />
            <SkeletonLoader show height={18} width="72%" marginVertical={0} />
          </View>
        ) : (
          <SynopsisText
            synopsis={synopsis}
            expanded={readMore}
            onToggle={onToggleSynopsis}
          />
        )}

        <View style={{gap: 10, marginTop: 18}}>
          <View style={{flexDirection: 'row', gap: 10}}>
            {onFollowShow ? (
              <InfoAction
                icon={isFollowing ? 'bell-ring' : 'bell-plus-outline'}
                label={isFollowing ? 'Following' : 'Follow'}
                active={isFollowing}
                accentColor={ALTSTREAM_COLORS.accents.coral}
                accentSoft={ALTSTREAM_COLORS.accents.coralSoft}
                prismAccent="coral"
                onPress={onFollowShow}
              />
            ) : null}
            {onOpenWeb ? (
              <InfoAction
                icon="web"
                label="Web"
                accentColor={ALTSTREAM_COLORS.accents.sky}
                accentSoft={ALTSTREAM_COLORS.accents.skySoft}
                prismAccent="sky"
                onPress={onOpenWeb}
              />
            ) : null}
            <InfoAction
              icon={inLibrary ? 'bookmark-check' : 'bookmark-plus-outline'}
              label={inLibrary ? 'Saved' : 'Save'}
              active={inLibrary}
              accentColor={ALTSTREAM_COLORS.accents.emerald}
              accentSoft={ALTSTREAM_COLORS.accents.emeraldSoft}
              prismAccent="emerald"
              onPress={onToggleLibrary}
            />
          </View>
          {(showSearchInline && onSearchTitle) || onOpenStory || trimmedTrailerUrl ? (
            <View style={{flexDirection: 'row', gap: 10}}>
              {showSearchInline && onSearchTitle ? (
                <InfoAction
                  icon="magnify"
                  label="Search"
                  accentColor={ALTSTREAM_COLORS.accents.cyan}
                  accentSoft={ALTSTREAM_COLORS.accents.cyanSoft}
                  prismAccent="cyan"
                  onPress={onSearchTitle}
                />
              ) : null}
              {onOpenStory ? (
                <InfoAction
                  icon="book-open-page-variant-outline"
                  label="Explore"
                  accentColor={ALTSTREAM_COLORS.accents.amber}
                  accentSoft={ALTSTREAM_COLORS.accents.amberSoft}
                  prismAccent="orange"
                  focusRef={exploreRef}
                  onPress={onOpenStory}
                />
              ) : trimmedTrailerUrl ? (
                <InfoAction
                  icon="movie-play-outline"
                  label="Trailer"
                  accentColor={ALTSTREAM_COLORS.accents.amber}
                  accentSoft={ALTSTREAM_COLORS.accents.amberSoft}
                  prismAccent="orange"
                  onPress={() => Linking.openURL(trimmedTrailerUrl)}
                />
              ) : null}
            </View>
          ) : null}
        </View>
      </View>
    </View>
  );
};

export default ContentOverview;
