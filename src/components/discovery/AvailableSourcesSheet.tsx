import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  ActivityIndicator,
  FlatList,
  Image,
  Modal,
  Pressable,
  ScrollView,
  TextInput,
  View,
} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import type {RootStackParamList} from '../../App';
import {isTV} from '../../lib/tv';
import {useTVFocusBorderColor} from '../../lib/tv/useTVFocusBorderColor';
import {TVFocusable, TVFocusGuide} from '../tv';
import {
  ALTSTREAM_BORDERS,
  ALTSTREAM_COLORS,
  ALTSTREAM_GLASS,
  ALTSTREAM_GRADIENTS,
  ALTSTREAM_SHADOWS,
  BouncyPressable,
  FluidPressable,
  haptics,
} from '../ui';
import {
  getCachedProviderHealth,
  isSkipOfflineProvidersEnabled,
} from '../../lib/providers/providerHealth';
import {showPrismToast} from '../../lib/zustand/prismToastStore';
import AppText from '../ui/Text';
import {
  buildSearchQueries,
  extractAudioStreamTags,
  getShowMemory,
  normalizeTitle,
  resolveMatchedPostHeadless,
  saveShowMemory,
  scoreProviderMatch,
  sortMatchedProviderPosts,
  type DiscoveryItem,
  type DubBucketOption,
  type MatchedProviderPost,
} from '../../lib/discovery';
import {useVisibleInstalledProviders} from '../../lib/hooks/useVisibleProviders';
import {providerOrderKey} from '../../lib/providerOrder';
import type {Post} from '../../lib/providers/types';
import {runProviderSearches} from '../../lib/search/runProviderSearches';
import {providerManager} from '../../lib/services/ProviderManager';
import type {ProviderExtension} from '../../lib/storage/extensionStorage';
import {settingsStorage} from '../../lib/storage';
import {isExcludedQuality} from '../../lib/streamQuality';
import {
  copyStreamUrlToClipboard,
  openStreamInExternalPlayer,
} from '../../lib/player/externalHandoff';
import useDiscoveryStore from '../../lib/zustand/discoveryStore';

export interface AvailableSourcesSheetProps {
  visible: boolean;
  item: DiscoveryItem;
  subtitleHint?: string;
  seasonNumber?: number;
  episodeNumber?: number;
  statusMessage?: string;
  initialDubPrompt?: {
    matchedPost: MatchedProviderPost;
    dubBuckets: DubBucketOption[];
  };
  onClose: () => void;
  onPlayStream: (streamParams: RootStackParamList['Player']) => void;
  onOpenProviderInfo: (match: MatchedProviderPost) => void;
}

const DUB_PILL_TONES = [
  {
    bg: ALTSTREAM_COLORS.accents.skySoft,
    border: ALTSTREAM_BORDERS.sky,
    text: ALTSTREAM_COLORS.accents.skyDeep,
  },
  {
    bg: ALTSTREAM_COLORS.accents.emeraldSoft,
    border: ALTSTREAM_BORDERS.emerald,
    text: ALTSTREAM_COLORS.accents.emeraldDeep,
  },
  {
    bg: ALTSTREAM_COLORS.accents.amberSoft,
    border: ALTSTREAM_BORDERS.amber,
    text: ALTSTREAM_COLORS.accents.amberDeep,
  },
  {
    bg: ALTSTREAM_COLORS.accents.coralSoft,
    border: ALTSTREAM_BORDERS.coral,
    text: ALTSTREAM_COLORS.accents.coralDeep,
  },
] as const;

type ProviderStatus = 'queued' | 'searching' | 'done' | 'empty' | 'error';

interface ProviderStatusEntry {
  key: string;
  name: string;
  priority: boolean;
  status: ProviderStatus;
  count: number;
  error?: string;
}

const QUALITY_BADGES: Record<
  MatchedProviderPost['matchQuality'],
  {label: string; bg: string; border: string; text: string}
> = {
  exact: {
    label: 'Exact Match',
    bg: ALTSTREAM_COLORS.accents.emeraldSoft,
    border: 'rgba(16, 185, 129, 0.36)',
    text: ALTSTREAM_COLORS.accents.emeraldDeep,
  },
  year: {
    label: 'Year + Title',
    bg: ALTSTREAM_COLORS.accents.skySoft,
    border: 'rgba(14, 165, 233, 0.36)',
    text: ALTSTREAM_COLORS.accents.skyDeep,
  },
  good: {
    label: 'Strong Match',
    bg: ALTSTREAM_COLORS.accents.cyanSoft,
    border: 'rgba(6, 182, 212, 0.36)',
    text: ALTSTREAM_COLORS.accents.cyanDeep,
  },
  partial: {
    label: 'Partial',
    bg: ALTSTREAM_COLORS.accents.amberSoft,
    border: 'rgba(245, 158, 11, 0.36)',
    text: ALTSTREAM_COLORS.accents.amberDeep,
  },
};

export const AvailableSourcesSheet: React.FC<AvailableSourcesSheetProps> = ({
  visible,
  item,
  subtitleHint,
  seasonNumber,
  episodeNumber,
  statusMessage,
  initialDubPrompt,
  onClose,
  onPlayStream,
  onOpenProviderInfo,
}) => {
  const installedProviders = useVisibleInstalledProviders();
  const focusBorderColor = useTVFocusBorderColor();
  const priorityProviderKeys = useDiscoveryStore(
    state => state.priorityProviderKeys,
  );

  const orderedProviders = useMemo(() => {
    const rank = new Map(priorityProviderKeys.map((k, idx) => [k, idx]));
    const sorted = [...installedProviders].sort((a, b) => {
      const rankA = rank.get(providerOrderKey(a));
      const rankB = rank.get(providerOrderKey(b));
      if (rankA !== undefined && rankB !== undefined) return rankA - rankB;
      if (rankA !== undefined) return -1;
      if (rankB !== undefined) return 1;
      return a.display_name.localeCompare(b.display_name);
    });
    if (isSkipOfflineProvidersEnabled()) {
      const healthy = sorted.filter(
        p => getCachedProviderHealth(p)?.status !== 'offline',
      );
      if (healthy.length > 0) {
        return healthy;
      }
    }
    return sorted;
  }, [installedProviders, priorityProviderKeys]);

  const [manualOpen, setManualOpen] = useState(false);
  const [manualQuery, setManualQuery] = useState(item.title);
  const [activeQuery, setActiveQuery] = useState(item.title);
  const [selectedProviderFilter, setSelectedProviderFilter] = useState<string>('all');
  const [matches, setMatches] = useState<MatchedProviderPost[]>([]);
  const [showOtherMatches, setShowOtherMatches] = useState(false);
  const [statuses, setStatuses] = useState<ProviderStatusEntry[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [resolvingMatchKey, setResolvingMatchKey] = useState<string | null>(null);
  const [actionLoadingKey, setActionLoadingKey] = useState<string | null>(null);
  const [copiedRowKey, setCopiedRowKey] = useState<string | null>(null);
  const [expandedDubsByKey, setExpandedDubsByKey] = useState<
    Record<string, DubBucketOption[]>
  >({});
  const [rowErrorByKey, setRowErrorByKey] = useState<Record<string, string>>({});
  const abortRef = useRef<AbortController | null>(null);
  const resolveAbortRef = useRef<AbortController | null>(null);
  const manualInputRef = useRef<TextInput>(null);
  const resultsListRef = useRef<FlatList<MatchedProviderPost>>(null);
  const runTokenRef = useRef(0);

  const startSearch = useCallback(
    (queryOverride?: string, seededMatch?: MatchedProviderPost) => {
      if (abortRef.current) {
        abortRef.current.abort();
      }
      const controller = new AbortController();
      abortRef.current = controller;
      const runToken = runTokenRef.current + 1;
      runTokenRef.current = runToken;

      const isManualRun =
        typeof queryOverride === 'string' && queryOverride.trim().length > 0;
      const cleanManual = (queryOverride ?? '').trim();
      const queries = isManualRun ? [cleanManual] : buildSearchQueries(item);
      setActiveQuery(queries[0] || item.title);
      setMatches(seededMatch ? [seededMatch] : []);
      setShowOtherMatches(false);
      setSelectedProviderFilter('all');
      setRowErrorByKey({});

      const prioritySet = new Set(priorityProviderKeys);
      setStatuses(
        orderedProviders.map(p => ({
          key: providerOrderKey(p),
          name: p.display_name,
          priority: prioritySet.has(providerOrderKey(p)),
          status: 'searching',
          count: 0,
        })),
      );

      if (orderedProviders.length === 0) {
        setIsSearching(false);
        return;
      }

      setIsSearching(true);
      const rank = new Map(priorityProviderKeys.map((k, idx) => [k, idx]));

      const searchOneProvider = async (
        provider: ProviderExtension,
        signal: AbortSignal,
      ): Promise<Post[]> => {
        const primary = queries[0] || item.title;
        let posts = await providerManager.getSearchPosts({
          searchQuery: primary,
          page: 1,
          providerValue: provider.value,
          signal,
        });

        if (!isManualRun && queries.length > 1) {
          const hasMatch = posts.some(p => scoreProviderMatch(item, p) !== null);
          if (!hasMatch && !signal.aborted) {
            const altPosts = await providerManager
              .getSearchPosts({
                searchQuery: queries[1],
                page: 1,
                providerValue: provider.value,
                signal,
              })
              .catch(() => [] as Post[]);
            if (altPosts.length > 0) {
              posts = [...posts, ...altPosts];
            }
          }
        }
        return posts;
      };

      runProviderSearches({
        providers: orderedProviders,
        concurrency: 4,
        timeoutMs: 8000,
        signal: controller.signal,
        search: searchOneProvider,
        onSettled: (provider, outcome) => {
          if (runTokenRef.current !== runToken) return;
          const pKey = providerOrderKey(provider);

          if ('error' in outcome) {
            setStatuses(prev =>
              prev.map(s =>
                s.key === pKey
                  ? {...s, status: 'error', error: outcome.error}
                  : s,
              ),
            );
            return;
          }

          const seenLinks = new Set<string>();
          const scored: MatchedProviderPost[] = [];
          const manualNormalized = normalizeTitle(cleanManual);

          for (const post of outcome.posts) {
            if (!post?.link || seenLinks.has(post.link)) continue;
            seenLinks.add(post.link);

            const match = scoreProviderMatch(item, post);
            if (match) {
              scored.push({
                providerKey: pKey,
                providerValue: provider.value,
                providerName: provider.display_name,
                providerIcon: provider.icon,
                post,
                score: match.score + (prioritySet.has(pKey) ? 15 : 0),
                matchQuality: match.matchQuality,
                matchedQuery: queries[0] || item.title,
              });
            } else if (
              isManualRun &&
              manualNormalized &&
              normalizeTitle(post.title).includes(manualNormalized)
            ) {
              scored.push({
                providerKey: pKey,
                providerValue: provider.value,
                providerName: provider.display_name,
                providerIcon: provider.icon,
                post,
                score: 45 + (prioritySet.has(pKey) ? 15 : 0),
                matchQuality: 'partial',
                matchedQuery: cleanManual,
              });
            }
          }

          setStatuses(prev =>
            prev.map(s =>
              s.key === pKey
                ? {
                    ...s,
                    status: scored.length > 0 ? 'done' : 'empty',
                    count: scored.length,
                  }
                : s,
            ),
          );

          if (scored.length > 0) {
            setMatches(prev => {
              const byKey = new Map<string, MatchedProviderPost>();
              for (const existing of prev) {
                byKey.set(`${existing.providerKey}:${existing.post.link}`, existing);
              }
              for (const incoming of scored) {
                byKey.set(`${incoming.providerKey}:${incoming.post.link}`, incoming);
              }
              return sortMatchedProviderPosts(Array.from(byKey.values()), rank);
            });
          }
        },
      })
        .catch(() => {})
        .then(() => {
          if (runTokenRef.current === runToken) {
            setIsSearching(false);
          }
        });
    },
    [item, orderedProviders, priorityProviderKeys],
  );

  const handleResolveMatch = useCallback(
    async (match: MatchedProviderPost, dubOption?: DubBucketOption) => {
      const rowKey = `${match.providerKey}:${match.post.link}`;
      haptics.lightTap();
      resolveAbortRef.current?.abort();
      const controller = new AbortController();
      resolveAbortRef.current = controller;

      setResolvingMatchKey(rowKey);
      setRowErrorByKey(prev => {
        if (!(rowKey in prev)) return prev;
        const next = {...prev};
        delete next[rowKey];
        return next;
      });

      const memory = getShowMemory(item.id);
      const preferredDubLabel = dubOption
        ? dubOption.label
        : memory?.providerValue === match.providerValue
          ? memory.dubLabel
          : undefined;

      const result = await resolveMatchedPostHeadless({
        discoveryItem: item,
        matchedPost: match,
        seasonNumber,
        episodeNumber,
        preferredDubLabel,
        explicitBucketIndex: dubOption?.bucketIndex,
        signal: controller.signal,
      });

      if (controller.signal.aborted) {
        return;
      }

      setResolvingMatchKey(prev => (prev === rowKey ? null : prev));

      if (result.status === 'ready') {
        saveShowMemory(item.id, {
          providerValue: result.matchedProviderValue,
          providerName: result.matchedProviderName,
          dubLabel: dubOption?.label ?? result.selectedDubLabel,
          matchedItemUrl: result.matchedItemUrl,
          matchedTitle: match.post.title,
          matchedPoster: match.post.image,
        });
        onPlayStream(result.streamParams);
        return;
      }

      if (result.status === 'needs_dub_choice') {
        setExpandedDubsByKey(prev => ({
          ...prev,
          [rowKey]: result.dubBuckets,
        }));
        return;
      }

      setRowErrorByKey(prev => ({
        ...prev,
        [rowKey]: result.error,
      }));
    },
    [episodeNumber, item, onPlayStream, seasonNumber],
  );

  const handleSourceHandoff = useCallback(
    async (
      match: MatchedProviderPost,
      action: 'external' | 'copy',
      dubOption?: DubBucketOption,
    ) => {
      const rowKey = `${match.providerKey}:${match.post.link}`;
      const loadingKey = `${rowKey}:${action}`;
      haptics.lightTap();
      resolveAbortRef.current?.abort();
      const controller = new AbortController();
      resolveAbortRef.current = controller;

      setActionLoadingKey(loadingKey);
      setRowErrorByKey(prev => {
        if (!(rowKey in prev)) return prev;
        const next = {...prev};
        delete next[rowKey];
        return next;
      });

      try {
        const memory = getShowMemory(item.id);
        const preferredDubLabel = dubOption
          ? dubOption.label
          : memory?.providerValue === match.providerValue
            ? memory.dubLabel
            : undefined;

        const result = await resolveMatchedPostHeadless({
          discoveryItem: item,
          matchedPost: match,
          seasonNumber,
          episodeNumber,
          preferredDubLabel,
          explicitBucketIndex: dubOption?.bucketIndex,
          signal: controller.signal,
        });

        if (controller.signal.aborted) return;

        if (result.status === 'needs_dub_choice') {
          setExpandedDubsByKey(prev => ({
            ...prev,
            [rowKey]: result.dubBuckets,
          }));
          setRowErrorByKey(prev => ({
            ...prev,
            [rowKey]: 'Select an audio track above first, then tap again.',
          }));
          return;
        }

        if (result.status !== 'ready') {
          setRowErrorByKey(prev => ({
            ...prev,
            [rowKey]: result.error,
          }));
          return;
        }

        const ep =
          result.streamParams.episodeList[result.streamParams.linkIndex];
        if (!ep?.link) {
          setRowErrorByKey(prev => ({
            ...prev,
            [rowKey]: 'No stream link available on this source.',
          }));
          return;
        }

        const streams = await providerManager.getStream({
          link: ep.link,
          type: result.streamParams.type,
          providerValue:
            result.streamParams.providerValue || match.providerValue,
          signal: controller.signal,
        });
        if (controller.signal.aborted) return;

        const excluded = settingsStorage.getExcludedQualities() || [];
        const allowed = streams.filter(
          s => s?.link && !isExcludedQuality(s.quality, excluded),
        );
        const pool = allowed.length > 0 ? allowed : streams.filter(s => s?.link);
        const directStream =
          pool.find(s => /^https?:\/\//i.test(s.link)) || pool[0];

        if (!directStream?.link) {
          setRowErrorByKey(prev => ({
            ...prev,
            [rowKey]: 'No direct stream URL returned by this provider.',
          }));
          return;
        }

        if (action === 'copy') {
          copyStreamUrlToClipboard(directStream.link);
          haptics.bouncySuccess();
          setCopiedRowKey(rowKey);
          showPrismToast({
            title: 'Stream URL copied to clipboard',
            variant: 'emerald',
            icon: 'content-copy',
          });
          setTimeout(() => {
            setCopiedRowKey(prev => (prev === rowKey ? null : prev));
          }, 2200);
          return;
        }

        const title = subtitleHint
          ? `${item.title} · ${subtitleHint}`
          : item.title;
        await openStreamInExternalPlayer({
          url: directStream.link,
          headers: directStream.headers,
          title,
        });
        showPrismToast({
          title: 'Opening in external player...',
          variant: 'sky',
          icon: 'open-in-new',
        });
        onClose();
      } catch (err: any) {
        if (!controller.signal.aborted) {
          setRowErrorByKey(prev => ({
            ...prev,
            [rowKey]:
              err?.message || 'Unable to resolve stream URL from this source.',
          }));
        }
      } finally {
        if (!controller.signal.aborted) {
          setActionLoadingKey(prev => (prev === loadingKey ? null : prev));
        }
      }
    },
    [episodeNumber, item, onClose, seasonNumber, subtitleHint],
  );

  useEffect(() => {
    if (visible) {
      setManualOpen(false);
      setManualQuery(item.title);
      setResolvingMatchKey(null);
      setActionLoadingKey(null);
      setCopiedRowKey(null);
      setRowErrorByKey({});
      if (initialDubPrompt) {
        const promptKey = `${initialDubPrompt.matchedPost.providerKey}:${initialDubPrompt.matchedPost.post.link}`;
        setExpandedDubsByKey({[promptKey]: initialDubPrompt.dubBuckets});
        startSearch(undefined, initialDubPrompt.matchedPost);
      } else {
        setExpandedDubsByKey({});
        startSearch();
      }
    } else {
      if (abortRef.current) {
        abortRef.current.abort();
        abortRef.current = null;
      }
      if (resolveAbortRef.current) {
        resolveAbortRef.current.abort();
        resolveAbortRef.current = null;
      }
      setResolvingMatchKey(null);
      setActionLoadingKey(null);
    }
    return () => {
      if (abortRef.current) {
        abortRef.current.abort();
        abortRef.current = null;
      }
      if (resolveAbortRef.current) {
        resolveAbortRef.current.abort();
        resolveAbortRef.current = null;
      }
    };
  }, [visible, item.id, initialDubPrompt, startSearch]);

  const totalCount = orderedProviders.length;
  const completedCount = statuses.filter(
    s => s.status === 'done' || s.status === 'empty' || s.status === 'error',
  ).length;
  const progressPercent =
    totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 100;

  const providerFiltered = useMemo(
    () =>
      selectedProviderFilter === 'all'
        ? matches
        : matches.filter(m => m.providerKey === selectedProviderFilter),
    [matches, selectedProviderFilter],
  );

  const strongMatches = useMemo(
    () => providerFiltered.filter(m => m.matchQuality !== 'partial'),
    [providerFiltered],
  );
  const weakMatches = useMemo(
    () => providerFiltered.filter(m => m.matchQuality === 'partial'),
    [providerFiltered],
  );
  const visibleMatches = showOtherMatches ? providerFiltered : strongMatches;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}>
      <View
        style={{
          flex: 1,
          backgroundColor: 'rgba(15, 23, 42, 0.38)',
          justifyContent: 'flex-end',
        }}>
        <Pressable style={{flex: 1}} onPress={onClose} focusable={false} />
        <TVFocusGuide
          autoFocus={true}
          trapFocusLeft={true}
          trapFocusRight={true}
          trapFocusUp={true}
          trapFocusDown={true}
          style={{
            maxHeight: '86%',
            minHeight: '54%',
            borderTopLeftRadius: 28,
            borderTopRightRadius: 28,
            backgroundColor: 'rgba(248, 250, 252, 0.98)',
            borderWidth: 1,
            borderColor: ALTSTREAM_BORDERS.hairlineWhite,
            borderBottomWidth: 0,
            overflow: 'hidden',
            ...ALTSTREAM_SHADOWS.sky,
          }}>
          <LinearGradient
            colors={[
              'rgba(224, 242, 254, 0.72)',
              'rgba(255, 255, 255, 0.96)',
              'rgba(236, 253, 245, 0.78)',
            ]}
            start={{x: 0, y: 0}}
            end={{x: 1, y: 1}}
            style={{position: 'absolute', inset: 0}}
          />

          {/* Grab handle */}
          <View style={{alignItems: 'center', paddingTop: 10, paddingBottom: 6}}>
            <View
              style={{
                width: 40,
                height: 4,
                borderRadius: 2,
                backgroundColor: 'rgba(15, 23, 42, 0.16)',
              }}
            />
          </View>

          {/* Header */}
          <View
            style={{
              paddingHorizontal: 18,
              paddingBottom: 12,
              gap: 10,
            }}>
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 10,
              }}>
              <View style={{flex: 1}}>
                <AppText
                  role="titleMediumEmphasized"
                  style={{color: ALTSTREAM_COLORS.text.primary, fontWeight: '800'}}>
                  Available Sources
                </AppText>
                {subtitleHint ? (
                  <AppText
                    role="labelSmall"
                    numberOfLines={1}
                    style={{
                      color: ALTSTREAM_COLORS.accents.skyDeep,
                      fontWeight: '700',
                      marginTop: 1,
                    }}>
                    For {subtitleHint}
                  </AppText>
                ) : null}
                <AppText
                  role="labelSmall"
                  numberOfLines={1}
                  style={{color: ALTSTREAM_COLORS.text.secondary, marginTop: 2}}>
                  {isSearching
                    ? `Searching ${completedCount}/${totalCount} providers for "${activeQuery}"`
                    : `${strongMatches.length} strong source${strongMatches.length === 1 ? '' : 's'} matched across ${totalCount} providers`}
                </AppText>
              </View>

              {isTV ? (
                <>
                  <TVFocusable
                    registerScreenFocus={false}
                    onPress={() => setManualOpen(prev => !prev)}
                    focusBorderColor={focusBorderColor}
                    borderRadius={999}
                    accessibilityRole="button"
                    accessibilityLabel="Manual Search"
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 5,
                      paddingHorizontal: 12,
                      paddingVertical: 7,
                      borderRadius: 999,
                      backgroundColor: manualOpen
                        ? ALTSTREAM_COLORS.accents.skySoft
                        : ALTSTREAM_GLASS.surfaceElevated,
                      borderWidth: 1,
                      borderColor: manualOpen
                        ? ALTSTREAM_COLORS.accents.sky
                        : ALTSTREAM_BORDERS.subtleSlate,
                    }}>
                    <MaterialCommunityIcons
                      name="magnify"
                      size={15}
                      color={ALTSTREAM_COLORS.accents.skyDeep}
                    />
                    <AppText
                      role="labelSmall"
                      style={{
                        color: ALTSTREAM_COLORS.accents.skyDeep,
                        fontWeight: '700',
                      }}>
                      Refine
                    </AppText>
                  </TVFocusable>

                  <TVFocusable
                    registerScreenFocus={false}
                    onPress={onClose}
                    focusBorderColor={focusBorderColor}
                    borderRadius={17}
                    accessibilityRole="button"
                    accessibilityLabel="Close sources"
                    style={{
                      width: 34,
                      height: 34,
                      borderRadius: 17,
                      backgroundColor: ALTSTREAM_GLASS.surfaceElevated,
                      borderWidth: 1,
                      borderColor: ALTSTREAM_BORDERS.subtleSlate,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}>
                    <MaterialCommunityIcons
                      name="close"
                      size={18}
                      color={ALTSTREAM_COLORS.text.primary}
                    />
                  </TVFocusable>
                </>
              ) : (
                <>
                  <BouncyPressable
                    onPress={() => setManualOpen(prev => !prev)}
                    hapticPreset="lightTap"
                    accessibilityRole="button"
                    accessibilityLabel="Manual Search"
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 5,
                      paddingHorizontal: 12,
                      paddingVertical: 7,
                      borderRadius: 999,
                      backgroundColor: manualOpen
                        ? ALTSTREAM_COLORS.accents.skySoft
                        : ALTSTREAM_GLASS.surfaceElevated,
                      borderWidth: 1,
                      borderColor: manualOpen
                        ? ALTSTREAM_COLORS.accents.sky
                        : ALTSTREAM_BORDERS.subtleSlate,
                    }}>
                    <MaterialCommunityIcons
                      name="magnify"
                      size={15}
                      color={ALTSTREAM_COLORS.accents.skyDeep}
                    />
                    <AppText
                      role="labelSmall"
                      style={{
                        color: ALTSTREAM_COLORS.accents.skyDeep,
                        fontWeight: '700',
                      }}>
                      Refine
                    </AppText>
                  </BouncyPressable>

                  <BouncyPressable
                    onPress={onClose}
                    hapticPreset="lightTap"
                    accessibilityRole="button"
                    accessibilityLabel="Close sources"
                    style={{
                      width: 34,
                      height: 34,
                      borderRadius: 17,
                      backgroundColor: ALTSTREAM_GLASS.surfaceElevated,
                      borderWidth: 1,
                      borderColor: ALTSTREAM_BORDERS.subtleSlate,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}>
                    <MaterialCommunityIcons
                      name="close"
                      size={18}
                      color={ALTSTREAM_COLORS.text.primary}
                    />
                  </BouncyPressable>
                </>
              )}
            </View>

            {/* Manual Query Input */}
            {manualOpen ? (
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 8,
                  backgroundColor: 'rgba(255, 255, 255, 0.94)',
                  borderRadius: 16,
                  borderWidth: 1,
                  borderColor: ALTSTREAM_BORDERS.sky,
                  paddingHorizontal: 12,
                  paddingVertical: 4,
                }}>
                {isTV ? (
                  <>
                    <TVFocusable
                      registerScreenFocus={false}
                      onPress={() => manualInputRef.current?.focus()}
                      focusBorderColor={focusBorderColor}
                      borderRadius={12}
                      accessibilityRole="button"
                      accessibilityLabel="Edit provider search query"
                      style={{flex: 1}}>
                      <TextInput
                        ref={manualInputRef}
                        value={manualQuery}
                        onChangeText={setManualQuery}
                        onSubmitEditing={() => startSearch(manualQuery)}
                        placeholder="Enter exact provider search query..."
                        placeholderTextColor={ALTSTREAM_COLORS.text.muted}
                        returnKeyType="search"
                        style={{
                          flex: 1,
                          color: ALTSTREAM_COLORS.text.primary,
                          fontSize: 13,
                          paddingVertical: 8,
                        }}
                      />
                    </TVFocusable>
                    <TVFocusable
                      registerScreenFocus={false}
                      onPress={() => startSearch(manualQuery)}
                      focusBorderColor={focusBorderColor}
                      borderRadius={999}
                      accessibilityRole="button"
                      accessibilityLabel="Search providers"
                      style={{borderRadius: 999, overflow: 'hidden'}}>
                      <LinearGradient
                        colors={[...ALTSTREAM_GRADIENTS.ocean.colors]}
                        start={{x: 0, y: 0}}
                        end={{x: 1, y: 0}}
                        style={{paddingHorizontal: 14, paddingVertical: 7}}>
                        <AppText
                          role="labelMedium"
                          style={{color: '#FFFFFF', fontWeight: '800'}}>
                          Search
                        </AppText>
                      </LinearGradient>
                    </TVFocusable>
                  </>
                ) : (
                  <>
                    <TextInput
                      ref={manualInputRef}
                      value={manualQuery}
                      onChangeText={setManualQuery}
                      onSubmitEditing={() => startSearch(manualQuery)}
                      placeholder="Enter exact provider search query..."
                      placeholderTextColor={ALTSTREAM_COLORS.text.muted}
                      returnKeyType="search"
                      style={{
                        flex: 1,
                        color: ALTSTREAM_COLORS.text.primary,
                        fontSize: 13,
                        paddingVertical: 8,
                      }}
                    />
                    <BouncyPressable
                      onPress={() => startSearch(manualQuery)}
                      hapticPreset="lightTap"
                      style={{borderRadius: 999, overflow: 'hidden'}}>
                      <LinearGradient
                        colors={[...ALTSTREAM_GRADIENTS.ocean.colors]}
                        start={{x: 0, y: 0}}
                        end={{x: 1, y: 0}}
                        style={{paddingHorizontal: 14, paddingVertical: 7}}>
                        <AppText
                          role="labelMedium"
                          style={{color: '#FFFFFF', fontWeight: '800'}}>
                          Search
                        </AppText>
                      </LinearGradient>
                    </BouncyPressable>
                  </>
                )}
              </View>
            ) : null}

            {/* Progress Bar */}
            <View
              style={{
                height: 6,
                width: '100%',
                borderRadius: 999,
                backgroundColor: 'rgba(15, 23, 42, 0.08)',
                overflow: 'hidden',
              }}>
              <LinearGradient
                colors={[...ALTSTREAM_GRADIENTS.emeraldSky.colors]}
                start={{x: 0, y: 0}}
                end={{x: 1, y: 0}}
                style={{
                  height: '100%',
                  width: `${Math.max(6, progressPercent)}%`,
                  borderRadius: 999,
                }}
              />
            </View>

            {statusMessage ? (
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 8,
                  paddingHorizontal: 12,
                  paddingVertical: 8,
                  borderRadius: 14,
                  backgroundColor: ALTSTREAM_COLORS.accents.amberSoft,
                  borderWidth: 1,
                  borderColor: ALTSTREAM_BORDERS.amber,
                }}>
                <MaterialCommunityIcons
                  name="information-outline"
                  size={16}
                  color={ALTSTREAM_COLORS.accents.amberDeep}
                />
                <AppText
                  role="labelSmall"
                  style={{
                    flex: 1,
                    color: ALTSTREAM_COLORS.accents.amberDeep,
                    fontWeight: '700',
                  }}>
                  {statusMessage}
                </AppText>
              </View>
            ) : null}

            {/* Interactive Provider Filter & Live Status Strip */}
            {statuses.length > 0 ? (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{gap: 6}}>
                {isTV ? (
                  <TVFocusable
                    registerScreenFocus={false}
                    onPress={() => setSelectedProviderFilter('all')}
                    focusBorderColor={focusBorderColor}
                    borderRadius={999}
                    accessibilityRole="button"
                    accessibilityLabel="Show all matched providers"
                    style={{
                      paddingHorizontal: 11,
                      paddingVertical: 5,
                      borderRadius: 999,
                      backgroundColor:
                        selectedProviderFilter === 'all'
                          ? ALTSTREAM_COLORS.accents.skySoft
                          : 'rgba(15, 23, 42, 0.06)',
                      borderWidth: 1,
                      borderColor:
                        selectedProviderFilter === 'all'
                          ? ALTSTREAM_COLORS.accents.sky
                          : 'transparent',
                    }}>
                    <AppText
                      role="labelSmall"
                      style={{
                        color:
                          selectedProviderFilter === 'all'
                            ? ALTSTREAM_COLORS.accents.skyDeep
                            : ALTSTREAM_COLORS.text.secondary,
                        fontWeight: '800',
                      }}>
                      All ({matches.length})
                    </AppText>
                  </TVFocusable>
                ) : (
                  <BouncyPressable
                    onPress={() => setSelectedProviderFilter('all')}
                    hapticPreset="softSelect"
                    style={{
                      paddingHorizontal: 11,
                      paddingVertical: 5,
                      borderRadius: 999,
                      backgroundColor:
                        selectedProviderFilter === 'all'
                          ? ALTSTREAM_COLORS.accents.skySoft
                          : 'rgba(15, 23, 42, 0.06)',
                      borderWidth: 1,
                      borderColor:
                        selectedProviderFilter === 'all'
                          ? ALTSTREAM_COLORS.accents.sky
                          : 'transparent',
                    }}>
                    <AppText
                      role="labelSmall"
                      style={{
                        color:
                          selectedProviderFilter === 'all'
                            ? ALTSTREAM_COLORS.accents.skyDeep
                            : ALTSTREAM_COLORS.text.secondary,
                        fontWeight: '800',
                      }}>
                      All ({matches.length})
                    </AppText>
                  </BouncyPressable>
                )}

                {statuses.map(st => {
                  const selected = selectedProviderFilter === st.key;
                  const chipBg =
                    selected
                      ? ALTSTREAM_COLORS.accents.emeraldSoft
                      : st.status === 'done'
                        ? 'rgba(16, 185, 129, 0.12)'
                        : st.status === 'error'
                          ? ALTSTREAM_COLORS.accents.coralSoft
                          : st.status === 'searching'
                            ? ALTSTREAM_COLORS.accents.skySoft
                            : 'rgba(15, 23, 42, 0.05)';
                  const chipColor =
                    selected || st.status === 'done'
                      ? ALTSTREAM_COLORS.accents.emeraldDeep
                      : st.status === 'error'
                        ? ALTSTREAM_COLORS.accents.coralDeep
                        : st.status === 'searching'
                          ? ALTSTREAM_COLORS.accents.skyDeep
                          : ALTSTREAM_COLORS.text.muted;
                  if (isTV) {
                    return (
                      <TVFocusable
                        key={st.key}
                        registerScreenFocus={false}
                        disabled={st.status !== 'done'}
                        onPress={() =>
                          setSelectedProviderFilter(prev =>
                            prev === st.key ? 'all' : st.key,
                          )
                        }
                        focusBorderColor={focusBorderColor}
                        borderRadius={999}
                        accessibilityRole="button"
                        accessibilityLabel={`Filter by ${st.name}`}
                        style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          gap: 5,
                          paddingHorizontal: 10,
                          paddingVertical: 5,
                          borderRadius: 999,
                          backgroundColor: chipBg,
                          borderWidth: 1,
                          borderColor: selected
                            ? ALTSTREAM_COLORS.accents.emerald
                            : 'transparent',
                        }}>
                        {st.priority ? (
                          <MaterialCommunityIcons
                            name="star"
                            size={12}
                            color={ALTSTREAM_COLORS.accents.amber}
                          />
                        ) : null}
                        {st.status === 'searching' ? (
                          <ActivityIndicator size="small" color={chipColor} />
                        ) : null}
                        <AppText
                          role="labelSmall"
                          style={{color: chipColor, fontWeight: '700'}}>
                          {st.name}
                          {st.status === 'done' ? ` (${st.count})` : ''}
                          {st.status === 'error' ? ' (timeout)' : ''}
                        </AppText>
                      </TVFocusable>
                    );
                  }
                  return (
                    <BouncyPressable
                      key={st.key}
                      disabled={st.status !== 'done'}
                      onPress={() =>
                        setSelectedProviderFilter(prev =>
                          prev === st.key ? 'all' : st.key,
                        )
                      }
                      hapticPreset="softSelect"
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 5,
                        paddingHorizontal: 10,
                        paddingVertical: 5,
                        borderRadius: 999,
                        backgroundColor: chipBg,
                        borderWidth: 1,
                        borderColor: selected
                          ? ALTSTREAM_COLORS.accents.emerald
                          : 'transparent',
                      }}>
                      {st.priority ? (
                        <MaterialCommunityIcons
                          name="star"
                          size={12}
                          color={ALTSTREAM_COLORS.accents.amber}
                        />
                      ) : null}
                      {st.status === 'searching' ? (
                        <ActivityIndicator size="small" color={chipColor} />
                      ) : null}
                      <AppText
                        role="labelSmall"
                        style={{color: chipColor, fontWeight: '700'}}>
                        {st.name}
                        {st.status === 'done' ? ` (${st.count})` : ''}
                        {st.status === 'error' ? ' (timeout)' : ''}
                      </AppText>
                    </BouncyPressable>
                  );
                })}
              </ScrollView>
            ) : null}
          </View>

          {/* Matched Results */}
          <FlatList
            ref={resultsListRef}
            data={visibleMatches}
            keyExtractor={m => `${m.providerKey}:${m.post.link}`}
            showsVerticalScrollIndicator={false}
            onScrollToIndexFailed={() => {}}
            contentContainerStyle={{
              paddingHorizontal: 18,
              paddingBottom: 28,
              gap: 10,
            }}
            ListFooterComponent={
              weakMatches.length > 0 ? (
                isTV ? (
                  <TVFocusable
                    registerScreenFocus={false}
                    onPress={() => setShowOtherMatches(prev => !prev)}
                    focusBorderColor={focusBorderColor}
                    borderRadius={999}
                    accessibilityRole="button"
                    accessibilityLabel={
                      showOtherMatches
                        ? 'Hide partial matches'
                        : 'Show other matches'
                    }
                    style={{
                      alignSelf: 'center',
                      marginTop: 6,
                      paddingHorizontal: 14,
                      paddingVertical: 8,
                      borderRadius: 999,
                      backgroundColor: ALTSTREAM_COLORS.accents.amberSoft,
                      borderWidth: 1,
                      borderColor: 'rgba(245, 158, 11, 0.35)',
                    }}>
                    <AppText
                      role="labelSmall"
                      style={{
                        color: ALTSTREAM_COLORS.accents.amberDeep,
                        fontWeight: '800',
                      }}>
                      {showOtherMatches
                        ? `Hide partial matches (${weakMatches.length})`
                        : `Show other matches (${weakMatches.length})`}
                    </AppText>
                  </TVFocusable>
                ) : (
                  <BouncyPressable
                    onPress={() => setShowOtherMatches(prev => !prev)}
                    hapticPreset="softSelect"
                    style={{
                      alignSelf: 'center',
                      marginTop: 6,
                      paddingHorizontal: 14,
                      paddingVertical: 8,
                      borderRadius: 999,
                      backgroundColor: ALTSTREAM_COLORS.accents.amberSoft,
                      borderWidth: 1,
                      borderColor: 'rgba(245, 158, 11, 0.35)',
                    }}>
                    <AppText
                      role="labelSmall"
                      style={{
                        color: ALTSTREAM_COLORS.accents.amberDeep,
                        fontWeight: '800',
                      }}>
                      {showOtherMatches
                        ? `Hide partial matches (${weakMatches.length})`
                        : `Show other matches (${weakMatches.length})`}
                    </AppText>
                  </BouncyPressable>
                )
              ) : null
            }
            ListEmptyComponent={
              <View style={{alignItems: 'center', paddingVertical: 32, gap: 10}}>
                {isSearching ? (
                  <>
                    <ActivityIndicator
                      size="large"
                      color={ALTSTREAM_COLORS.accents.sky}
                    />
                    <AppText
                      role="bodyMedium"
                      style={{
                        color: ALTSTREAM_COLORS.text.secondary,
                        textAlign: 'center',
                      }}>
                      Matching "{activeQuery}" across your installed providers...
                    </AppText>
                  </>
                ) : totalCount === 0 ? (
                  <AppText
                    role="bodyMedium"
                    style={{
                      color: ALTSTREAM_COLORS.text.secondary,
                      textAlign: 'center',
                    }}>
                    No installed providers found. Install providers in Settings → Provider Manager.
                  </AppText>
                ) : weakMatches.length > 0 && !showOtherMatches ? (
                  <AppText
                    role="bodyMedium"
                    style={{
                      color: ALTSTREAM_COLORS.text.secondary,
                      textAlign: 'center',
                    }}>
                    No exact or strong matches found. Tap below to inspect{' '}
                    {weakMatches.length} partial match
                    {weakMatches.length === 1 ? '' : 'es'}.
                  </AppText>
                ) : (
                  <AppText
                    role="bodyMedium"
                    style={{
                      color: ALTSTREAM_COLORS.text.secondary,
                      textAlign: 'center',
                    }}>
                    No automatic matches found. Tap "Refine" above to adjust the search query.
                  </AppText>
                )}
              </View>
            }
            renderItem={({item: match, index}) => {
              const rowKey = `${match.providerKey}:${match.post.link}`;
              const badge = QUALITY_BADGES[match.matchQuality];
              const streamTags = extractAudioStreamTags(match.post.title);
              const isResolvingRow = resolvingMatchKey === rowKey;
              const dubBuckets = expandedDubsByKey[rowKey];
              const rowError = rowErrorByKey[rowKey];

              const rowMainContent = (
                <>
                  <View
                    style={{
                      width: 54,
                      height: 76,
                      borderRadius: 12,
                      backgroundColor: '#E2E8F0',
                      overflow: 'hidden',
                    }}>
                    {match.post.image ? (
                      <Image
                        source={{uri: match.post.image}}
                        resizeMode="cover"
                        style={{width: '100%', height: '100%'}}
                      />
                    ) : (
                      <View
                        style={{
                          flex: 1,
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}>
                        <MaterialCommunityIcons
                          name="filmstrip"
                          size={22}
                          color={ALTSTREAM_COLORS.text.muted}
                        />
                      </View>
                    )}
                  </View>

                  <View style={{flex: 1, gap: 5}}>
                    <AppText
                      role="titleSmall"
                      numberOfLines={2}
                      style={{
                        color: ALTSTREAM_COLORS.text.primary,
                        fontWeight: '700',
                      }}>
                      {match.post.title}
                    </AppText>
                    <View
                      style={{
                        flexDirection: 'row',
                        flexWrap: 'wrap',
                        alignItems: 'center',
                        gap: 5,
                      }}>
                      <View
                        style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          gap: 4,
                          paddingHorizontal: 8,
                          paddingVertical: 3,
                          borderRadius: 999,
                          backgroundColor: ALTSTREAM_COLORS.accents.cyanSoft,
                        }}>
                        <MaterialCommunityIcons
                          name="server-network"
                          size={12}
                          color={ALTSTREAM_COLORS.accents.cyanDeep}
                        />
                        <AppText
                          role="labelSmall"
                          style={{
                            color: ALTSTREAM_COLORS.accents.cyanDeep,
                            fontWeight: '800',
                          }}>
                          {match.providerName}
                        </AppText>
                      </View>

                      <View
                        style={{
                          paddingHorizontal: 8,
                          paddingVertical: 3,
                          borderRadius: 999,
                          backgroundColor: badge.bg,
                          borderWidth: 1,
                          borderColor: badge.border,
                        }}>
                        <AppText
                          role="labelSmall"
                          style={{color: badge.text, fontWeight: '700'}}>
                          {badge.label}
                        </AppText>
                      </View>

                      {streamTags.map(tag => (
                        <View
                          key={tag}
                          style={{
                            paddingHorizontal: 7,
                            paddingVertical: 2.5,
                            borderRadius: 999,
                            backgroundColor:
                              tag === 'Dual Audio' || tag === 'Hindi'
                                ? ALTSTREAM_COLORS.accents.emeraldSoft
                                : tag === '4K' || tag === '1080p'
                                  ? ALTSTREAM_COLORS.accents.skySoft
                                  : ALTSTREAM_COLORS.accents.amberSoft,
                          }}>
                          <AppText
                            role="labelSmall"
                            style={{
                              color:
                                tag === 'Dual Audio' || tag === 'Hindi'
                                  ? ALTSTREAM_COLORS.accents.emeraldDeep
                                  : tag === '4K' || tag === '1080p'
                                    ? ALTSTREAM_COLORS.accents.skyDeep
                                    : ALTSTREAM_COLORS.accents.amberDeep,
                              fontWeight: '800',
                            }}>
                            {tag}
                          </AppText>
                        </View>
                      ))}
                    </View>
                  </View>

                  <View
                    style={{
                      width: 34,
                      height: 34,
                      borderRadius: 17,
                      backgroundColor: ALTSTREAM_COLORS.accents.skySoft,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}>
                    {isResolvingRow ? (
                      <ActivityIndicator
                        size="small"
                        color={ALTSTREAM_COLORS.accents.skyDeep}
                      />
                    ) : (
                      <MaterialCommunityIcons
                        name="play"
                        size={19}
                        color={ALTSTREAM_COLORS.accents.skyDeep}
                      />
                    )}
                  </View>
                </>
              );

              const dubSection =
                dubBuckets && dubBuckets.length > 0 ? (
                  <View
                    style={{
                      paddingTop: 6,
                      borderTopWidth: 1,
                      borderTopColor: 'rgba(14, 165, 233, 0.16)',
                      gap: 6,
                    }}>
                    <AppText
                      role="labelSmall"
                      style={{
                        color: ALTSTREAM_COLORS.text.secondary,
                        fontWeight: '700',
                      }}>
                      Select audio / dub track to play:
                    </AppText>
                    <View
                      style={{
                        flexDirection: 'row',
                        flexWrap: 'wrap',
                        gap: 6,
                      }}>
                      {dubBuckets.map((dub, idx) => {
                        const tone = DUB_PILL_TONES[idx % DUB_PILL_TONES.length];
                        if (isTV) {
                          return (
                            <TVFocusable
                              key={dub.id}
                              registerScreenFocus={false}
                              hasTVPreferredFocus={index === 0 && idx === 0}
                              onPress={() => handleResolveMatch(match, dub)}
                              focusBorderColor={focusBorderColor}
                              borderRadius={999}
                              accessibilityRole="button"
                              accessibilityLabel={`Play ${dub.label} on ${match.providerName}`}
                              style={{
                                flexDirection: 'row',
                                alignItems: 'center',
                                gap: 4,
                                paddingHorizontal: 11,
                                paddingVertical: 6,
                                borderRadius: 999,
                                backgroundColor: tone.bg,
                                borderWidth: 1,
                                borderColor: tone.border,
                              }}>
                              <MaterialCommunityIcons
                                name="play-circle-outline"
                                size={14}
                                color={tone.text}
                              />
                              <AppText
                                role="labelSmall"
                                style={{color: tone.text, fontWeight: '800'}}>
                                {dub.label}
                              </AppText>
                            </TVFocusable>
                          );
                        }
                        return (
                          <BouncyPressable
                            key={dub.id}
                            onPress={event => {
                              event?.stopPropagation?.();
                              handleResolveMatch(match, dub);
                            }}
                            hapticPreset="softSelect"
                            accessibilityRole="button"
                            accessibilityLabel={`Play ${dub.label} on ${match.providerName}`}
                            style={{
                              flexDirection: 'row',
                              alignItems: 'center',
                              gap: 4,
                              paddingHorizontal: 11,
                              paddingVertical: 6,
                              borderRadius: 999,
                              backgroundColor: tone.bg,
                              borderWidth: 1,
                              borderColor: tone.border,
                            }}>
                            <MaterialCommunityIcons
                              name="play-circle-outline"
                              size={14}
                              color={tone.text}
                            />
                            <AppText
                              role="labelSmall"
                              style={{color: tone.text, fontWeight: '800'}}>
                              {dub.label}
                            </AppText>
                          </BouncyPressable>
                        );
                      })}
                    </View>
                  </View>
                ) : null;

              const errorSection = rowError ? (
                <View
                  style={{
                    paddingHorizontal: 10,
                    paddingVertical: 6,
                    borderRadius: 12,
                    backgroundColor: ALTSTREAM_COLORS.accents.coralSoft,
                    borderWidth: 1,
                    borderColor: ALTSTREAM_BORDERS.coral,
                  }}>
                  <AppText
                    role="labelSmall"
                    style={{
                      color: ALTSTREAM_COLORS.accents.coralDeep,
                      fontWeight: '700',
                    }}>
                    {rowError}
                  </AppText>
                </View>
              ) : null;

              const handoffActionsSection = (
                <View
                  style={{
                    flexDirection: 'row',
                    flexWrap: 'wrap',
                    alignItems: 'center',
                    gap: 6,
                    paddingTop: 4,
                  }}>
                  <FluidPressable
                    onPress={event => {
                      event?.stopPropagation?.();
                      void handleSourceHandoff(match, 'external');
                    }}
                    disabled={actionLoadingKey !== null || isResolvingRow}
                    hapticPreset="softSelect"
                    sheenBorderRadius={999}
                    accessibilityRole="button"
                    accessibilityLabel={`Open ${match.post.title} in External Player (VLC / mpvKt / MX)`}
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 5,
                      paddingHorizontal: 10,
                      paddingVertical: 5,
                      borderRadius: 999,
                      backgroundColor: ALTSTREAM_COLORS.accents.skySoft,
                      borderWidth: 1,
                      borderColor: ALTSTREAM_BORDERS.sky,
                    }}>
                    {actionLoadingKey === `${rowKey}:external` ? (
                      <ActivityIndicator
                        size="small"
                        color={ALTSTREAM_COLORS.accents.skyDeep}
                      />
                    ) : (
                      <MaterialCommunityIcons
                        name="open-in-new"
                        size={13}
                        color={ALTSTREAM_COLORS.accents.skyDeep}
                      />
                    )}
                    <AppText
                      role="labelSmall"
                      style={{
                        color: ALTSTREAM_COLORS.accents.skyDeep,
                        fontWeight: '800',
                      }}>
                      Open in External Player (VLC / mpvKt / MX)
                    </AppText>
                  </FluidPressable>

                  <FluidPressable
                    onPress={event => {
                      event?.stopPropagation?.();
                      void handleSourceHandoff(match, 'copy');
                    }}
                    disabled={actionLoadingKey !== null || isResolvingRow}
                    hapticPreset="softSelect"
                    sheenBorderRadius={999}
                    accessibilityRole="button"
                    accessibilityLabel={`Copy Stream URL for ${match.post.title}`}
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 4,
                      paddingHorizontal: 10,
                      paddingVertical: 5,
                      borderRadius: 999,
                      backgroundColor: ALTSTREAM_COLORS.accents.emeraldSoft,
                      borderWidth: 1,
                      borderColor: ALTSTREAM_BORDERS.emerald,
                    }}>
                    {actionLoadingKey === `${rowKey}:copy` ? (
                      <ActivityIndicator
                        size="small"
                        color={ALTSTREAM_COLORS.accents.emeraldDeep}
                      />
                    ) : (
                      <MaterialCommunityIcons
                        name={copiedRowKey === rowKey ? 'check' : 'content-copy'}
                        size={13}
                        color={ALTSTREAM_COLORS.accents.emeraldDeep}
                      />
                    )}
                    <AppText
                      role="labelSmall"
                      style={{
                        color: ALTSTREAM_COLORS.accents.emeraldDeep,
                        fontWeight: '800',
                      }}>
                      {copiedRowKey === rowKey ? 'Copied!' : 'Copy Stream URL'}
                    </AppText>
                  </FluidPressable>
                </View>
              );

              if (isTV) {
                return (
                  <View
                    style={{
                      padding: 10,
                      borderRadius: 20,
                      backgroundColor: dubBuckets
                        ? ALTSTREAM_GLASS.surfaceSky
                        : ALTSTREAM_GLASS.surfaceElevated,
                      borderWidth: 1,
                      borderColor: dubBuckets
                        ? ALTSTREAM_BORDERS.sky
                        : ALTSTREAM_BORDERS.hairlineWhite,
                      gap: 8,
                    }}>
                    <View
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 8,
                      }}>
                      <TVFocusable
                        registerScreenFocus={false}
                        hasTVPreferredFocus={index === 0 && !dubBuckets}
                        onPress={() => handleResolveMatch(match)}
                        onFocus={() => {
                          try {
                            resultsListRef.current?.scrollToIndex({
                              index,
                              viewPosition: 0.35,
                              animated: true,
                            });
                          } catch {
                            // Ignore before layout
                          }
                        }}
                        disabled={isResolvingRow}
                        focusBorderColor={focusBorderColor}
                        borderRadius={16}
                        accessibilityRole="button"
                        accessibilityLabel={`Play ${match.post.title} from ${match.providerName}`}
                        style={{
                          flex: 1,
                          flexDirection: 'row',
                          alignItems: 'center',
                          gap: 12,
                          padding: 2,
                        }}>
                        {rowMainContent}
                      </TVFocusable>

                      <TVFocusable
                        registerScreenFocus={false}
                        onPress={() => onOpenProviderInfo(match)}
                        focusBorderColor={focusBorderColor}
                        borderRadius={14}
                        accessibilityRole="button"
                        accessibilityLabel={`Inspect ${match.providerName} page`}
                        style={{
                          width: 32,
                          height: 32,
                          borderRadius: 16,
                          backgroundColor: 'rgba(15, 23, 42, 0.06)',
                          borderWidth: 1,
                          borderColor: ALTSTREAM_BORDERS.subtleSlate,
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}>
                        <MaterialCommunityIcons
                          name="arrow-top-right"
                          size={15}
                          color={ALTSTREAM_COLORS.text.secondary}
                        />
                      </TVFocusable>
                    </View>
                    {dubSection}
                    {handoffActionsSection}
                    {errorSection}
                  </View>
                );
              }

              return (
                <BouncyPressable
                  onPress={() => handleResolveMatch(match)}
                  disabled={isResolvingRow}
                  hapticPreset="lightTap"
                  accessibilityRole="button"
                  accessibilityLabel={`Play ${match.post.title} from ${match.providerName}`}
                  style={{
                    padding: 10,
                    borderRadius: 20,
                    backgroundColor: dubBuckets
                      ? ALTSTREAM_GLASS.surfaceSky
                      : ALTSTREAM_GLASS.surfaceElevated,
                    borderWidth: 1,
                    borderColor: dubBuckets
                      ? ALTSTREAM_BORDERS.sky
                      : ALTSTREAM_BORDERS.hairlineWhite,
                    gap: 8,
                    ...ALTSTREAM_SHADOWS.soft,
                  }}>
                  <View
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 12,
                    }}>
                    {rowMainContent}

                    <BouncyPressable
                      onPress={event => {
                        event?.stopPropagation?.();
                        onOpenProviderInfo(match);
                      }}
                      hapticPreset="lightTap"
                      hitSlop={6}
                      accessibilityRole="button"
                      accessibilityLabel={`Inspect ${match.providerName} page`}
                      style={{
                        width: 28,
                        height: 28,
                        borderRadius: 14,
                        backgroundColor: 'rgba(15, 23, 42, 0.06)',
                        borderWidth: 1,
                        borderColor: ALTSTREAM_BORDERS.subtleSlate,
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}>
                      <MaterialCommunityIcons
                        name="arrow-top-right"
                        size={14}
                        color={ALTSTREAM_COLORS.text.secondary}
                      />
                    </BouncyPressable>
                  </View>
                  {dubSection}
                  {handoffActionsSection}
                  {errorSection}
                </BouncyPressable>
              );
            }}
          />
        </TVFocusGuide>
      </View>
    </Modal>
  );
};

export default AvailableSourcesSheet;
