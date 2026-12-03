import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import {useNavigation, type NavigationProp} from '@react-navigation/native';
import {StatusBar} from 'expo-status-bar';
import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  FlatList,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import Animated, {
  FadeIn,
  FadeInDown,
  FadeOut,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import type {RootStackParamList} from '../../App';
import {
  buildSearchQueries,
  getShowMemory,
  getSourcesPreferences,
  matchesAudioPreference,
  normalizeTitle,
  resetSourcesPreferences,
  resolveMatchedPostHeadless,
  saveShowMemory,
  scoreProviderMatch,
  setSourcesPreferences,
  sortAndRankSources,
  type DiscoveryItem,
  type DubBucketOption,
  type MatchedProviderPost,
  type SourcesPreferences,
} from '../../lib/discovery';
import {useVisibleInstalledProviders} from '../../lib/hooks/useVisibleProviders';
import {
  copyStreamUrlToClipboard,
  openStreamInExternalPlayer,
} from '../../lib/player/externalHandoff';
import {providerOrderKey} from '../../lib/providerOrder';
import {
  getCachedProviderHealth,
  isSkipOfflineProvidersEnabled,
  type ProviderHealthEntry,
} from '../../lib/providers/providerHealth';
import type {Post} from '../../lib/providers/types';
import {runProviderSearches} from '../../lib/search/runProviderSearches';
import {providerManager} from '../../lib/services/ProviderManager';
import {openWebView} from '../../lib/services/wafResolver';
import {settingsStorage} from '../../lib/storage';
import type {ProviderExtension} from '../../lib/storage/extensionStorage';
import {isExcludedQuality} from '../../lib/streamQuality';
import {isTV} from '../../lib/tv';
import {useTVFocusBorderColor} from '../../lib/tv/useTVFocusBorderColor';
import useDiscoveryStore from '../../lib/zustand/discoveryStore';
import {showPrismToast} from '../../lib/zustand/prismToastStore';
import {LiquidRingSpinner} from '../player/LiquidRingSpinner';
import {TVFocusable, TVFocusGuide} from '../tv';
import {ALTSTREAM_COLORS, BouncyPressable, haptics} from '../ui';
import {SourceResultCard} from './SourceResultCard';
import {
  SourcesCustomizeAccordion,
  SourcesRefineAccordion,
} from './SourcesCustomizationPanel';
import {
  formatEpisodeSubtitle,
  type ProviderStatusEntry,
  type SmartCategoryFilter,
} from './sourcesUiHelpers';

const SKY_EMERALD_GRADIENT = ['#0EA5E9', '#10B981'] as const;
const CANVAS_GRADIENT = ['#F8FAFC', '#F0F9FF', '#ECFDF5'] as const;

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

interface InlineToastState {
  message: string;
  tone: 'sky' | 'emerald' | 'amber';
}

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
  const insets = useSafeAreaInsets();
  const rootNavigation = useNavigation<NavigationProp<RootStackParamList>>();
  const installedProviders = useVisibleInstalledProviders();
  const focusBorderColor = useTVFocusBorderColor();
  const priorityProviderKeys = useDiscoveryStore(
    state => state.priorityProviderKeys,
  );
  const togglePriorityProvider = useDiscoveryStore(
    state => state.togglePriorityProvider,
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

  const [prefs, setPrefs] = useState<SourcesPreferences>(() =>
    getSourcesPreferences(),
  );
  const [customizeOpen, setCustomizeOpen] = useState(false);
  const [manualOpen, setManualOpen] = useState(false);
  const [manualQuery, setManualQuery] = useState(item.title);
  const [activeQuery, setActiveQuery] = useState(item.title);
  const [categoryFilter, setCategoryFilter] =
    useState<SmartCategoryFilter>('all');
  const [selectedProviderFilter, setSelectedProviderFilter] =
    useState<string>('all');
  const [matches, setMatches] = useState<MatchedProviderPost[]>([]);
  const [showOtherMatches, setShowOtherMatches] = useState(false);
  const [statuses, setStatuses] = useState<ProviderStatusEntry[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [resolvingMatchKey, setResolvingMatchKey] = useState<string | null>(
    null,
  );
  const [actionLoadingKey, setActionLoadingKey] = useState<string | null>(null);
  const [expandedActionsKey, setExpandedActionsKey] = useState<string | null>(
    null,
  );
  const [verifyingKey, setVerifyingKey] = useState<string | null>(null);
  const [expandedDubsByKey, setExpandedDubsByKey] = useState<
    Record<string, DubBucketOption[]>
  >({});
  const [diagnosticsExpanded, setDiagnosticsExpanded] = useState(false);
  const [inlineToast, setInlineToast] = useState<InlineToastState | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const resolveAbortRef = useRef<AbortController | null>(null);
  const manualInputRef = useRef<TextInput>(null);
  const resultsListRef = useRef<FlatList<MatchedProviderPost>>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const runTokenRef = useRef(0);
  const prefsRef = useRef(prefs);
  prefsRef.current = prefs;

  const progressAnim = useSharedValue(0.08);
  const progressBarAnimatedStyle = useAnimatedStyle(() => ({
    width: `${Math.round(progressAnim.value * 100)}%`,
  }));

  const showHubToast = useCallback(
    (message: string, tone: InlineToastState['tone'] = 'amber') => {
      const cleanMessage = message?.trim();
      if (!cleanMessage) return;
      if (toastTimerRef.current) {
        clearTimeout(toastTimerRef.current);
      }
      setInlineToast({message: cleanMessage, tone});
      toastTimerRef.current = setTimeout(() => {
        setInlineToast(null);
      }, 3400);
      showPrismToast({
        title: cleanMessage,
        message: cleanMessage,
        variant: tone === 'emerald' ? 'emerald' : tone === 'sky' ? 'sky' : 'orange',
        icon:
          tone === 'emerald'
            ? 'check-circle'
            : tone === 'sky'
              ? 'information'
              : 'alert-circle',
      });
    },
    [],
  );

  const priorityRankMap = useMemo(
    () => new Map(priorityProviderKeys.map((k, idx) => [k, idx])),
    [priorityProviderKeys],
  );
  const priorityKeySet = useMemo(
    () => new Set(priorityProviderKeys),
    [priorityProviderKeys],
  );
  const healthByProviderKey = useMemo(() => {
    const map = new Map<string, ProviderHealthEntry | undefined>();
    for (const p of orderedProviders) {
      map.set(providerOrderKey(p), getCachedProviderHealth(p));
    }
    return map;
  }, [orderedProviders]);

  const updatePreference = useCallback(
    (patch: Partial<SourcesPreferences>) => {
      const next = setSourcesPreferences(patch);
      setPrefs(next);
    },
    [],
  );

  const searchOneProvider = useCallback(
    async (
      provider: ProviderExtension,
      signal: AbortSignal,
      queries: string[],
      isManualRun: boolean,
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
    },
    [item],
  );

  const scoreAndCollectPosts = useCallback(
    (
      provider: ProviderExtension,
      posts: Post[],
      queries: string[],
      isManualRun: boolean,
      cleanManual: string,
    ): MatchedProviderPost[] => {
      const pKey = providerOrderKey(provider);
      const seenLinks = new Set<string>();
      const scored: MatchedProviderPost[] = [];
      const manualNormalized = normalizeTitle(cleanManual);

      for (const post of posts) {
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
            score: match.score + (priorityKeySet.has(pKey) ? 15 : 0),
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
            score: 45 + (priorityKeySet.has(pKey) ? 15 : 0),
            matchQuality: 'partial',
            matchedQuery: cleanManual,
          });
        }
      }
      return scored;
    },
    [item, priorityKeySet],
  );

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
      setCategoryFilter('all');
      setExpandedActionsKey(null);
      setDiagnosticsExpanded(false);

      setStatuses(
        orderedProviders.map(p => {
          const pKey = providerOrderKey(p);
          return {
            key: pKey,
            name: p.display_name,
            priority: priorityKeySet.has(pKey),
            status: 'searching',
            count: 0,
            provider: p,
          };
        }),
      );

      if (orderedProviders.length === 0) {
        setIsSearching(false);
        return;
      }

      setIsSearching(true);

      runProviderSearches({
        providers: orderedProviders,
        concurrency: 4,
        timeoutMs: 8000,
        signal: controller.signal,
        suppressVerificationPrompts: prefsRef.current.silentVerificationSkip,
        search: (provider, signal) =>
          searchOneProvider(provider, signal, queries, isManualRun),
        onSettled: (provider, outcome) => {
          if (runTokenRef.current !== runToken) return;
          const pKey = providerOrderKey(provider);

          if ('error' in outcome) {
            const needsVerify = Boolean(outcome.verificationRequired);
            setStatuses(prev =>
              prev.map(s =>
                s.key === pKey
                  ? {
                      ...s,
                      status: needsVerify ? 'verify' : 'error',
                      error: outcome.error,
                      verifyUrl: outcome.verificationRequired?.url,
                    }
                  : s,
              ),
            );
            return;
          }

          const scored = scoreAndCollectPosts(
            provider,
            outcome.posts,
            queries,
            isManualRun,
            cleanManual,
          );

          setStatuses(prev =>
            prev.map(s =>
              s.key === pKey
                ? {
                    ...s,
                    status: scored.length > 0 ? 'done' : 'empty',
                    count: scored.length,
                    verifyUrl: undefined,
                    error: undefined,
                  }
                : s,
            ),
          );

          if (scored.length > 0) {
            setMatches(prev => {
              const byKey = new Map<string, MatchedProviderPost>();
              for (const existing of prev) {
                byKey.set(
                  `${existing.providerKey}:${existing.post.link}`,
                  existing,
                );
              }
              for (const incoming of scored) {
                byKey.set(
                  `${incoming.providerKey}:${incoming.post.link}`,
                  incoming,
                );
              }
              return Array.from(byKey.values());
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
    [
      item,
      orderedProviders,
      priorityKeySet,
      scoreAndCollectPosts,
      searchOneProvider,
    ],
  );

  const handleManualVerifyProvider = useCallback(
    async (entry: ProviderStatusEntry) => {
      if (!entry.provider || !entry.verifyUrl || verifyingKey) return;
      haptics.lightTap();
      setVerifyingKey(entry.key);
      const controller = new AbortController();
      try {
        await openWebView(
          entry.verifyUrl,
          {force: true},
          entry.provider.source?.author,
          controller.signal,
          entry.provider.value,
        );
        setStatuses(prev =>
          prev.map(s =>
            s.key === entry.key
              ? {...s, status: 'searching', error: undefined}
              : s,
          ),
        );
        const queries = buildSearchQueries(item);
        const posts = await searchOneProvider(
          entry.provider,
          controller.signal,
          queries,
          false,
        );
        const scored = scoreAndCollectPosts(
          entry.provider,
          posts,
          queries,
          false,
          '',
        );
        setStatuses(prev =>
          prev.map(s =>
            s.key === entry.key
              ? {
                  ...s,
                  status: scored.length > 0 ? 'done' : 'empty',
                  count: scored.length,
                  verifyUrl: undefined,
                }
              : s,
          ),
        );
        if (scored.length > 0) {
          setMatches(prev => {
            const byKey = new Map<string, MatchedProviderPost>();
            for (const existing of prev) {
              byKey.set(
                `${existing.providerKey}:${existing.post.link}`,
                existing,
              );
            }
            for (const incoming of scored) {
              byKey.set(
                `${incoming.providerKey}:${incoming.post.link}`,
                incoming,
              );
            }
            return Array.from(byKey.values());
          });
          showHubToast(
            `${entry.name} verified • ${scored.length} match${scored.length === 1 ? '' : 'es'} added`,
            'emerald',
          );
        }
      } catch (err: any) {
        if (!controller.signal.aborted) {
          showHubToast(
            err?.message === 'WAF_DIALOG_CANCELLED'
              ? 'Verification skipped'
              : err?.message || 'Verification cancelled',
            'amber',
          );
        }
      } finally {
        setVerifyingKey(prev => (prev === entry.key ? null : prev));
      }
    },
    [item, scoreAndCollectPosts, searchOneProvider, showHubToast, verifyingKey],
  );

  const handleResolveMatch = useCallback(
    async (match: MatchedProviderPost, dubOption?: DubBucketOption) => {
      const rowKey = `${match.providerKey}:${match.post.link}`;
      haptics.lightTap();
      resolveAbortRef.current?.abort();
      const controller = new AbortController();
      resolveAbortRef.current = controller;

      setResolvingMatchKey(rowKey);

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

      showHubToast(
        `${match.providerName}: ${result.error || 'Could not resolve stream'}`,
        'amber',
      );
    },
    [episodeNumber, item, onPlayStream, seasonNumber, showHubToast],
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
          showHubToast('Pick an audio track first, then retry', 'sky');
          return;
        }

        if (result.status !== 'ready') {
          showHubToast(
            `${match.providerName}: ${result.error || 'Unavailable'}`,
            'amber',
          );
          return;
        }

        const ep =
          result.streamParams.episodeList[result.streamParams.linkIndex];
        if (!ep?.link) {
          showHubToast('No stream link available on this source', 'amber');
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
          showHubToast('No direct stream URL returned', 'amber');
          return;
        }

        if (action === 'copy') {
          copyStreamUrlToClipboard(directStream.link);
          haptics.bouncySuccess();
          setExpandedActionsKey(null);
          showHubToast('Stream URL copied to clipboard', 'emerald');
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
        setExpandedActionsKey(null);
        showHubToast('Opening in external player...', 'sky');
        onClose();
      } catch (err: any) {
        if (!controller.signal.aborted) {
          showHubToast(
            err?.message || 'Unable to resolve stream URL from this source',
            'amber',
          );
        }
      } finally {
        if (!controller.signal.aborted) {
          setActionLoadingKey(prev => (prev === loadingKey ? null : prev));
        }
      }
    },
    [episodeNumber, item, onClose, seasonNumber, showHubToast, subtitleHint],
  );

  useEffect(() => {
    if (visible) {
      setPrefs(getSourcesPreferences());
      setCustomizeOpen(false);
      setManualOpen(false);
      setExpandedActionsKey(null);
      setDiagnosticsExpanded(false);
      setInlineToast(null);
      setManualQuery(item.title);
      setResolvingMatchKey(null);
      setActionLoadingKey(null);
      setVerifyingKey(null);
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
      if (toastTimerRef.current) {
        clearTimeout(toastTimerRef.current);
        toastTimerRef.current = null;
      }
      setResolvingMatchKey(null);
      setActionLoadingKey(null);
      setCustomizeOpen(false);
      setManualOpen(false);
      setExpandedActionsKey(null);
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
      if (toastTimerRef.current) {
        clearTimeout(toastTimerRef.current);
        toastTimerRef.current = null;
      }
    };
  }, [visible, item.id, initialDubPrompt, startSearch]);

  const rankedMatches = useMemo(
    () =>
      sortAndRankSources(matches, prefs, priorityRankMap, healthByProviderKey),
    [matches, prefs, priorityRankMap, healthByProviderKey],
  );

  const hasExactMatch = useMemo(
    () => rankedMatches.some(m => m.matchQuality === 'exact'),
    [rankedMatches],
  );

  const bestMatchCount = useMemo(
    () =>
      rankedMatches.filter(
        m => m.matchQuality === 'exact' || m.matchQuality === 'year',
      ).length,
    [rankedMatches],
  );
  const hindiDualCount = useMemo(
    () =>
      rankedMatches.filter(m =>
        matchesAudioPreference(m.post.title, 'hindi'),
      ).length,
    [rankedMatches],
  );
  const hd4kCount = useMemo(
    () =>
      rankedMatches.filter(m =>
        /\b(1080p|4k|2160p|uhd)\b/i.test(m.post.title || ''),
      ).length,
    [rankedMatches],
  );

  const categoryAndProviderFiltered = useMemo(() => {
    return rankedMatches.filter(m => {
      if (
        selectedProviderFilter !== 'all' &&
        m.providerKey !== selectedProviderFilter
      ) {
        return false;
      }
      if (categoryFilter === 'best') {
        return m.matchQuality === 'exact' || m.matchQuality === 'year';
      }
      if (categoryFilter === 'hindi') {
        return matchesAudioPreference(m.post.title, 'hindi');
      }
      if (categoryFilter === 'hd') {
        return /\b(1080p|4k|2160p|uhd)\b/i.test(m.post.title || '');
      }
      return true;
    });
  }, [rankedMatches, selectedProviderFilter, categoryFilter]);

  const strongMatches = useMemo(
    () =>
      categoryAndProviderFiltered.filter(m => m.matchQuality !== 'partial'),
    [categoryAndProviderFiltered],
  );
  const weakMatches = useMemo(
    () =>
      categoryAndProviderFiltered.filter(m => m.matchQuality === 'partial'),
    [categoryAndProviderFiltered],
  );
  const visibleMatches =
    !prefs.exactAndStrongOnly || showOtherMatches
      ? categoryAndProviderFiltered
      : strongMatches;

  const verifyEntries = useMemo(
    () => statuses.filter(s => s.status === 'verify' && Boolean(s.verifyUrl)),
    [statuses],
  );

  const timedOutOrFailedEntries = useMemo(
    () => statuses.filter(s => s.status === 'error'),
    [statuses],
  );

  const totalCount = orderedProviders.length;
  const completedCount = statuses.filter(
    s =>
      s.status === 'done' ||
      s.status === 'empty' ||
      s.status === 'verify' ||
      s.status === 'error',
  ).length;
  const targetProgress =
    totalCount > 0 ? Math.max(0.08, Math.min(1, completedCount / totalCount)) : 1;

  useEffect(() => {
    progressAnim.value = withTiming(targetProgress, {duration: 240});
  }, [progressAnim, targetProgress]);

  const episodeSubtitle = useMemo(
    () =>
      formatEpisodeSubtitle({
        subtitleHint,
        seasonNumber,
        episodeNumber,
        fallbackYear: item.year,
      }),
    [episodeNumber, item.year, seasonNumber, subtitleHint],
  );

  const isCompactDensity = prefs.cardDensity === 'compact';

  const renderFilterPill = ({
    id,
    label,
    icon,
    count,
    selected,
    loading = false,
    onPress,
  }: {
    id: string;
    label: string;
    icon?: React.ComponentProps<typeof MaterialCommunityIcons>['name'];
    count?: number;
    selected: boolean;
    loading?: boolean;
    onPress: () => void;
  }) => {
    const labelText =
      typeof count === 'number' ? `${label} (${count})` : label;

    const pillContent = selected ? (
      <LinearGradient
        colors={[...SKY_EMERALD_GRADIENT]}
        start={{x: 0, y: 0}}
        end={{x: 1, y: 0}}
        style={[styles.filterPill, styles.filterPillActive]}>
        {loading ? (
          <LiquidRingSpinner size={13} strokeWidth={2} />
        ) : icon ? (
          <MaterialCommunityIcons name={icon} size={14} color="#FFFFFF" />
        ) : null}
        <Text
          numberOfLines={1}
          style={[styles.filterPillText, styles.filterPillTextActive]}>
          {labelText}
        </Text>
      </LinearGradient>
    ) : (
      <View style={[styles.filterPill, styles.filterPillInactive]}>
        {loading ? (
          <LiquidRingSpinner size={13} strokeWidth={2} />
        ) : icon ? (
          <MaterialCommunityIcons name={icon} size={14} color="#0284C7" />
        ) : null}
        <Text
          numberOfLines={1}
          style={[styles.filterPillText, styles.filterPillTextInactive]}>
          {labelText}
        </Text>
      </View>
    );

    if (isTV) {
      return (
        <TVFocusable
          key={id}
          registerScreenFocus={false}
          onPress={onPress}
          focusBorderColor={focusBorderColor}
          borderRadius={18}
          accessibilityRole="button"
          accessibilityState={{selected}}
          accessibilityLabel={labelText}>
          {pillContent}
        </TVFocusable>
      );
    }

    return (
      <BouncyPressable
        key={id}
        onPress={onPress}
        pressScale={0.92}
        hapticPreset="softSelect"
        accessibilityRole="button"
        accessibilityState={{selected}}
        accessibilityLabel={labelText}>
        {pillContent}
      </BouncyPressable>
    );
  };

  const handlePickProviders = useCallback(() => {
    haptics.lightTap();
    onClose();
    try {
      const parentNav =
        rootNavigation.getParent?.<NavigationProp<RootStackParamList>>() ||
        rootNavigation;
      (parentNav as any).navigate('TabStack', {
        screen: 'SettingsStack',
        params: {screen: 'Extensions'},
      });
    } catch {}
  }, [onClose, rootNavigation]);

  const renderDiagnosticsFooter = () => {
    const hasPartialsToggle =
      prefs.exactAndStrongOnly && weakMatches.length > 0;
    const failedCount = timedOutOrFailedEntries.length;
    const verifyCount = verifyEntries.length;
    const hasDiagnostics = failedCount > 0 || verifyCount > 0;

    const summaryParts: string[] = [];
    if (failedCount > 0) {
      summaryParts.push(`${failedCount} timed out`);
    }
    if (verifyCount > 0) {
      summaryParts.push(`${verifyCount} needs verify ↗`);
    }

    return (
      <View style={styles.footerContainer}>
        {hasPartialsToggle ? (
          <BouncyPressable
            onPress={() => {
              haptics.softSelect();
              setShowOtherMatches(prev => !prev);
            }}
            pressScale={0.94}
            hapticPreset="softSelect"
            accessibilityRole="button"
            accessibilityLabel={
              showOtherMatches
                ? 'Hide partial matches'
                : 'Show other partial matches'
            }>
            <View style={styles.partialTogglePill}>
              <MaterialCommunityIcons
                name={showOtherMatches ? 'chevron-up' : 'chevron-down'}
                size={18}
                color="#B45309"
              />
              <Text style={styles.partialToggleText}>
                {showOtherMatches
                  ? `Hide partial matches (${weakMatches.length})`
                  : `Show other matches (${weakMatches.length})`}
              </Text>
            </View>
          </BouncyPressable>
        ) : null}

        {hasDiagnostics ? (
          <View style={styles.diagnosticsBox}>
            <BouncyPressable
              onPress={() => {
                haptics.lightTap();
                setDiagnosticsExpanded(prev => !prev);
              }}
              pressScale={0.96}
              hapticPreset="lightTap"
              accessibilityRole="button"
              accessibilityState={{expanded: diagnosticsExpanded}}
              accessibilityLabel="Toggle provider verification and timeout details">
              <View style={styles.diagnosticsSummaryPill}>
                <MaterialCommunityIcons
                  name={
                    verifyCount > 0
                      ? 'shield-alert-outline'
                      : 'clock-alert-outline'
                  }
                  size={16}
                  color={ALTSTREAM_COLORS.text.secondary}
                />
                <Text style={styles.diagnosticsSummaryText}>
                  {summaryParts.join(' • ')}
                </Text>
                <MaterialCommunityIcons
                  name={diagnosticsExpanded ? 'chevron-up' : 'chevron-down'}
                  size={18}
                  color={ALTSTREAM_COLORS.text.secondary}
                />
              </View>
            </BouncyPressable>

            {diagnosticsExpanded ? (
              <Animated.View
                entering={FadeInDown.duration(160)}
                style={styles.diagnosticsBody}>
                {verifyCount > 0 ? (
                  <View style={styles.verifyRowWrap}>
                    <Text style={styles.diagnosticsGroupTitle}>
                      Tap a provider to complete browser verification:
                    </Text>
                    <View style={styles.verifyPillsWrap}>
                      {verifyEntries.map(entry => (
                        <BouncyPressable
                          key={`verify-${entry.key}`}
                          onPress={() => void handleManualVerifyProvider(entry)}
                          disabled={verifyingKey !== null}
                          pressScale={0.94}
                          hapticPreset="lightTap"
                          accessibilityRole="button"
                          accessibilityLabel={`Verify ${entry.name}`}>
                          <View style={styles.verifyActionPill}>
                            {verifyingKey === entry.key ? (
                              <LiquidRingSpinner size={14} strokeWidth={2} />
                            ) : (
                              <MaterialCommunityIcons
                                name="shield-check-outline"
                                size={16}
                                color="#B45309"
                              />
                            )}
                            <Text style={styles.verifyActionText}>
                              {entry.name} · Verify ↗
                            </Text>
                          </View>
                        </BouncyPressable>
                      ))}
                    </View>
                  </View>
                ) : null}

                {failedCount > 0 ? (
                  <View style={styles.failedProvidersWrap}>
                    <Text style={styles.diagnosticsGroupTitle}>
                      Skipped / Timed Out Providers ({failedCount}):
                    </Text>
                    <Text numberOfLines={3} style={styles.failedProvidersList}>
                      {timedOutOrFailedEntries.map(e => e.name).join(' · ')}
                    </Text>
                  </View>
                ) : null}
              </Animated.View>
            ) : null}
          </View>
        ) : null}

        <View style={styles.karanFooterPill}>
          <MaterialCommunityIcons name="heart" size={14} color="#F43F5E" />
          <Text style={styles.karanFooterText}>
            Powered by AltStream • Made by Karan
          </Text>
        </View>
      </View>
    );
  };

  return (
    <Modal
      visible={visible}
      transparent={false}
      presentationStyle="fullScreen"
      statusBarTranslucent
      animationType="slide"
      onRequestClose={onClose}>
      <TVFocusGuide
        autoFocus={true}
        trapFocusLeft={true}
        trapFocusRight={true}
        trapFocusUp={true}
        trapFocusDown={true}
        style={styles.fullScreenRoot}>
        {/* Prism Light-Glass Base + Sky / Emerald Ambient Glow */}
        <LinearGradient
          colors={[...CANVAS_GRADIENT]}
          start={{x: 0, y: 0}}
          end={{x: 1, y: 1}}
          style={StyleSheet.absoluteFill}
        />
        <View pointerEvents="none" style={styles.ambientOrbSky} />
        <View pointerEvents="none" style={styles.ambientOrbEmerald} />
        <StatusBar style="dark" />

        {/* Full-Screen Header + Inline Progress & Accordions */}
        <View
          style={[
            styles.headerContainer,
            {paddingTop: Math.max(insets.top + 8, 18)},
          ]}>
          {/* Top Navigation Bar */}
          <View style={styles.topBarRow}>
            {isTV ? (
              <TVFocusable
                registerScreenFocus={false}
                onPress={onClose}
                focusBorderColor={focusBorderColor}
                borderRadius={21}
                accessibilityRole="button"
                accessibilityLabel="Back from available sources">
                <View style={styles.backBtn}>
                  <MaterialCommunityIcons
                    name="arrow-left"
                    size={22}
                    color={ALTSTREAM_COLORS.text.primary}
                  />
                </View>
              </TVFocusable>
            ) : (
              <BouncyPressable
                onPress={onClose}
                pressScale={0.9}
                hapticPreset="lightTap"
                accessibilityRole="button"
                accessibilityLabel="Back from available sources">
                <View style={styles.backBtn}>
                  <MaterialCommunityIcons
                    name="arrow-left"
                    size={22}
                    color={ALTSTREAM_COLORS.text.primary}
                  />
                </View>
              </BouncyPressable>
            )}

            <View style={styles.headerTitleCol}>
              <Text numberOfLines={1} style={styles.headerShowTitle}>
                {item.title}
              </Text>
              <Text numberOfLines={1} style={styles.headerEpisodeSub}>
                {episodeSubtitle}
              </Text>
            </View>

            <View style={styles.headerControlsRow}>
              <BouncyPressable
                onPress={() => {
                  setCustomizeOpen(false);
                  setManualOpen(prev => !prev);
                }}
                pressScale={0.92}
                hapticPreset="softSelect"
                accessibilityRole="button"
                accessibilityState={{expanded: manualOpen}}
                accessibilityLabel="Refine search query">
                {manualOpen ? (
                  <LinearGradient
                    colors={[...SKY_EMERALD_GRADIENT]}
                    start={{x: 0, y: 0}}
                    end={{x: 1, y: 0}}
                    style={[styles.headerPillBtn, styles.headerPillBtnActive]}>
                    <MaterialCommunityIcons
                      name="magnify"
                      size={16}
                      color="#FFFFFF"
                    />
                    <Text
                      style={[
                        styles.headerPillText,
                        styles.headerPillTextActive,
                      ]}>
                      Refine
                    </Text>
                  </LinearGradient>
                ) : (
                  <View
                    style={[styles.headerPillBtn, styles.headerPillBtnDefault]}>
                    <MaterialCommunityIcons
                      name="magnify"
                      size={16}
                      color={ALTSTREAM_COLORS.accents.skyDeep}
                    />
                    <Text
                      style={[
                        styles.headerPillText,
                        styles.headerPillTextDefault,
                      ]}>
                      Refine
                    </Text>
                  </View>
                )}
              </BouncyPressable>

              <BouncyPressable
                onPress={() => {
                  setManualOpen(false);
                  setCustomizeOpen(prev => !prev);
                }}
                pressScale={0.92}
                hapticPreset="softSelect"
                accessibilityRole="button"
                accessibilityState={{expanded: customizeOpen}}
                accessibilityLabel="Customize source filters">
                {customizeOpen ? (
                  <LinearGradient
                    colors={[...SKY_EMERALD_GRADIENT]}
                    start={{x: 0, y: 0}}
                    end={{x: 1, y: 0}}
                    style={[styles.headerPillBtn, styles.headerPillBtnActive]}>
                    <MaterialCommunityIcons
                      name="tune-variant"
                      size={16}
                      color="#FFFFFF"
                    />
                    <Text
                      style={[
                        styles.headerPillText,
                        styles.headerPillTextActive,
                      ]}>
                      Filters
                    </Text>
                  </LinearGradient>
                ) : (
                  <View
                    style={[styles.headerPillBtn, styles.headerPillBtnDefault]}>
                    <MaterialCommunityIcons
                      name="tune-variant"
                      size={16}
                      color={ALTSTREAM_COLORS.text.primary}
                    />
                    <Text
                      style={[
                        styles.headerPillText,
                        styles.headerPillTextDefault,
                      ]}>
                      Filters
                    </Text>
                  </View>
                )}
              </BouncyPressable>
            </View>
          </View>

          {/* Animated Live Search Progress -> Compact Ready Badge */}
          {isSearching ? (
            <View style={styles.progressSection}>
              <View style={styles.progressLabelRow}>
                <View style={styles.progressLabelLeft}>
                  <LiquidRingSpinner size={15} strokeWidth={2} />
                  <Text numberOfLines={1} style={styles.progressStatusText}>
                    Searching {completedCount}/{totalCount} providers...
                  </Text>
                </View>
                <Text style={styles.progressFoundCount}>
                  {rankedMatches.length} found
                </Text>
              </View>
              <View style={styles.progressTrack}>
                <Animated.View
                  style={[styles.progressFillWrap, progressBarAnimatedStyle]}>
                  <LinearGradient
                    colors={[...SKY_EMERALD_GRADIENT]}
                    start={{x: 0, y: 0}}
                    end={{x: 1, y: 0}}
                    style={StyleSheet.absoluteFill}
                  />
                </Animated.View>
              </View>
            </View>
          ) : (
            <Animated.View
              entering={FadeIn.duration(220)}
              style={styles.readySummaryRow}>
              <View style={styles.readyBadgePill}>
                <MaterialCommunityIcons
                  name="check-circle"
                  size={15}
                  color="#047857"
                />
                <Text style={styles.readyBadgeText}>
                  {visibleMatches.length} source
                  {visibleMatches.length === 1 ? '' : 's'} ready
                </Text>
              </View>
              <Text numberOfLines={1} style={styles.readyMetaText}>
                {totalCount} providers checked · "{activeQuery}"
              </Text>
            </Animated.View>
          )}

          {/* Optional caller notice banner */}
          {statusMessage ? (
            <View style={styles.statusNoticeRow}>
              <MaterialCommunityIcons
                name="information-outline"
                size={16}
                color="#B45309"
              />
              <Text numberOfLines={2} style={styles.statusNoticeText}>
                {statusMessage}
              </Text>
            </View>
          ) : null}

          {/* Expandable Inline Accordions (NO second modal popup) */}
          {manualOpen ? (
            <SourcesRefineAccordion
              query={manualQuery}
              onChangeQuery={setManualQuery}
              onSubmitQuery={() => {
                setManualOpen(false);
                startSearch(manualQuery);
              }}
              inputRef={manualInputRef}
            />
          ) : null}

          {customizeOpen ? (
            <SourcesCustomizeAccordion
              prefs={prefs}
              onUpdatePrefs={updatePreference}
              onResetPrefs={() => setPrefs(resetSourcesPreferences())}
              onClose={() => setCustomizeOpen(false)}
            />
          ) : null}

          {/* Chunky 40px-Tall Horizontal Filter Pills */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.filterScrollContent}>
            {renderFilterPill({
              id: 'cat-all',
              label: 'All',
              count: rankedMatches.length,
              selected:
                categoryFilter === 'all' && selectedProviderFilter === 'all',
              onPress: () => {
                setCategoryFilter('all');
                setSelectedProviderFilter('all');
              },
            })}
            {renderFilterPill({
              id: 'cat-best',
              label: 'Best Match',
              icon: 'flash',
              count: bestMatchCount,
              selected: categoryFilter === 'best',
              onPress: () =>
                setCategoryFilter(prev => (prev === 'best' ? 'all' : 'best')),
            })}
            {renderFilterPill({
              id: 'cat-hindi',
              label: 'Hindi / Dual',
              icon: 'translate',
              count: hindiDualCount,
              selected: categoryFilter === 'hindi',
              onPress: () =>
                setCategoryFilter(prev =>
                  prev === 'hindi' ? 'all' : 'hindi',
                ),
            })}
            {renderFilterPill({
              id: 'cat-hd',
              label: '1080p / 4K',
              icon: 'high-definition-box',
              count: hd4kCount,
              selected: categoryFilter === 'hd',
              onPress: () =>
                setCategoryFilter(prev => (prev === 'hd' ? 'all' : 'hd')),
            })}

            {statuses
              .filter(st => st.status === 'done' || st.status === 'searching')
              .map(st =>
                renderFilterPill({
                  id: `prov-${st.key}`,
                  label: st.name,
                  count: st.status === 'done' ? st.count : undefined,
                  selected: selectedProviderFilter === st.key,
                  loading: st.status === 'searching',
                  onPress: () =>
                    setSelectedProviderFilter(prev =>
                      prev === st.key ? 'all' : st.key,
                    ),
                }),
              )}
          </ScrollView>
        </View>

        {/* Source Cards List */}
        <FlatList
          ref={resultsListRef}
          data={visibleMatches}
          keyExtractor={m => `${m.providerKey}:${m.post.link}`}
          key={isTV ? 'tv-sources-2col' : 'mobile-sources-1col'}
          numColumns={isTV ? 2 : 1}
          columnWrapperStyle={isTV ? {gap: 14} : undefined}
          showsVerticalScrollIndicator={false}
          onScrollToIndexFailed={() => {}}
          contentContainerStyle={[
            styles.listContent,
            {paddingBottom: Math.max(insets.bottom + 24, 32)},
            isTV && {maxWidth: 1240, width: '100%', alignSelf: 'center', paddingHorizontal: 28},
          ]}
          ListFooterComponent={renderDiagnosticsFooter}
          ListEmptyComponent={
            <View style={styles.emptyStateBox}>
              {isSearching ? (
                <>
                  <LiquidRingSpinner
                    size={46}
                    accessibilityLabel="Searching providers"
                  />
                  <Text style={styles.emptyTitle}>Finding Streams</Text>
                  <Text style={styles.emptySubtitle}>
                    Matching "{activeQuery}" across {totalCount} providers...
                  </Text>
                </>
              ) : totalCount === 0 ? (
                <View style={styles.zeroProviderCard}>
                  <View style={styles.zeroProviderIconBadge}>
                    <MaterialCommunityIcons
                      name="puzzle-outline"
                      size={30}
                      color={ALTSTREAM_COLORS.accents.skyDeep}
                    />
                  </View>
                  <Text style={styles.emptyTitle}>
                    Ready to Stream in Seconds
                  </Text>
                  <Text style={styles.emptySubtitle}>
                    vega-org repo is ready — install your favorite providers to
                    start streaming
                  </Text>
                  <BouncyPressable
                    onPress={handlePickProviders}
                    pressScale={0.94}
                    hapticPreset="lightTap"
                    accessibilityRole="button"
                    accessibilityLabel="Pick Providers">
                    <LinearGradient
                      colors={[...SKY_EMERALD_GRADIENT]}
                      start={{x: 0, y: 0}}
                      end={{x: 1, y: 0}}
                      style={styles.pickProvidersBtn}>
                      <MaterialCommunityIcons
                        name="plus-circle-outline"
                        size={19}
                        color="#FFFFFF"
                      />
                      <Text style={styles.pickProvidersText}>
                        + Pick Providers
                      </Text>
                    </LinearGradient>
                  </BouncyPressable>
                </View>
              ) : weakMatches.length > 0 && !showOtherMatches ? (
                <>
                  <MaterialCommunityIcons
                    name="filter-variant"
                    size={36}
                    color={ALTSTREAM_COLORS.accents.amber}
                  />
                  <Text style={styles.emptyTitle}>Only Partial Matches</Text>
                  <Text style={styles.emptySubtitle}>
                    Tap "Show other matches ({weakMatches.length})" below or
                    use Refine above to adjust the query.
                  </Text>
                </>
              ) : (
                <>
                  <MaterialCommunityIcons
                    name="movie-search-outline"
                    size={36}
                    color={ALTSTREAM_COLORS.accents.sky}
                  />
                  <Text style={styles.emptyTitle}>No Matching Sources</Text>
                  <Text style={styles.emptySubtitle}>
                    Tap Refine above to search a shorter or alternate title.
                  </Text>
                </>
              )}
            </View>
          }
          renderItem={({item: match, index}) => {
            const rowKey = `${match.providerKey}:${match.post.link}`;
            return (
              <View style={isTV ? {flex: 1, maxWidth: '50%'} : undefined}><SourceResultCard
                match={match}
                index={index}
                compact={isCompactDensity}
                autoExpandTags={prefs.cardDensity === 'auto-expand'}
                hasExactMatch={hasExactMatch}
                preferredAudio={prefs.preferredAudio}
                isPinned={priorityKeySet.has(match.providerKey)}
                health={healthByProviderKey.get(match.providerKey)}
                isResolving={resolvingMatchKey === rowKey}
                actionLoadingKey={actionLoadingKey}
                dubBuckets={expandedDubsByKey[rowKey]}
                actionsOpen={expandedActionsKey === rowKey}
                focusBorderColor={focusBorderColor}
                onToggleActions={() =>
                  setExpandedActionsKey(prev =>
                    prev === rowKey ? null : rowKey,
                  )
                }
                onPlay={dub => void handleResolveMatch(match, dub)}
                onExternalPlayer={() =>
                  void handleSourceHandoff(match, 'external')
                }
                onCopyLink={() => void handleSourceHandoff(match, 'copy')}
                onTogglePin={() => {
                  const nextPinned = !priorityKeySet.has(match.providerKey);
                  togglePriorityProvider(match.providerKey);
                  setExpandedActionsKey(null);
                  showHubToast(
                    nextPinned
                      ? `Pinned ${match.providerName} to top`
                      : `Unpinned ${match.providerName}`,
                    'emerald',
                  );
                }}
                onOpenRawPage={() => {
                  setExpandedActionsKey(null);
                  onOpenProviderInfo(match);
                }}
                onFocusCard={() => {
                  try {
                    resultsListRef.current?.scrollToIndex({
                      index,
                      viewPosition: 0.35,
                      animated: true,
                    });
                  } catch {}
                }}
              /></View>
            );
          }}
        />

        {/* Subtle Dismissible In-Modal Toast */}
        {inlineToast && inlineToast.message.trim().length > 0 ? (
          <Animated.View
            entering={FadeInDown.duration(160)}
            exiting={FadeOut.duration(140)}
            pointerEvents="box-none"
            style={[
              styles.inlineToastWrap,
              {bottom: Math.max(insets.bottom + 16, 24)},
            ]}>
            <BouncyPressable
              onPress={() => setInlineToast(null)}
              pressScale={0.96}
              accessibilityRole="button"
              accessibilityLabel="Dismiss notification">
              <View
                style={[
                  styles.inlineToastPill,
                  inlineToast.tone === 'emerald'
                    ? styles.inlineToastEmerald
                    : inlineToast.tone === 'sky'
                      ? styles.inlineToastSky
                      : styles.inlineToastAmber,
                ]}>
                <MaterialCommunityIcons
                  name={
                    inlineToast.tone === 'emerald'
                      ? 'check-circle'
                      : inlineToast.tone === 'sky'
                        ? 'information'
                        : 'alert-circle'
                  }
                  size={18}
                  color={
                    inlineToast.tone === 'emerald'
                      ? '#047857'
                      : inlineToast.tone === 'sky'
                        ? '#0369A1'
                        : '#B45309'
                  }
                />
                <Text numberOfLines={2} style={styles.inlineToastText}>
                  {inlineToast.message}
                </Text>
                <MaterialCommunityIcons
                  name="close"
                  size={16}
                  color={ALTSTREAM_COLORS.text.secondary}
                />
              </View>
            </BouncyPressable>
          </Animated.View>
        ) : null}
      </TVFocusGuide>
    </Modal>
  );
};

const styles = StyleSheet.create({
  fullScreenRoot: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  ambientOrbSky: {
    position: 'absolute',
    top: -80,
    left: -60,
    width: 280,
    height: 280,
    borderRadius: 140,
    backgroundColor: 'rgba(14, 165, 233, 0.14)',
  },
  ambientOrbEmerald: {
    position: 'absolute',
    top: 40,
    right: -80,
    width: 260,
    height: 260,
    borderRadius: 130,
    backgroundColor: 'rgba(16, 185, 129, 0.12)',
  },
  headerContainer: {
    paddingHorizontal: 16,
    paddingBottom: 10,
    gap: 10,
  },
  topBarRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  backBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: 'rgba(255, 255, 255, 0.94)',
    borderWidth: 1.5,
    borderColor: 'rgba(14, 165, 233, 0.28)',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#0F172A',
    shadowOffset: {width: 0, height: 3},
    shadowOpacity: 0.08,
    shadowRadius: 8,
    elevation: 3,
  },
  headerTitleCol: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  headerShowTitle: {
    fontSize: 20,
    lineHeight: 24,
    fontWeight: '800',
    color: ALTSTREAM_COLORS.text.primary,
  },
  headerEpisodeSub: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0369A1',
  },
  headerControlsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  headerPillBtn: {
    height: 38,
    borderRadius: 19,
    paddingHorizontal: 12,
    overflow: 'hidden',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderWidth: 1.5,
    shadowColor: '#0F172A',
    shadowOffset: {width: 0, height: 3},
    shadowOpacity: 0.07,
    shadowRadius: 6,
    elevation: 2,
  },
  headerPillBtnDefault: {
    backgroundColor: 'rgba(255, 255, 255, 0.92)',
    borderColor: 'rgba(14, 165, 233, 0.28)',
  },
  headerPillBtnActive: {
    backgroundColor: '#0EA5E9',
    borderColor: 'rgba(255, 255, 255, 0.55)',
  },
  headerPillText: {
    fontSize: 13,
    fontWeight: '800',
  },
  headerPillTextDefault: {
    color: ALTSTREAM_COLORS.text.primary,
  },
  headerPillTextActive: {
    color: '#FFFFFF',
  },
  progressSection: {
    backgroundColor: 'rgba(255, 255, 255, 0.86)',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(14, 165, 233, 0.24)',
    paddingHorizontal: 12,
    paddingVertical: 9,
    gap: 7,
  },
  progressLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  progressLabelLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    flex: 1,
  },
  progressStatusText: {
    fontSize: 13,
    fontWeight: '700',
    color: ALTSTREAM_COLORS.text.primary,
  },
  progressFoundCount: {
    fontSize: 12,
    fontWeight: '800',
    color: '#0369A1',
  },
  progressTrack: {
    height: 6,
    width: '100%',
    borderRadius: 999,
    backgroundColor: 'rgba(15, 23, 42, 0.08)',
    overflow: 'hidden',
  },
  progressFillWrap: {
    height: '100%',
    borderRadius: 999,
    overflow: 'hidden',
  },
  readySummaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  readyBadgePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: 'rgba(16, 185, 129, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(16, 185, 129, 0.36)',
  },
  readyBadgeText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#047857',
  },
  readyMetaText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '600',
    color: ALTSTREAM_COLORS.text.secondary,
  },
  statusNoticeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 14,
    backgroundColor: 'rgba(254, 243, 199, 0.88)',
    borderWidth: 1,
    borderColor: 'rgba(245, 158, 11, 0.36)',
  },
  statusNoticeText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '700',
    color: '#B45309',
  },
  filterScrollContent: {
    paddingVertical: 4,
    paddingRight: 16,
  },
  filterPill: {
    height: 36,
    paddingHorizontal: 14,
    marginRight: 8,
    borderRadius: 18,
    overflow: 'hidden',
    borderWidth: 1.5,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    shadowColor: '#0F172A',
    shadowOffset: {width: 0, height: 3},
    shadowOpacity: 0.06,
    shadowRadius: 6,
    elevation: 2,
  },
  filterPillActive: {
    backgroundColor: '#0EA5E9',
    borderColor: 'rgba(255, 255, 255, 0.65)',
    shadowColor: '#0EA5E9',
    shadowOpacity: 0.24,
  },
  filterPillInactive: {
    backgroundColor: 'rgba(255, 255, 255, 0.88)',
    borderColor: 'rgba(14, 165, 233, 0.28)',
  },
  filterPillText: {
    fontSize: 13.5,
    fontWeight: '800',
  },
  filterPillTextActive: {
    color: '#FFFFFF',
  },
  filterPillTextInactive: {
    color: ALTSTREAM_COLORS.text.primary,
  },
  listContent: {
    paddingHorizontal: 16,
    paddingTop: 6,
  },
  emptyStateBox: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 48,
    paddingHorizontal: 24,
    marginTop: 12,
    borderRadius: 24,
    backgroundColor: 'rgba(255, 255, 255, 0.82)',
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.98)',
    gap: 10,
  },
  emptyTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: ALTSTREAM_COLORS.text.primary,
    textAlign: 'center',
  },
  emptySubtitle: {
    fontSize: 13,
    lineHeight: 19,
    fontWeight: '600',
    color: ALTSTREAM_COLORS.text.secondary,
    textAlign: 'center',
  },
  footerContainer: {
    gap: 10,
    paddingTop: 4,
    paddingBottom: 12,
  },
  partialTogglePill: {
    alignSelf: 'center',
    minHeight: 40,
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 999,
    backgroundColor: 'rgba(254, 243, 199, 0.9)',
    borderWidth: 1.5,
    borderColor: 'rgba(245, 158, 11, 0.42)',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  partialToggleText: {
    fontSize: 13,
    fontWeight: '800',
    color: '#B45309',
  },
  diagnosticsBox: {
    alignItems: 'center',
    gap: 8,
  },
  diagnosticsSummaryPill: {
    minHeight: 36,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    overflow: 'hidden',
    backgroundColor: 'rgba(255, 255, 255, 0.9)',
    borderWidth: 1.5,
    borderColor: 'rgba(15, 23, 42, 0.12)',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  diagnosticsSummaryText: {
    fontSize: 13,
    fontWeight: '700',
    color: ALTSTREAM_COLORS.text.secondary,
  },
  diagnosticsBody: {
    width: '100%',
    backgroundColor: 'rgba(255, 255, 255, 0.9)',
    borderRadius: 18,
    borderWidth: 1.5,
    borderColor: 'rgba(15, 23, 42, 0.1)',
    padding: 13,
    gap: 10,
  },
  verifyRowWrap: {
    gap: 8,
  },
  diagnosticsGroupTitle: {
    fontSize: 12,
    fontWeight: '800',
    color: ALTSTREAM_COLORS.text.secondary,
  },
  verifyPillsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  verifyActionPill: {
    height: 38,
    paddingHorizontal: 14,
    borderRadius: 999,
    backgroundColor: 'rgba(254, 243, 199, 0.94)',
    borderWidth: 1.5,
    borderColor: 'rgba(245, 158, 11, 0.45)',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  verifyActionText: {
    fontSize: 13,
    fontWeight: '800',
    color: '#B45309',
  },
  failedProvidersWrap: {
    gap: 4,
  },
  failedProvidersList: {
    fontSize: 12,
    lineHeight: 17,
    fontWeight: '600',
    color: ALTSTREAM_COLORS.text.secondary,
  },
  zeroProviderCard: {
    width: '100%',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 8,
    paddingHorizontal: 8,
  },
  zeroProviderIconBadge: {
    width: 60,
    height: 60,
    borderRadius: 20,
    backgroundColor: 'rgba(224, 242, 254, 0.9)',
    borderWidth: 1.5,
    borderColor: 'rgba(14, 165, 233, 0.34)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pickProvidersBtn: {
    minHeight: 48,
    paddingHorizontal: 22,
    borderRadius: 999,
    overflow: 'hidden',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 4,
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.6)',
    shadowColor: '#0EA5E9',
    shadowOffset: {width: 0, height: 5},
    shadowOpacity: 0.25,
    shadowRadius: 10,
    elevation: 4,
  },
  pickProvidersText: {
    fontSize: 15,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  karanFooterPill: {
    alignSelf: 'center',
    marginTop: 6,
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: 'rgba(255, 255, 255, 0.84)',
    borderWidth: 1,
    borderColor: 'rgba(14, 165, 233, 0.22)',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  karanFooterText: {
    fontSize: 11.5,
    fontWeight: '800',
    color: ALTSTREAM_COLORS.text.secondary,
  },
  inlineToastWrap: {
    position: 'absolute',
    left: 16,
    right: 16,
    alignItems: 'center',
    zIndex: 50,
  },
  inlineToastPill: {
    maxWidth: '100%',
    minHeight: 44,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 999,
    borderWidth: 1.5,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    shadowColor: '#0F172A',
    shadowOffset: {width: 0, height: 6},
    shadowOpacity: 0.14,
    shadowRadius: 14,
    elevation: 6,
  },
  inlineToastAmber: {
    backgroundColor: 'rgba(255, 251, 235, 0.98)',
    borderColor: 'rgba(245, 158, 11, 0.45)',
  },
  inlineToastSky: {
    backgroundColor: 'rgba(240, 249, 255, 0.98)',
    borderColor: 'rgba(14, 165, 233, 0.45)',
  },
  inlineToastEmerald: {
    backgroundColor: 'rgba(236, 253, 245, 0.98)',
    borderColor: 'rgba(16, 185, 129, 0.45)',
  },
  inlineToastText: {
    flexShrink: 1,
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '600',
    color: '#0F172A',
  },
});

export default AvailableSourcesSheet;
