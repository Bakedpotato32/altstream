import {normalizeContentTags} from '../lib/contentTags';
import {fitArtworkSize} from '../lib/artworkLayout';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import ReactNativeHapticFeedback from 'react-native-haptic-feedback';
import {settingsStorage} from '../lib/storage';
import {useIsFocused, useNavigation} from '@react-navigation/native';
import {NativeStackNavigationProp} from '@react-navigation/native-stack';
import React, {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  useWindowDimensions,
  AppState,
  Image,
  Modal,
  Pressable,
  View,
  findNodeHandle,
  Keyboard,
} from 'react-native';
import {extractImageAccent} from '../lib/imageAccent';
import LinearGradient from 'react-native-linear-gradient';
import {Gesture, GestureDetector} from 'react-native-gesture-handler';
import Animated, {
  FadeIn,
  FadeInDown,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import {SafeAreaView, useSafeAreaInsets} from 'react-native-safe-area-context';
import {HomeStackParamList} from '../App';
import {
  useArtworkShape,
  useHeroMetadata,
  useHeroRotation,
} from '../lib/hooks/useHomePageData';
import {useBrowsingProvider} from '../lib/hooks/useVisibleProviders';
import useHeroStore from '../lib/zustand/herostore';
import useWatchListStore, {type WatchList} from '../lib/zustand/watchListStore';
import useNavigationPreferencesStore from '../lib/zustand/navigationPreferencesStore';
import LibraryCollectionDialog from './library/LibraryCollectionDialog';
import {useM3Colors} from '../theme/M3PaletteContext';
import {mixHex} from '../theme/seeds';
import {
  fetchIMDbSuggestions,
  type IMDbSuggestion,
} from '../lib/services/imdbSuggestions';
import {sanitizeSearchQuery} from '../lib/utils/helpers';
import SearchSuggestions from './search/SearchSuggestions';
import Button from './ui/Button';
import SearchField, {type SearchFieldRef} from './ui/SearchField';
import AppText from './ui/Text';
import {isTV} from '../lib/tv';
import {TVFocusable, TVFocusGuide} from './tv';
import {useTVFocusBorderColor} from '../lib/tv/useTVFocusBorderColor';
import {
  ALTSTREAM_BORDERS,
  ALTSTREAM_COLORS,
  ALTSTREAM_GLASS,
  ALTSTREAM_GRADIENTS,
  ALTSTREAM_SHADOWS,
} from './ui/altstreamTheme';
import {AmbientMeshBackground} from './ui/AmbientMeshBackground';
import {FluidPressable} from './ui/FluidPressable';
import {PrismGlassCard} from './ui/PrismGlassCard';
import {PrismHeroSkeleton} from './ui/PrismSkeleton';
import {sanitizeRating} from './MediaPosterCard';
import type {DiscoveryItem} from '../lib/discovery';

interface HeroProps {
  isDrawerOpen: boolean;
  isVisible?: boolean;
  onOpenDrawer: () => void;
  searchRequestKey?: number;
  discoveryItems?: DiscoveryItem[];
  onSelectDiscoveryItem?: (item: DiscoveryItem) => void;
  isLoading?: boolean;
}

const IMAGE_COLOR_FALLBACK = '#FFFFFF';

const getReadableContentColor = (backgroundColor: string) => {
  const hex = backgroundColor.replace('#', '').slice(0, 6);
  if (hex.length !== 6) {
    return '#211F1E';
  }
  const red = parseInt(hex.slice(0, 2), 16);
  const green = parseInt(hex.slice(2, 4), 16);
  const blue = parseInt(hex.slice(4, 6), 16);
  return (red * 299 + green * 587 + blue * 114) / 1000 > 145
    ? '#211F1E'
    : '#FFFFFF';
};

// Kept outside the component: React Compiler cannot compile a component whose
// try block contains conditional expressions.
const extractHeroAccentColor = async (
  imageUri: string,
): Promise<string | undefined> => {
  const accent = await extractImageAccent(
    imageUri,
    'shared-image-accent-v3:' + imageUri,
  );
  return accent ? mixHex(accent, '#FFFFFF', 0.72) : undefined;
};

const HERO_HEIGHT = 410;
const HERO_CONTENT_BOTTOM = 22;
const MIN_POSTER_HEIGHT = 110;

const useAppActive = () => {
  const [active, setActive] = useState(AppState.currentState === 'active');
  useEffect(() => {
    const subscription = AppState.addEventListener('change', state =>
      setActive(state === 'active'),
    );
    return () => subscription.remove();
  }, []);
  return active;
};

const HeroTopButton = React.forwardRef<
  View,
  {
    disabled?: boolean;
    filled?: boolean;
    icon: React.ComponentProps<typeof MaterialCommunityIcons>['name'];
    iconColor: string;
    label: string;
    onPress: () => void;
    nextFocusDown?: number | null;
    nextFocusLeft?: number | null;
    nextFocusRight?: number | null;
    nextFocusUp?: number | null;
    hasTVPreferredFocus?: boolean;
    onLayout?: (event: any) => void;
  }
>(
  (
    {
      disabled = false,
      filled = false,
      icon,
      iconColor,
      label,
      onPress,
      nextFocusDown,
      nextFocusLeft,
      nextFocusRight,
      nextFocusUp,
      hasTVPreferredFocus,
      onLayout,
    },
    ref,
  ) => {
    const focusBorderColor = useTVFocusBorderColor();

    if (isTV) {
      return (
        <TVFocusable
          ref={ref}
          onLayout={onLayout}
          accessibilityLabel={label}
          accessibilityRole="button"
          disabled={disabled}
          hasTVPreferredFocus={hasTVPreferredFocus}
          nextFocusDown={nextFocusDown}
          nextFocusLeft={nextFocusLeft}
          nextFocusRight={nextFocusRight}
          nextFocusUp={nextFocusUp}
          onPress={onPress}
          borderRadius={24}
          focusScale={1.08}
          focusBorderColor={focusBorderColor}
          style={{
            alignItems: 'center',
            backgroundColor: 'rgba(255, 255, 255, 0.92)',
            borderColor: 'rgba(255, 255, 255, 0.98)',
            borderRadius: 24,
            borderWidth: 1.5,
            height: 48,
            justifyContent: 'center',
            opacity: disabled ? 0 : 1,
            width: 48,
            shadowColor: '#0F172A',
            shadowOffset: {width: 0, height: 4},
            shadowOpacity: 0.16,
            shadowRadius: 8,
            elevation: 4,
          }}>
          {({focused}) => (
            <MaterialCommunityIcons
              name={icon}
              size={25}
              color={focused ? '#0284C7' : '#0F172A'}
            />
          )}
        </TVFocusable>
      );
    }

    return (
      <FluidPressable
        onLayout={onLayout}
        accessibilityLabel={label}
        accessibilityRole="button"
        disabled={disabled}
        onPress={onPress}
        pressScale={0.92}
        sheenBorderRadius={24}
        style={{
          backgroundColor: filled ? ALTSTREAM_GLASS.surfaceElevated : ALTSTREAM_GLASS.surface,
          borderRadius: 24,
          borderColor: ALTSTREAM_BORDERS.innerWhite,
          borderWidth: 1,
          alignItems: 'center',
          height: 44,
          justifyContent: 'center',
          opacity: disabled ? 0 : 1,
          overflow: 'hidden',
          width: 44,
        }}>
        <MaterialCommunityIcons
          name={icon}
          size={filled ? 24 : 26}
          color={filled ? ALTSTREAM_COLORS.accents.sky : ALTSTREAM_COLORS.text.primary}
        />
      </FluidPressable>
    );
  },
);

const Hero = memo(
  ({
    isDrawerOpen,
    isVisible = true,
    onOpenDrawer,
    searchRequestKey,
    discoveryItems,
    onSelectDiscoveryItem,
    isLoading = false,
  }: HeroProps) => {
    const colors = useM3Colors();
    const insets = useSafeAreaInsets();
    const [logoFailed, setLogoFailed] = useState(false);
    const [searchActive, setSearchActive] = useState(false);
    const [libraryItem, setLibraryItem] = useState<WatchList | null>(null);
    const [searchText, setSearchText] = useState('');
    const [suggestions, setSuggestions] = useState<IMDbSuggestion[]>([]);
    const [searchButtonColor, setSearchButtonColor] = useState('#FFFFFF');
    const [loadedImageUri, setLoadedImageUri] = useState('');
    const searchFieldRef = useRef<SearchFieldRef>(null);
    const hamburgerRef = useRef<View>(null);
    const searchRef = useRef<View>(null);
    const watchNowRef = useRef<View>(null);

    const [hamburgerNode, setHamburgerNode] = useState<number | null>(null);
    const [searchNode, setSearchNode] = useState<number | null>(null);
    const [watchNowNode, setWatchNowNode] = useState<number | null>(null);

    useEffect(() => {
      if (searchRequestKey && searchRequestKey > 0) {
        setSearchActive(true);
      }
    }, [searchRequestKey]);

    const updateHamburgerNode = useCallback(() => {
      if (!isTV) return;
      if (hamburgerRef.current) {
        const handle = findNodeHandle(hamburgerRef.current);
        if (handle) setHamburgerNode(handle);
      }
    }, []);

    const updateSearchNode = useCallback(() => {
      if (!isTV) return;
      if (searchRef.current) {
        const handle = findNodeHandle(searchRef.current);
        if (handle) setSearchNode(handle);
      }
    }, []);

    const updateWatchNowNode = useCallback(() => {
      if (!isTV) return;
      if (watchNowRef.current) {
        const handle = findNodeHandle(watchNowRef.current);
        if (handle) setWatchNowNode(handle);
      }
    }, []);

    useEffect(() => {
      if (!isTV) return;
      const t = setTimeout(() => {
        updateHamburgerNode();
        updateSearchNode();
        updateWatchNowNode();
      }, 150);
      return () => clearTimeout(t);
    }, [
      updateHamburgerNode,
      updateSearchNode,
      updateWatchNowNode,
      isDrawerOpen,
    ]);

    const provider = useBrowsingProvider();
    const storeHeroes = useHeroStore(state => state.heroes);
    const isFocused = useIsFocused();
    const appActive = useAppActive();
    const isDiscoveryMode = Boolean(discoveryItems && discoveryItems.length > 0);
    const [discoveryIdx, setDiscoveryIdx] = useState(0);
    const heroPaused =
      searchActive || !!libraryItem || isDrawerOpen || !isVisible || !isFocused || !appActive;

    useEffect(() => {
      if (!isDiscoveryMode || !discoveryItems || discoveryItems.length <= 1 || heroPaused) {
        return;
      }
      const timer = setInterval(() => {
        setDiscoveryIdx(prev => (prev + 1) % discoveryItems.length);
      }, 7500);
      return () => clearInterval(timer);
    }, [discoveryItems, heroPaused, isDiscoveryMode]);

    useEffect(() => {
      setDiscoveryIdx(0);
    }, [discoveryItems?.length]);

    const {
      post: providerHero,
      activeIndex: providerActiveIndex,
      readyLinks: providerReadyLinks,
      step: providerStep,
    } = useHeroRotation(
      isDiscoveryMode ? [] : storeHeroes,
      provider.value,
      isDiscoveryMode || heroPaused,
    );

    const currentDiscovery = isDiscoveryMode
      ? discoveryItems![discoveryIdx % discoveryItems!.length]
      : undefined;
    const hero = currentDiscovery
      ? {
          link: currentDiscovery.id,
          title: currentDiscovery.title,
          image: currentDiscovery.backdrop || currentDiscovery.poster || '',
        }
      : providerHero;
    const heroes = useMemo(
      () =>
        isDiscoveryMode && discoveryItems
          ? discoveryItems.map(d => ({
              link: d.id,
              title: d.title,
              image: d.backdrop || d.poster || '',
            }))
          : storeHeroes,
      [discoveryItems, isDiscoveryMode, storeHeroes],
    );
    const activeIndex =
      isDiscoveryMode && discoveryItems
        ? discoveryIdx % discoveryItems.length
        : providerActiveIndex;
    const readyLinks = useMemo(
      () =>
        isDiscoveryMode && discoveryItems
          ? discoveryItems.map(d => d.id)
          : providerReadyLinks,
      [discoveryItems, isDiscoveryMode, providerReadyLinks],
    );
    const step = useCallback(
      (delta: 1 | -1) => {
        if (isDiscoveryMode && discoveryItems && discoveryItems.length > 0) {
          setDiscoveryIdx(
            prev => (prev + delta + discoveryItems.length) % discoveryItems.length,
          );
          return;
        }
        providerStep(delta);
      },
      [discoveryItems, isDiscoveryMode, providerStep],
    );

    const navigation =
      useNavigation<NativeStackNavigationProp<HomeStackParamList>>();

    // Horizontal swipe changes the hero. The artwork follows the finger a
    // little, then springs back while the next hero fades in.
    const dragX = useSharedValue(0);
    const canSwipe = !isTV && readyLinks.length > 1;
    const swipeGesture = useMemo(
      () =>
        Gesture.Pan()
          .enabled(canSwipe)
          .activeOffsetX([-15, 15])
          .failOffsetY([-12, 12])
          .onUpdate(event => {
            dragX.set(event.translationX * 0.35);
          })
          .onEnd(event => {
            const passed =
              Math.abs(event.translationX) > 60 ||
              Math.abs(event.velocityX) > 600;
            if (passed) {
              runOnJS(step)(event.translationX < 0 ? 1 : -1);
            }
            dragX.set(withSpring(0, {damping: 20, stiffness: 220}));
          })
          .onFinalize(() => {
            if (dragX.get() !== 0) {
              dragX.set(withSpring(0, {damping: 20, stiffness: 220}));
            }
          }),
      [canSwipe, dragX, step],
    );
    const dragStyle = useAnimatedStyle(() => ({
      opacity: 1 - Math.min(Math.abs(dragX.get()) / 300, 0.35),
      transform: [{translateX: dragX.get()}],
    }));
    const {data: rawHeroData} = useHeroMetadata(
      isDiscoveryMode ? '' : hero?.link || '',
      provider.value,
    );
    const heroData = useMemo(
      () =>
        currentDiscovery
          ? {
              title: currentDiscovery.title,
              poster: currentDiscovery.poster,
              background: currentDiscovery.backdrop,
              image: currentDiscovery.backdrop || currentDiscovery.poster,
              logo: currentDiscovery.logoUrl || currentDiscovery.logo,
              rating: sanitizeRating(currentDiscovery.rating),
              year: currentDiscovery.year,
              runtime: currentDiscovery.runtime,
              type: currentDiscovery.mediaType,
              genre: currentDiscovery.genres,
            }
          : rawHeroData,
      [currentDiscovery, rawHeroData],
    );

    useEffect(() => {
      setLogoFailed(false);
    }, [hero?.link, heroData?.logo]);

    const showHeroLibraryPref = useNavigationPreferencesStore(
      state => state.showHeroLibraryButton,
    );
    const showHeroLibraryButton = showHeroLibraryPref;
    const showHamburgerMenu = useNavigationPreferencesStore(
      state => state.showHamburgerMenu ?? true,
    );
    const disableDrawer = useNavigationPreferencesStore(
      state => Boolean(state.disableDrawer),
    );
    const showMenuButton = showHamburgerMenu && (isTV || !disableDrawer);
    const effectiveHamburgerNode = showMenuButton ? hamburgerNode : null;
    const topFocusNode = effectiveHamburgerNode ?? searchNode ?? undefined;
    const inLibrary = useWatchListStore(
      state =>
        showHeroLibraryButton && state.watchList.some(item => item.link === hero?.link),
    );

    const toggleLibrary = () => {
      const effectiveProvider = currentDiscovery ? currentDiscovery.source : provider.value;
      if (!hero?.link || !effectiveProvider) {
        return;
      }
      if (settingsStorage.isHapticFeedbackEnabled()) {
        ReactNativeHapticFeedback.trigger('effectTick', {
          enableVibrateFallback: true,
          ignoreAndroidSystemSettings: false,
        });
      }
      const item = {
        title: heroData?.title || hero.title,
        poster: heroData?.poster || heroData?.image || hero.image || '',
        link: hero.link,
        provider: effectiveProvider,
      };
      const {collections, removeItem, setItemCollections} =
        useWatchListStore.getState();
      if (collections.length !== 1) {
        setLibraryItem(item);
      } else if (inLibrary) {
        removeItem(item.link);
      } else {
        setItemCollections(item, [collections[0].id]);
      }
    };

    const imageSource = useMemo(
      () => ({
        uri:
          heroData?.background ||
          heroData?.image ||
          heroData?.poster ||
          hero?.image ||
          '',
      }),
      [hero?.image, heroData],
    );
    const imageUri = imageSource.uri;
    // Posters and small images are shown blurred instead of stretched sharp.
    // The image is drawn once its size is known, so it never jumps from sharp
    // to blurred.
    const {ready: artworkReady, posterLike, aspectRatio} = useArtworkShape(imageUri);
    const {width: viewportWidth} = useWindowDimensions();
    // The title block waits for the same measurement, so it appears once at
    // its final size instead of shrinking when poster mode kicks in.
    const textReady = !imageUri || artworkReady;
    // The poster fills the space between the top buttons and the title block.
    // It is left out when that space is too small to show it well.
    const [contentHeight, setContentHeight] = useState(0);
    // Poster mode also uses a smaller logo and title to leave it more room.
    const posterTop = isTV ? insets.top + 8 : 50;
    const posterBottom = HERO_CONTENT_BOTTOM + contentHeight + 10;
    const posterSize = fitArtworkSize(aspectRatio ?? 2 / 3, viewportWidth - 48,
      Math.max(0, HERO_HEIGHT - posterTop - posterBottom));
    const showPoster =
      posterLike &&
      contentHeight > 0 &&
      HERO_HEIGHT - posterTop - posterBottom >= MIN_POSTER_HEIGHT;

    useEffect(() => {
      setSearchButtonColor(IMAGE_COLOR_FALLBACK);
    }, [hero?.link]);

    useEffect(() => {
      setLogoFailed(false);
    }, [heroData?.logo]);

    useEffect(() => {
      if (!searchActive) {
        return;
      }
      const frame = requestAnimationFrame(() =>
        searchFieldRef.current?.focus(),
      );
      return () => cancelAnimationFrame(frame);
    }, [searchActive]);

    const suppressSuggestionsRef = useRef(false);

    const handleTextChange = useCallback((text: string) => {
      suppressSuggestionsRef.current = false;
      setSearchText(text);
    }, []);

    const submitProviderSearch = useCallback(
      (value: string) => {
        Keyboard.dismiss();
        const query = value.trim();
        if (!query) {
          return;
        }
        setSearchActive(false);
        setSearchText('');
        setSuggestions([]);
        if (/^https?:\/\//i.test(query)) {
          navigation.navigate('Info', {
            link: query,
            provider: provider.value,
          });
          return;
        }
        navigation.navigate('ScrollList', {
          providerValue: provider.value,
          filter: query,
          title: provider.display_name,
          isSearch: true,
        });
      },
      [navigation, provider.display_name, provider.value],
    );

    const handleSelectSuggestion = useCallback(
      (title: string) => {
        const cleanTitle = sanitizeSearchQuery(title);
        Keyboard.dismiss();
        suppressSuggestionsRef.current = true;
        setSuggestions([]);
        setSearchText(cleanTitle);
        submitProviderSearch(cleanTitle);
      },
      [submitProviderSearch],
    );

    // Fill the field for editing; suggestions refresh for the new text.
    const handleFillSuggestion = useCallback((title: string) => {
      setSearchText(sanitizeSearchQuery(title));
    }, []);

    // Debounced IMDb search suggestions for home page search. The timer lives in
    // the effect so the component stays compatible with React Compiler.
    useEffect(() => {
      if (!searchActive || searchText.trim().length < 2) {
        setSuggestions([]);
        return;
      }
      let cancelled = false;
      const timer = setTimeout(async () => {
        if (suppressSuggestionsRef.current) {
          setSuggestions([]);
          return;
        }
        const results = await fetchIMDbSuggestions(searchText.trim());
        if (!cancelled) {
          setSuggestions(results);
        }
      }, 250);
      return () => {
        cancelled = true;
        clearTimeout(timer);
      };
    }, [searchText, searchActive]);

    const updateSearchButtonColor = useCallback(
      () => setLoadedImageUri(imageUri || ''),
      [imageUri],
    );
    useEffect(() => {
      if (
        !isVisible ||
        isDrawerOpen ||
        !isFocused ||
        !appActive ||
        !imageUri ||
        loadedImageUri !== imageUri
      )
        return;
      let cancelled = false;
      extractHeroAccentColor(imageUri).then(accent => {
        if (!cancelled && accent) setSearchButtonColor(accent);
      });
      return () => {
        cancelled = true;
      };
    }, [
      imageUri,
      loadedImageUri,
      isVisible,
      isDrawerOpen,
      isFocused,
      appActive,
    ]);
    const genres = useMemo(
      // Poster mode keeps genres to one short row to leave the poster room.
      () =>
        normalizeContentTags(heroData?.genre || heroData?.tags || []).slice(0, posterLike ? 2 : 3),
      [heroData, posterLike],
    );
    const openDetails = useCallback(() => {
      if (currentDiscovery && onSelectDiscoveryItem) {
        onSelectDiscoveryItem(currentDiscovery);
        return;
      }
      if (!hero?.link) {
        return;
      }
      navigation.navigate('Info', {
        link: hero.link,
        provider: provider.value,
        poster: heroData?.poster || heroData?.image || heroData?.background,
      });
    }, [currentDiscovery, hero, heroData, navigation, onSelectDiscoveryItem, provider.value]);

    if (isLoading && !imageUri && !isTV) {
      return <PrismHeroSkeleton />;
    }

    return (
      <GestureDetector gesture={swipeGesture}>
        <View
          style={{
            backgroundColor: '#E0F2FE',
            borderRadius: 28,
            borderBottomLeftRadius: 28,
            borderBottomRightRadius: 28,
            borderWidth: 1.5,
            borderColor: 'rgba(255, 255, 255, 0.95)',
            height: isTV ? 432 : 418,
            marginTop: isTV ? 16 : 2,
            marginBottom: isTV ? 12 : 0,
            marginHorizontal: isTV ? 28 : 16,
            overflow: 'hidden',
            ...ALTSTREAM_SHADOWS.sky,
          }}>
          <Animated.View style={[{position: 'absolute', inset: 0}, dragStyle]}>
            {!imageUri ? (
              <LinearGradient
                colors={['#E0F2FE', '#D1FAE5', '#FEF3C7']}
                start={{x: 0, y: 0}}
                end={{x: 1, y: 1}}
                style={{flex: 1}}
              />
            ) : !artworkReady ? (
              <LinearGradient
                colors={['#E0F2FE', '#F8FAFC', '#D1FAE5']}
                start={{x: 0, y: 0}}
                end={{x: 1, y: 1}}
                style={{flex: 1}}
              />
            ) : (
              <Animated.Image
                key={imageUri}
                entering={FadeIn.duration(450)}
                source={imageSource}
                onLoad={updateSearchButtonColor}
                resizeMode="cover"
                resizeMethod="resize"
                // A tall cover crop otherwise retains full-HD landscape bitmaps.
                // Bound the phone background upload; the foreground stays sharp.
                // Supported by the native Image view; missing from this TV fork's TS props.
                {...{resizeMultiplier: isTV ? 1 : 0.5}}
                blurRadius={posterLike ? (isTV ? 18 : 8) : 0}
                style={{
                  height: '100%',
                  opacity: posterLike ? 0.78 : 1,
                  width: '100%',
                }}
              />
            )}
          </Animated.View>

          <LinearGradient
            colors={
              isTV
                ? [
                    'rgba(15, 23, 42, 0.08)',
                    'rgba(15, 23, 42, 0.28)',
                    'rgba(14, 116, 144, 0.78)',
                    'rgba(15, 23, 42, 0.94)',
                  ]
                : [
                    'rgba(15, 23, 42, 0.04)',
                    'rgba(15, 23, 42, 0.22)',
                    'rgba(14, 116, 144, 0.84)',
                    'rgba(15, 23, 42, 0.94)',
                  ]
            }
            locations={isTV ? [0, 0.36, 0.72, 1] : [0, 0.34, 0.72, 1]}
            style={{position: 'absolute', inset: 0}}
          />
          {showPoster ? (
            // The sharp poster sits over its blurred copy, between the top
            // buttons and the title block, never behind the text.
            <Animated.View
              pointerEvents="none"
              style={[
                isTV
                  ? {
                      alignItems: 'flex-end',
                      justifyContent: 'center',
                      bottom: 28,
                      right: 40,
                      position: 'absolute',
                      top: 76,
                    }
                  : {
                      alignItems: 'center',
                      justifyContent: 'center',
                      bottom: posterBottom,
                      left: 0,
                      position: 'absolute',
                      right: 0,
                      top: posterTop,
                    },
                dragStyle,
              ]}>
              <Animated.View
                key={`poster-${imageUri}`}
                entering={FadeIn.duration(450)}
                style={{
                  width: posterSize.width,
                  height: posterSize.height,
                  borderRadius: 16,
                  borderWidth: isTV ? 0 : 1,
                  borderColor: 'rgba(255, 255, 255, 0.85)',
                  elevation: 12,
                  overflow: 'hidden',
                }}>
                <Image
                  source={imageSource}
                  resizeMode="contain"
                  resizeMethod="resize"
                  style={{height: '100%', width: '100%'}}
                />
              </Animated.View>
            </Animated.View>
          ) : null}

          {isTV ? (
            <TVFocusGuide
              trapFocusUp={true}
              style={{
                alignItems: 'center',
                flexDirection: 'row',
                justifyContent: showMenuButton ? 'space-between' : 'flex-end',
                left: 24,
                position: 'absolute',
                right: 48,
                top: insets.top + 16,
                zIndex: 30,
              }}>
              {showMenuButton ? (
                <HeroTopButton
                  ref={hamburgerRef}
                  onLayout={updateHamburgerNode}
                  icon="menu"
                  iconColor={searchButtonColor}
                  label="Open provider drawer"
                  disabled={isDrawerOpen}
                  hasTVPreferredFocus={isTV && !isDrawerOpen}
                  nextFocusRight={searchNode ?? undefined}
                  nextFocusDown={watchNowNode ?? undefined}
                  nextFocusUp={effectiveHamburgerNode ?? undefined}
                  onPress={onOpenDrawer}
                />
              ) : null}
              <HeroTopButton
                ref={searchRef}
                onLayout={updateSearchNode}
                icon="magnify"
                iconColor={searchButtonColor}
                label={`Search in ${provider.display_name}`}
                hasTVPreferredFocus={isTV && !isDrawerOpen && !showMenuButton}
                nextFocusLeft={effectiveHamburgerNode ?? undefined}
                nextFocusRight={searchNode ?? undefined}
                nextFocusDown={watchNowNode ?? undefined}
                nextFocusUp={searchNode ?? undefined}
                onPress={() => setSearchActive(true)}
              />
            </TVFocusGuide>
          ) : (
            <View
              pointerEvents="none"
              style={{
                position: 'absolute',
                top: 14,
                left: 14,
                right: 14,
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                zIndex: 30,
              }}>
              <LinearGradient
                colors={[...ALTSTREAM_GRADIENTS.sunset.colors]}
                start={{x: 0, y: 0}}
                end={{x: 1, y: 0}}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 5,
                  paddingHorizontal: 11,
                  paddingVertical: 5,
                  borderRadius: 999,
                  borderWidth: 1,
                  borderColor: 'rgba(255, 255, 255, 0.5)',
                }}>
                <MaterialCommunityIcons name="fire" size={14} color="#FFFFFF" />
                <AppText
                  role="labelSmallEmphasized"
                  style={{color: '#FFFFFF', fontWeight: '800', letterSpacing: 0.3}}>
                  Featured
                </AppText>
              </LinearGradient>

              {(() => {
                const validHeroRating = sanitizeRating(heroData?.rating);
                const heroYearNum = (heroData as any)?.year ? Number((heroData as any).year) : NaN;
                const isUpcoming =
                  !validHeroRating &&
                  Number.isFinite(heroYearNum) &&
                  heroYearNum > new Date().getFullYear();

                if (validHeroRating) {
                  return (
                    <View
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 4,
                        paddingHorizontal: 10,
                        paddingVertical: 5,
                        borderRadius: 999,
                        backgroundColor: 'rgba(254, 243, 199, 0.94)',
                        borderWidth: 1,
                        borderColor: 'rgba(245, 158, 11, 0.45)',
                      }}>
                      <MaterialCommunityIcons
                        name="star"
                        size={14}
                        color={ALTSTREAM_COLORS.accents.amberDeep}
                      />
                      <AppText
                        role="labelSmallEmphasized"
                        style={{
                          color: ALTSTREAM_COLORS.accents.amberDeep,
                          fontWeight: '800',
                        }}>
                        {validHeroRating}
                      </AppText>
                    </View>
                  );
                }

                if (isUpcoming || (heroData as any)?.year) {
                  return (
                    <View
                      style={{
                        paddingHorizontal: 10,
                        paddingVertical: 5,
                        borderRadius: 999,
                        backgroundColor: isUpcoming
                          ? 'rgba(255, 228, 230, 0.94)'
                          : 'rgba(255, 255, 255, 0.92)',
                        borderWidth: 1,
                        borderColor: isUpcoming
                          ? 'rgba(244, 63, 94, 0.4)'
                          : 'rgba(14, 165, 233, 0.35)',
                      }}>
                      <AppText
                        role="labelSmallEmphasized"
                        style={{
                          color: isUpcoming
                            ? ALTSTREAM_COLORS.accents.coralDeep
                            : ALTSTREAM_COLORS.accents.skyDeep,
                          fontWeight: '800',
                        }}>
                        {isUpcoming ? 'Upcoming' : String((heroData as any).year)}
                      </AppText>
                    </View>
                  );
                }

                if (heroData?.type) {
                  return (
                    <View
                      style={{
                        paddingHorizontal: 10,
                        paddingVertical: 5,
                        borderRadius: 999,
                        backgroundColor: 'rgba(255, 228, 230, 0.94)',
                        borderWidth: 1,
                        borderColor: 'rgba(244, 63, 94, 0.4)',
                      }}>
                      <AppText
                        role="labelSmallEmphasized"
                        style={{
                          color: ALTSTREAM_COLORS.accents.coralDeep,
                          fontWeight: '800',
                          textTransform: 'capitalize',
                        }}>
                        {heroData.type}
                      </AppText>
                    </View>
                  );
                }
                return null;
              })()}
            </View>
          )}

          <Animated.View
            entering={FadeInDown.delay(100)
              .springify()
              .damping(18)
              .stiffness(180)}
            onLayout={event =>
              setContentHeight(event.nativeEvent.layout.height)
            }
            style={{
              alignItems: isTV ? 'flex-start' : 'center',
              bottom: isTV ? 30 : 24,
              left: isTV ? 36 : 18,
              position: 'absolute',
              right: isTV ? 36 : 18,
            }}>
            {textReady ? (
              <Animated.View
                key={hero?.link || 'empty'}
                entering={FadeIn.duration(350)}
                style={{
                  alignItems: isTV ? 'flex-start' : 'center',
                  width: '100%',
                  maxWidth: isTV ? 580 : undefined,
                }}>
                {isTV ? (
                  <LinearGradient
                    colors={[...ALTSTREAM_GRADIENTS.sunset.colors]}
                    start={{x: 0, y: 0}}
                    end={{x: 1, y: 0}}
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 5,
                      paddingHorizontal: 12,
                      paddingVertical: 5,
                      borderRadius: 999,
                      borderWidth: 1,
                      borderColor: 'rgba(255, 255, 255, 0.55)',
                      marginBottom: 10,
                    }}>
                    <MaterialCommunityIcons name="fire" size={14} color="#FFFFFF" />
                    <AppText
                      role="labelSmallEmphasized"
                      style={{color: '#FFFFFF', fontWeight: '800'}}>
                      Featured • AltStream
                    </AppText>
                  </LinearGradient>
                ) : null}
                {heroData?.logo && !logoFailed ? (
                  <View
                    style={{
                      backgroundColor: 'rgba(15, 23, 42, 0.34)',
                      borderRadius: 18,
                      borderWidth: 1,
                      borderColor: 'rgba(255, 255, 255, 0.28)',
                      paddingHorizontal: 16,
                      paddingVertical: 8,
                    }}>
                    <Image
                      source={{uri: heroData.logo}}
                      onError={() => setLogoFailed(true)}
                      resizeMode="contain"
                      resizeMethod="resize"
                      style={
                        isTV
                          ? {height: 76, width: 280}
                          : posterLike
                            ? {height: 54, width: 196}
                            : {height: 80, width: 248}
                      }
                    />
                  </View>
                ) : heroData?.title || hero?.title ? (
                  <AppText
                    numberOfLines={posterLike ? 1 : 2}
                    role={isTV ? 'headlineLargeEmphasized' : posterLike ? 'titleLargeEmphasized' : 'headlineMediumEmphasized'}
                    style={{
                      color: '#FFFFFF',
                      fontWeight: '800',
                      maxWidth: isTV ? 560 : 300,
                      textAlign: isTV ? 'left' : 'center',
                      textShadowColor: 'rgba(15, 23, 42, 0.55)',
                      textShadowOffset: {width: 0, height: 2},
                      textShadowRadius: 8,
                    }}>
                    {heroData?.title || hero?.title}
                  </AppText>
                ) : null}

                {(heroData as any)?.year || (heroData as any)?.runtime ? (
                  <AppText
                    role={isTV ? 'labelMediumEmphasized' : 'labelSmallEmphasized'}
                    style={{
                      color: 'rgba(226, 232, 240, 0.95)',
                      fontWeight: '700',
                      marginTop: 6,
                    }}>
                    {[(heroData as any)?.year, (heroData as any)?.runtime]
                      .filter(Boolean)
                      .join(' • ')}
                  </AppText>
                ) : null}

                {genres.length > 0 ? (
                  <View
                    style={{
                      flexDirection: 'row',
                      flexWrap: 'wrap',
                      gap: 8,
                      justifyContent: isTV ? 'flex-start' : 'center',
                      marginTop: posterLike ? 8 : 10,
                    }}>
                    {genres.map((genre: string, idx: number) => (
                      <View
                        key={genre}
                        style={{
                          backgroundColor:
                            idx === 0
                              ? 'rgba(244, 63, 94, 0.90)'
                              : ALTSTREAM_GLASS.surfaceElevated,
                          borderColor:
                            idx === 0
                              ? 'rgba(255, 255, 255, 0.50)'
                              : ALTSTREAM_BORDERS.innerWhite,
                          borderRadius: 999,
                          borderWidth: 1,
                          paddingHorizontal: isTV ? 13 : posterLike ? 9 : 11,
                          paddingVertical: isTV ? 5 : posterLike ? 3 : 5,
                        }}>
                        <AppText
                          role={
                            posterLike && !isTV
                              ? 'labelSmallEmphasized'
                              : 'labelMediumEmphasized'
                          }
                          style={{
                            color:
                              idx === 0
                                ? '#FFFFFF'
                                : ALTSTREAM_COLORS.text.primary,
                            fontWeight: '700',
                          }}>
                          {genre}
                        </AppText>
                      </View>
                    ))}
                  </View>
                ) : null}
              </Animated.View>
            ) : null}

            <View
              style={{
                alignItems: 'center',
                flexDirection: 'row',
                gap: isTV ? 14 : 10,
                justifyContent: isTV ? 'flex-start' : 'center',
                marginTop: isTV ? 18 : posterLike ? 10 : 14,
                width: '100%',
              }}>
              {isTV ? (
                <TVFocusable
                  ref={watchNowRef as any}
                  onLayout={updateWatchNowNode}
                  nextFocusUp={topFocusNode}
                  onPress={openDetails}
                  borderRadius={999}
                  focusScale={1.06}
                  accessibilityRole="button"
                  accessibilityLabel="Watch now"
                  style={{
                    borderRadius: 999,
                    overflow: 'hidden',
                    borderWidth: 1.5,
                    borderColor: 'rgba(255, 255, 255, 0.78)',
                    ...ALTSTREAM_SHADOWS.sky,
                  }}>
                  <LinearGradient
                    colors={['#0EA5E9', '#10B981']}
                    start={{x: 0, y: 0}}
                    end={{x: 1, y: 0}}
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 10,
                      paddingHorizontal: 28,
                      height: 48,
                    }}>
                    <MaterialCommunityIcons name="play" size={22} color="#FFFFFF" />
                    <AppText
                      role="labelLargeEmphasized"
                      style={{
                        color: '#FFFFFF',
                        fontWeight: '800',
                        fontSize: 15,
                        letterSpacing: 0.3,
                      }}>
                      Watch Now
                    </AppText>
                  </LinearGradient>
                </TVFocusable>
              ) : (
                <FluidPressable
                  onPress={openDetails}
                  hapticPreset="lightTap"
                  sheenBorderRadius={999}
                  accessibilityRole="button"
                  accessibilityLabel="Watch now"
                  style={{
                    borderRadius: 999,
                    overflow: 'hidden',
                    borderWidth: 1,
                    borderColor: 'rgba(255, 255, 255, 0.65)',
                    ...ALTSTREAM_SHADOWS.sky,
                  }}>
                  <LinearGradient
                    colors={['#0EA5E9', '#10B981']}
                    start={{x: 0, y: 0}}
                    end={{x: 1, y: 0}}
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 8,
                      paddingHorizontal: 22,
                      paddingVertical: 11,
                    }}>
                    <MaterialCommunityIcons name="play" size={20} color="#FFFFFF" />
                    <AppText
                      role="labelLargeEmphasized"
                      style={{color: '#FFFFFF', fontWeight: '800', letterSpacing: 0.2}}>
                      Watch Now
                    </AppText>
                  </LinearGradient>
                </FluidPressable>
              )}
              {showHeroLibraryButton && (
                isTV ? (
                  <HeroTopButton
                    filled
                    icon={inLibrary ? 'check' : 'plus'}
                    iconColor="#FFFFFF"
                    label={inLibrary ? 'Saved to Library' : 'Add to Library'}
                    onPress={toggleLibrary}
                    nextFocusLeft={watchNowNode}
                    nextFocusUp={topFocusNode}
                  />
                ) : (
                  <FluidPressable
                    onPress={toggleLibrary}
                    hapticPreset="softSelect"
                    sheenBorderRadius={999}
                    accessibilityRole="button"
                    accessibilityLabel={inLibrary ? 'Saved to Library' : 'Add to Library'}
                    style={{
                      flexDirection: 'row',
                      height: 44,
                      paddingHorizontal: 15,
                      borderRadius: 999,
                      gap: 5,
                      alignItems: 'center',
                      justifyContent: 'center',
                      backgroundColor: inLibrary
                        ? 'rgba(209, 250, 229, 0.95)'
                        : ALTSTREAM_GLASS.surfaceElevated,
                      borderWidth: 1,
                      borderColor: inLibrary
                        ? 'rgba(16, 185, 129, 0.55)'
                        : ALTSTREAM_BORDERS.innerWhite,
                    }}>
                    <MaterialCommunityIcons
                      name={inLibrary ? 'check' : 'plus'}
                      size={18}
                      color={
                        inLibrary
                          ? ALTSTREAM_COLORS.accents.emeraldDeep
                          : ALTSTREAM_COLORS.text.primary
                      }
                    />
                    <AppText
                      role="labelMedium"
                      style={{
                        color: inLibrary
                          ? ALTSTREAM_COLORS.accents.emeraldDeep
                          : ALTSTREAM_COLORS.text.primary,
                        fontWeight: '800',
                      }}>
                      {inLibrary ? 'Listed' : '+ List'}
                    </AppText>
                  </FluidPressable>
                )
              )}
            </View>
          </Animated.View>
          {/* The dots sit below the title block so they never take space from
            the poster. */}
          {readyLinks.length > 1 ? (
            <View
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
              style={{
                alignSelf: 'center',
                bottom: 9,
                flexDirection: 'row',
                gap: 6,
                position: 'absolute',
              }}>
              {heroes.map((post, index) =>
                readyLinks.includes(post.link) ? (
                  <View
                    key={post.link}
                    style={{
                      backgroundColor:
                        index === activeIndex
                          ? '#FFFFFF'
                          : isTV
                            ? 'rgba(15, 23, 42, 0.22)'
                            : 'rgba(255, 255, 255, 0.42)',
                      borderRadius: 3,
                      height: 6,
                      width: index === activeIndex ? 18 : 6,
                    }}
                  />
                ) : null,
              )}
            </View>
          ) : null}

          {libraryItem && (
            <LibraryCollectionDialog
              visible
              item={libraryItem}
              onClose={() => setLibraryItem(null)}
            />
          )}

          {/* Full-screen Search Overlay with Auto-completion Suggestions */}
          <Modal
            visible={searchActive}
            animationType="fade"
            statusBarTranslucent
            onRequestClose={() => {
              setSearchActive(false);
              setSearchText('');
              setSuggestions([]);
            }}>
            <SafeAreaView
              style={{flex: 1, backgroundColor: '#F8FAFC'}}
              edges={['top', 'left', 'right']}>
              <AmbientMeshBackground variant="warm" />
              <View
                style={{
                  paddingHorizontal: 16,
                  paddingTop: 10,
                  paddingBottom: 10,
                }}>
                <PrismGlassCard accent="sky" radius={24} elevation="medium">
                  <View
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      paddingHorizontal: 10,
                      paddingVertical: 6,
                      gap: 8,
                    }}>
                    {isTV ? (
                      <TVFocusable
                        accessibilityLabel="Close search"
                        accessibilityRole="button"
                        hasTVPreferredFocus={true}
                        borderRadius={22}
                        focusScale={1.1}
                        onPress={() => {
                          setSearchActive(false);
                          setSearchText('');
                          setSuggestions([]);
                        }}
                        style={{
                          alignItems: 'center',
                          borderRadius: 22,
                          height: 44,
                          justifyContent: 'center',
                          width: 44,
                        }}>
                        <MaterialCommunityIcons
                          name="arrow-left"
                          size={24}
                          color="#0F172A"
                        />
                      </TVFocusable>
                    ) : (
                      <FluidPressable
                        accessibilityLabel="Close search"
                        accessibilityRole="button"
                        onPress={() => {
                          setSearchActive(false);
                          setSearchText('');
                          setSuggestions([]);
                        }}
                        sheenBorderRadius={20}
                        style={{
                          alignItems: 'center',
                          height: 40,
                          justifyContent: 'center',
                          width: 40,
                          borderRadius: 20,
                        }}>
                        <MaterialCommunityIcons
                          name="arrow-left"
                          size={24}
                          color="#0F172A"
                        />
                      </FluidPressable>
                    )}

                    <View style={{flex: 1}}>
                      <SearchField
                        ref={searchFieldRef}
                        value={searchText}
                        onChangeText={handleTextChange}
                        onSubmit={submitProviderSearch}
                        onClear={() => {
                          suppressSuggestionsRef.current = false;
                          setSearchText('');
                          setSuggestions([]);
                        }}
                        placeholder={`Search in ${provider.display_name}...`}
                      />
                    </View>

                    {isTV && searchText.length > 0 && (
                      <Pressable
                        accessibilityLabel="Clear search"
                        accessibilityRole="button"
                        onPress={() => {
                          suppressSuggestionsRef.current = false;
                          setSearchText('');
                          setSuggestions([]);
                        }}
                        style={({pressed}) => ({
                          alignItems: 'center',
                          height: 48,
                          justifyContent: 'center',
                          opacity: pressed ? 0.62 : 1,
                          width: 36,
                        })}>
                        <MaterialCommunityIcons
                          name="close"
                          size={22}
                          color={colors.onSurfaceVariant}
                        />
                      </Pressable>
                    )}
                  </View>
                </PrismGlassCard>
              </View>

              {/* Real-time Search Suggestions */}
              <View style={{flex: 1}}>
                <SearchSuggestions
                  suggestions={suggestions}
                  onSelectSuggestion={handleSelectSuggestion}
                  onFillSuggestion={handleFillSuggestion}
                />
              </View>
            </SafeAreaView>
          </Modal>
        </View>
      </GestureDetector>
    );
  },
);

Hero.displayName = 'Hero';

export default Hero;
