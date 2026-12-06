import {
  View,
  FlatList,
  Keyboard,
  useWindowDimensions,
} from 'react-native';
import {StatusBar} from 'expo-status-bar';
import {
  ALTSTREAM_COLORS,
  AmbientMeshBackground,
  FluidPressable,
  PrismGlassCard,
} from '../components/ui';
import MediaPosterCard from '../components/MediaPosterCard';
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
import {TVFocusGuide} from '../components/tv';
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
  const searchFieldRef = useRef<SearchFieldRef>(null);
  const focusAfterTabResetRef = useRef(false);
  const focusAfterHistoryDeleteRef = useRef(false);
  const suppressSuggestionsRef = useRef(false);
  const searchGridRef = useRef<FlatList<OMDBResult>>(null);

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
  }, [searchText]);

  // Debounced OMDB search
  useEffect(() => {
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
  }, [searchText]);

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

  const showSuggestions =
    searchText.trim().length >= 2 && suggestions.length > 0;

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
      </HeaderContainer>

      {/* Search Content */}
      <View className="flex-1">
        <View className="flex-1">
          {showSuggestions ? (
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
                    Search by title, then browse every installed provider in one place.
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
