import {View, FlatList, Keyboard, useWindowDimensions, ActivityIndicator} from 'react-native';
import {StatusBar} from 'expo-status-bar';
import {
  ALTSTREAM_COLORS,
  AmbientCanvas,
  BouncyPressable,
  GlassCard,
  GlassSurface,
} from '../components/ui';
import MediaPosterCard from '../components/MediaPosterCard';
import {searchDiscoveryCatalog, type DiscoveryItem} from '../lib/discovery';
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
import SearchHistory from '../components/search/SearchHistory';
import IconButton from '../components/ui/IconButton';
import AppText from '../components/ui/Text';
import SearchField, {type SearchFieldRef} from '../components/ui/SearchField';
import {useM3Colors} from '../theme/M3PaletteContext';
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
    gridCardWidth,
  }: {
    item: OMDBResult;
    onPress: (title: string) => void;
    gridCardWidth: number;
  }) => {
    const colors = useM3Colors();
    const isSeries = item.Type === 'series';
    const accent = isSeries
      ? ALTSTREAM_COLORS.accents.emerald
      : ALTSTREAM_COLORS.accents.sky;
    const accentSoft = isSeries
      ? ALTSTREAM_COLORS.accents.emeraldSoft
      : ALTSTREAM_COLORS.accents.skySoft;
    const handlePress = useCallback(() => {
      onPress(item.Title);
    }, [item.Title, onPress]);

    if (!isTV) {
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
        />
      );
    }

    const cardContent = (
      <GlassCard
        tone="elevated"
        shadowTone={isSeries ? 'emerald' : 'sky'}
        radius={20}
        padding={14}>
        <View style={{alignItems: 'center', flexDirection: 'row'}}>
          <View
            style={{
              alignItems: 'center',
              backgroundColor: accentSoft,
              borderRadius: 16,
              height: 44,
              justifyContent: 'center',
              marginRight: 14,
              width: 44,
            }}>
            <MaterialCommunityIcons
              name={isSeries ? 'television' : 'movie-open'}
              size={22}
              color={accent}
            />
          </View>
          <View style={{flex: 1}}>
            <AppText
              role="bodyLargeEmphasized"
              style={{color: ALTSTREAM_COLORS.text.primary}}>
              {item.Title}
            </AppText>
            <AppText
              role="bodySmall"
              style={{color: ALTSTREAM_COLORS.text.secondary, marginTop: 2}}>
              {isSeries ? 'TV Show' : 'Movie'} • {item.Year}
            </AppText>
          </View>
          <MaterialCommunityIcons
            name="arrow-top-right"
            size={20}
            color={accent}
          />
        </View>
      </GlassCard>
    );

    return (
      <View style={{paddingHorizontal: 16, paddingVertical: 5}}>
        <TVFocusable
          onPress={handlePress}
          borderRadius={20}
          focusScale={1}
          showFocusBorder={true}
          focusedStyle={{
            backgroundColor: colors.surfaceContainerHigh,
          }}
          accessibilityRole="button"
          accessibilityLabel={`Search result: ${item.Title}`}>
          {cardContent}
        </TVFocusable>
      </View>
    );
  },
);



const HeaderContainer = isTV ? View : Animated.View;
const AnimatedContainer = Animated.View;

const Search = () => {
  const colors = useM3Colors();
  const {width: windowWidth} = useWindowDimensions();
  const gridCardWidth = Math.max(88, Math.floor((windowWidth - 32 - 22) / 3));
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

  // Memoized render function for search results
  const renderSearchResult = useCallback(
    ({item}: {item: OMDBResult}) => (
      <SearchResultItem
        item={item}
        onPress={handleResultPress}
        gridCardWidth={gridCardWidth}
      />
    ),
    [gridCardWidth, handleResultPress],
  );

  const searchResultKeyExtractor = useCallback(
    (item: OMDBResult) => item.imdbID.toString(),
    [],
  );

  const renderDiscoveryResult = useCallback(
    ({item}: {item: DiscoveryItem}) => (
      <MediaPosterCard
        title={item.title}
        subtitle={item.year}
        poster={item.poster}
        cornerTag={item.rating ? `★ ${item.rating}` : item.mediaType.toUpperCase()}
        width={isTV ? 160 : gridCardWidth}
        borderRadius={18}
        onPress={() => navigation.navigate('DiscoveryDetails', {item})}
      />
    ),
    [gridCardWidth, navigation],
  );

  const showSuggestions =
    !isDiscoverySearch && searchText.trim().length >= 2 && suggestions.length > 0;

  return (
    <ScreenSafeArea style={{flex: 1, backgroundColor: ALTSTREAM_COLORS.canvas.alabaster}}>
      <StatusBar style="dark" />
      <AmbientCanvas variant="warm" />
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
          {discoveryAvailable && (
            <BouncyPressable
              onPress={() =>
                setHomeSourceMode(isDiscoverySearch ? 'providers' : 'discovery')
              }
              hapticPreset="softSelect"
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
                  ? discoveryMode === 'tmdb'
                    ? 'Discovery · TMDB'
                    : 'Discovery · AIO'
                  : 'Classic Search'}
              </AppText>
            </BouncyPressable>
          )}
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
          <GlassSurface
            tone="elevated"
            radius={22}
            shadowTone="coral"
            style={{marginBottom: 12}}
            contentStyle={{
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
              <BouncyPressable
                onPress={handleClear}
                hapticPreset="lightTap"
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
              </BouncyPressable>
            )}
          </GlassSurface>
        )}
      </HeaderContainer>

      {/* Search Content */}
      <View className="flex-1">
        <View className="flex-1">
          {isDiscoverySearch && searchText.trim().length >= 2 ? (
            discoverySearching && discoveryResults.length === 0 ? (
              <View className="flex-1 items-center justify-center">
                <ActivityIndicator size="large" color={ALTSTREAM_COLORS.accents.sky} />
                <AppText
                  role="bodyMedium"
                  style={{color: ALTSTREAM_COLORS.text.secondary, marginTop: 10}}>
                  Searching unified discovery catalog...
                </AppText>
              </View>
            ) : discoveryResults.length > 0 ? (
              <TVFocusGuide trapFocusLeft={true} trapFocusRight={true} autoFocus={false} style={{flex: 1}}>
                <FlatList
                  key={isTV ? 'tv-discovery-grid' : 'mobile-discovery-grid-3'}
                  data={discoveryResults}
                  numColumns={isTV ? 4 : 3}
                  columnWrapperStyle={{gap: 11, paddingHorizontal: 16, marginBottom: 14}}
                  keyExtractor={item => item.id}
                  renderItem={renderDiscoveryResult}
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
                <BouncyPressable
                  onPress={() => handleSearch(searchText)}
                  hapticPreset="lightTap"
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
                </BouncyPressable>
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
            <TVFocusGuide trapFocusLeft={true} trapFocusRight={true} autoFocus={false} style={{flex: 1}}>
              <FlatList
                key={isTV ? 'tv-search-list' : 'mobile-search-grid-3'}
                data={searchResults}
                numColumns={isTV ? 1 : 3}
                columnWrapperStyle={
                  isTV
                    ? undefined
                    : {gap: 11, paddingHorizontal: 16, marginBottom: 14}
                }
                keyExtractor={searchResultKeyExtractor}
                renderItem={renderSearchResult}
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
            // Empty State - Only show when no history and no results
            <AnimatedContainer
              entering={FadeInDown.duration(300)}
              className="items-center justify-center flex-1 px-8">
              <GlassCard tone="sky" shadowTone="sky" radius={28} padding={28} style={{marginBottom: 20}}>
                <MaterialCommunityIcons
                  name="magnify"
                  size={32}
                  color={ALTSTREAM_COLORS.accents.sky}
                />
              </GlassCard>
              <AppText
                role="bodyLarge"
                className="text-center text-m3-on-surface">
                Your next watch starts here
              </AppText>
              <AppText
                role="bodyMedium"
                className="mt-1 text-center text-m3-on-surface-variant">
                Search by title, then browse every provider in one place
              </AppText>
            </AnimatedContainer>
          )}
        </View>
      </View>
    </ScreenSafeArea>
  );
};

export default Search;
