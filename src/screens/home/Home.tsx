import {useQuery} from '@tanstack/react-query';
import {getDiscoveryHomeCatalogs, type DiscoveryItem} from '../../lib/discovery';
import {
  trackerEntryToDiscoveryItem,
  useTrackerStore,
} from '../../lib/trackers';
import type {DiscoveryMode} from '../../lib/storage';
import useDiscoveryStore from '../../lib/zustand/discoveryStore';
import {useStagedHomeRows} from '../../lib/hooks/useStagedHomeRows';
import {scheduleWhenIdle} from '../../lib/performance/idleWork';
import {type ProviderExtension} from '../../lib/storage/extensionStorage';
import {
  beginUIInteraction,
  endUIInteraction,
} from '../../lib/performance/idleWork';
import {RefreshControl, ScrollView, StyleSheet, View, Modal, Pressable} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {
  ALTSTREAM_COLORS,
  ALTSTREAM_GRADIENTS,
  ALTSTREAM_SHADOWS,
  AmbientMeshBackground,
  FluidPressable,
  PrismGlassCard,
} from '../../components/ui';
import useHomeRowsStore, {
  applyHomeRowCustomization,
} from '../../lib/zustand/homeRowsStore';
import {
  HomeRowEditorSheet,
  type HomeRowDescriptor,
} from '../../components/home/HomeRowEditorSheet';
import {FlashList} from '@shopify/flash-list';
import Slider from '../../components/Slider';
import {useBrowsingProvider, useVisibleInstalledProviders} from '../../lib/hooks/useVisibleProviders';
import useTitlePreviewStore from '../../lib/zustand/titlePreviewStore';
import React, {useCallback, useEffect, useMemo, useState} from 'react';
import {useFocusEffect, useIsFocused} from '@react-navigation/native';
import HeroOptimized from '../../components/Hero';
import useContentStore from '../../lib/zustand/contentStore';
import useHeroStore from '../../lib/zustand/herostore';
import {syncFromSharedFolder} from '../../lib/sync/syncService';
import {
  useHomePageData,
  getRandomHeroPosts,
  clearHeroCache,
} from '../../lib/hooks/useHomePageData';
import ProviderDrawer from '../../components/ProviderDrawer';
import {RollingUpdateBanner} from '../../components/update/RollingUpdateBanner';
import {NativeStackScreenProps} from '@react-navigation/native-stack';
import {HomeStackParamList} from '../../App';
import {Drawer} from 'react-native-drawer-layout';
import {Post} from '../../lib/providers/types';
import Tutorial from '../../components/Touturial';
import {QueryErrorBoundary} from '../../components/ErrorBoundary';
import {StatusBar} from 'expo-status-bar';
import AppText from '../../components/ui/Text';
import {useM3Colors} from '../../theme/M3PaletteContext';
import ContinueWatching from '../../components/ContinueWatching';
import StatusBarScrim from '../../components/ui/StatusBarScrim';
import {isTV} from '../../lib/tv/constants';
import useNavigationPreferencesStore from '../../lib/zustand/navigationPreferencesStore';
import {useFloatingTabBarInset} from '../../components/navigation/FloatingTabBarInsetContext';

type Props = NativeStackScreenProps<HomeStackParamList, 'Home'>;

type HomeRow = {
  key: string;
  isLoading: boolean;
  title: string;
  filter: string;
  posts: Post[];
  error?: string;
  deferPosts?: boolean;
  discoveryItems?: DiscoveryItem[];
  ranked?: boolean;
};

const EMPTY_POSTS: Post[] = [];

const homeRowKey = (row: HomeRow) => row.key;

// Phones share structural recycling types; TV retains its focus/scroll policy.
const homeRowType = (row: HomeRow) =>
  isTV ? row.key : row.isLoading ? 'loading' : 'catalog';

// TV focus can only move to rows that are mounted. Keep about two rows ahead
// ready so fast D-pad presses do not run past the rendered content.
const HOME_DRAW_DISTANCE = isTV ? 800 : 250;

const Home = ({navigation}: Props) => {
  const discoveryMode = useDiscoveryStore(state => state.mode);
  const homeSourceMode = useDiscoveryStore(state => state.homeSourceMode);
  const setHomeSourceMode = useDiscoveryStore(state => state.setHomeSourceMode);
  const tmdbApiKey = useDiscoveryStore(state => state.tmdbApiKey);
  const aioManifestUrl = useDiscoveryStore(state => state.aioManifestUrl);
  const discoveryAvailable = discoveryMode !== 'off';
  const isDiscoveryActive = discoveryAvailable && homeSourceMode === 'discovery';
  const holdPreviewActive = useTitlePreviewStore(state => state.activePreview?.dismissOnRelease === true);
  const colors = useM3Colors();
  const insets = useSafeAreaInsets();
  const floatingTabBarInset = useFloatingTabBarInset();
  const [searchRequestKey, setSearchRequestKey] = useState(0);
  const isFocused = useIsFocused();
  const [statusBarScrimVisible, setStatusBarScrimVisible] = useState(false);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  // Keep Home controls/hero paused until the closing slide completes.
  const [drawerSceneActive, setDrawerSceneActive] = useState(false);
  const [manualRefreshing, setManualRefreshing] = useState(false);
  const [isAtTop, setIsAtTop] = useState(true);
  const [heroVisible, setHeroVisible] = useState(true);
  const [rowEditorVisible, setRowEditorVisible] = useState(false);
  const rowConfig = useHomeRowsStore(state => state.config);
  const syncedEntries = useTrackerStore(state => state.syncedEntries);
  const syncedWatchlistItems = useMemo(
    () => syncedEntries.map(trackerEntryToDiscoveryItem),
    [syncedEntries],
  );
  const showContinueWatching = useNavigationPreferencesStore(
    state => state.showContinueWatching,
  );

  const disableDrawer = useNavigationPreferencesStore(
    state => Boolean(state.disableDrawer),
  );

  const provider = useBrowsingProvider();
  const pendingProvider = React.useRef<ProviderExtension | null>(null);
  const selectProvider = useCallback((item: ProviderExtension) => {
    pendingProvider.current = item;
    setIsDrawerOpen(false);
  }, []);
  const finishDrawerTransition = useCallback((closing: boolean) => {
    endUIInteraction('home-drawer');
    if (closing) {
      setIsDrawerOpen(false);
      setDrawerSceneActive(false);
    }
    if (closing && pendingProvider.current) {
      const selected = pendingProvider.current;
      pendingProvider.current = null;
      useContentStore.getState().setProvider(selected);
    }
  }, []);
  const installedProviders = useVisibleInstalledProviders();
  const hasInstalledProviders = useContentStore(state => state.installedProviders.length > 0);
  const setHeroes = useHeroStore(state => state.setHeroes);

  const {
    data: discoveryData = [],
    isLoading: discoveryLoading,
    error: discoveryError,
    refetch: refetchDiscovery,
  } = useQuery({
    queryKey: ['discovery-home', discoveryMode, tmdbApiKey, aioManifestUrl],
    queryFn: ({signal}) =>
      getDiscoveryHomeCatalogs(
        discoveryMode as Exclude<DiscoveryMode, 'off'>,
        signal,
      ),
    enabled: isDiscoveryActive,
    staleTime: 5 * 60 * 1000,
  });

  // React Query for home page data with better error handling
  const {
    data: homeData = [],
    isLoading: providerLoading,
    catalog: skeletonCatalog,
    error: providerError,
    refetch,
    // isStale,
  } = useHomePageData({
    provider,
    enabled: !!(installedProviders?.length && provider?.value && !isDiscoveryActive),
  });
  const isLoading = isDiscoveryActive ? discoveryLoading : providerLoading;
  const error = isDiscoveryActive ? discoveryError : providerError;

  useEffect(
    () => () => {
      [
        'home-scroll',
        'home-momentum',
        'home-drawer',
        'home-drawer-gesture',
      ].forEach(endUIInteraction);
    },
    [],
  );

  // Memoized scroll handler
  const handleScroll = useCallback((event: any) => {
    const offsetY = event.nativeEvent?.contentOffset?.y ?? 0;
    setStatusBarScrimVisible(offsetY > 12);
    setIsAtTop(offsetY <= 0);
    setHeroVisible(offsetY < 410);
  }, []);

  // Heroes are kept per provider, so a refetch does not pick new ones.
  const heroPosts = useMemo(
    () => getRandomHeroPosts(homeData, provider?.value),
    [homeData, provider?.value],
  );

  React.useEffect(() => {
    setHeroes(heroPosts);
  }, [heroPosts, setHeroes]);

  useFocusEffect(
    useCallback(() => {
      return scheduleWhenIdle(() => {
        void syncFromSharedFolder();
        const tracker = useTrackerStore.getState();
        const hasTracker = Boolean(tracker.anilistToken || tracker.simklToken);
        const stale = !tracker.lastSyncedAt || Date.now() - tracker.lastSyncedAt > 15 * 60 * 1000;
        if (hasTracker && stale && !tracker.syncing) {
          void tracker.refreshSyncedLists().catch(() => {});
        }
      });
    }, []),
  );

  // Optimized refresh handler
  // Promise chain instead of try/finally: React Compiler skips any component
  // that contains a finally clause.
  const handleRefresh = useCallback(() => {
    setManualRefreshing(true);
    const refresh = async () => {
      clearHeroCache(provider?.value);
      await Promise.race([
        Promise.allSettled([
          isDiscoveryActive ? refetchDiscovery() : refetch(),
          syncFromSharedFolder().catch(e =>
            console.warn('[VegaSync] Home refresh sync failed:', e),
          ),
        ]),
        new Promise(resolve => setTimeout(resolve, 10000)),
      ]);
    };
    return refresh()
      .catch(refreshError => {
        console.error('Error refreshing home data:', refreshError);
      })
      .then(() => {
        setTimeout(() => {
          setManualRefreshing(false);
        }, 50);
      });
  }, [refetch, provider.value]);

  // Rows of the vertical list. The list mounts only the rows near the screen,
  // so opening Home no longer builds every catalog row and its posters at once.
  const discoveryHeroItems = useMemo(
    () =>
      isDiscoveryActive && discoveryData[0]?.items
        ? discoveryData[0].items.slice(0, 6)
        : undefined,
    [discoveryData, isDiscoveryActive],
  );

  const handleOpenDiscoveryItem = useCallback(
    (item: DiscoveryItem) => {
      navigation.navigate('DiscoveryDetails', {item});
    },
    [navigation],
  );

  const rawRows = useMemo<HomeRow[]>(() => {
    const syncedRow: HomeRow | null =
      syncedWatchlistItems.length > 0
        ? {
            key: 'synced-watchlist',
            isLoading: false,
            title: 'Synced Watchlist',
            filter: 'synced-watchlist',
            posts: EMPTY_POSTS,
            discoveryItems: syncedWatchlistItems,
          }
        : null;

    if (isDiscoveryActive) {
      if (discoveryLoading) {
        return ['Trending Now', 'Popular Movies', 'Popular Series'].map(
          (skeletonTitle, index) => ({
            key: 'discovery-skeleton-' + index,
            isLoading: true,
            title: skeletonTitle,
            filter: 'discovery-' + index,
            posts: EMPTY_POSTS,
          }),
        );
      }
      const dRows = discoveryData.map((row, idx) => ({
        key: 'discovery-' + discoveryMode + '-' + row.id,
        isLoading: false,
        title: row.title,
        filter: row.id,
        posts: EMPTY_POSTS,
        discoveryItems: row.items,
        ranked: idx === 0,
      }));
      return syncedRow ? [syncedRow, ...dRows] : dRows;
    }
    const pRows = isLoading
      ? skeletonCatalog.map((item, index) => ({
          key: JSON.stringify([
            provider.source?.author,
            provider.value,
            item.filter,
            index,
          ]),
          isLoading: true,
          title: item.title,
          filter: item.filter,
          posts: EMPTY_POSTS,
        }))
      : homeData.map((item, index) => ({
          key: JSON.stringify([
            provider.source?.author,
            provider.value,
            item.filter,
            index,
          ]),
          isLoading: !!item.isLoading,
          title: item.title,
          filter: item.filter,
          posts: item.Posts,
          error: item.error,
        }));
    return !isLoading && syncedRow ? [syncedRow, ...pRows] : pRows;
  }, [
    discoveryData,
    discoveryLoading,
    discoveryMode,
    homeData,
    isDiscoveryActive,
    isLoading,
    provider.source?.author,
    provider.value,
    skeletonCatalog,
    syncedWatchlistItems,
  ]);

  const rows = useMemo(
    () =>
      isLoading
        ? rawRows
        : applyHomeRowCustomization(rawRows, rowConfig).visible,
    [isLoading, rawRows, rowConfig],
  );

  const editorRowDescriptors = useMemo<HomeRowDescriptor[]>(
    () =>
      rawRows.map(r => ({
        id: r.filter || r.title,
        title: r.title,
      })),
    [rawRows],
  );

  const staged = useStagedHomeRows(
    rows,
    isDiscoveryActive
      ? 'discovery-' + discoveryMode + '-' + tmdbApiKey.slice(-6) + '-' + aioManifestUrl.length
      : JSON.stringify([
          provider.source?.author,
          provider.source?.url,
          provider.value,
          provider.version,
        ]),
    !isTV,
    isFocused,
  );
  const providerValue = provider?.value;
  const renderRow = useCallback(
    ({item}: {item: HomeRow}) => (
      <Slider
        isLoading={item.isLoading}
        title={item.title}
        posts={item.posts}
        filter={item.filter}
        providerValue={providerValue}
        scrollKey={item.key}
        error={item.error}
        deferPosts={item.deferPosts}
        enableHoldPreview={!isDiscoveryActive}
        discoveryItems={item.discoveryItems}
        onSelectDiscoveryItem={handleOpenDiscoveryItem}
        ranked={item.ranked}
      />
    ),
    [handleOpenDiscoveryItem, isDiscoveryActive, providerValue],
  );

  const openDrawer = useCallback(() => {
    if (!isTV && disableDrawer) {
      return;
    }
    setDrawerSceneActive(true);
    setIsDrawerOpen(true);
  }, [disableDrawer]);
  const closeDrawer = useCallback(() => setIsDrawerOpen(false), []);
  const acknowledgeNativeClose = useCallback(() => {
    // The library already animates overlay/gesture closes on the UI thread.
    // Commit controlled state in finishDrawerTransition, after that slide.
  }, []);
  const startDrawerTransition = useCallback(() => beginUIInteraction('home-drawer'), []);
  const startDrawerGesture = useCallback(() => beginUIInteraction('home-drawer-gesture'), []);
  const endDrawerGesture = useCallback(() => endUIInteraction('home-drawer-gesture'), []);

  // Memoized error message - only show if there is no cached data and an error occurred
  const errorComponent = useMemo(() => {
    const activeLength = isDiscoveryActive ? discoveryData.length : homeData.length;
    if (activeLength > 0 || isLoading || !error) {
      return null;
    }

    return (
      <PrismGlassCard
        accent="coral"
        radius={24}
        style={{
          margin: 16,
          minHeight: 190,
          alignItems: 'center',
          justifyContent: 'center',
          padding: 20,
        }}>
        <MaterialCommunityIcons
          name="alert-circle-outline"
          size={30}
          color="#E11D48"
        />
        <AppText
          role="titleMediumEmphasized"
          style={{color: '#0F172A', fontWeight: '800', marginTop: 8, textAlign: 'center'}}>
          {error?.message || 'Failed to load content'}
        </AppText>
        <AppText
          role="bodyMedium"
          style={{color: '#475569', marginTop: 4, textAlign: 'center'}}>
          Pull down to refresh and try again
        </AppText>
      </PrismGlassCard>
    );
  }, [discoveryData.length, error, isDiscoveryActive, isLoading, homeData.length]);

  // Early return for no providers
  if (
    !isDiscoveryActive &&
    (!installedProviders || installedProviders.length === 0 || !provider?.value)
  ) {
    return (
      <View style={{flex: 1, backgroundColor: ALTSTREAM_COLORS.canvas.alabaster}}>
        <AmbientMeshBackground variant="sky" />
        <ScrollView
          style={{flex: 1}}
          contentContainerStyle={{
            flexGrow: 1,
            paddingTop: isTV ? 12 : Math.max(insets.top + 16, 32),
            paddingBottom: isTV ? 0 : floatingTabBarInset,
          }}>
          {showContinueWatching && <ContinueWatching localOnly />}
          <View style={{flex: 1, minHeight: 400}}>
            {hasInstalledProviders && installedProviders.length === 0 ? (
              <PrismGlassCard accent="orange" radius={24} style={{margin: 20, padding: 20}}>
                <AppText role="bodyLarge" style={{color: ALTSTREAM_COLORS.text.primary, fontWeight: '600'}}>
                  Your installed providers are hidden. Change the 18+ provider setting in Preferences.
                </AppText>
              </PrismGlassCard>
            ) : (
              <Tutorial />
            )}
          </View>
        </ScrollView>
      </View>
    );
  }

  return (
    <QueryErrorBoundary>
      <View style={{flex: 1, backgroundColor: ALTSTREAM_COLORS.canvas.alabaster}}>
        <AmbientMeshBackground />
        <StatusBarScrim visible={statusBarScrimVisible} />
          <Drawer
            open={!isTV && isDrawerOpen}
            onOpen={openDrawer}
            onClose={acknowledgeNativeClose}
            onTransitionStart={startDrawerTransition}
            onTransitionEnd={finishDrawerTransition}
            onGestureStart={startDrawerGesture}
            onGestureEnd={endDrawerGesture}
            onGestureCancel={endDrawerGesture}
            drawerPosition="left"
            drawerType="front"
            drawerStyle={{width: 268, backgroundColor: 'transparent'}}
            swipeEdgeWidth={disableDrawer ? 0 : 70}
            swipeEnabled={!disableDrawer && !isTV}
            renderDrawerContent={() =>
              !disableDrawer && !isTV ? (
                <ProviderDrawer
                  isOpen={isDrawerOpen}
                  onSelectProvider={selectProvider}
                  onClose={closeDrawer}
                />
              ) : null
            }>
            <StatusBar style="dark" />

            <FlashList
              scrollEnabled={!holdPreviewActive}
              data={staged.rows}
              onViewableItemsChanged={staged.onViewableItemsChanged}
              renderItem={renderRow}
              keyExtractor={homeRowKey}
              getItemType={homeRowType}
              drawDistance={HOME_DRAW_DISTANCE}
              maxItemsInRecyclePool={isTV ? undefined : 4}
              onScrollBeginDrag={() => beginUIInteraction('home-scroll')}
              onScrollEndDrag={() => endUIInteraction('home-scroll')}
              onMomentumScrollBegin={() => beginUIInteraction('home-momentum')}
              onMomentumScrollEnd={() => endUIInteraction('home-momentum')}
              onScroll={handleScroll}
              scrollEventThrottle={16}
              showsVerticalScrollIndicator={false}
              style={{backgroundColor: "transparent"}}
              contentContainerStyle={{paddingBottom: isTV ? 120 : 48 + floatingTabBarInset}}
              refreshControl={
                <RefreshControl
                  colors={[ALTSTREAM_COLORS.accents.sky, ALTSTREAM_COLORS.accents.emerald]}
                  tintColor={ALTSTREAM_COLORS.accents.sky}
                  progressBackgroundColor="#FFFFFF"
                  refreshing={manualRefreshing}
                  onRefresh={handleRefresh}
                  enabled={isAtTop || manualRefreshing}
                />
              }
              ListHeaderComponent={
                <>
                  {!isTV && (
                    <View
                      style={{
                        paddingHorizontal: 16,
                        paddingTop: insets.top + 8,
                        paddingBottom: 12,
                      }}>
                      <PrismGlassCard
                        accent="sky"
                        radius={24}
                        elevation="medium">
                        <View
                          style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            paddingHorizontal: 14,
                            paddingVertical: 10,
                          }}>
                          <View style={{flexDirection: 'row', alignItems: 'center', gap: 9}}>
                            <LinearGradient
                              colors={[...ALTSTREAM_GRADIENTS.emeraldSky.colors]}
                              start={{x: 0, y: 0}}
                              end={{x: 1, y: 1}}
                              style={{
                                width: 32,
                                height: 32,
                                borderRadius: 11,
                                alignItems: 'center',
                                justifyContent: 'center',
                              }}>
                              <MaterialCommunityIcons name="play" size={18} color="#FFFFFF" />
                            </LinearGradient>
                            <View style={{flexDirection: 'row', alignItems: 'baseline'}}>
                              <AppText
                                role="titleMediumEmphasized"
                                style={{
                                  color: ALTSTREAM_COLORS.text.primary,
                                  fontWeight: '800',
                                  letterSpacing: -0.3,
                                }}>
                                Alt
                              </AppText>
                              <AppText
                                role="titleMediumEmphasized"
                                style={{
                                  color: ALTSTREAM_COLORS.accents.sky,
                                  fontWeight: '800',
                                  letterSpacing: -0.3,
                                }}>
                                Stream
                              </AppText>
                            </View>
                          </View>

                          <View style={{flexDirection: 'row', alignItems: 'center', gap: 6}}>
                            {discoveryAvailable && (
                              <FluidPressable
                                onPress={() =>
                                  setHomeSourceMode(
                                    isDiscoveryActive ? 'providers' : 'discovery',
                                  )
                                }
                                hapticPreset="softSelect"
                                sheenBorderRadius={999}
                                accessibilityRole="button"
                                accessibilityLabel={
                                  isDiscoveryActive
                                    ? 'Switch to Providers mode'
                                    : 'Switch to Discovery mode'
                                }
                                style={{
                                  flexDirection: 'row',
                                  alignItems: 'center',
                                  gap: 5,
                                  paddingHorizontal: 10,
                                  paddingVertical: 7,
                                  borderRadius: 999,
                                  backgroundColor: isDiscoveryActive
                                    ? discoveryMode === 'tmdb'
                                      ? ALTSTREAM_COLORS.accents.skySoft
                                      : ALTSTREAM_COLORS.accents.emeraldSoft
                                    : 'rgba(15, 23, 42, 0.06)',
                                  borderWidth: 1,
                                  borderColor: isDiscoveryActive
                                    ? discoveryMode === 'tmdb'
                                      ? 'rgba(14, 165, 233, 0.36)'
                                      : 'rgba(16, 185, 129, 0.36)'
                                    : 'rgba(15, 23, 42, 0.10)',
                                }}>
                                <View
                                  style={{
                                    width: 7,
                                    height: 7,
                                    borderRadius: 4,
                                    backgroundColor: isDiscoveryActive
                                      ? discoveryMode === 'tmdb'
                                        ? ALTSTREAM_COLORS.accents.sky
                                        : ALTSTREAM_COLORS.accents.emerald
                                      : ALTSTREAM_COLORS.accents.amber,
                                  }}
                                />
                                <AppText
                                  role="labelSmall"
                                  numberOfLines={1}
                                  style={{
                                    color: isDiscoveryActive
                                      ? discoveryMode === 'tmdb'
                                        ? ALTSTREAM_COLORS.accents.skyDeep
                                        : ALTSTREAM_COLORS.accents.emeraldDeep
                                      : ALTSTREAM_COLORS.text.primary,
                                    fontWeight: '800',
                                  }}>
                                  {isDiscoveryActive
                                    ? 'Discovery'
                                    : 'Providers'}
                                </AppText>
                              </FluidPressable>
                            )}
                            {!disableDrawer && !isDiscoveryActive && (
                              <FluidPressable
                                onPress={openDrawer}
                                hapticPreset="lightTap"
                                sheenBorderRadius={999}
                                accessibilityRole="button"
                                accessibilityLabel="Switch content provider"
                                style={{
                                  flexDirection: 'row',
                                  alignItems: 'center',
                                  gap: 5,
                                  maxWidth: 120,
                                  paddingHorizontal: 10,
                                  paddingVertical: 7,
                                  borderRadius: 999,
                                  backgroundColor: 'rgba(14, 165, 233, 0.11)',
                                  borderWidth: 1,
                                  borderColor: 'rgba(14, 165, 233, 0.28)',
                                }}>
                                <View
                                  style={{
                                    width: 7,
                                    height: 7,
                                    borderRadius: 4,
                                    backgroundColor: ALTSTREAM_COLORS.accents.emerald,
                                  }}
                                />
                                <AppText
                                  role="labelMedium"
                                  numberOfLines={1}
                                  style={{
                                    color: ALTSTREAM_COLORS.text.primary,
                                    fontWeight: '700',
                                    flexShrink: 1,
                                  }}>
                                  {provider?.display_name || 'Providers'}
                                </AppText>
                                <MaterialCommunityIcons
                                  name="chevron-down"
                                  size={15}
                                  color={ALTSTREAM_COLORS.accents.skyDeep}
                                />
                              </FluidPressable>
                            )}

                            <FluidPressable
                              onPress={() => setRowEditorVisible(true)}
                              hapticPreset="lightTap"
                              sheenBorderRadius={19}
                              accessibilityRole="button"
                              accessibilityLabel="Customize Home rows"
                              style={{
                                width: 36,
                                height: 36,
                                borderRadius: 18,
                                alignItems: 'center',
                                justifyContent: 'center',
                                backgroundColor: 'rgba(207, 250, 254, 0.86)',
                                borderWidth: 1,
                                borderColor: 'rgba(6, 182, 212, 0.34)',
                                ...ALTSTREAM_SHADOWS.soft,
                              }}>
                              <MaterialCommunityIcons
                                name="tune-variant"
                                size={18}
                                color="#0E7490"
                              />
                            </FluidPressable>

                            <FluidPressable
                              onPress={() => {
                                if (isDiscoveryActive) {
                                  (navigation.getParent() as any)?.navigate('SearchStack');
                                } else {
                                  setSearchRequestKey(k => k + 1);
                                }
                              }}
                              hapticPreset="lightTap"
                              sheenBorderRadius={19}
                              accessibilityRole="button"
                              accessibilityLabel={'Search in ' + (provider?.display_name || 'provider')}
                              style={{
                                width: 36,
                                height: 36,
                                borderRadius: 18,
                                alignItems: 'center',
                                justifyContent: 'center',
                                backgroundColor: 'rgba(255, 255, 255, 0.92)',
                                borderWidth: 1,
                                borderColor: 'rgba(14, 165, 233, 0.24)',
                                ...ALTSTREAM_SHADOWS.soft,
                              }}>
                              <MaterialCommunityIcons
                                name="magnify"
                                size={19}
                                color={ALTSTREAM_COLORS.accents.skyDeep}
                              />
                            </FluidPressable>
                          </View>
                        </View>
                      </PrismGlassCard>
                    </View>
                  )}
                  {!isTV && <RollingUpdateBanner />}
                  <HeroOptimized
                    isDrawerOpen={isTV ? isDrawerOpen : drawerSceneActive}
                    isVisible={heroVisible}
                    isLoading={isDiscoveryActive && discoveryLoading}
                    onOpenDrawer={openDrawer}
                    searchRequestKey={searchRequestKey}
                    discoveryItems={discoveryHeroItems}
                    onSelectDiscoveryItem={handleOpenDiscoveryItem}
                  />
                  {showContinueWatching && <ContinueWatching />}
                </>
              }
              ListFooterComponent={
                <View className="pb-8">
                  {errorComponent}
                  <View className="h-8" />
                </View>
              }
            />
          </Drawer>

          {isTV && isDrawerOpen ? (
            <Modal
              transparent
              visible={isDrawerOpen}
              animationType="fade"
              statusBarTranslucent
              onRequestClose={() => setIsDrawerOpen(false)}>
              <View
                style={{
                  flex: 1,
                  flexDirection: 'row',
                  backgroundColor: 'rgba(15, 23, 42, 0.28)',
                }}>
                <View
                  style={{
                    width: 340,
                    height: '100%',
                    backgroundColor: ALTSTREAM_COLORS.canvas.alabaster,
                  }}>
                  <ProviderDrawer onClose={() => setIsDrawerOpen(false)} />
                </View>
                <Pressable
                  style={{flex: 1}}
                  onPress={() => setIsDrawerOpen(false)}
                  focusable={false}
                />
              </View>
            </Modal>
          ) : null}

          <HomeRowEditorSheet
            visible={rowEditorVisible}
            onClose={() => setRowEditorVisible(false)}
            rows={editorRowDescriptors}
          />
      </View>
    </QueryErrorBoundary>
  );
};

export default React.memo(Home);
