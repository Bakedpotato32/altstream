import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import {useWindowDimensions, View} from 'react-native';
import {FlatList} from 'react-native-gesture-handler';
import React, {
  memo,
  useCallback,
  useMemo,
  useEffect,
  useLayoutEffect,
  useRef,
} from 'react';
import type {Post} from '../lib/providers/types';
import type {DiscoveryItem} from '../lib/discovery';
import {formatDiscoveryCornerTag} from './MediaPosterCard';
import {deduplicatePosts} from '../lib/providers/deduplicatePosts';
import {NativeStackNavigationProp} from '@react-navigation/native-stack';
import {useNavigation} from '@react-navigation/native';
import {HomeStackParamList} from '../App';
import useContentStore from '../lib/zustand/contentStore';
import useNavigationPreferencesStore from '../lib/zustand/navigationPreferencesStore';
import useTitlePreviewStore from '../lib/zustand/titlePreviewStore';
import ReactNativeHapticFeedback from 'react-native-haptic-feedback';
import {settingsStorage} from '../lib/storage';
import {
  resolvePostPreview,
  type ResolvedPostPreview,
} from '../lib/providers/postPreview';
import SkeletonLoader from './Skeleton';
import {PosterRailGlassSkeleton} from './ui/GlassSkeleton';
import MediaPosterCard, {parseAspectRatio} from './MediaPosterCard';
import {useM3Colors} from '../theme/M3PaletteContext';
import {isTV} from '../lib/tv/constants';
import {TVFocusable, TVFocusGuide} from './tv';
import {useTVFocusBorderColor} from '../lib/tv/useTVFocusBorderColor';

import AppText from './ui/Text';
import {
  ALTSTREAM_BORDERS,
  ALTSTREAM_COLORS,
  ALTSTREAM_GLASS,
  ALTSTREAM_SHADOWS,
  BouncyPressable,
} from './ui';

function getCategoryAccent(categoryTitle: string): {
  color: string;
  tint: string;
  border: string;
} {
  const normalized = categoryTitle.toLowerCase();
  if (/trend|hot|popular|featured|top|new|latest/.test(normalized)) {
    return {
      color: ALTSTREAM_COLORS.accents.coral,
      tint: ALTSTREAM_COLORS.accents.coralSoft,
      border: 'rgba(244, 63, 94, 0.28)',
    };
  }
  if (/movie|film|cinema|action|sci|horror|thriller/.test(normalized)) {
    return {
      color: ALTSTREAM_COLORS.accents.sky,
      tint: ALTSTREAM_COLORS.accents.skySoft,
      border: 'rgba(14, 165, 233, 0.28)',
    };
  }
  if (/series|show|tv|anime|episode|drama|season/.test(normalized)) {
    return {
      color: ALTSTREAM_COLORS.accents.emerald,
      tint: ALTSTREAM_COLORS.accents.emeraldSoft,
      border: 'rgba(16, 185, 129, 0.28)',
    };
  }
  return {
    color: ALTSTREAM_COLORS.accents.amber,
    tint: ALTSTREAM_COLORS.accents.amberSoft,
    border: 'rgba(245, 158, 11, 0.28)',
  };
}
import {beginUIInteraction, endUIInteraction} from '../lib/performance/idleWork';

const SKELETON_CARD_SPAN = 136;
const MAX_SKELETON_CARDS = 20;
const rowOffsets = new Map<string, number>();
const saveRowOffset = (key: string, offset: number) => {
  rowOffsets.delete(key);
  rowOffsets.set(key, offset);
  if (rowOffsets.size > 120) rowOffsets.delete(rowOffsets.keys().next().value!);
};

const SliderSeparator = () => <View style={{width: 14}} />;

// One memoized cell per post, so the press handler stays stable and
// MediaPosterCard skips re-rendering when the list re-renders.
const SliderPosterItem = memo(
  ({
    item,
    enableHoldPreview,
    onPressItem,
    onPreviewStart,
    onPreviewRelease,
  }: {
    item: Post;
    enableHoldPreview: boolean;
    onPressItem: (item: Post) => void;
    onPreviewStart: (item: Post, preview: ResolvedPostPreview) => number;
    onPreviewRelease: (sessionId: number) => void;
  }) => {
    const ratio = parseAspectRatio(item.aspectRatio, 2 / 3);
    const cardWidth = ratio > 1.2 ? 220 : ratio > 0.85 ? 150 : 124;
    const preview = useMemo(
      () => (enableHoldPreview ? resolvePostPreview(item) : null),
      [enableHoldPreview, item],
    );
    const activeSessionIdRef = useRef<number | null>(null);
    const handleLongPress = useCallback(() => {
      if (!preview) {
        return;
      }
      activeSessionIdRef.current = onPreviewStart(item, preview);
    }, [item, onPreviewStart, preview]);
    const handleTouchRelease = useCallback(() => {
      const sessionId = activeSessionIdRef.current;
      if (sessionId === null) {
        return;
      }
      activeSessionIdRef.current = null;
      onPreviewRelease(sessionId);
    }, [onPreviewRelease]);

    useEffect(
      () => () => {
        const sessionId = activeSessionIdRef.current;
        if (sessionId !== null) {
          activeSessionIdRef.current = null;
          onPreviewRelease(sessionId);
        }
      },
      [onPreviewRelease],
    );
    const handlePress = useCallback(
      () => onPressItem(item),
      [onPressItem, item],
    );

    return (
      <MediaPosterCard
        title={item.title}
        poster={item.image}
        width={cardWidth}
        aspectRatio={item.aspectRatio}
        borderRadius={item.borderRadius}
        cornerTag={item.cornerTag || item.tag}
        onPress={handlePress}
        onLongPress={preview ? handleLongPress : undefined}
        onTouchRelease={preview ? handleTouchRelease : undefined}
      />
    );
  },
);

const RANK_ACCENTS = ['#0EA5E9', '#10B981', '#F59E0B', '#F43F5E'] as const;

const Slider = ({
  isLoading,
  title,
  posts,
  filter,
  providerValue,
  scrollKey,
  isSearch = false,
  error,
  deferPosts = false,
  enableHoldPreview = false,
  discoveryItems,
  onSelectDiscoveryItem,
  ranked = false,
}: {
  isLoading: boolean;
  title: string;
  posts: Post[];
  filter: string;
  providerValue?: string;
  scrollKey?: string;
  isSearch?: boolean;
  error?: string;
  deferPosts?: boolean;
  enableHoldPreview?: boolean;
  discoveryItems?: DiscoveryItem[];
  onSelectDiscoveryItem?: (item: DiscoveryItem) => void;
  ranked?: boolean;
}): React.ReactElement => {
  // Explicit row providers must not subscribe recycled/offscreen rows to the
  // global selection change before Home supplies their new data.
  const fallbackProviderValue = useContentStore(state =>
    providerValue ? undefined : state.provider?.value,
  );
  const holdPreviewEnabled = useNavigationPreferencesStore(state =>
    enableHoldPreview ? (state?.holdPreviewEnabled ?? true) : false,
  );
  const colors = useM3Colors();
  const categoryAccent = useMemo(() => getCategoryAccent(title), [title]);
  const focusBorderColor = useTVFocusBorderColor();
  const navigation =
    useNavigation<NativeStackNavigationProp<HomeStackParamList>>();
  const [isSelected, setSelected] = React.useState('');
  const listRef = useRef<FlatList<Post>>(null);
  const holdPreviewActive = useTitlePreviewStore(
    state => enableHoldPreview && state.activePreview?.dismissOnRelease === true,
  );
  const pendingOffset = useRef<number | undefined>(undefined);
  const interactionKey = `home-row:${scrollKey ?? title}`;
  React.useEffect(() => () => {
    endUIInteraction(interactionKey + ":drag");
    endUIInteraction(interactionKey + ":momentum");
  }, [interactionKey]);
  useLayoutEffect(() => {
    if (isTV || !scrollKey || isLoading) return;
    setSelected('');
    pendingOffset.current = rowOffsets.get(scrollKey) ?? 0;
    listRef.current?.scrollToOffset({
      offset: pendingOffset.current,
      animated: false,
    });
  }, [scrollKey, isLoading]);
  const restoreOffset = useCallback(() => {
    if (pendingOffset.current === undefined) return;
    listRef.current?.scrollToOffset({
      offset: pendingOffset.current,
      animated: false,
    });
    pendingOffset.current = undefined;
  }, []);
  const discoveryMap = useMemo(() => {
    const map = new Map<string, DiscoveryItem>();
    discoveryItems?.forEach(item => map.set(item.id, item));
    return map;
  }, [discoveryItems]);
  const effectivePosts = useMemo<Post[]>(() => {
    if (!discoveryItems) return posts;
    return discoveryItems.map(d => ({
      title: d.title,
      link: d.id,
      image: d.poster || d.backdrop || '',
      cornerTag: formatDiscoveryCornerTag(d),
      tag: d.year,
    }));
  }, [discoveryItems, posts]);
  const uniquePosts = useMemo(() => deduplicatePosts(effectivePosts), [effectivePosts]);
  const {width: windowWidth} = useWindowDimensions();
  // Cards that fit on screen, plus one. The skeleton row clips overflow, so
  // more are never seen; the post row renders this many before measuring.
  const skeletonCount = Math.min(
    MAX_SKELETON_CARDS,
    Math.ceil(windowWidth / SKELETON_CARD_SPAN) + 1,
  );

  const handleMorePress = useCallback(() => {
    navigation.navigate('ScrollList', {
      title: title,
      filter: filter,
      providerValue: providerValue || posts[0]?.provider || fallbackProviderValue,
      isSearch: isSearch,
    });
  }, [
    navigation,
    title,
    filter,
    providerValue,
    posts,
    fallbackProviderValue,
    isSearch,
  ]);

  const handleItemPress = useCallback(
    (item: Post) => {
      setSelected('');
      const matchedDiscovery = discoveryMap.get(item.link);
      if (matchedDiscovery && onSelectDiscoveryItem) {
        onSelectDiscoveryItem(matchedDiscovery);
        return;
      }
      navigation.navigate('Info', {
        link: item.link,
        provider: item.provider || providerValue || fallbackProviderValue,
        poster: item?.image,
      });
    },
    [discoveryMap, navigation, onSelectDiscoveryItem, providerValue, fallbackProviderValue],
  );

  const handlePreviewStart = useCallback(
    (item: Post, preview: ResolvedPostPreview) => {
      if (settingsStorage.isHapticFeedbackEnabled()) {
        ReactNativeHapticFeedback.trigger('effectClick', {
          enableVibrateFallback: true,
          ignoreAndroidSystemSettings: false,
        });
      }
      const dismissOnRelease =
        !isTV &&
        useNavigationPreferencesStore.getState().holdPreviewOnlyWhileHolding;
      return useTitlePreviewStore.getState().showPreview({
        preview,
        dismissOnRelease,
        onOpenDetails: () => handleItemPress(item),
      });
    },
    [handleItemPress],
  );

  const handlePreviewRelease = useCallback((sessionId: number) => {
    const active = useTitlePreviewStore.getState().activePreview;
    if (active?.sessionId === sessionId && active.dismissOnRelease) {
      useTitlePreviewStore.getState().dismissPreview(sessionId);
    }
  }, []);

  const displayPosts = useMemo(
    () => (ranked && !isSearch ? uniquePosts.slice(0, 10) : uniquePosts),
    [isSearch, ranked, uniquePosts],
  );

  const renderItem = useCallback(
    ({item, index}: {item: Post; index: number}) => {
      const card = (
        <SliderPosterItem
          item={item}
          enableHoldPreview={holdPreviewEnabled}
          onPressItem={handleItemPress}
          onPreviewStart={handlePreviewStart}
          onPreviewRelease={handlePreviewRelease}
        />
      );
      if (!ranked || isSearch || isTV) {
        return card;
      }
      const rankColor = RANK_ACCENTS[index % RANK_ACCENTS.length];
      const isDoubleDigit = index + 1 >= 10;
      return (
        <View
          style={{
            paddingLeft: isDoubleDigit ? 28 : 20,
            position: 'relative',
            overflow: 'visible',
          }}>
          {card}
          <View
            pointerEvents="none"
            style={{
              position: 'absolute',
              left: 0,
              bottom: 24,
              zIndex: 30,
            }}>
            <AppText
              allowFontScaling={false}
              style={{
                fontSize: isDoubleDigit ? 46 : 54,
                lineHeight: isDoubleDigit ? 48 : 56,
                fontWeight: '900',
                letterSpacing: -2,
                color: rankColor,
                textShadowColor: 'rgba(255, 255, 255, 0.96)',
                textShadowOffset: {width: 0, height: 0},
                textShadowRadius: 5,
              }}>
              {index + 1}
            </AppText>
          </View>
        </View>
      );
    },
    [
      handleItemPress,
      handlePreviewRelease,
      handlePreviewStart,
      holdPreviewEnabled,
      isSearch,
      ranked,
    ],
  );

  const keyExtractor = useCallback(
    (item: Post, index: number) =>
      JSON.stringify([
        item.provider || providerValue || fallbackProviderValue || '',
        item.link || index,
      ]),
    [providerValue, fallbackProviderValue],
  );

  return (
    <TVFocusGuide
      autoFocus={false}
      style={{gap: 14, marginTop: 28, overflow: 'visible'}}>
      <View
        style={{
          alignItems: 'center',
          flexDirection: 'row',
          justifyContent: 'space-between',
          paddingHorizontal: 20,
        }}>
        <View style={{flexDirection: 'row', alignItems: 'center', flex: 1, marginRight: 12, gap: 9, minWidth: 0}}>
          <View
            style={{
              width: 5,
              height: 20,
              borderRadius: 3,
              backgroundColor: categoryAccent.color,
            }}
          />
          <AppText
            role="titleLargeEmphasized"
            style={{
              color: ALTSTREAM_COLORS.text.primary,
              fontWeight: '800',
              flex: 1,
              minWidth: 0,
            }}
            numberOfLines={1}>
            {title}
          </AppText>
        </View>
        {filter !== 'recent' && !discoveryItems && (
          isTV ? (
            <TVFocusable
              accessibilityRole="button"
              accessibilityLabel={'See all ' + title}
              onPress={handleMorePress}
              borderRadius={18}
              focusScale={1.1}
              focusBorderColor={focusBorderColor}
              style={{
                backgroundColor: categoryAccent.tint,
                borderRadius: 18,
                borderWidth: 1,
                borderColor: categoryAccent.border,
                flexShrink: 0,
                justifyContent: 'center',
                minHeight: 36,
                paddingLeft: 14,
                paddingRight: 8,
              }}>
              <View
                style={{
                  alignItems: 'center',
                  flexDirection: 'row',
                  flexWrap: 'nowrap',
                  height: 24,
                  justifyContent: 'center',
                }}>
                <AppText
                  role="labelLargeEmphasized"
                  numberOfLines={1}
                  style={{color: categoryAccent.color, marginRight: 2, fontWeight: '700'}}>
                  See all
                </AppText>
                <MaterialCommunityIcons
                  name="chevron-right"
                  color={categoryAccent.color}
                  size={20}
                />
              </View>
            </TVFocusable>
          ) : (
            <BouncyPressable
              accessibilityRole="button"
              accessibilityLabel={'See all ' + title}
              onPress={handleMorePress}
              hapticPreset="lightTap"
              style={{
                backgroundColor: ALTSTREAM_GLASS.surfaceElevated,
                borderRadius: 18,
                borderWidth: 1,
                borderColor: categoryAccent.border,
                flexShrink: 0,
                justifyContent: 'center',
                minHeight: 34,
                paddingLeft: 13,
                paddingRight: 8,
                ...ALTSTREAM_SHADOWS.soft,
              }}>
              <View
                style={{
                  alignItems: 'center',
                  flexDirection: 'row',
                  flexWrap: 'nowrap',
                  height: 22,
                  justifyContent: 'center',
                }}>
                <AppText
                  role="labelLargeEmphasized"
                  numberOfLines={1}
                  style={{color: categoryAccent.color, marginRight: 2, fontWeight: '700'}}>
                  See all
                </AppText>
                <MaterialCommunityIcons
                  name="chevron-right"
                  color={categoryAccent.color}
                  size={18}
                />
              </View>
            </BouncyPressable>
          )
        )}
      </View>
      {deferPosts ? (
        // One static placeholder instead of mounting animated skeletons and
        // native text/image cells for every incoming row in the same commit.
        <View accessibilityLabel={title + ' loading'} style={{height: 243, marginHorizontal: 20, borderRadius: 18, backgroundColor: colors.surfaceContainerHigh}} />
      ) : isLoading ? (
        isTV ? (
          <View className="flex flex-row gap-2 overflow-hidden">
            {Array.from({length: skeletonCount}).map((_, index) => (
              <View
                className="gap-2 flex mb-3 justify-center"
                style={{marginLeft: index === 0 ? 18 : 0, marginRight: 12}}
                key={index}>
                <SkeletonLoader height={186} width={124} />
                <SkeletonLoader height={14} width={110} />
              </View>
            ))}
          </View>
        ) : (
          <PosterRailGlassSkeleton count={skeletonCount} />
        )
      ) : (
        <FlatList
          scrollEnabled={!holdPreviewActive}
          key={isTV ? undefined : scrollKey}
          ref={listRef}
          onScrollBeginDrag={() => { restoreOffset(); beginUIInteraction(interactionKey + ":drag"); }}
          onScrollEndDrag={() => endUIInteraction(interactionKey + ":drag")}
          onMomentumScrollBegin={() => beginUIInteraction(interactionKey + ":momentum")}
          onMomentumScrollEnd={() => endUIInteraction(interactionKey + ":momentum")}
          onContentSizeChange={restoreOffset}
          onScroll={
            isTV || !scrollKey
              ? undefined
              : event => {
                  if (pendingOffset.current === undefined)
                    saveRowOffset(scrollKey, event.nativeEvent.contentOffset.x);
                }
          }
          scrollEventThrottle={100}
          showsHorizontalScrollIndicator={false}
          data={displayPosts}
          extraData={isSelected}
          horizontal
          style={{overflow: 'visible'}}
          contentContainerStyle={{
            paddingVertical: 12,
            paddingHorizontal: 20,
            overflow: 'visible',
          }}
          ItemSeparatorComponent={SliderSeparator}
          renderItem={renderItem}
          keyExtractor={keyExtractor}
          initialNumToRender={skeletonCount}
          maxToRenderPerBatch={isTV ? 8 : 4}
          // Phones keep one screen of posters on each side to bound provider
          // rebinding work. TV keeps two for held D-pad navigation.
          windowSize={isTV ? 5 : 3}
          removeClippedSubviews={false}
          ListFooterComponent={
            !isLoading && error ? (
              <View className="flex flex-row w-96 justify-center h-10 items-center">
                <AppText
                  role="bodyMedium"
                  className="text-center text-m3-error">
                  {error}
                </AppText>
              </View>
            ) : !isLoading && posts.length === 0 ? (
              <View className="flex flex-row w-96 justify-center h-10 items-center">
                <AppText
                  role="bodyMedium"
                  className="text-center text-m3-on-surface-variant">
                  No content found
                </AppText>
              </View>
            ) : isTV && filter !== 'recent' && !discoveryItems && posts.length > 0 ? (
              <View
                style={{
                  marginLeft: 14,
                  marginRight: 20,
                  justifyContent: 'center',
                  paddingVertical: 6,
                }}>
                <TVFocusable
                  accessibilityRole="button"
                  accessibilityLabel={`See all ${title}`}
                  onPress={handleMorePress}
                  focusScale={1.05}
                  focusBorderColor={focusBorderColor}
                  borderRadius={18}
                  style={{
                    width: 124,
                    height: 186,
                    borderRadius: 18,
                    backgroundColor: colors.surfaceContainerHigh,
                    alignItems: 'center',
                    justifyContent: 'center',
                    padding: 12,
                  }}>
                  <View
                    style={{
                      width: 48,
                      height: 48,
                      borderRadius: 24,
                      backgroundColor: colors.surfaceContainerHighest,
                      alignItems: 'center',
                      justifyContent: 'center',
                      marginBottom: 10,
                    }}>
                    <MaterialCommunityIcons
                      name="arrow-right"
                      color={colors.primary}
                      size={26}
                    />
                  </View>
                  <AppText
                    role="labelLargeEmphasized"
                    numberOfLines={2}
                    style={{color: colors.primary, textAlign: 'center'}}>
                    See all
                  </AppText>
                </TVFocusable>
              </View>
            ) : null
          }
        />
      )}
    </TVFocusGuide>
  );
};

export default memo(Slider);
