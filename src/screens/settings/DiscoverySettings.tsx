import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import {useFocusEffect, useNavigation} from '@react-navigation/native';
import React, {useCallback, useMemo, useRef, useState} from 'react';
import {
  ActivityIndicator,
  ScrollView,
  TextInput,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import {useFloatingTabBarInset} from '../../components/navigation/FloatingTabBarInsetContext';
import {TVFocusable} from '../../components/tv';
import {
  ALTSTREAM_BORDERS,
  ALTSTREAM_COLORS,
  ALTSTREAM_GLASS,
  ALTSTREAM_GRADIENTS,
  ALTSTREAM_SHADOWS,
  AmbientMeshBackground,
  FluidPressable,
  GlassSurface,
  PrismGlassCard,
} from '../../components/ui';
import AppText from '../../components/ui/Text';
import {
  clearAllDiscoveryCaches,
  testDiscoveryConnection,
  type DiscoveryTestResult,
} from '../../lib/discovery';
import {useVisibleInstalledProviders} from '../../lib/hooks/useVisibleProviders';
import {providerOrderKey} from '../../lib/providerOrder';
import type {DiscoveryMode} from '../../lib/storage';
import {isTV} from '../../lib/tv';
import {useTVFocusBorderColor} from '../../lib/tv/useTVFocusBorderColor';
import useDiscoveryStore from '../../lib/zustand/discoveryStore';

const MODE_OPTIONS: {
  key: DiscoveryMode;
  title: string;
  subtitle: string;
  icon: React.ComponentProps<typeof MaterialCommunityIcons>['name'];
  accent: string;
  accentBg: string;
  accentText: string;
}[] = [
  {
    key: 'auto',
    title: 'Auto (Zero-Setup • Built-in)',
    subtitle: 'Instant Movies, TV Series & Anime via Cinemeta, AniList & Jikan. No API keys needed.',
    icon: 'auto-fix',
    accent: ALTSTREAM_COLORS.accents.emerald,
    accentBg: ALTSTREAM_COLORS.accents.emeraldSoft,
    accentText: ALTSTREAM_COLORS.accents.emeraldDeep,
  },
  {
    key: 'tmdb',
    title: 'TMDB API',
    subtitle: 'Trending, popular movies & series, anime showcase & multi-search.',
    icon: 'movie-search-outline',
    accent: ALTSTREAM_COLORS.accents.sky,
    accentBg: ALTSTREAM_COLORS.accents.skySoft,
    accentText: ALTSTREAM_COLORS.accents.skyDeep,
  },
  {
    key: 'aiometadata',
    title: 'AIOMetadata Manifest',
    subtitle: 'Load custom Stremio-compatible manifest catalogs & metadata.',
    icon: 'compass-rose',
    accent: ALTSTREAM_COLORS.accents.cyan,
    accentBg: ALTSTREAM_COLORS.accents.cyanSoft,
    accentText: ALTSTREAM_COLORS.accents.cyanDeep,
  },
  {
    key: 'off',
    title: 'Off (Classic Provider)',
    subtitle: 'Browse catalogs directly from one selected Vega provider.',
    icon: 'television-classic',
    accent: ALTSTREAM_COLORS.text.secondary,
    accentBg: 'rgba(15, 23, 42, 0.08)',
    accentText: ALTSTREAM_COLORS.text.primary,
  },
];

const SettingsPressable = ({
  children,
  onPress,
  disabled,
  style,
  borderRadius = 16,
  focusBorderColor,
  accessibilityRole,
  accessibilityState,
  accessibilityLabel,
}: {
  children: React.ReactNode;
  onPress: () => void;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  borderRadius?: number;
  focusBorderColor?: string;
  accessibilityRole?: any;
  accessibilityState?: any;
  accessibilityLabel?: string;
}) => {
  if (isTV) {
    return (
      <TVFocusable
        registerScreenFocus={false}
        onPress={onPress}
        disabled={disabled}
        borderRadius={borderRadius}
        focusBorderColor={focusBorderColor}
        accessibilityRole={accessibilityRole}
        accessibilityState={accessibilityState}
        accessibilityLabel={accessibilityLabel}
        style={style}>
        {children}
      </TVFocusable>
    );
  }
  return (
    <FluidPressable
      onPress={onPress}
      disabled={disabled}
      hapticPreset="softSelect"
      sheenBorderRadius={borderRadius}
      accessibilityRole={accessibilityRole}
      accessibilityState={accessibilityState}
      accessibilityLabel={accessibilityLabel}
      style={style}>
      {children}
    </FluidPressable>
  );
};

const DiscoverySettings = () => {
  const navigation = useNavigation();
  const floatingTabBarInset = useFloatingTabBarInset();
  const focusBorderColor = useTVFocusBorderColor();
  const installedProviders = useVisibleInstalledProviders();
  const tmdbInputRef = useRef<TextInput>(null);
  const aioInputRef = useRef<TextInput>(null);

  const mode = useDiscoveryStore(state => state.mode);
  const tmdbApiKey = useDiscoveryStore(state => state.tmdbApiKey);
  const aioManifestUrl = useDiscoveryStore(state => state.aioManifestUrl);
  const priorityProviderKeys = useDiscoveryStore(
    state => state.priorityProviderKeys,
  );
  const setMode = useDiscoveryStore(state => state.setMode);
  const setTmdbApiKey = useDiscoveryStore(state => state.setTmdbApiKey);
  const setAioManifestUrl = useDiscoveryStore(
    state => state.setAioManifestUrl,
  );
  const togglePriorityProvider = useDiscoveryStore(
    state => state.togglePriorityProvider,
  );
  const movePriorityProvider = useDiscoveryStore(
    state => state.movePriorityProvider,
  );
  const syncFromStorage = useDiscoveryStore(state => state.syncFromStorage);

  const [tmdbDraft, setTmdbDraft] = useState(tmdbApiKey);
  const [aioDraft, setAioDraft] = useState(aioManifestUrl);
  const [showTmdbKey, setShowTmdbKey] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<DiscoveryTestResult | null>(
    null,
  );

  useFocusEffect(
    useCallback(() => {
      syncFromStorage();
      setTmdbDraft(useDiscoveryStore.getState().tmdbApiKey);
      setAioDraft(useDiscoveryStore.getState().aioManifestUrl);
    }, [syncFromStorage]),
  );

  const commitTmdb = useCallback(
    (nextVal?: string) => {
      const value = (nextVal !== undefined ? nextVal : tmdbDraft).trim();
      setTmdbApiKey(value);
      setTmdbDraft(value);
      clearAllDiscoveryCaches();
    },
    [setTmdbApiKey, tmdbDraft],
  );

  const commitAio = useCallback(
    (nextVal?: string) => {
      const value = (nextVal !== undefined ? nextVal : aioDraft).trim();
      setAioManifestUrl(value);
      setAioDraft(value);
      clearAllDiscoveryCaches();
    },
    [aioDraft, setAioManifestUrl],
  );

  const handleTestConnection = useCallback(() => {
    const cleanTmdb = tmdbDraft.trim();
    const cleanAio = aioDraft.trim();
    setTmdbApiKey(cleanTmdb);
    setAioManifestUrl(cleanAio);
    clearAllDiscoveryCaches();

    const targetMode: Exclude<DiscoveryMode, 'off'> =
      mode === 'auto'
        ? 'auto'
        : mode === 'tmdb'
          ? 'tmdb'
          : mode === 'aiometadata'
            ? 'aiometadata'
            : cleanTmdb && !cleanAio
              ? 'tmdb'
              : cleanAio
                ? 'aiometadata'
                : 'auto';

    setTesting(true);
    setTestResult(null);

    if (targetMode === 'auto') {
      testDiscoveryConnection('auto')
        .then(result => {
          setTestResult(result);
        })
        .catch((err: any) => {
          setTestResult({
            ok: false,
            message: err?.message || 'Built-in Auto connection test failed.',
          });
        })
        .then(() => {
          setTesting(false);
        });
      return;
    }

    if (targetMode === 'aiometadata') {
      testDiscoveryConnection('aiometadata', cleanAio)
        .then(async aioRes => {
          if (!aioRes.ok || !cleanTmdb) {
            setTestResult(aioRes);
            return;
          }
          const tmdbRes = await testDiscoveryConnection('tmdb', cleanTmdb);
          setTestResult({
            ok: aioRes.ok,
            message: tmdbRes.ok
              ? `${aioRes.message} Hybrid TMDB fallback verified.`
              : `${aioRes.message} (Hybrid TMDB note: ${tmdbRes.message})`,
          });
        })
        .catch((err: any) => {
          setTestResult({
            ok: false,
            message: err?.message || 'Connection test failed.',
          });
        })
        .then(() => {
          setTesting(false);
        });
      return;
    }

    testDiscoveryConnection('tmdb', cleanTmdb)
      .then(result => {
        setTestResult(result);
      })
      .catch((err: any) => {
        setTestResult({
          ok: false,
          message: err?.message || 'Connection test failed.',
        });
      })
      .then(() => {
        setTesting(false);
      });
  }, [aioDraft, mode, setAioManifestUrl, setTmdbApiKey, tmdbDraft]);

  const orderedProviders = useMemo(() => {
    const priorityRank = new Map(
      priorityProviderKeys.map((k, index) => [k, index]),
    );
    return [...installedProviders].sort((a, b) => {
      const keyA = providerOrderKey(a);
      const keyB = providerOrderKey(b);
      const rankA = priorityRank.get(keyA);
      const rankB = priorityRank.get(keyB);
      if (rankA !== undefined && rankB !== undefined) return rankA - rankB;
      if (rankA !== undefined) return -1;
      if (rankB !== undefined) return 1;
      return a.display_name.localeCompare(b.display_name);
    });
  }, [installedProviders, priorityProviderKeys]);

  return (
    <View style={{flex: 1, backgroundColor: ALTSTREAM_COLORS.canvas.alabaster}}>
      <AmbientMeshBackground variant="sky" />
      <ScrollView
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          paddingHorizontal: 18,
          paddingTop: 12,
          paddingBottom: 48 + floatingTabBarInset,
          gap: 18,
        }}>
        {/* Top Bar */}
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}>
          <View style={{flexDirection: 'row', alignItems: 'center', gap: 12}}>
            {isTV ? (
              <TVFocusable
                accessibilityRole="button"
                accessibilityLabel="Back"
                onPress={() => navigation.goBack()}
                focusBorderColor={focusBorderColor}
                borderRadius={20}
                style={{
                  width: 40,
                  height: 40,
                  borderRadius: 20,
                  backgroundColor: ALTSTREAM_GLASS.surfaceElevated,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}>
                <MaterialCommunityIcons
                  name="arrow-left"
                  size={22}
                  color={ALTSTREAM_COLORS.text.primary}
                />
              </TVFocusable>
            ) : (
              <FluidPressable
                accessibilityRole="button"
                accessibilityLabel="Back"
                sheenBorderRadius={20}
                onPress={() => navigation.goBack()}
                hapticPreset="lightTap"
                style={{
                  width: 40,
                  height: 40,
                  borderRadius: 20,
                  backgroundColor: ALTSTREAM_GLASS.surfaceElevated,
                  borderWidth: 1,
                  borderColor: ALTSTREAM_BORDERS.hairlineWhite,
                  alignItems: 'center',
                  justifyContent: 'center',
                  ...ALTSTREAM_SHADOWS.soft,
                }}>
                <MaterialCommunityIcons
                  name="arrow-left"
                  size={21}
                  color={ALTSTREAM_COLORS.text.primary}
                />
              </FluidPressable>
            )}
            <View>
              <AppText
                role="headlineSmallEmphasized"
                style={{color: ALTSTREAM_COLORS.text.primary, fontWeight: '800'}}>
                Unified Discovery
              </AppText>
              <AppText
                role="bodySmall"
                style={{color: ALTSTREAM_COLORS.text.secondary}}>
                Browse catalogs globally, stream from any installed provider
              </AppText>
            </View>
          </View>
        </View>

        {/* Mode Selector */}
        <View style={{gap: 10}}>
          <AppText
            role="labelLarge"
            style={{color: ALTSTREAM_COLORS.text.secondary, fontWeight: '700'}}>
            Discovery Source
          </AppText>
          <PrismGlassCard
            accent="sky"
            radius={24}
            elevation="soft">
            <View style={{padding: 10, gap: 8}}>
            {MODE_OPTIONS.map(option => {
              const selected = mode === option.key;
              return (
                <SettingsPressable
                  key={option.key}
                  onPress={() => {
                    commitTmdb();
                    commitAio();
                    setMode(option.key);
                    setTestResult(null);
                  }}
                  borderRadius={18}
                  focusBorderColor={focusBorderColor}
                  accessibilityRole="radio"
                  accessibilityState={{selected}}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 12,
                    padding: 12,
                    borderRadius: 18,
                    backgroundColor: selected
                      ? option.accentBg
                      : 'rgba(248, 250, 252, 0.7)',
                    borderWidth: 1,
                    borderColor: selected
                      ? option.accent
                      : ALTSTREAM_BORDERS.subtleSlate,
                  }}>
                  <View
                    style={{
                      width: 40,
                      height: 40,
                      borderRadius: 20,
                      backgroundColor: 'rgba(255, 255, 255, 0.92)',
                      alignItems: 'center',
                      justifyContent: 'center',
                      borderWidth: 1,
                      borderColor: selected
                        ? option.accent
                        : ALTSTREAM_BORDERS.subtleSlate,
                    }}>
                    <MaterialCommunityIcons
                      name={option.icon}
                      size={21}
                      color={selected ? option.accentText : ALTSTREAM_COLORS.text.secondary}
                    />
                  </View>
                  <View style={{flex: 1}}>
                    <AppText
                      role="titleSmall"
                      style={{
                        color: ALTSTREAM_COLORS.text.primary,
                        fontWeight: '800',
                      }}>
                      {option.title}
                    </AppText>
                    <AppText
                      role="bodySmall"
                      style={{
                        color: ALTSTREAM_COLORS.text.secondary,
                        marginTop: 2,
                      }}>
                      {option.subtitle}
                    </AppText>
                  </View>
                  <MaterialCommunityIcons
                    name={selected ? 'check-circle' : 'circle-outline'}
                    size={22}
                    color={selected ? option.accent : ALTSTREAM_COLORS.text.muted}
                  />
                </SettingsPressable>
              );
            })}
            </View>
          </PrismGlassCard>
        </View>

        {/* Credentials & Manifest Input */}
        <View style={{gap: 10}}>
          <AppText
            role="labelLarge"
            style={{color: ALTSTREAM_COLORS.text.secondary, fontWeight: '700'}}>
            Credentials & Manifest
          </AppText>
          <GlassSurface
            tone="elevated"
            radius={24}
            shadowTone="soft"
            contentStyle={{padding: 16, gap: 16}}>
            {/* TMDB Input */}
            <View style={{gap: 6}}>
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                }}>
                <AppText
                  role="labelLarge"
                  style={{color: ALTSTREAM_COLORS.text.primary, fontWeight: '700'}}>
                  TMDB API Key / v4 Read Access Token
                </AppText>
                {tmdbDraft.length > 0 ? (
                  <SettingsPressable
                    onPress={() => commitTmdb('')}
                    borderRadius={999}
                    focusBorderColor={focusBorderColor}
                    accessibilityRole="button"
                    accessibilityLabel="Clear TMDB API key"
                    style={{
                      paddingHorizontal: 10,
                      paddingVertical: 4,
                      borderRadius: 999,
                      backgroundColor: ALTSTREAM_COLORS.accents.coralSoft,
                    }}>
                    <AppText
                      role="labelSmall"
                      style={{
                        color: ALTSTREAM_COLORS.accents.coralDeep,
                        fontWeight: '700',
                      }}>
                      Clear
                    </AppText>
                  </SettingsPressable>
                ) : null}
              </View>
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 8,
                }}>
                {isTV ? (
                  <TVFocusable
                    registerScreenFocus={false}
                    onPress={() => tmdbInputRef.current?.focus()}
                    borderRadius={16}
                    focusBorderColor={focusBorderColor}
                    accessibilityRole="button"
                    accessibilityLabel="Edit TMDB API Key"
                    style={{
                      flex: 1,
                      flexDirection: 'row',
                      alignItems: 'center',
                      backgroundColor: 'rgba(248, 250, 252, 0.92)',
                      borderRadius: 16,
                      borderWidth: 1,
                      borderColor: ALTSTREAM_BORDERS.sky,
                      paddingHorizontal: 12,
                    }}>
                    <MaterialCommunityIcons
                      name="key-variant"
                      size={18}
                      color={ALTSTREAM_COLORS.accents.skyDeep}
                    />
                    <TextInput
                      ref={tmdbInputRef}
                      value={tmdbDraft}
                      onChangeText={setTmdbDraft}
                      onBlur={() => commitTmdb()}
                      onSubmitEditing={() => commitTmdb()}
                      placeholder="Enter v3 API Key or Bearer Read Token"
                      placeholderTextColor={ALTSTREAM_COLORS.text.muted}
                      secureTextEntry={!showTmdbKey}
                      autoCapitalize="none"
                      autoCorrect={false}
                      style={{
                        flex: 1,
                        color: ALTSTREAM_COLORS.text.primary,
                        fontSize: 13,
                        paddingHorizontal: 10,
                        paddingVertical: 12,
                      }}
                    />
                  </TVFocusable>
                ) : (
                  <View
                    style={{
                      flex: 1,
                      flexDirection: 'row',
                      alignItems: 'center',
                      backgroundColor: 'rgba(248, 250, 252, 0.92)',
                      borderRadius: 16,
                      borderWidth: 1,
                      borderColor: ALTSTREAM_BORDERS.sky,
                      paddingHorizontal: 12,
                    }}>
                    <MaterialCommunityIcons
                      name="key-variant"
                      size={18}
                      color={ALTSTREAM_COLORS.accents.skyDeep}
                    />
                    <TextInput
                      ref={tmdbInputRef}
                      value={tmdbDraft}
                      onChangeText={setTmdbDraft}
                      onBlur={() => commitTmdb()}
                      onSubmitEditing={() => commitTmdb()}
                      placeholder="Enter v3 API Key or Bearer Read Token"
                      placeholderTextColor={ALTSTREAM_COLORS.text.muted}
                      secureTextEntry={!showTmdbKey}
                      autoCapitalize="none"
                      autoCorrect={false}
                      style={{
                        flex: 1,
                        color: ALTSTREAM_COLORS.text.primary,
                        fontSize: 13,
                        paddingHorizontal: 10,
                        paddingVertical: 12,
                      }}
                    />
                  </View>
                )}
                <SettingsPressable
                  onPress={() => setShowTmdbKey(prev => !prev)}
                  borderRadius={16}
                  focusBorderColor={focusBorderColor}
                  accessibilityRole="button"
                  accessibilityLabel={showTmdbKey ? 'Hide TMDB key' : 'Show TMDB key'}
                  style={{
                    width: 44,
                    height: 44,
                    borderRadius: 16,
                    backgroundColor: 'rgba(248, 250, 252, 0.92)',
                    borderWidth: 1,
                    borderColor: ALTSTREAM_BORDERS.sky,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}>
                  <MaterialCommunityIcons
                    name={showTmdbKey ? 'eye-off-outline' : 'eye-outline'}
                    size={19}
                    color={ALTSTREAM_COLORS.text.secondary}
                  />
                </SettingsPressable>
              </View>
            </View>

            {/* AIOMetadata Manifest URL Input */}
            <View style={{gap: 6}}>
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                }}>
                <AppText
                  role="labelLarge"
                  style={{color: ALTSTREAM_COLORS.text.primary, fontWeight: '700'}}>
                  AIOMetadata Manifest URL
                </AppText>
                {aioDraft.length > 0 ? (
                  <SettingsPressable
                    onPress={() => commitAio('')}
                    borderRadius={999}
                    focusBorderColor={focusBorderColor}
                    accessibilityRole="button"
                    accessibilityLabel="Clear AIOMetadata manifest URL"
                    style={{
                      paddingHorizontal: 10,
                      paddingVertical: 4,
                      borderRadius: 999,
                      backgroundColor: ALTSTREAM_COLORS.accents.coralSoft,
                    }}>
                    <AppText
                      role="labelSmall"
                      style={{
                        color: ALTSTREAM_COLORS.accents.coralDeep,
                        fontWeight: '700',
                      }}>
                      Clear
                    </AppText>
                  </SettingsPressable>
                ) : null}
              </View>
              {isTV ? (
                <TVFocusable
                  registerScreenFocus={false}
                  onPress={() => aioInputRef.current?.focus()}
                  borderRadius={16}
                  focusBorderColor={focusBorderColor}
                  accessibilityRole="button"
                  accessibilityLabel="Edit AIOMetadata Manifest URL"
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    backgroundColor: 'rgba(248, 250, 252, 0.92)',
                    borderRadius: 16,
                    borderWidth: 1,
                    borderColor: ALTSTREAM_BORDERS.emerald,
                    paddingHorizontal: 12,
                  }}>
                  <MaterialCommunityIcons
                    name="link-variant"
                    size={18}
                    color={ALTSTREAM_COLORS.accents.emeraldDeep}
                  />
                  <TextInput
                    ref={aioInputRef}
                    value={aioDraft}
                    onChangeText={setAioDraft}
                    onBlur={() => commitAio()}
                    onSubmitEditing={() => commitAio()}
                    placeholder="https://.../stremio/.../manifest.json"
                    placeholderTextColor={ALTSTREAM_COLORS.text.muted}
                    autoCapitalize="none"
                    autoCorrect={false}
                    keyboardType="url"
                    style={{
                      flex: 1,
                      color: ALTSTREAM_COLORS.text.primary,
                      fontSize: 13,
                      paddingHorizontal: 10,
                      paddingVertical: 12,
                    }}
                  />
                </TVFocusable>
              ) : (
                <View
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    backgroundColor: 'rgba(248, 250, 252, 0.92)',
                    borderRadius: 16,
                    borderWidth: 1,
                    borderColor: ALTSTREAM_BORDERS.emerald,
                    paddingHorizontal: 12,
                  }}>
                  <MaterialCommunityIcons
                    name="link-variant"
                    size={18}
                    color={ALTSTREAM_COLORS.accents.emeraldDeep}
                  />
                  <TextInput
                    ref={aioInputRef}
                    value={aioDraft}
                    onChangeText={setAioDraft}
                    onBlur={() => commitAio()}
                    onSubmitEditing={() => commitAio()}
                    placeholder="https://.../stremio/.../manifest.json"
                    placeholderTextColor={ALTSTREAM_COLORS.text.muted}
                    autoCapitalize="none"
                    autoCorrect={false}
                    keyboardType="url"
                    style={{
                      flex: 1,
                      color: ALTSTREAM_COLORS.text.primary,
                      fontSize: 13,
                      paddingHorizontal: 10,
                      paddingVertical: 12,
                    }}
                  />
                </View>
              )}
            </View>

            {/* Test Connection Button & Status Pill */}
            <View style={{gap: 10}}>
              <SettingsPressable
                onPress={handleTestConnection}
                disabled={testing}
                borderRadius={999}
                focusBorderColor={focusBorderColor}
                accessibilityRole="button"
                accessibilityLabel="Test Connection"
                style={{
                  borderRadius: 999,
                  overflow: 'hidden',
                  borderWidth: 1,
                  borderColor: 'rgba(255, 255, 255, 0.72)',
                  ...ALTSTREAM_SHADOWS.sky,
                }}>
                <LinearGradient
                  colors={[...ALTSTREAM_GRADIENTS.ocean.colors]}
                  start={{x: 0, y: 0}}
                  end={{x: 1, y: 0}}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 8,
                    paddingVertical: 12,
                    paddingHorizontal: 18,
                  }}>
                  {testing ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <MaterialCommunityIcons
                      name="lan-check"
                      size={19}
                      color="#FFFFFF"
                    />
                  )}
                  <AppText
                    role="labelLargeEmphasized"
                    style={{color: '#FFFFFF', fontWeight: '800'}}>
                    {testing ? 'Testing Connection...' : 'Test Connection'}
                  </AppText>
                </LinearGradient>
              </SettingsPressable>

              {testResult ? (
                <View
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 8,
                    paddingHorizontal: 14,
                    paddingVertical: 10,
                    borderRadius: 16,
                    backgroundColor: testResult.ok
                      ? ALTSTREAM_COLORS.accents.emeraldSoft
                      : ALTSTREAM_COLORS.accents.coralSoft,
                    borderWidth: 1,
                    borderColor: testResult.ok
                      ? 'rgba(16, 185, 129, 0.4)'
                      : 'rgba(244, 63, 94, 0.4)',
                  }}>
                  <MaterialCommunityIcons
                    name={testResult.ok ? 'check-circle' : 'alert-circle'}
                    size={18}
                    color={
                      testResult.ok
                        ? ALTSTREAM_COLORS.accents.emeraldDeep
                        : ALTSTREAM_COLORS.accents.coralDeep
                    }
                  />
                  <AppText
                    role="bodySmall"
                    style={{
                      flex: 1,
                      color: testResult.ok
                        ? ALTSTREAM_COLORS.accents.emeraldDeep
                        : ALTSTREAM_COLORS.accents.coralDeep,
                      fontWeight: '700',
                    }}>
                    {testResult.message}
                  </AppText>
                </View>
              ) : null}

              <AppText
                role="labelSmall"
                style={{
                  color: ALTSTREAM_COLORS.text.muted,
                  lineHeight: 16,
                }}>
                TMDB mode works standalone with an empty manifest URL. Adding both enables automatic TMDB hybrid fallback for missing episode stills, cast, and synopses.
              </AppText>
            </View>
          </GlassSurface>
        </View>

        {/* Priority Providers */}
        <View style={{gap: 10}}>
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
            }}>
            <AppText
              role="labelLarge"
              style={{color: ALTSTREAM_COLORS.text.secondary, fontWeight: '700'}}>
              Priority Providers
            </AppText>
            <View
              style={{
                paddingHorizontal: 10,
                paddingVertical: 3,
                borderRadius: 999,
                backgroundColor: ALTSTREAM_COLORS.accents.amberSoft,
                borderWidth: 1,
                borderColor: 'rgba(245, 158, 11, 0.35)',
              }}>
              <AppText
                role="labelSmall"
                style={{
                  color: ALTSTREAM_COLORS.accents.amberDeep,
                  fontWeight: '700',
                }}>
                {priorityProviderKeys.length} starred
              </AppText>
            </View>
          </View>
          <GlassSurface
            tone="elevated"
            radius={24}
            shadowTone="soft"
            contentStyle={{padding: 12, gap: 8}}>
            {orderedProviders.length === 0 ? (
              <AppText
                role="bodyMedium"
                style={{
                  color: ALTSTREAM_COLORS.text.secondary,
                  textAlign: 'center',
                  paddingVertical: 14,
                }}>
                Install providers in Provider Manager to prioritize them here.
              </AppText>
            ) : (
              orderedProviders.map(provider => {
                const key = providerOrderKey(provider);
                const priorityIdx = priorityProviderKeys.indexOf(key);
                const isPriority = priorityIdx !== -1;
                return (
                  <View
                    key={key}
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 10,
                      paddingHorizontal: 12,
                      paddingVertical: 10,
                      borderRadius: 16,
                      backgroundColor: isPriority
                        ? ALTSTREAM_COLORS.accents.amberSoft
                        : 'rgba(248, 250, 252, 0.85)',
                      borderWidth: 1,
                      borderColor: isPriority
                        ? 'rgba(245, 158, 11, 0.42)'
                        : ALTSTREAM_BORDERS.subtleSlate,
                    }}>
                    <SettingsPressable
                      onPress={() => togglePriorityProvider(key)}
                      borderRadius={18}
                      focusBorderColor={focusBorderColor}
                      accessibilityRole="button"
                      accessibilityLabel={
                        isPriority
                          ? `Unstar ${provider.display_name}`
                          : `Prioritize ${provider.display_name}`
                      }
                      style={{
                        width: 36,
                        height: 36,
                        borderRadius: 18,
                        backgroundColor: 'rgba(255, 255, 255, 0.92)',
                        alignItems: 'center',
                        justifyContent: 'center',
                        borderWidth: 1,
                        borderColor: isPriority
                          ? 'rgba(245, 158, 11, 0.45)'
                          : ALTSTREAM_BORDERS.subtleSlate,
                      }}>
                      <MaterialCommunityIcons
                        name={isPriority ? 'star' : 'star-outline'}
                        size={20}
                        color={
                          isPriority
                            ? ALTSTREAM_COLORS.accents.amber
                            : ALTSTREAM_COLORS.text.muted
                        }
                      />
                    </SettingsPressable>
                    <View style={{flex: 1}}>
                      <AppText
                        role="titleSmall"
                        numberOfLines={1}
                        style={{
                          color: ALTSTREAM_COLORS.text.primary,
                          fontWeight: '700',
                        }}>
                        {provider.display_name}
                      </AppText>
                      <AppText
                        role="labelSmall"
                        numberOfLines={1}
                        style={{color: ALTSTREAM_COLORS.text.secondary}}>
                        {isPriority
                          ? `Priority #${priorityIdx + 1} · Searched first`
                          : 'Standard search order'}
                      </AppText>
                    </View>
                    {isPriority && priorityProviderKeys.length > 1 ? (
                      <View style={{flexDirection: 'row', gap: 4}}>
                        <SettingsPressable
                          onPress={() => movePriorityProvider(key, 'up')}
                          disabled={priorityIdx === 0}
                          borderRadius={15}
                          focusBorderColor={focusBorderColor}
                          accessibilityRole="button"
                          accessibilityLabel={`Move ${provider.display_name} up`}
                          style={{
                            width: 30,
                            height: 30,
                            borderRadius: 15,
                            backgroundColor: 'rgba(255, 255, 255, 0.9)',
                            alignItems: 'center',
                            justifyContent: 'center',
                            opacity: priorityIdx === 0 ? 0.35 : 1,
                          }}>
                          <MaterialCommunityIcons
                            name="chevron-up"
                            size={18}
                            color={ALTSTREAM_COLORS.text.primary}
                          />
                        </SettingsPressable>
                        <SettingsPressable
                          onPress={() => movePriorityProvider(key, 'down')}
                          disabled={priorityIdx === priorityProviderKeys.length - 1}
                          borderRadius={15}
                          focusBorderColor={focusBorderColor}
                          accessibilityRole="button"
                          accessibilityLabel={`Move ${provider.display_name} down`}
                          style={{
                            width: 30,
                            height: 30,
                            borderRadius: 15,
                            backgroundColor: 'rgba(255, 255, 255, 0.9)',
                            alignItems: 'center',
                            justifyContent: 'center',
                            opacity:
                              priorityIdx === priorityProviderKeys.length - 1
                                ? 0.35
                                : 1,
                          }}>
                          <MaterialCommunityIcons
                            name="chevron-down"
                            size={18}
                            color={ALTSTREAM_COLORS.text.primary}
                          />
                        </SettingsPressable>
                      </View>
                    ) : null}
                  </View>
                );
              })
            )}
          </GlassSurface>
        </View>
      </ScrollView>
    </View>
  );
};

export default DiscoverySettings;
