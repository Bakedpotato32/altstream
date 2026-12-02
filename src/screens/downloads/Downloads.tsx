import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import {useFocusEffect, useIsFocused, useNavigation} from '@react-navigation/native';
import type {NativeStackNavigationProp} from '@react-navigation/native-stack';
import {StatusBar} from 'expo-status-bar';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  BackHandler,
  Dimensions,
  FlatList,
  ToastAndroid,
  View,
  findNodeHandle,
} from 'react-native';
import ReactNativeHapticFeedback, {
  HapticFeedbackTypes,
} from 'react-native-haptic-feedback';
import type {DownloadsStackParamList, RootStackParamList} from '../../App';
import MediaPosterCard from '../../components/MediaPosterCard';
import AppText from '../../components/ui/Text';
import {TVFocusable, TVFocusGuide} from '../../components/tv';
import {isTV} from '../../lib/tv';
import {useTVFocusBorderColor} from '../../lib/tv/useTVFocusBorderColor';
import useTVNavigationStore from '../../lib/zustand/tvNavigationStore';
import {
  DownloadedMediaGroup,
  groupCompletedDownloads,
} from '../../lib/downloadLibrary';
import {useDownloadsMaintenance} from '../../lib/hooks/useDownloadsMaintenance';
import {deleteLocalEpisodes} from '../../lib/localContent/delete';
import {localLibraryItem, localContentId} from '../../lib/localContent/library';
import {settingsStorage} from '../../lib/storage';
import {showAppDialog} from '../../lib/zustand/appDialogStore';
import useDownloadsStore, {
  selectCompletedDownloads,
  selectCurrentDownloads,
  type DownloadItem,
} from '../../lib/zustand/downloadsStore';
import useLocalContentStore from '../../lib/zustand/localContentStore';
import {useShallow} from 'zustand/react/shallow';
import {useM3Colors} from '../../theme/M3PaletteContext';
import DownloadsEmptyState from './components/DownloadsEmptyState';
import {DownloadedShowFolderCard} from './components/DownloadedShowFolderCard';
import CurrentDownloadsSection from '../settings/components/CurrentDownloadsSection';
import MissingDownloadsSection from '../settings/components/MissingDownloadsSection';
import {useFloatingTabBarInset} from '../../components/navigation/FloatingTabBarInsetContext';
import {deleteDownloadedMediaGroups} from './utils/deleteDownloadGroups';
import {downloadOutputExists} from '../../lib/downloadDestination';
import {buildOfflinePlayerParamsForDownload} from '../../lib/player/offlineContinueWatching';
import LinearGradient from 'react-native-linear-gradient';
import {formatDownloadBytes} from '../../lib/downloadFormatting';
import {useIsOffline} from '../../lib/hooks/useIsOffline';
import {
  ALTSTREAM_COLORS,
  AmbientMeshBackground,
  FluidPressable,
  PrismGlassCard,
  PrismPill,
  haptics,
} from '../../components/ui';
import LibrarySegmentedTabs, {setPendingLibrarySegment} from '../../components/library/LibrarySegmentedTabs';
import DownloadsSelectionBottomBar from './components/DownloadsSelectionBottomBar';
import DownloadsSelectionHeader from './components/DownloadsSelectionHeader';

const Downloads = () => {
  const insets = useSafeAreaInsets();
  const colors = useM3Colors();
  const floatingTabBarInset = useFloatingTabBarInset();
  const focusBorderColor = useTVFocusBorderColor();
  const navigation =
    useNavigation<NativeStackNavigationProp<DownloadsStackParamList>>();
  const screenFocused = useIsFocused();
  useDownloadsMaintenance();
  const completed = useDownloadsStore(useShallow(selectCompletedDownloads));
  const currentDownloads = useDownloadsStore(useShallow(selectCurrentDownloads));
  const downloadsMap = useDownloadsStore(state => state.downloads);
  const markMissing = useDownloadsStore(state => state.markMissing);
  const groups = useMemo(() => groupCompletedDownloads(completed), [completed]);
  const localTitles = useLocalContentStore(state => state.titles);
  // Imported local content, as listed in Library. It opens the same Info page.
  const localItems = useMemo(
    () =>
      localTitles
        .filter(title => title.inLibrary !== false)
        .map(localLibraryItem),
    [localTitles],
  );
  const allCardIds = [...groups.map(group => group.id), ...localItems.map(item => item.link)];
  // Without downloads, the first local card takes the first card's focus role.
  const hasCards = groups.length > 0 || localItems.length > 0;
  const [selectedGroupIds, setSelectedGroupIds] = useState<Set<string>>(
    new Set(),
  );
  const [expandedGroupIds, setExpandedGroupIds] = useState<Set<string>>(
    new Set(),
  );
  const [isSelectionModeActive, setIsSelectionModeActive] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const {isOffline, recheck: recheckConnectivity} = useIsOffline();
  const [fsInfo, setFsInfo] = useState<{totalSpace: number; freeSpace: number} | null>(null);

  useEffect(() => {
    let cancelled = false;
    const loadDiskStorage = async () => {
      try {
        const FS = require('expo-file-system');
        const free = await FS.getFreeDiskStorageAsync?.();
        const total = await FS.getTotalDiskCapacityAsync?.();
        if (
          !cancelled &&
          typeof free === 'number' &&
          Number.isFinite(free) &&
          free >= 0
        ) {
          const resolvedTotal =
            typeof total === 'number' && Number.isFinite(total) && total > 0
              ? total
              : free > 0
                ? free * 2
                : 0;
          if (resolvedTotal > 0) {
            setFsInfo({totalSpace: resolvedTotal, freeSpace: free});
          }
        }
      } catch {
        // Safe fallback when scoped storage disallows disk capacity queries.
      }
    };
    void loadDiskStorage();
    return () => {
      cancelled = true;
    };
  }, [completed.length]);

  const totalDownloadedBytes = useMemo(
    () =>
      completed.reduce(
        (sum, item) => sum + (item.totalBytes || item.downloadedBytes || 0),
        0,
      ),
    [completed],
  );

  const selectButtonRef = useRef<View>(null);
  const firstCardRef = useRef<View>(null);
  const currentDownloadActionRef = useRef<View>(null);
  const exploreButtonRef = useRef<View>(null);
  const [selectButtonNode, setSelectButtonNode] = useState<number | null>(null);
  const [firstCardNode, setFirstCardNode] = useState<number | null>(null);
  const [currentDownloadActionNode, setCurrentDownloadActionNode] = useState<number | null>(null);
  const [exploreButtonNode, setExploreButtonNode] = useState<number | null>(null);

  const isSelectionMode = isSelectionModeActive || selectedGroupIds.size > 0;

  const screenWidth = Dimensions.get('window').width;
  const containerPadding = 12;
  const itemSpacing = 10;
  const railWidth = isTV ? 96 : 0;
  const availableWidth = screenWidth - railWidth - containerPadding * 2;
  const targetItemWidth = isTV ? 160 : 100;
  const columns = Math.max(
    2,
    Math.floor((availableWidth + itemSpacing) / (targetItemWidth + itemSpacing)),
  );
  const cardWidth = (availableWidth - itemSpacing * (columns - 1)) / columns;

  const updateSelectButtonNode = useCallback(() => {
    if (!isTV) return;
    if (selectButtonRef.current) {
      const handle = findNodeHandle(selectButtonRef.current);
      if (handle) setSelectButtonNode(handle);
    }
  }, []);

  const updateFirstCardNode = useCallback(() => {
    if (!isTV) return;
    if (firstCardRef.current) {
      const handle = findNodeHandle(firstCardRef.current);
      if (handle) {
        setFirstCardNode(handle);
        if (isTV && screenFocused && currentDownloads.length === 0) {
          useTVNavigationStore.getState().setActiveScreenFocusHandle(handle);
        }
      }
    }
  }, [screenFocused, currentDownloads.length]);

  const updateCurrentDownloadActionNode = useCallback(() => {
    if (!isTV) return;
    const handle = findNodeHandle(currentDownloadActionRef.current);
    setCurrentDownloadActionNode(handle);
    if (isTV && screenFocused && handle) {
      useTVNavigationStore.getState().setActiveScreenFocusHandle(handle);
    }
  }, [screenFocused]);

  useEffect(() => {
    if (!isTV || !screenFocused || currentDownloads.length === 0) return;
    const timer = setTimeout(updateCurrentDownloadActionNode, 250);
    return () => clearTimeout(timer);
  }, [currentDownloads.length, screenFocused, updateCurrentDownloadActionNode]);

  const updateExploreButtonNode = useCallback(() => {
    if (!isTV) return;
    if (exploreButtonRef.current) {
      const handle = findNodeHandle(exploreButtonRef.current);
      if (handle) {
        setExploreButtonNode(handle);
        if (isTV && screenFocused && currentDownloads.length === 0 && groups.length === 0) {
          useTVNavigationStore.getState().setActiveScreenFocusHandle(handle);
        }
      }
    }
  }, [screenFocused, currentDownloads.length, groups.length]);

  useEffect(() => {
    if (!isTV || !screenFocused) return;
    const t = setTimeout(() => {
      updateSelectButtonNode();
      updateFirstCardNode();
      updateExploreButtonNode();
    }, 150);
    return () => clearTimeout(t);
  }, [
    screenFocused,
    groups.length,
    isSelectionModeActive,
    selectedGroupIds.size,
    updateSelectButtonNode,
    updateFirstCardNode,
    updateExploreButtonNode,
  ]);

  useFocusEffect(
    useCallback(() => {
      if (!isTV) return;
      if (currentDownloads.length > 0 && currentDownloadActionNode) {
        useTVNavigationStore.getState().setActiveScreenFocusHandle(currentDownloadActionNode);
      } else if (hasCards && firstCardNode) {
        useTVNavigationStore.getState().setActiveScreenFocusHandle(firstCardNode);
      } else if (exploreButtonNode) {
        useTVNavigationStore.getState().setActiveScreenFocusHandle(exploreButtonNode);
      }
      // The card focused before opening details restores itself on return.
    }, [hasCards, firstCardNode, exploreButtonNode, currentDownloads.length, currentDownloadActionNode]),
  );


  const triggerHaptic = (
    type: HapticFeedbackTypes = HapticFeedbackTypes.effectTick,
  ) => {
    if (settingsStorage.isHapticFeedbackEnabled()) {
      ReactNativeHapticFeedback.trigger(type, {
        enableVibrateFallback: true,
        ignoreAndroidSystemSettings: false,
      });
    }
  };

  const handleCardPress = (groupId: string) => {
    if (isSelectionMode) {
      triggerHaptic(HapticFeedbackTypes.effectTick);
      setSelectedGroupIds(prev => {
        const next = new Set(prev);
        if (next.has(groupId)) {
          next.delete(groupId);
        } else {
          next.add(groupId);
        }
        return next;
      });
    } else {
      navigation.navigate('DownloadedDetails', {groupId});
    }
  };

  const toggleFolderExpanded = useCallback((groupId: string) => {
    haptics.lightTap();
    setExpandedGroupIds(prev => {
      const next = new Set(prev);
      if (next.has(groupId)) {
        next.delete(groupId);
      } else {
        next.add(groupId);
      }
      return next;
    });
  }, []);

  const handlePlayOfflineEpisode = useCallback(
    async (episode: DownloadItem) => {
      const exists = await downloadOutputExists(episode.filePath).catch(
        () => undefined,
      );
      if (exists === undefined) {
        ToastAndroid.show(
          'Unable to access download folder permission',
          ToastAndroid.SHORT,
        );
        return;
      }
      if (!exists) {
        markMissing(episode.id);
        ToastAndroid.show(
          'Downloaded file is missing from storage',
          ToastAndroid.SHORT,
        );
        return;
      }
      haptics.lightTap();
      const rootNav =
        navigation.getParent<NativeStackNavigationProp<RootStackParamList>>() ||
        (navigation as unknown as NativeStackNavigationProp<RootStackParamList>);
      rootNav.navigate(
        'Player',
        buildOfflinePlayerParamsForDownload(episode, downloadsMap, {
          alwaysCast: !isTV && settingsStorage.isAlwaysCastMode(),
          fallbackTitle: episode.showName || episode.title,
          fallbackPoster: episode.poster,
          fallbackBackground: episode.background,
          fallbackProvider: episode.provider || 'vega',
          fallbackInfoUrl: episode.infoUrl,
        }),
      );
    },
    [downloadsMap, markMissing, navigation],
  );

  const handleCardLongPress = (groupId: string) => {
    triggerHaptic(HapticFeedbackTypes.impactMedium);
    setIsSelectionModeActive(true);
    setSelectedGroupIds(prev => {
      const next = new Set(prev);
      if (next.has(groupId)) {
        next.delete(groupId);
      } else {
        next.add(groupId);
      }
      return next;
    });
  };

  const handleExitSelection = () => {
    triggerHaptic(HapticFeedbackTypes.effectClick);
    setSelectedGroupIds(new Set());
    setIsSelectionModeActive(false);
  };

  // Declared after handleExitSelection: React Compiler skips components that
  // read a value before its declaration.
  useEffect(() => {
    if (!isSelectionMode) return;
    const backSub = BackHandler.addEventListener('hardwareBackPress', () => {
      handleExitSelection();
      return true;
    });
    return () => backSub.remove();
  }, [isSelectionMode]);

  const handleToggleSelectAll = () => {
    triggerHaptic(HapticFeedbackTypes.effectClick);
    if (selectedGroupIds.size === allCardIds.length) {
      setSelectedGroupIds(new Set());
    } else {
      setSelectedGroupIds(new Set(allCardIds));
    }
  };

  const handleInvertSelection = () => {
    triggerHaptic(HapticFeedbackTypes.effectClick);
    setSelectedGroupIds(prev => {
      const next = new Set<string>();
      allCardIds.forEach(id => {
        if (!prev.has(id)) {
          next.add(id);
        }
      });
      return next;
    });
  };

  // Promise chain instead of try/finally: React Compiler skips any component
  // that contains a finally clause.
  const deleteSelectedGroups = (targetGroups: DownloadedMediaGroup[]) => {
    setIsDeleting(true);
    return deleteDownloadedMediaGroups(targetGroups)
      .then(() => deleteLocalEpisodes(localTitles.filter(title => selectedGroupIds.has(localLibraryItem(title).link)).flatMap(title => title.episodes.map(episode => episode.uri))))
      .then(() => {
        setSelectedGroupIds(new Set());
        setIsSelectionModeActive(false);
      })
      .catch(err => {
        console.error('Error deleting selected download groups:', err);
        setSelectedGroupIds(new Set());
        setIsSelectionModeActive(false);
        showAppDialog({title: 'Could not delete all files', message: err instanceof Error ? err.message : String(err), actions: [{label: 'OK'}]});
      })
      .finally(() => {
        setIsDeleting(false);
      });
  };

  const handleDeletePress = () => {
    const selectedGroups = groups.filter(g => selectedGroupIds.has(g.id));
    const selectedLocal = localTitles.filter(title => selectedGroupIds.has(localLibraryItem(title).link));
    const selectedCount = selectedGroups.length + selectedLocal.length;
    if (selectedCount === 0) return;

    triggerHaptic(HapticFeedbackTypes.effectHeavyClick);
    const totalFiles = selectedGroups.reduce((acc, g) => acc + g.items.length, 0) + selectedLocal.reduce((sum, title) => sum + title.episodes.length, 0);
    const titleText =
      selectedCount === 1
        ? `"${selectedGroups[0]?.title || selectedLocal[0]?.metadata?.title || selectedLocal[0]?.name}"`
        : `${selectedCount} titles`;

    showAppDialog({
      title: `Delete ${selectedCount === 1 ? 'Title' : `${selectedCount} Titles`}?`,
      message: `Are you sure you want to permanently delete all downloaded files (${totalFiles} ${totalFiles === 1 ? 'file' : 'files'}) for ${titleText} from your device storage?`,
      variant: 'warning',
      actions: [
        {label: 'Cancel'},
        {
          label: 'Delete',
          variant: 'destructive',
          onPress: () => {
            deleteSelectedGroups(selectedGroups).catch(console.error);
          },
        },
      ],
    });
  };

  const isAllSelected =
    hasCards && selectedGroupIds.size === allCardIds.length;
  const listColumns = isTV ? columns : 1;
  const offlineReadyCount = groups.length + localItems.length;
  const deviceUsedRatio =
    fsInfo && fsInfo.totalSpace > 0
      ? Math.min(1, Math.max(0, (fsInfo.totalSpace - fsInfo.freeSpace) / fsInfo.totalSpace))
      : null;
  const deviceUsedPct =
    deviceUsedRatio !== null ? Math.round(deviceUsedRatio * 100) : null;
  const isStorageTight = deviceUsedPct !== null && deviceUsedPct >= 88;

  return (
    <TVFocusGuide
      key={isTV ? (screenFocused ? 'downloads-active' : 'downloads-inactive') : undefined}
      autoFocus={true}
      trapFocusRight={true}
      destinations={currentDownloads.length > 0
        ? [currentDownloadActionRef]
        : hasCards ? [firstCardRef] : [exploreButtonRef]}
      style={{flex: 1, backgroundColor: ALTSTREAM_COLORS.canvas.alabaster, paddingTop: isTV ? 0 : insets.top}}>
      <AmbientMeshBackground variant="warm" />
      <StatusBar style="dark" />

      {isSelectionMode ? (
        <DownloadsSelectionHeader
          selectedCount={selectedGroupIds.size}
          isAllSelected={isAllSelected}
          onExitSelection={handleExitSelection}
          onInvertSelection={handleInvertSelection}
          onToggleSelectAll={handleToggleSelectAll}
        />
      ) : null}

      <FlatList
        data={groups}
        key={`downloads-cols-${listColumns}`}
        numColumns={listColumns}
        keyExtractor={item => item.id}
        columnWrapperStyle={
          listColumns > 1
            ? {gap: itemSpacing, justifyContent: 'flex-start'}
            : undefined
        }
        contentContainerStyle={{
          paddingHorizontal: containerPadding,
          paddingTop: isSelectionMode ? 14 : 0,
          paddingBottom: (isSelectionMode ? 120 : 80) + floatingTabBarInset,
        }}
        ListHeaderComponent={
          !isSelectionMode ? (
            <View>
              <View
                style={{
                  alignItems: 'center',
                  flexDirection: 'row',
                  justifyContent: 'space-between',
                  marginBottom: 12,
                  marginTop: isTV ? 16 : 8,
                  paddingLeft: isTV ? 12 : 6,
                  paddingRight: isTV ? 48 : 6,
                }}>
                <View style={{flexDirection: 'row', alignItems: 'center', gap: 10}}>
                  <View
                    style={{
                      width: 6,
                      height: 26,
                      borderRadius: 3,
                      backgroundColor: ALTSTREAM_COLORS.accents.amber,
                    }}
                  />
                  <AppText
                    role="headlineLargeEmphasized"
                    style={{color: ALTSTREAM_COLORS.text.primary, fontWeight: '800'}}>
                    Downloads
                  </AppText>
                </View>
                {hasCards ? (
                  <TVFocusable
                    ref={selectButtonRef}
                    onLayout={updateSelectButtonNode}
                    accessibilityRole="button"
                    accessibilityLabel="Select items"
                    nextFocusRight={selectButtonNode ?? undefined}
                    nextFocusUp={selectButtonNode ?? undefined}
                    nextFocusDown={firstCardNode ?? undefined}
                    nextFocusLeft={firstCardNode ?? undefined}
                    onPress={() => {
                      triggerHaptic(HapticFeedbackTypes.effectClick);
                      setIsSelectionModeActive(true);
                    }}
                    borderRadius={18}
                    focusScale={1.08}
                    focusBorderColor={focusBorderColor}
                    style={{
                      alignItems: 'center',
                      backgroundColor: colors.surfaceContainerHigh,
                      borderRadius: 18,
                      flexDirection: 'row',
                      gap: 6,
                      justifyContent: 'center',
                      minHeight: 36,
                      paddingHorizontal: 14,
                    }}>
                    <MaterialCommunityIcons
                      name="checkbox-multiple-marked-outline"
                      size={18}
                      color={colors.primary}
                    />
                    <AppText
                      role="labelLargeEmphasized"
                      style={{color: colors.primary}}>
                      Select
                    </AppText>
                  </TVFocusable>
                ) : null}
              </View>
              {!isTV && (
                <View style={{marginBottom: 14, gap: 10}}>
                  <LibrarySegmentedTabs
                    activeTab="downloads"
                    segments={['watchlist', 'history', 'progress', 'downloads']}
                    onSelectTab={tab => {
                      if (tab === 'watchlist' || tab === 'history' || tab === 'progress') {
                        setPendingLibrarySegment(tab);
                        (navigation.getParent() as any)?.navigate('WatchListStack');
                      }
                    }}
                  />

                  {(isOffline || offlineReadyCount > 0) && (
                    <PrismGlassCard
                      accent={isOffline ? 'coral' : 'emerald'}
                      elevated
                      radius={20}
                      padding={0}>
                      <View
                        style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          gap: 10,
                          paddingHorizontal: 14,
                          paddingVertical: 11,
                        }}>
                        <View
                          style={{
                            width: 36,
                            height: 36,
                            borderRadius: 12,
                            backgroundColor: isOffline
                              ? ALTSTREAM_COLORS.accents.coralSoft
                              : ALTSTREAM_COLORS.accents.emeraldSoft,
                            borderWidth: 1,
                            borderColor: isOffline
                              ? 'rgba(244, 63, 94, 0.35)'
                              : 'rgba(16, 185, 129, 0.35)',
                            alignItems: 'center',
                            justifyContent: 'center',
                          }}>
                          <MaterialCommunityIcons
                            name={isOffline ? 'wifi-off' : 'cloud-check-outline'}
                            size={18}
                            color={
                              isOffline
                                ? ALTSTREAM_COLORS.accents.coral
                                : ALTSTREAM_COLORS.accents.emerald
                            }
                          />
                        </View>
                        <View style={{flex: 1}}>
                          <AppText
                            role="labelLarge"
                            style={{
                              color: ALTSTREAM_COLORS.text.primary,
                              fontWeight: '800',
                            }}>
                            {isOffline
                              ? 'Offline Mode Active'
                              : 'Offline Mode Ready'}
                          </AppText>
                          <AppText
                            role="labelSmall"
                            style={{color: ALTSTREAM_COLORS.text.secondary}}>
                            {isOffline
                              ? offlineReadyCount > 0
                                ? `No connection • ${offlineReadyCount} saved ${offlineReadyCount === 1 ? 'title' : 'titles'} ready to play`
                                : 'No internet connection • Downloads paused'
                              : `${offlineReadyCount} saved ${offlineReadyCount === 1 ? 'title' : 'titles'} • ${completed.length} ${completed.length === 1 ? 'file' : 'files'} ready offline`}
                          </AppText>
                        </View>
                        {isOffline ? (
                          <PrismPill
                            label="Retry"
                            icon="refresh"
                            accent="coral"
                            onPress={() => {
                              haptics.lightTap();
                              recheckConnectivity();
                            }}
                          />
                        ) : (
                          <View
                            style={{
                              paddingHorizontal: 9,
                              paddingVertical: 4,
                              borderRadius: 999,
                              backgroundColor: ALTSTREAM_COLORS.accents.emeraldSoft,
                              borderWidth: 1,
                              borderColor: 'rgba(16, 185, 129, 0.32)',
                            }}>
                            <AppText
                              role="labelSmall"
                              style={{
                                color: ALTSTREAM_COLORS.accents.emerald,
                                fontWeight: '800',
                              }}>
                              Ready
                            </AppText>
                          </View>
                        )}
                      </View>
                    </PrismGlassCard>
                  )}

                  {/* Crash-proof expo-file-system Device Storage Meter Card */}
                  <PrismGlassCard
                    accent={isStorageTight ? 'coral' : 'sky'}
                    elevated
                    radius={22}
                    padding={0}>
                    <View
                      style={{
                        paddingHorizontal: 14,
                        paddingVertical: 13,
                        gap: 9,
                      }}>
                      <View
                        style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 8,
                        }}>
                        <View
                          style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            gap: 8,
                          }}>
                          <View
                            style={{
                              width: 30,
                              height: 30,
                              borderRadius: 10,
                              backgroundColor: isStorageTight
                                ? ALTSTREAM_COLORS.accents.coralSoft
                                : ALTSTREAM_COLORS.accents.skySoft,
                              alignItems: 'center',
                              justifyContent: 'center',
                            }}>
                            <MaterialCommunityIcons
                              name="harddisk"
                              size={17}
                              color={
                                isStorageTight
                                  ? ALTSTREAM_COLORS.accents.coral
                                  : ALTSTREAM_COLORS.accents.sky
                              }
                            />
                          </View>
                          <View>
                            <AppText
                              role="labelLarge"
                              style={{
                                color: ALTSTREAM_COLORS.text.primary,
                                fontWeight: '800',
                              }}>
                              Device Storage
                            </AppText>
                            <AppText
                              role="labelSmall"
                              style={{color: ALTSTREAM_COLORS.text.secondary}}>
                              AltStream uses {formatDownloadBytes(totalDownloadedBytes)}
                            </AppText>
                          </View>
                        </View>
                        <View
                          style={{
                            paddingHorizontal: 10,
                            paddingVertical: 4,
                            borderRadius: 999,
                            backgroundColor: isStorageTight
                              ? ALTSTREAM_COLORS.accents.coralSoft
                              : ALTSTREAM_COLORS.accents.skySoft,
                            borderWidth: 1,
                            borderColor: isStorageTight
                              ? 'rgba(244, 63, 94, 0.32)'
                              : 'rgba(14, 165, 233, 0.28)',
                          }}>
                          <AppText
                            role="labelSmall"
                            style={{
                              color: isStorageTight
                                ? ALTSTREAM_COLORS.accents.coral
                                : ALTSTREAM_COLORS.accents.sky,
                              fontWeight: '800',
                            }}>
                            {fsInfo
                              ? `${formatDownloadBytes(fsInfo.freeSpace)} free`
                              : `${completed.length} files`}
                          </AppText>
                        </View>
                      </View>

                      <View
                        style={{
                          height: 9,
                          borderRadius: 999,
                          backgroundColor: 'rgba(15, 23, 42, 0.08)',
                          overflow: 'hidden',
                        }}>
                        <LinearGradient
                          colors={
                            isStorageTight
                              ? [
                                  ALTSTREAM_COLORS.accents.amber,
                                  ALTSTREAM_COLORS.accents.coral,
                                ]
                              : [
                                  ALTSTREAM_COLORS.accents.sky,
                                  ALTSTREAM_COLORS.accents.emerald,
                                ]
                          }
                          start={{x: 0, y: 0}}
                          end={{x: 1, y: 0}}
                          style={{
                            height: '100%',
                            borderRadius: 999,
                            width: `${
                              deviceUsedPct !== null
                                ? Math.min(
                                    100,
                                    Math.max(
                                      totalDownloadedBytes > 0 ? 6 : 2,
                                      deviceUsedPct,
                                    ),
                                  )
                                : totalDownloadedBytes > 0
                                  ? 18
                                  : 4
                            }%`,
                          }}
                        />
                      </View>

                      {fsInfo ? (
                        <View
                          style={{
                            flexDirection: 'row',
                            justifyContent: 'space-between',
                          }}>
                          <AppText
                            role="labelSmall"
                            style={{color: ALTSTREAM_COLORS.text.secondary}}>
                            {formatDownloadBytes(
                              Math.max(0, fsInfo.totalSpace - fsInfo.freeSpace),
                            )}{' '}
                            used on device
                          </AppText>
                          <AppText
                            role="labelSmall"
                            style={{color: ALTSTREAM_COLORS.text.secondary}}>
                            {formatDownloadBytes(fsInfo.totalSpace)} total
                          </AppText>
                        </View>
                      ) : null}
                    </View>
                  </PrismGlassCard>
                </View>
              )}
              <CurrentDownloadsSection
                primary={colors.primary}
                firstActionRef={currentDownloadActionRef}
                onFirstActionLayout={updateCurrentDownloadActionNode}
              />
              <MissingDownloadsSection primary={colors.primary} />
              {groups.length > 0 ? (
                <View
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    marginBottom: 12,
                    paddingLeft: isTV ? 12 : 6,
                    paddingRight: isTV ? 48 : 6,
                  }}>
                  <AppText
                    role="titleLargeEmphasized"
                    className="text-m3-on-background">
                    Show Folders
                  </AppText>
                  <AppText
                    role="labelSmall"
                    style={{color: ALTSTREAM_COLORS.text.secondary, fontWeight: '700'}}>
                    {groups.length} {groups.length === 1 ? 'folder' : 'folders'}
                  </AppText>
                </View>
              ) : null}
            </View>
          ) : null
        }
        renderItem={({item, index}) => {
          if (!isTV) {
            return (
              <DownloadedShowFolderCard
                group={item}
                expanded={expandedGroupIds.has(item.id)}
                selectionMode={isSelectionMode}
                selected={selectedGroupIds.has(item.id)}
                onToggleExpand={() => toggleFolderExpanded(item.id)}
                onToggleSelect={() => handleCardPress(item.id)}
                onLongPressSelect={() => handleCardLongPress(item.id)}
                onPlayEpisode={handlePlayOfflineEpisode}
                onOpenDetails={() =>
                  navigation.navigate('DownloadedDetails', {groupId: item.id})
                }
              />
            );
          }

          const isTopRow = index < columns;
          const isLastItem = index === groups.length - 1;
          const isRightmostInRow = (index + 1) % columns === 0;
          const groupBytes = item.items.reduce(
            (sum, entry) => sum + (entry.totalBytes || entry.downloadedBytes || 0),
            0,
          );

          return (
            <MediaPosterCard
              ref={index === 0 ? firstCardRef : undefined}
              onLayout={index === 0 ? updateFirstCardNode : undefined}
              title={item.title}
              poster={item.poster}
              width={cardWidth}
              badge={item.items.length > 1 ? `${item.items.length} ep` : '1 file'}
              selected={selectedGroupIds.has(item.id)}
              selectionMode={isSelectionMode}
              subtitle={`${item.items.length} ${
                item.items.length === 1 ? 'Episode' : 'Episodes'
              }${groupBytes > 0 ? ` • ${formatDownloadBytes(groupBytes)}` : ''}`}
              hasTVPreferredFocus={isTV && screenFocused && !isSelectionMode && index === 0}
              nextFocusUp={
                isTopRow ? (selectButtonNode ?? undefined) : undefined
              }
              nextFocusRight={
                isLastItem || (isTopRow && isRightmostInRow)
                  ? (selectButtonNode ?? undefined)
                  : undefined
              }
              onFocus={() => {
                if (index === 0 && firstCardNode) {
                  useTVNavigationStore.getState().setActiveScreenFocusHandle(firstCardNode);
                }
              }}
              onPress={() => handleCardPress(item.id)}
              onLongPress={() => handleCardLongPress(item.id)}
            />
          );
        }}
        ListFooterComponent={
          localItems.length > 0 ? (
            <FlatList
              data={localItems}
              key={`local-cols-${columns}`}
              numColumns={columns}
              scrollEnabled={false}
              keyExtractor={item => item.link}
              columnWrapperStyle={{
                gap: itemSpacing,
                justifyContent: 'flex-start',
              }}
              ListHeaderComponent={
                <AppText
                  role="titleLargeEmphasized"
                  className="mb-4 text-m3-on-background"
                  style={{
                    marginTop: groups.length > 0 ? 16 : 0,
                    paddingLeft: isTV ? 12 : 6,
                  }}>
                  Local content
                </AppText>
              }
              renderItem={({item, index}) => {
                const isFirstCard = groups.length === 0 && index === 0;
                return (
                  <MediaPosterCard
                    ref={isFirstCard ? firstCardRef : undefined}
                    onLayout={isFirstCard ? updateFirstCardNode : undefined}
                    title={item.title}
                    poster={item.poster}
                    width={cardWidth}
                    hasTVPreferredFocus={isTV && screenFocused && !isSelectionMode && isFirstCard}
                    selected={selectedGroupIds.has(item.link)}
                    selectionMode={isSelectionMode}
                    onLongPress={() => handleCardLongPress(item.link)}
                    onPress={() => isSelectionMode ? handleCardPress(item.link) :
                      navigation.navigate('DownloadedDetails', {
                        localTitleId: localContentId(item.link)!,
                      })
                    }
                  />
                );
              }}
            />
          ) : null
        }
        ListEmptyComponent={
          localItems.length === 0 ? (
            <DownloadsEmptyState
              exploreButtonRef={exploreButtonRef}
              onExploreLayout={updateExploreButtonNode}
              preferredFocus={currentDownloads.length === 0}
              onExplore={() => {
                navigation.getParent<any>()?.navigate('HomeStack');
              }}
            />
          ) : null
        }
        showsVerticalScrollIndicator={false}
      />

      {isSelectionMode ? (
        <DownloadsSelectionBottomBar
          selectedCount={selectedGroupIds.size}
          isAllSelected={isAllSelected}
          isDeleting={isDeleting}
          onToggleSelectAll={handleToggleSelectAll}
          onInvertSelection={handleInvertSelection}
          onDeletePress={handleDeletePress}
        />
      ) : null}
    </TVFocusGuide>
  );
};

export default Downloads;
