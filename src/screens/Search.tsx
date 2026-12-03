import {
  View,
  FlatList,
  ScrollView,
  Keyboard,
  useWindowDimensions,
  ActivityIndicator,
} from 'react-native';
import {StatusBar} from 'expo-status-bar';
import {LiquidRingSpinner} from '../components/player/LiquidRingSpinner';
import {
  ALTSTREAM_BORDERS,
  ALTSTREAM_COLORS,
  ALTSTREAM_GLASS,
  AmbientMeshBackground,
  FluidPressable,
  PrismGlassCard,
  PrismPill,
  PrismPosterGridSkeleton,
} from '../components/ui';
import MediaPosterCard, {
  formatDiscoveryCornerTag,
} from '../components/MediaPosterCard';
import {
  getDiscoveryQuickCategory,
  resolveEffectiveTmdbKey,
  SEARCH_QUICK_GENRES,
  searchDiscoveryCatalog,
  type DiscoveryItem,
} from '../lib/discovery';
import type {DiscoveryMode} from '../lib/storage';
import useDiscoveryStore from '../lib/zustand/discoveryStore';
import React, {useState, useEffect, useCallback, memo, useRef} from 'react';
import {useNavigation} from '@react-navigation/native';
import type {BottomTabNavigationProp} from '@react-navigation/bottom-tabs';
import {NativeStackNavigationProp} from '@react-navigation/native-stack';
import {SearchStackParamList, TabStackParamList} from '../App';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import {MMKV} from '../lib/Mmkv';
import ScreenSafeArea from '../components/ui/ScreenSafeArea';
import Animated, {FadeInDown} from 'react-native-reanimated';
import {searchOMDB} from '../lib/services/omdb';
import {OMDBResult} from '../types/omdb';
import {fetchIMDbSuggestions, type IMDbSuggestion} from '../lib/services/imdbSuggestions';
import {sanitizeSearchQuery} from '../lib/utils/helpers';
import SearchSuggestions from '../components/search/SearchSuggestions';
import {AiringScheduleView} from '../components/schedule/AiringScheduleView';
import SearchHistory from '../components/search/SearchHistory';
import IconButton from '../components/ui/IconButton';
import AppText from '../components/ui/Text';
import SearchField, {type SearchFieldRef} from '../components/ui/SearchField';
import {TVFocusable, TVFocusGuide} from '../components/tv';
import {isTV} from '../lib/tv';
import {useFloatingTabBarInset} from '../components/navigation/FloatingTabBarInsetContext';


const MAX_VISIBLE_RESULTS = 15; // Limit number of animated items to prevent excessive callbacks
const MAX_HISTORY_ITEMS = 30; // Maximum number of history items to store

// Memoized search result item to prevent unnecessary re-renders
const SearchResultItem = memo(
  ({
    item,
    onPress,
    onFocus,
    gridCardWidth,
  }: {
    item: OMDBResult;
    onPress: (title: string) => void;
    onFocus?: () => void;
    gridCardWidth: number;
  }) => {
    const isSeries = item.Type === 'series';
    const handlePress = useCallback(() => {
      onPress(item.Title);
    }, [item.Title, onPress]);
    const posterUri =
      item.Poster && item.Poster !== 'N/A' ? item.Poster : undefined;

    return (
      <MediaPosterCard
        title={item.Title}
        subtitle={item.Year}
        poster={posterUri}
        cornerTag={isSeries ? 'TV' : 'FILM'}
        width={gridCardWidth}
        borderRadius={18}
        onPress={handlePress}
        onFocus={onFocus}
        peekPayload={{
          title: item.Title,
          poster: posterUri,
          year: item.Year,
          mediaType: item.Type,
          link: item.imdbID || item.Title,
        }}
      />
    );
  },
);



const HeaderContainer = isTV ? View : Animated.View;
const AnimatedContainer = Animated.View;

const Search = () => {
  const {width: windowWidth} = useWindowDimensions();
  const numColumns = isTV ? (windowWidth >= 1120 ? 5 : 4) : 3;
  const gridCardWidth = isTV
    ? Math.max(
        130,
        Math.floor((windowWidth - 108 - 36 - 14 * (numColumns - 1)) / numColumns),
      )
    : Math.max(88, Math.floor((windowWidth - 32 - 22) / 3));
  const floatingTabBarInset = useFloatingTabBarInset();
  const navigation =
    useNavigation<NativeStackNavigationProp<SearchStackParamList>>();
  const [searchText, setSearchText] = useState('');
  const [searchFieldNode, setSearchFieldNode] = useState<number | null>(null);
  const [clearBtnNode, setClearBtnNode] = useState<number | null>(null);
  const [firstItemNode, setFirstItemNode] = useState<number | null>(null);
  const [suggestions, setSuggestions] = useState<IMDbSuggestion[]>([]);
  const [searchHistory, setSearchHistory] = useState<string[]>(
    MMKV.getArray<string>('searchHistory') || [],
  );
  const [searchResults, setSearchResults] = useState<OMDBResult[]>([]);
  const [discoveryResults, setDiscoveryResults] = useState<DiscoveryItem[]>([]);
  const [discoverySearching, setDiscoverySearching] = useState(false);
  const [discoveryError, setDiscoveryError] = useState<string | null>(null);
  const [activeQuickGenre, setActiveQuickGenre] = useState<string>('Trending');
  const [hubItems, setHubItems] = useState<DiscoveryItem[]>([]);
  const [hubLoading, setHubLoading] = useState(false);
  const [hubError, setHubError] = useState<string | null>(null);
  const discoveryMode = useDiscoveryStore(state => state.mode);
  const tmdbApiKey = useDiscoveryStore(state => state.tmdbApiKey);
  const aioManifestUrl = useDiscoveryStore(state => state.aioManifestUrl);
  const homeSourceMode = useDiscoveryStore(state => state.homeSourceMode);
  const setHomeSourceMode = useDiscoveryStore(state => state.setHomeSourceMode);
  const discoveryAvailable = discoveryMode !== 'off';
  const isDiscoverySearch = discoveryAvailable && homeSourceMode === 'discovery';
  const searchFieldRef = useRef<SearchFieldRef>(null);
  const focusAfterTabResetRef = useRef(false);
  const focusAfterHistoryDeleteRef = useRef(false);
  const suppressSuggestionsRef = useRef(false);
  const discoveryGridRef = useRef<FlatList<DiscoveryItem>>(null);
  const searchGridRef = useRef<FlatList<OMDBResult>>(null);
  const hubGridRef = useRef<FlatList<DiscoveryItem>>(null);
  const genreScrollRef = useRef<ScrollView>(null);
  const historyScrollRef = useRef<ScrollView>(null);

  useEffect(() => {
    const tabNavigation =
      navigation.getParent<BottomTabNavigationProp<TabStackParamList>>();
    if (!tabNavigation) {
      return;
    }

    const unsubscribeTabPress = tabNavigation.addListener('tabPress', event => {
      const state = tabNavigation.getState();
      if (state.routes[state.index]?.name !== 'SearchStack') {
        return;
      }

      if (!navigation.isFocused()) {
        event.preventDefault();
        focusAfterTabResetRef.current = true;
        navigation.popToTop();
        return;
      }

      if (!isTV) {
        searchFieldRef.current?.focus();
      }
    });
    const unsubscribeFocus = navigation.addListener('focus', () => {
      if (!focusAfterTabResetRef.current) {
        return;
      }
      focusAfterTabResetRef.current = false;
      if (!isTV) {
        searchFieldRef.current?.focus();
      }
    });

    return () => {
      unsubscribeTabPress();
      unsubscribeFocus();
    };
  }, [navigation]);

  // History deletion unmounts the focused control. Restore focus only after
  // that native update, using the live field handle rather than a cached tag.
  useEffect(() => {
    if (!isTV || !focusAfterHistoryDeleteRef.current || searchHistory.length > 0) return;
    const frame = requestAnimationFrame(() => {
      searchFieldRef.current?.focus();
      focusAfterHistoryDeleteRef.current = false;
    });
    return () => cancelAnimationFrame(frame);
  }, [searchHistory]);

  // Debounced IMDb search suggestions (spelling completer). The timers live
  // in effects so the screen stays compatible with React Compiler.
  useEffect(() => {
    if (isDiscoverySearch) {
      setSuggestions([]);
      return;
    }
    let cancelled = false;
    const timer = setTimeout(async () => {
      const clean = searchText.trim();
      if (clean.length >= 2 && !suppressSuggestionsRef.current) {
        const results = await fetchIMDbSuggestions(clean);
        if (!cancelled) {
          setSuggestions(results);
        }
      } else {
        setSuggestions([]);
      }
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [isDiscoverySearch, searchText]);

  // Debounced Unified Discovery Search (TMDB / AIOMetadata)
  useEffect(() => {
    if (!isDiscoverySearch) {
      setDiscoveryResults([]);
      setDiscoverySearching(false);
      setDiscoveryError(null);
      return;
    }
    const clean = searchText.trim();
    if (clean.length < 2) {
      setDiscoveryResults([]);
      setDiscoverySearching(false);
      setDiscoveryError(null);
      return;
    }
    let cancelled = false;
    const controller = new AbortController();
    setDiscoverySearching(true);
    setDiscoveryError(null);
    const timer = setTimeout(() => {
      searchDiscoveryCatalog(
        discoveryMode as Exclude<DiscoveryMode, 'off'>,
        clean,
        controller.signal,
      )
        .then(items => {
          if (!cancelled) {
            setDiscoveryResults(items.slice(0, 30));
          }
        })
        .catch((err: any) => {
          if (!cancelled && !controller.signal.aborted) {
            setDiscoveryResults([]);
            setDiscoveryError(
              err?.message || 'Discovery search failed. Check settings.',
            );
          }
        })
        .then(() => {
          if (!cancelled) {
            setDiscoverySearching(false);
          }
        });
    }, 300);
    return () => {
      cancelled = true;
      controller.abort();
      clearTimeout(timer);
    };
  }, [discoveryMode, isDiscoverySearch, searchText, tmdbApiKey, aioManifestUrl]);

  // Smart Search Hub loader (Trending / Genre quick-filters when query is empty)
  const hasHubBackend =
    discoveryMode === 'auto' ||
    discoveryMode === 'aiometadata' ||
    discoveryMode === 'tmdb' ||
    Boolean(resolveEffectiveTmdbKey(tmdbApiKey));

  useEffect(() => {
    if (
      activeQuickGenre === 'Airing' ||
      searchText.trim().length >= 2 ||
      !hasHubBackend
    ) {
      setHubLoading(false);
      return;
    }
    const modeToUse: Exclude<DiscoveryMode, 'off'> =
      discoveryMode === 'auto'
        ? 'auto'
        : discoveryMode === 'aiometadata'
          ? 'aiometadata'
          : discoveryMode === 'tmdb' || Boolean(resolveEffectiveTmdbKey(tmdbApiKey))
            ? 'tmdb'
            : 'auto';

    let cancelled = false;
    const controller = new AbortController();
    setHubLoading(true);
    setHubError(null);

    getDiscoveryQuickCategory(modeToUse, activeQuickGenre, controller.signal)
      .then(items => {
        if (!cancelled) {
          setHubItems(items.slice(0, 24));
        }
      })
      .catch((err: any) => {
        if (!cancelled && !controller.signal.aborted) {
          setHubItems([]);
          setHubError(err?.message || 'Unable to load discovery hub');
        }
      })
      .then(() => {
        if (!cancelled) {
          setHubLoading(false);
        }
      });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [activeQuickGenre, aioManifestUrl, discoveryMode, hasHubBackend, searchText, tmdbApiKey]);

  // Debounced OMDB search
  useEffect(() => {
    if (isDiscoverySearch) {
      setSearchResults([]);
      return;
    }
    let cancelled = false;
    const timer = setTimeout(async () => {
      if (searchText.length >= 2) {
        setSearchResults([]); // Clear previous results
        const results = await searchOMDB(searchText);
        if (cancelled) {
          return;
        }
        if (results.length > 0) {
          // Remove duplicates based on imdbID
          const uniqueResults = results.reduce((acc, current) => {
            const x = acc.find(
              (item: OMDBResult) => item.imdbID === current.imdbID,
            );
            if (!x) {
              return acc.concat([current]);
            } else {
              return acc;
            }
          }, [] as OMDBResult[]);

          // Limit the number of results to prevent excessive animations
          setSearchResults(uniqueResults.slice(0, MAX_VISIBLE_RESULTS));
        }
      } else {
        setSearchResults([]);
      }
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [isDiscoverySearch, searchText]);

  const handleTextChange = useCallback((text: string) => {
    suppressSuggestionsRef.current = false;
    setSearchText(text);
  }, []);

  const handleClear = useCallback(() => {
    suppressSuggestionsRef.current = false;
    setSearchText('');
    setSuggestions([]);
  }, []);

  const handleSearch = useCallback(
    (text: string) => {
      Keyboard.dismiss();
      suppressSuggestionsRef.current = true;
      setSuggestions([]);
      const trimmed = text.trim();
      if (trimmed) {
        // Save to search history
        const prevSearches = MMKV.getArray<string>('searchHistory') || [];
        if (!prevSearches.includes(trimmed)) {
          const newSearches = [trimmed, ...prevSearches].slice(
            0,
            MAX_HISTORY_ITEMS,
          );
          MMKV.setArray('searchHistory', newSearches);
          setSearchHistory(newSearches);
        }

        navigation.navigate('SearchResults', {
          filter: trimmed,
        });
      }
    },
    [navigation],
  );

  const handleSelectSuggestion = useCallback(
    (title: string) => {
      const cleanTitle = sanitizeSearchQuery(title);
      Keyboard.dismiss();
      suppressSuggestionsRef.current = true;
      setSuggestions([]);
      setSearchText(cleanTitle);
      handleSearch(cleanTitle);
    },
    [handleSearch],
  );

  // Fill the field for editing; suggestions refresh for the new text.
  const handleFillSuggestion = useCallback((title: string) => {
    setSearchText(sanitizeSearchQuery(title));
  }, []);

  const removeHistoryItem = useCallback(
    (search: string) => {
      const newSearches = searchHistory.filter(item => item !== search);
      if (isTV && newSearches.length === 0) {
        focusAfterHistoryDeleteRef.current = true;
        setFirstItemNode(null);
      }
      MMKV.setArray('searchHistory', newSearches);
      setSearchHistory(newSearches);
    },
    [searchHistory],
  );

  const clearHistory = useCallback(() => {
    if (isTV) {
      focusAfterHistoryDeleteRef.current = true;
      setFirstItemNode(null);
    }
    MMKV.setArray('searchHistory', []);
    setSearchHistory([]);
  }, []);

  const handleResultPress = useCallback(
    (title: string) => {
      // Save to search history
      const prevSearches = MMKV.getArray<string>('searchHistory') || [];
      if (!prevSearches.includes(title)) {
        const newSearches = [title, ...prevSearches].slice(
          0,
          MAX_HISTORY_ITEMS,
        );
        MMKV.setArray('searchHistory', newSearches);
        setSearchHistory(newSearches);
      }
      navigation.navigate('SearchResults', {
        filter: title,
      });
    },
    [navigation],
  );

  const scrollGridToItemIndex = useCallback(
    (listRef: React.RefObject<FlatList<any> | null>, index: number) => {
      if (!isTV || !listRef.current || index < 0) return;
      const rowIndex = Math.floor(index / Math.max(1, numColumns));
      try {
        listRef.current.scrollToIndex({
          index: rowIndex,
          viewPosition: 0.35,
          animated: true,
        });
      } catch {
        // Ignore out-of-range measurements before layout completes
      }
    },
    [numColumns],
  );

  // Memoized render function for search results
  const renderSearchResult = useCallback(
    ({item, index}: {item: OMDBResult; index: number}) => (
      <SearchResultItem
        item={item}
        onPress={handleResultPress}
        onFocus={() => scrollGridToItemIndex(searchGridRef, index)}
        gridCardWidth={gridCardWidth}
      />
    ),
    [gridCardWidth, handleResultPress, scrollGridToItemIndex],
  );

  const searchResultKeyExtractor = useCallback(
    (item: OMDBResult) => item.imdbID.toString(),
    [],
  );

  const renderDiscoveryResult = useCallback(
    (
      listRef: React.RefObject<FlatList<DiscoveryItem> | null>,
    ) =>
      ({item, index}: {item: DiscoveryItem; index: number}) => (
        <MediaPosterCard
          title={item.title}
          subtitle={item.year}
          poster={item.poster}
          cornerTag={formatDiscoveryCornerTag(item)}
          width={gridCardWidth}
          borderRadius={18}
          onPress={() => navigation.navigate('DiscoveryDetails', {item})}
          onFocus={() => scrollGridToItemIndex(listRef, index)}
          peekPayload={{
            title: item.title,
            poster: item.poster,
            backdrop: item.backdrop || item.poster,
            year: item.year,
            rating: item.rating,
            mediaType: item.mediaType,
            overview: item.overview,
            link: item.id,
            provider: item.source,
            discoveryItem: item,
          }}
        />
      ),
    [gridCardWidth, navigation, scrollGridToItemIndex],
  );

  const renderDiscoverySearchCard = useCallback(
    (params: {item: DiscoveryItem; index: number}) =>
      renderDiscoveryResult(discoveryGridRef)(params),
    [renderDiscoveryResult],
  );

  const renderDiscoveryHubCard = useCallback(
    (params: {item: DiscoveryItem; index: number}) =>
      renderDiscoveryResult(hubGridRef)(params),
    [renderDiscoveryResult],
  );

  const showSuggestions =
    !isDiscoverySearch && searchText.trim().length >= 2 && suggestions.length > 0;

  return (
    <ScreenSafeArea style={{flex: 1, backgroundColor: ALTSTREAM_COLORS.canvas.alabaster}}>
      <StatusBar style="dark" />
      <AmbientMeshBackground variant="coral" />
      {/* Title Section */}
      <HeaderContainer
        {...(!isTV ? {entering: FadeInDown.duration(300)} : {})}
        className="px-4 pt-5">
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginBottom: 14,
          }}>
          <View style={{flexDirection: 'row', alignItems: 'center', gap: 9}}>
            <View
              style={{
                width: 5,
                height: 20,
                borderRadius: 3,
                backgroundColor: ALTSTREAM_COLORS.accents.coral,
              }}
            />
            <AppText
              role="titleLargeEmphasized"
              style={{color: ALTSTREAM_COLORS.text.primary, fontWeight: '800'}}>
              Search
            </AppText>
          </View>
          {discoveryAvailable &&
            (isTV ? (
              <TVFocusable
                registerScreenFocus={false}
                onPress={() =>
                  setHomeSourceMode(isDiscoverySearch ? 'providers' : 'discovery')
                }
                borderRadius={999}
                accessibilityRole="button"
                accessibilityLabel="Toggle Discovery or Classic Search"
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 6,
                  paddingHorizontal: 12,
                  paddingVertical: 7,
                  borderRadius: 999,
                  backgroundColor: isDiscoverySearch
                    ? ALTSTREAM_COLORS.accents.emeraldSoft
                    : ALTSTREAM_COLORS.accents.skySoft,
                  borderWidth: 1,
                  borderColor: isDiscoverySearch
                    ? 'rgba(16, 185, 129, 0.35)'
                    : 'rgba(14, 165, 233, 0.35)',
                }}>
                <MaterialCommunityIcons
                  name={isDiscoverySearch ? 'compass' : 'television-classic'}
                  size={14}
                  color={
                    isDiscoverySearch
                      ? ALTSTREAM_COLORS.accents.emeraldDeep
                      : ALTSTREAM_COLORS.accents.skyDeep
                  }
                />
                <AppText
                  role="labelSmall"
                  style={{
                    color: isDiscoverySearch
                      ? ALTSTREAM_COLORS.accents.emeraldDeep
                      : ALTSTREAM_COLORS.accents.skyDeep,
                    fontWeight: '800',
                  }}>
                  {isDiscoverySearch
                    ? discoveryMode === 'auto'
                      ? 'Discovery · Auto'
                      : discoveryMode === 'tmdb'
                        ? 'Discovery · TMDB'
                        : 'Discovery · AIO'
                    : 'Classic Search'}
                </AppText>
              </TVFocusable>
            ) : (
              <FluidPressable
                onPress={() =>
                  setHomeSourceMode(isDiscoverySearch ? 'providers' : 'discovery')
                }
                hapticPreset="softSelect"
                sheenBorderRadius={999}
                accessibilityRole="button"
                accessibilityLabel="Toggle Discovery or Classic Search"
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 6,
                  paddingHorizontal: 11,
                  paddingVertical: 6,
                  borderRadius: 999,
                  backgroundColor: isDiscoverySearch
                    ? ALTSTREAM_COLORS.accents.emeraldSoft
                    : ALTSTREAM_COLORS.accents.skySoft,
                  borderWidth: 1,
                  borderColor: isDiscoverySearch
                    ? 'rgba(16, 185, 129, 0.35)'
                    : 'rgba(14, 165, 233, 0.35)',
                }}>
                <MaterialCommunityIcons
                  name={isDiscoverySearch ? 'compass' : 'television-classic'}
                  size={14}
                  color={
                    isDiscoverySearch
                      ? ALTSTREAM_COLORS.accents.emeraldDeep
                      : ALTSTREAM_COLORS.accents.skyDeep
                  }
                />
                <AppText
                  role="labelSmall"
                  style={{
                    color: isDiscoverySearch
                      ? ALTSTREAM_COLORS.accents.emeraldDeep
                      : ALTSTREAM_COLORS.accents.skyDeep,
                    fontWeight: '800',
                  }}>
                  {isDiscoverySearch
                    ? discoveryMode === 'auto'
                      ? 'Discovery · Auto'
                      : discoveryMode === 'tmdb'
                        ? 'Discovery · TMDB'
                        : 'Discovery · AIO'
                    : 'Classic Search'}
                </AppText>
              </FluidPressable>
            ))}
        </View>
        {isTV ? (
          <View className="flex-row items-center space-x-3 mb-3">
            <View className="flex-1">
              <SearchField
                ref={searchFieldRef}
                value={searchText}
                onChangeText={handleTextChange}
                onSubmit={handleSearch}
                onClear={handleClear}
                placeholder="Search anime, movies & shows..."
                nextFocusDown={firstItemNode}
                nextFocusRight={isTV && searchText.length > 0 ? clearBtnNode : undefined}
                onNodeHandle={setSearchFieldNode}
              />
            </View>
            {searchText.length > 0 && (
              <IconButton
                icon="close"
                label="Clear search"
                onPress={handleClear}
                size={18}
                nextFocusLeft={searchFieldNode}
                nextFocusDown={firstItemNode}
                onNodeHandle={setClearBtnNode}
              />
            )}
          </View>
        ) : (
          <PrismGlassCard
            accent="coral"
            radius={22}
            elevation="soft"
            style={{marginBottom: 12}}>
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                paddingHorizontal: 8,
                paddingVertical: 4,
                gap: 6,
              }}>
              <View style={{flex: 1}}>
                <SearchField
                  ref={searchFieldRef}
                  value={searchText}
                  onChangeText={handleTextChange}
                  onSubmit={handleSearch}
                  onClear={handleClear}
                  placeholder="Search movies, series & anime..."
                  nextFocusDown={firstItemNode}
                  onNodeHandle={setSearchFieldNode}
                />
              </View>
              {searchText.length > 0 && (
                <FluidPressable
                  onPress={handleClear}
                  hapticPreset="lightTap"
                  sheenBorderRadius={17}
                  accessibilityRole="button"
                  accessibilityLabel="Clear search"
                  style={{
                    width: 34,
                    height: 34,
                    borderRadius: 17,
                    backgroundColor: ALTSTREAM_COLORS.accents.coralSoft,
                    borderWidth: 1,
                    borderColor: 'rgba(244, 63, 94, 0.25)',
                    alignItems: 'center',
                    justifyContent: 'center',
                    marginRight: 4,
                  }}>
                  <MaterialCommunityIcons
                    name="close"
                    size={17}
                    color={ALTSTREAM_COLORS.accents.coralDeep}
                  />
                </FluidPressable>
              )}
            </View>
          </PrismGlassCard>
        )}

        {/* Quick Genre Filter Pills */}
        {searchText.trim().length < 2 && (
          <ScrollView
            ref={genreScrollRef}
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{gap: 8, paddingBottom: 10}}>
            {SEARCH_QUICK_GENRES.map((genre, idx) => {
              const selected = activeQuickGenre === genre;
              const palette =
                idx % 4 === 0
                  ? {accent: 'sky' as const, bg: ALTSTREAM_COLORS.accents.skySoft, border: ALTSTREAM_COLORS.accents.sky, text: ALTSTREAM_COLORS.accents.skyDeep}
                  : idx % 4 === 1
                    ? {accent: 'coral' as const, bg: ALTSTREAM_COLORS.accents.coralSoft, border: ALTSTREAM_COLORS.accents.coral, text: ALTSTREAM_COLORS.accents.coralDeep}
                    : idx % 4 === 2
                      ? {accent: 'emerald' as const, bg: ALTSTREAM_COLORS.accents.emeraldSoft, border: ALTSTREAM_COLORS.accents.emerald, text: ALTSTREAM_COLORS.accents.emeraldDeep}
                      : {accent: 'orange' as const, bg: ALTSTREAM_COLORS.accents.amberSoft, border: ALTSTREAM_COLORS.accents.amber, text: ALTSTREAM_COLORS.accents.amberDeep};

              const onGenrePress = () => {
                if (genre === 'Airing' || hasHubBackend) {
                  setActiveQuickGenre(genre);
                } else if (genre !== 'Trending') {
                  handleSearch(genre);
                }
              };

              if (isTV) {
                return (
                  <TVFocusable
                    key={genre}
                    registerScreenFocus={false}
                    onPress={onGenrePress}
                    onFocus={() => {
                      genreScrollRef.current?.scrollTo({
                        x: Math.max(0, idx * 96 - 120),
                        animated: true,
                      });
                    }}
                    borderRadius={999}
                    accessibilityRole="button"
                    accessibilityLabel={`Filter by ${genre}`}
                    style={{
                      paddingHorizontal: 14,
                      paddingVertical: 8,
                      borderRadius: 999,
                      backgroundColor: selected
                        ? palette.bg
                        : ALTSTREAM_GLASS.surfaceElevated,
                      borderWidth: 1,
                      borderColor: selected
                        ? palette.border
                        : ALTSTREAM_BORDERS.subtleSlate,
                    }}>
                    <AppText
                      role="labelMedium"
                      style={{
                        color: selected
                          ? palette.text
                          : ALTSTREAM_COLORS.text.secondary,
                        fontWeight: selected ? '800' : '600',
                      }}>
                      {genre}
                    </AppText>
                  </TVFocusable>
                );
              }

              return (
                <PrismPill
                  key={genre}
                  label={genre}
                  accent={palette.accent}
                  active={selected}
                  onPress={onGenrePress}
                />
              );
            })}
          </ScrollView>
        )}
      </HeaderContainer>

      {/* Search Content */}
      <View className="flex-1">
        <View className="flex-1">
          {isDiscoverySearch && searchText.trim().length >= 2 ? (
            discoverySearching && discoveryResults.length === 0 ? (
              isTV ? (
                <View className="flex-1 items-center justify-center">
                  <ActivityIndicator size="large" color={ALTSTREAM_COLORS.accents.sky} />
                </View>
              ) : (
                <PrismPosterGridSkeleton cardWidth={gridCardWidth} />
              )
            ) : discoveryResults.length > 0 ? (
              <TVFocusGuide trapFocusLeft={false} trapFocusRight={true} autoFocus={false} style={{flex: 1}}>
                <FlatList
                  ref={discoveryGridRef}
                  key={`discovery-grid-${numColumns}`}
                  data={discoveryResults}
                  numColumns={numColumns}
                  columnWrapperStyle={{
                    gap: isTV ? 14 : 11,
                    paddingHorizontal: 16,
                    marginBottom: 14,
                  }}
                  keyExtractor={item => item.id}
                  renderItem={renderDiscoverySearchCard}
                  onScrollToIndexFailed={() => {}}
                  contentContainerStyle={{paddingTop: 8, paddingBottom: 28 + floatingTabBarInset}}
                  showsVerticalScrollIndicator={false}
                  keyboardShouldPersistTaps="handled"
                />
              </TVFocusGuide>
            ) : discoveryError ? (
              <View className="flex-1 items-center justify-center px-8">
                <View
                  style={{
                    paddingHorizontal: 18,
                    paddingVertical: 14,
                    borderRadius: 20,
                    backgroundColor: ALTSTREAM_COLORS.accents.coralSoft,
                    borderWidth: 1,
                    borderColor: 'rgba(244, 63, 94, 0.35)',
                    alignItems: 'center',
                    gap: 8,
                  }}>
                  <MaterialCommunityIcons
                    name="alert-circle-outline"
                    size={24}
                    color={ALTSTREAM_COLORS.accents.coralDeep}
                  />
                  <AppText
                    role="bodyMedium"
                    style={{
                      color: ALTSTREAM_COLORS.accents.coralDeep,
                      fontWeight: '700',
                      textAlign: 'center',
                    }}>
                    {discoveryError}
                  </AppText>
                </View>
              </View>
            ) : (
              <View className="flex-1 items-center justify-center px-8">
                <AppText
                  role="bodyLarge"
                  style={{color: ALTSTREAM_COLORS.text.primary, textAlign: 'center'}}>
                  No discovery matches for "{searchText.trim()}"
                </AppText>
                <FluidPressable
                  onPress={() => handleSearch(searchText)}
                  hapticPreset="lightTap"
                  sheenBorderRadius={999}
                  style={{
                    marginTop: 14,
                    paddingHorizontal: 16,
                    paddingVertical: 10,
                    borderRadius: 999,
                    backgroundColor: ALTSTREAM_COLORS.accents.skySoft,
                    borderWidth: 1,
                    borderColor: 'rgba(14, 165, 233, 0.35)',
                  }}>
                  <AppText
                    role="labelLarge"
                    style={{color: ALTSTREAM_COLORS.accents.skyDeep, fontWeight: '700'}}>
                    Search installed providers directly
                  </AppText>
                </FluidPressable>
              </View>
            )
          ) : showSuggestions ? (
            <View style={{flex: 1}}>
              <SearchSuggestions
                suggestions={suggestions}
                onSelectSuggestion={handleSelectSuggestion}
                onFillSuggestion={handleFillSuggestion}
                searchFieldNodeHandle={searchFieldNode}
                onFirstItemNodeHandle={setFirstItemNode}
              />
            </View>
          ) : searchResults.length > 0 ? (
            <TVFocusGuide trapFocusLeft={false} trapFocusRight={true} autoFocus={false} style={{flex: 1}}>
              <FlatList
                ref={searchGridRef}
                key={`search-grid-${numColumns}`}
                data={searchResults}
                numColumns={numColumns}
                columnWrapperStyle={{
                  gap: isTV ? 14 : 11,
                  paddingHorizontal: 16,
                  marginBottom: 14,
                }}
                keyExtractor={searchResultKeyExtractor}
                renderItem={renderSearchResult}
                onScrollToIndexFailed={() => {}}
                contentContainerStyle={{paddingTop: 8, paddingBottom: 28 + floatingTabBarInset}}
                showsVerticalScrollIndicator={false}
                removeClippedSubviews={true}
                maxToRenderPerBatch={10}
                updateCellsBatchingPeriod={50}
                windowSize={10}
                initialNumToRender={10}
                keyboardShouldPersistTaps="handled"
              />
            </TVFocusGuide>
          ) : activeQuickGenre === 'Airing' ? (
            <AiringScheduleView
              onSelectEntry={(entry, opts) =>
                navigation.navigate('DiscoveryDetails', {
                  item: entry,
                  autoPlay: opts?.autoPlay,
                  targetEpisode: opts?.targetEpisode,
                })
              }
            />
          ) : (hasHubBackend || searchHistory.length > 0) ? (
            <FlatList
              ref={hubGridRef}
              key={`hub-${activeQuickGenre}-${numColumns}`}
              data={hubItems}
              numColumns={numColumns}
              columnWrapperStyle={{
                gap: isTV ? 14 : 11,
                paddingHorizontal: 16,
                marginBottom: 14,
              }}
              keyExtractor={item => item.id}
              renderItem={renderDiscoveryHubCard}
              onScrollToIndexFailed={() => {}}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={{
                paddingTop: 4,
                paddingBottom: 28 + floatingTabBarInset,
              }}
              ListHeaderComponent={
                <View style={{paddingHorizontal: 16, marginBottom: 12, gap: 12}}>
                  {searchHistory.length > 0 ? (
                    <View style={{gap: 8}}>
                      <View
                        style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                        }}>
                        <AppText
                          role="labelLarge"
                          style={{
                            color: ALTSTREAM_COLORS.text.secondary,
                            fontWeight: '700',
                          }}>
                          Recent Searches
                        </AppText>
                        {isTV ? (
                          <TVFocusable
                            registerScreenFocus={false}
                            onPress={clearHistory}
                            borderRadius={999}
                            accessibilityRole="button"
                            accessibilityLabel="Clear search history"
                            style={{paddingHorizontal: 8, paddingVertical: 4}}>
                            <AppText
                              role="labelSmall"
                              style={{
                                color: ALTSTREAM_COLORS.accents.coralDeep,
                                fontWeight: '700',
                              }}>
                              Clear
                            </AppText>
                          </TVFocusable>
                        ) : (
                          <FluidPressable onPress={clearHistory} hapticPreset="lightTap">
                            <AppText
                              role="labelSmall"
                              style={{
                                color: ALTSTREAM_COLORS.accents.coralDeep,
                                fontWeight: '700',
                              }}>
                              Clear
                            </AppText>
                          </FluidPressable>
                        )}
                      </View>
                      <ScrollView
                        ref={historyScrollRef}
                        horizontal
                        showsHorizontalScrollIndicator={false}
                        contentContainerStyle={{gap: 8}}>
                        {searchHistory.slice(0, 12).map((term, idx) => (
                          <View
                            key={term}
                            style={{
                              flexDirection: 'row',
                              alignItems: 'center',
                              gap: 6,
                              paddingLeft: 12,
                              paddingRight: 8,
                              paddingVertical: 6,
                              borderRadius: 999,
                              backgroundColor: ALTSTREAM_GLASS.surfaceElevated,
                              borderWidth: 1,
                              borderColor: ALTSTREAM_BORDERS.subtleSlate,
                            }}>
                            {isTV ? (
                              <>
                                <TVFocusable
                                  registerScreenFocus={false}
                                  onPress={() => {
                                    setSearchText(term);
                                    if (!isDiscoverySearch) {
                                      handleSearch(term);
                                    }
                                  }}
                                  onFocus={() => {
                                    historyScrollRef.current?.scrollTo({
                                      x: Math.max(0, idx * 120 - 120),
                                      animated: true,
                                    });
                                  }}
                                  borderRadius={999}
                                  accessibilityRole="button"
                                  accessibilityLabel={`Search recent term ${term}`}>
                                  <AppText
                                    role="labelMedium"
                                    style={{
                                      color: ALTSTREAM_COLORS.text.primary,
                                      fontWeight: '700',
                                    }}>
                                    {term}
                                  </AppText>
                                </TVFocusable>
                                <TVFocusable
                                  registerScreenFocus={false}
                                  onPress={() => removeHistoryItem(term)}
                                  borderRadius={999}
                                  accessibilityRole="button"
                                  accessibilityLabel={`Remove ${term} from recent searches`}
                                  style={{padding: 2}}>
                                  <MaterialCommunityIcons
                                    name="close"
                                    size={14}
                                    color={ALTSTREAM_COLORS.text.muted}
                                  />
                                </TVFocusable>
                              </>
                            ) : (
                              <>
                                <FluidPressable
                                  onPress={() => {
                                    setSearchText(term);
                                    if (!isDiscoverySearch) {
                                      handleSearch(term);
                                    }
                                  }}
                                  hapticPreset="lightTap">
                                  <AppText
                                    role="labelMedium"
                                    style={{
                                      color: ALTSTREAM_COLORS.text.primary,
                                      fontWeight: '700',
                                    }}>
                                    {term}
                                  </AppText>
                                </FluidPressable>
                                <FluidPressable
                                  onPress={() => removeHistoryItem(term)}
                                  hitSlop={6}
                                  hapticPreset="lightTap">
                                  <MaterialCommunityIcons
                                    name="close"
                                    size={14}
                                    color={ALTSTREAM_COLORS.text.muted}
                                  />
                                </FluidPressable>
                              </>
                            )}
                          </View>
                        ))}
                      </ScrollView>
                    </View>
                  ) : null}

                  {hasHubBackend ? (
                    <View
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                      }}>
                      <View style={{flexDirection: 'row', alignItems: 'center', gap: 7}}>
                        <View
                          style={{
                            width: 4,
                            height: 16,
                            borderRadius: 2,
                            backgroundColor: ALTSTREAM_COLORS.accents.sky,
                          }}
                        />
                        <AppText
                          role="titleMediumEmphasized"
                          style={{
                            color: ALTSTREAM_COLORS.text.primary,
                            fontWeight: '800',
                          }}>
                          {activeQuickGenre === 'Trending'
                            ? 'Trending Now'
                            : `Top ${activeQuickGenre}`}
                        </AppText>
                      </View>
                      {hubLoading ? (
                        <LiquidRingSpinner
                          size={18}
                          strokeWidth={2.5}
                          accessibilityLabel="Loading hub items"
                        />
                      ) : null}
                    </View>
                  ) : null}
                </View>
              }
              ListEmptyComponent={
                hasHubBackend ? (
                  hubLoading ? (
                    <PrismPosterGridSkeleton cardWidth={gridCardWidth} />
                  ) : hubError ? (
                    <View style={{paddingHorizontal: 18, paddingTop: 12}}>
                      <View
                        style={{
                          padding: 14,
                          borderRadius: 18,
                          backgroundColor: ALTSTREAM_COLORS.accents.coralSoft,
                          borderWidth: 1,
                          borderColor: 'rgba(244, 63, 94, 0.35)',
                        }}>
                        <AppText
                          role="bodySmall"
                          style={{
                            color: ALTSTREAM_COLORS.accents.coralDeep,
                            fontWeight: '700',
                            textAlign: 'center',
                          }}>
                          {hubError}
                        </AppText>
                      </View>
                    </View>
                  ) : null
                ) : null
              }
            />
          ) : searchHistory.length > 0 ? (
            <View style={{flex: 1}}>
              <SearchHistory
                history={searchHistory}
                onSelectSearch={handleSearch}
                onRemoveSearch={removeHistoryItem}
                onClearHistory={clearHistory}
                searchFieldNodeHandle={searchFieldNode}
                onFirstItemNodeHandle={setFirstItemNode}
              />
            </View>
          ) : (
            // Fallback when neither TMDB/AIO nor search history is configured
            <AnimatedContainer
              entering={FadeInDown.duration(300)}
              style={{
                flex: 1,
                alignItems: 'center',
                justifyContent: 'center',
                paddingHorizontal: 24,
              }}>
              <PrismGlassCard
                accent="sky"
                radius={28}
                elevation="sky"
                style={{width: '100%', maxWidth: 360}}>
                <View style={{padding: 26, alignItems: 'center', gap: 10}}>
                  <View
                    style={{
                      width: 64,
                      height: 64,
                      borderRadius: 32,
                      backgroundColor: ALTSTREAM_COLORS.accents.skySoft,
                      borderWidth: 1,
                      borderColor: 'rgba(14, 165, 233, 0.28)',
                      alignItems: 'center',
                      justifyContent: 'center',
                      marginBottom: 4,
                    }}>
                    <MaterialCommunityIcons
                      name="magnify"
                      size={30}
                      color={ALTSTREAM_COLORS.accents.sky}
                    />
                  </View>
                  <AppText
                    role="titleMediumEmphasized"
                    style={{
                      color: ALTSTREAM_COLORS.text.primary,
                      fontWeight: '800',
                      textAlign: 'center',
                    }}>
                    Your next watch starts here
                  </AppText>
                  <AppText
                    role="bodySmall"
                    style={{
                      color: ALTSTREAM_COLORS.text.secondary,
                      textAlign: 'center',
                      lineHeight: 19,
                    }}>
                    Search by title across your providers, or enable Discovery for trending grids and filters.
                  </AppText>
                </View>
              </PrismGlassCard>
            </AnimatedContainer>
          )}
        </View>
      </View>
    </ScreenSafeArea>
  );
};

export default Search;
