import {useFocusEffect} from '@react-navigation/native';
import React, {useState, useEffect, useMemo, useCallback, useRef} from 'react';
import {
  ActivityIndicator,
  BackHandler,
  FlatList,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  findNodeHandle,
  useWindowDimensions,
} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import {useIsFocused} from '@react-navigation/native';
import {NativeStackScreenProps} from '@react-navigation/native-stack';
import {SettingsStackParamList} from '../../App';
import {MaterialCommunityIcons, FontAwesome6} from '@expo/vector-icons';
import useContentStore from '../../lib/zustand/contentStore';
import {
  extensionStorage,
  ProviderExtension,
  ProviderSource,
} from '../../lib/storage/extensionStorage';
import {extensionManager} from '../../lib/services/ExtensionManager';
import {
  updateProvidersService,
  UpdateInfo,
} from '../../lib/services/UpdateProviders';
import ReactNativeHapticFeedback from 'react-native-haptic-feedback';
import {settingsStorage} from '../../lib/storage';
import ProviderSourceManager from './components/ProviderSourceManager';
import ProviderCard, {ProviderTestStatus} from './components/ProviderCard';
import {isProviderVisible} from '../../lib/hooks/useVisibleProviders';
import {deprecatedProviderKeys} from '../../lib/providers/deprecatedProviders';
import useNavigationPreferencesStore from '../../lib/zustand/navigationPreferencesStore';
import {
  ProviderDiagnosticError,
  testProvider,
} from '../../lib/services/providerDiagnostics';
import AppDialog, {
  AppDialogAction,
  AppDialogVariant,
} from '../../components/AppDialog';
import ProviderTestProgressDialog, {
  ProviderTestStepState,
} from '../../components/ProviderTestProgressDialog';
import ProviderSettingsModal from './components/ProviderSettingsModal';
import type {ProviderDiagnosticProgress} from '../../lib/services/providerDiagnostics';
import {AmbientMeshBackground, BouncyPressable} from '../../components/ui';
import {
  ALTSTREAM_BORDERS,
  ALTSTREAM_COLORS,
  ALTSTREAM_SHADOWS,
} from '../../components/ui/altstreamTheme';
import {PrismGlassCard, haptics} from '../../components/ui';
import AppText from '../../components/ui/Text';
import {useM3Colors} from '../../theme/M3PaletteContext';
import {TVFocusable, TVFocusGuide} from '../../components/tv';
import {isTV} from '../../lib/tv';
import useTVNavigationStore from '../../lib/zustand/tvNavigationStore';
import {useFloatingTabBarInset} from '../../components/navigation/FloatingTabBarInsetContext';
import {showPrismToast} from '../../lib/zustand/prismToastStore';

type Props = NativeStackScreenProps<SettingsStackParamList, 'Extensions'>;

interface DialogState {
  title: string;
  message: string;
  variant: AppDialogVariant;
  actions?: AppDialogAction[];
}

interface ProviderTestState {
  providerName: string;
  steps: ProviderTestStepState;
  resultMessage?: string;
}

const createProviderTestSteps = (): ProviderTestStepState => ({
  catalog: 'pending',
  posts: 'pending',
  metadata: 'pending',
  playback: 'pending',
  streams: 'pending',
});

const isSameProvider = (
  left: ProviderExtension | undefined,
  right: ProviderExtension,
) =>
  left?.value === right.value && left.source?.author === right.source?.author;

const providerListKey = (item: ProviderExtension) =>
  (item.source?.author || '') + ':' + item.value;

const Extensions = ({navigation, route}: Props) => {
  const isScreenFocused = useIsFocused();
  const backButtonRef = useRef<View>(null);
  const backFocusHandleRef = useRef<number | null>(null);
  const registerBackFocus = useCallback(() => {
    if (!isTV || !isScreenFocused) return;
    const handle = findNodeHandle(backButtonRef.current);
    if (handle) {
      backFocusHandleRef.current = handle;
      useTVNavigationStore.getState().setActiveScreenFocusHandle(handle);
    }
  }, [isScreenFocused]);

  useEffect(() => {
    registerBackFocus();
    return () => {
      const store = useTVNavigationStore.getState();
      if (store.activeScreenFocusHandle === backFocusHandleRef.current) {
        store.setActiveScreenFocusHandle(null);
      }
    };
  }, [registerBackFocus]);
  const colors = useM3Colors();
  const {width: windowWidth} = useWindowDimensions();
  const tvGridColumns = windowWidth >= 1220 ? 3 : 2;
  const primary = colors.primary;
  const activeExtensionProvider = useContentStore(state => state.provider);
  const setActiveExtensionProvider = useContentStore(
    state => state.setProvider,
  );
  const installedProviders = useContentStore(state => state.installedProviders);
  const hideAdultProviders = useNavigationPreferencesStore(state => state.hideAdultProviders);
  const availableProviders = useContentStore(state => state.availableProviders);
  const setInstalledProviders = useContentStore(
    state => state.setInstalledProviders,
  );
  const setAvailableProviders = useContentStore(
    state => state.setAvailableProviders,
  );
  const [installingProvider, setInstallingProvider] = useState<string | null>(
    null,
  );
  const [updatingProvider, setUpdatingProvider] = useState<string | null>(null);
  const [updateInfos, setUpdateInfos] = useState<UpdateInfo[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [isAtTop, setIsAtTop] = useState(true);
  const [dialog, setDialog] = useState<DialogState | null>(null);
  const [providerTest, setProviderTest] = useState<ProviderTestState | null>(
    null,
  );
  const testAbortControllerRef = useRef<AbortController | null>(null);
  const activeTestProviderKeyRef = useRef<string | null>(null);

  useEffect(() => {
    return () => {
      testAbortControllerRef.current?.abort();
    };
  }, []);
  const [settingsProvider, setSettingsProvider] =
    useState<ProviderExtension | null>(null);
  const [providerTestStatuses, setProviderTestStatuses] = useState<
    Record<string, ProviderTestStatus>
  >({});
  const [activeSourceAuthor, setActiveSourceAuthor] = useState<string>(
    extensionStorage.getProviderSource()?.author || '',
  );
  const [providerTab, setProviderTab] = useState<'available' | 'installed'>(
    'available',
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedKeys, setSelectedKeys] = useState<Set<string>>(() => new Set());
  const [batchInstallingKeys, setBatchInstallingKeys] = useState<Set<string>>(
    () => new Set(),
  );
  const [batchProgress, setBatchProgress] = useState<{
    done: number;
    total: number;
  } | null>(null);
  const floatingTabBarInset = useFloatingTabBarInset();
  const [deprecatedKeys, setDeprecatedKeys] = useState<Set<string>>(new Set());
  const showDialog = (
    title: string,
    message: string,
    variant: AppDialogVariant = 'info',
    actions?: AppDialogAction[],
  ) => setDialog({title, message, variant, actions});

  const exitSelectionMode = useCallback(() => {
    setSelectionMode(false);
    setSelectedKeys(new Set());
  }, []);

  const goBackToSettings = useCallback(() => {
    if (selectionMode) {
      exitSelectionMode();
      return;
    }
    if (navigation?.canGoBack?.()) {
      navigation.goBack();
    } else {
      navigation.navigate('Settings');
    }
  }, [exitSelectionMode, navigation, selectionMode]);

  // Register only while this screen is focused. A hidden screen in a
  // mounted tab or stack must not swallow back presses.
  useFocusEffect(
    useCallback(() => {
      const backSub = BackHandler.addEventListener('hardwareBackPress', () => {
        goBackToSettings();
        return true;
      });
      return () => backSub.remove();
    }, [goBackToSettings]),
  );

  // Load providers immediately on component mount (synchronous 0ms load)
  useEffect(() => {
    const initialSource = extensionStorage.getProviderSource();
    const initialAuthor = initialSource?.author || '';
    setActiveSourceAuthor(initialAuthor);
    loadProviders(initialAuthor);

    const initializeExtensions = async () => {
      try {
        await extensionManager.initialize();
        const currentSource = extensionStorage.getProviderSource();
        const author = currentSource?.author || '';
        if (author !== initialAuthor) {
          setActiveSourceAuthor(author);
          loadProviders(author);
        }
        await checkForUpdates(false);

        // Fetch latest providers in background if cache is empty
        const cachedAvailable = author
          ? extensionStorage.getAvailableProviders(author)
          : [];
        if (author && cachedAvailable.length === 0) {
          await refreshProviders(author);
        }
      } catch (error) {
        console.warn('Background extensions initialization error:', error);
      }
    };

    initializeExtensions();
  }, []);

  const loadProviders = (author?: string) => {
    const selectedAuthor =
      author || extensionStorage.getProviderSource()?.author || '';
    const installed = extensionStorage.getInstalledProviders() || [];
    const available = selectedAuthor
      ? extensionStorage.getAvailableProviders(selectedAuthor)
      : [];
    setInstalledProviders(installed);
    setAvailableProviders(available.filter(item => item && !item.disabled));
    // The manifest keeps disabled providers, so an installed one can still be
    // recognised as withdrawn by its author.
    setDeprecatedKeys(deprecatedProviderKeys(available, selectedAuthor));
    setActiveSourceAuthor(selectedAuthor);
  };

  const checkForUpdates = async (force = true) => {
    const source = extensionStorage.getProviderSource();
    if (!source) {
      setUpdateInfos([]);
      return;
    }

    try {
      const updates = await updateProvidersService.checkForUpdatesManual(force);
      setUpdateInfos(updates);
    } catch (error) {
      console.error('Error checking for updates:', error);
    }
  };

  const handleUpdateProvider = async (provider: ProviderExtension) => {
    if (!provider || !provider.value) {
      showDialog('Error', 'Invalid provider data', 'error');
      return;
    }

    if (settingsStorage.isHapticFeedbackEnabled()) {
      ReactNativeHapticFeedback.trigger('effectClick', {
        enableVibrateFallback: true,
        ignoreAndroidSystemSettings: false,
      });
    }

    const providerKey = `${provider.source?.author || ''}:${provider.value}`;
    setUpdatingProvider(providerKey);
    try {
      const success = await updateProvidersService.updateProvider(provider, {throwOnError: true});
      if (success) {
        loadProviders();
        await checkForUpdates();

        // Update the active provider if it was the one being updated
        if (
          activeExtensionProvider?.value === provider.value &&
          activeExtensionProvider?.source?.author === provider.source?.author
        ) {
          setActiveExtensionProvider(provider);
        }
      } else {
        showDialog(
          'Error',
          'Failed to update provider. Please try again.',
          'error',
        );
      }
    } catch (error) {
      console.error('Update error:', error);
      showDialog(
        'Error',
        error instanceof Error
          ? error.message
          : 'Failed to update provider. Please try again.',
        'error',
      );
    } finally {
      setUpdatingProvider(null);
    }
  };

  const handleInstallProvider = async (provider: ProviderExtension) => {
    if (!provider || !provider.value) {
      showDialog('Error', 'Invalid provider data', 'error');
      return;
    }

    if (settingsStorage.isHapticFeedbackEnabled()) {
      ReactNativeHapticFeedback.trigger('effectClick', {
        enableVibrateFallback: true,
        ignoreAndroidSystemSettings: false,
      });
    }

    const providerKey = `${provider.source?.author || ''}:${provider.value}`;
    setInstallingProvider(providerKey);
    try {
      await extensionManager.installProvider(provider);
      loadProviders();

      const refreshedInstalledProviders =
        extensionStorage.getInstalledProviders() || [];
      setInstalledProviders(refreshedInstalledProviders);

      // Keep the current provider active. Switching here can immediately run
      // newly downloaded provider code in mounted screens and block the UI.
      // Read after the download so concurrent installs cannot act on a stale
      // provider captured when their handlers started.
      const currentProvider = useContentStore.getState().provider;
      const currentProviderIsInstalled = refreshedInstalledProviders.some(
        installedProvider => isSameProvider(installedProvider, currentProvider),
      );
      const installedSameValueFromAnotherSource =
        currentProvider?.value === provider.value &&
        currentProvider.source?.author !== provider.source?.author;

      if (
        !currentProvider?.value ||
        !currentProviderIsInstalled ||
        installedSameValueFromAnotherSource
      ) {
        setActiveExtensionProvider(provider);
      }
    } catch (error) {
      console.error('Installation error:', error);
      showDialog(
        'Error',
        error instanceof Error
          ? error.message
          : 'Failed to install provider. Please try again.',
        'error',
      );
    } finally {
      setInstallingProvider(null);
    }
  };
  const handleUninstallProvider = (provider: ProviderExtension) => {
    if (!provider || !provider.value) {
      showDialog('Error', 'Invalid provider data', 'error');
      return;
    }

    showDialog(
      'Uninstall Provider',
      `Are you sure you want to uninstall ${
        provider.display_name || 'this provider'
      }?`,
      'warning',
      [
        {label: 'Cancel'},
        {
          label: 'Uninstall',
          variant: 'destructive',
          testID: `confirm-uninstall-${provider.value}`,
          onPress: () => {
            extensionStorage.uninstallProvider(
              provider.value,
              provider.source?.author,
            );
            loadProviders();
            setInstalledProviders(
              extensionStorage.getInstalledProviders() || [],
            );

            // If this was the active provider, clear it
            if (
              activeExtensionProvider?.value === provider?.value &&
              activeExtensionProvider?.source?.author ===
                provider?.source?.author
            ) {
              setActiveExtensionProvider(
                extensionStorage.getInstalledProviders()[0] || {
                  value: '',
                  display_name: '',
                  source: {author: '', url: ''},
                  type: '',
                  version: '',
                },
              );
            }
          },
        },
      ],
    );
  };
  const handleSetActiveProvider = (provider: ProviderExtension) => {
    if (!provider || !provider.value) {
      showDialog('Error', 'Invalid provider data', 'error');
      return;
    }

    if (settingsStorage.isHapticFeedbackEnabled()) {
      ReactNativeHapticFeedback.trigger('effectClick', {
        enableVibrateFallback: true,
        ignoreAndroidSystemSettings: false,
      });
    }
    setActiveExtensionProvider(provider);
  };

  const handleCloseProviderTest = useCallback(() => {
    if (testAbortControllerRef.current) {
      testAbortControllerRef.current.abort();
      testAbortControllerRef.current = null;
    }
    if (activeTestProviderKeyRef.current) {
      const key = activeTestProviderKeyRef.current;
      setProviderTestStatuses(current => {
        if (current[key] === 'testing') {
          const next = {...current};
          delete next[key];
          return next;
        }
        return current;
      });
      activeTestProviderKeyRef.current = null;
    }
    setProviderTest(null);
  }, []);

  const handleTestProvider = async (provider: ProviderExtension) => {
    testAbortControllerRef.current?.abort();
    const controller = new AbortController();
    testAbortControllerRef.current = controller;

    const providerKey = `${provider.source?.author || ''}:${provider.value}`;
    activeTestProviderKeyRef.current = providerKey;
    setProviderTestStatuses(current => ({
      ...current,
      [providerKey]: 'testing',
    }));
    setProviderTest({
      providerName: provider.display_name,
      steps: createProviderTestSteps(),
    });
    const handleProgress = (progress: ProviderDiagnosticProgress) => {
      if (controller.signal.aborted) return;
      setProviderTest(current =>
        current
          ? {
              ...current,
              steps: {
                ...current.steps,
                [progress.stage]: progress.status,
              },
              resultMessage:
                progress.status === 'failed'
                  ? progress.detail
                  : current.resultMessage,
            }
          : current,
      );
    };
    try {
      const result = await testProvider(
        provider.value,
        handleProgress,
        controller.signal,
      );
      if (controller.signal.aborted) return;
      const playableTitle =
        result.episode?.title || result.directLink?.title || 'Direct stream';
      setProviderTest(current =>
        current
          ? {
              ...current,
              resultMessage: [
                `Provider: ${provider.display_name}`,
                `Catalog: ${result.catalog.title}`,
                `List: ${result.post.title}`,
                `Metadata: ${result.metadata.title}`,
                `Playback: ${playableTitle}`,
                `Streams: ${result.streams.length}`,
              ].join('\n'),
            }
          : current,
      );
      setProviderTestStatuses(current => ({
        ...current,
        [providerKey]: 'working',
      }));
    } catch (error) {
      if (controller.signal.aborted) return;
      const stage =
        error instanceof ProviderDiagnosticError ? error.stage : 'unknown';
      const message = error instanceof Error ? error.message : String(error);
      setProviderTest(current =>
        current
          ? {
              ...current,
              resultMessage: `Stage: ${stage}\n${message}`,
            }
          : current,
      );
      setProviderTestStatuses(current => ({
        ...current,
        [providerKey]: 'failed',
      }));
    } finally {
      if (testAbortControllerRef.current === controller) {
        testAbortControllerRef.current = null;
        activeTestProviderKeyRef.current = null;
      }
    }
  };

  const refreshProviders = async (sourceAuthor: string) => {
    setRefreshing(true);
    try {
      if (!sourceAuthor) {
        setAvailableProviders([]);
        return;
      }

      const source = extensionStorage
        .getProviderSources()
        .find(item => item.author === sourceAuthor);

      if (!source) {
        setAvailableProviders([]);
        return;
      }

      const providers = await extensionManager.fetchManifest(source, true);

      setAvailableProviders(providers);

      loadProviders(sourceAuthor);
      await checkForUpdates();
    } catch (error) {
      console.error('Refresh error:', error);
      showDialog(
        'Error',
        error instanceof Error
          ? error.message
          : 'Failed to refresh providers list. Please check your internet connection.',
        'error',
      );
    } finally {
      setTimeout(() => {
        setRefreshing(false);
      }, 50);
    }
  };

  const handleScroll = useCallback((event: any) => {
    const offsetY = event.nativeEvent?.contentOffset?.y ?? 0;
    setIsAtTop(offsetY <= 0);
  }, []);

  const handleRefresh = async () => {
    await refreshProviders(activeSourceAuthor);
  };
  const currentData = useMemo(() => {
    const allProviders = [
      ...(availableProviders || []),
      ...(installedProviders || []),
    ].filter(item => item && item.value);

    const providersMap = new Map<string, ProviderExtension>();
    for (const item of allProviders) {
      const key = `${item.source?.author || ''}:${item.value}`;
      const existing = providersMap.get(key);
      providersMap.set(key, {
        ...(existing || {}),
        ...item,
        hasSettings: Boolean(item.hasSettings || existing?.hasSettings),
        adult: existing?.adult ?? item.adult,
      });
    }

    return Array.from(providersMap.values()).filter(item => isProviderVisible(item, hideAdultProviders));
  }, [availableProviders, hideAdultProviders, installedProviders]);

  const installedKeys = useMemo(
    () => new Set(installedProviders.map(providerListKey)),
    [installedProviders],
  );
  const visibleInstalledData = useMemo(
    () =>
      (installedProviders || []).filter(
        item => item && item.value && isProviderVisible(item, hideAdultProviders),
      ),
    [hideAdultProviders, installedProviders],
  );
  const displayData = useMemo(() => {
    const base = providerTab === 'installed' ? visibleInstalledData : currentData;
    const trimmed = searchQuery.trim().toLowerCase();
    if (!trimmed) return base;
    return base.filter(item => {
      const hay = `${item.display_name || ''} ${item.value || ''} ${item.type || ''} ${item.source?.author || ''}`.toLowerCase();
      return hay.includes(trimmed);
    });
  }, [currentData, providerTab, searchQuery, visibleInstalledData]);

  const toggleSelectKey = useCallback((key: string) => {
    haptics.softSelect();
    setSelectedKeys(prev => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }, []);

  const enterSelectionWithKey = useCallback((key: string) => {
    haptics.mediumImpact();
    setSelectionMode(true);
    setSelectedKeys(new Set([key]));
  }, []);

  const selectedProviders = useMemo(() => {
    const byKey = new Map<string, ProviderExtension>();
    for (const item of currentData) {
      byKey.set(providerListKey(item), item);
    }
    for (const item of visibleInstalledData) {
      byKey.set(providerListKey(item), item);
    }
    const list: ProviderExtension[] = [];
    selectedKeys.forEach(key => {
      const match = byKey.get(key);
      if (match) list.push(match);
    });
    return list;
  }, [currentData, selectedKeys, visibleInstalledData]);

  const selectedInstallable = useMemo(
    () => selectedProviders.filter(p => !installedKeys.has(providerListKey(p))),
    [installedKeys, selectedProviders],
  );
  const selectedUninstallable = useMemo(
    () => selectedProviders.filter(p => installedKeys.has(providerListKey(p))),
    [installedKeys, selectedProviders],
  );

  const visibleUninstalledKeys = useMemo(
    () =>
      displayData
        .filter(p => !installedKeys.has(providerListKey(p)))
        .map(providerListKey),
    [displayData, installedKeys],
  );

  const allVisibleSelected = useMemo(
    () =>
      displayData.length > 0 &&
      displayData.every(item => selectedKeys.has(providerListKey(item))),
    [displayData, selectedKeys],
  );

  const handleToggleSelectAll = useCallback(() => {
    haptics.softSelect();
    if (allVisibleSelected) {
      setSelectedKeys(prev => {
        const next = new Set(prev);
        displayData.forEach(item => next.delete(providerListKey(item)));
        return next;
      });
    } else {
      setSelectedKeys(prev => {
        const next = new Set(prev);
        displayData.forEach(item => next.add(providerListKey(item)));
        return next;
      });
    }
  }, [allVisibleSelected, displayData]);

  const handleSelectUninstalled = useCallback(() => {
    haptics.softSelect();
    setSelectedKeys(new Set(visibleUninstalledKeys));
  }, [visibleUninstalledKeys]);

  const handleBatchInstall = async () => {
    if (selectedInstallable.length === 0 || batchProgress) return;
    haptics.mediumImpact();
    const targets = [...selectedInstallable];
    const keys = targets.map(providerListKey);
    setBatchInstallingKeys(new Set(keys));
    setBatchProgress({done: 0, total: targets.length});

    let done = 0;
    let succeeded = 0;
    let failedCount = 0;
    let cursor = 0;
    const concurrency = Math.min(4, targets.length);

    await Promise.all(
      Array.from({length: concurrency}, async () => {
        while (cursor < targets.length) {
          const item = targets[cursor++];
          const key = providerListKey(item);
          try {
            await extensionManager.installProvider(item);
            succeeded += 1;
          } catch (err) {
            failedCount += 1;
            console.warn(`Batch install failed for ${item.value}:`, err);
          } finally {
            done += 1;
            setBatchInstallingKeys(prev => {
              const next = new Set(prev);
              next.delete(key);
              return next;
            });
            setBatchProgress({done, total: targets.length});
          }
        }
      }),
    );

    loadProviders();
    const refreshed = extensionStorage.getInstalledProviders() || [];
    setInstalledProviders(refreshed);
    const currentProvider = useContentStore.getState().provider;
    const stillInstalled = refreshed.some(p => isSameProvider(p, currentProvider));
    if ((!currentProvider?.value || !stillInstalled) && refreshed.length > 0) {
      setActiveExtensionProvider(refreshed[0]);
    }

    setBatchProgress(null);
    setBatchInstallingKeys(new Set());
    exitSelectionMode();

    if (failedCount === 0) {
      showPrismToast({
        title: `Installed ${succeeded} ${succeeded === 1 ? 'provider' : 'providers'} ✨`,
        variant: 'emerald',
        icon: 'checkmark-circle',
      });
    } else {
      showDialog(
        'Batch Install Finished',
        `Installed ${succeeded} of ${targets.length} providers. ${failedCount} failed — check your connection and try again.`,
        succeeded > 0 ? 'warning' : 'error',
      );
    }
  };

  const handleBatchUninstall = () => {
    if (selectedUninstallable.length === 0 || batchProgress) return;
    const targets = [...selectedUninstallable];
    showDialog(
      `Uninstall ${targets.length} ${targets.length === 1 ? 'Provider' : 'Providers'}?`,
      `Are you sure you want to uninstall ${targets.length} selected ${targets.length === 1 ? 'provider' : 'providers'}?`,
      'warning',
      [
        {label: 'Cancel'},
        {
          label: `Uninstall (${targets.length})`,
          variant: 'destructive',
          onPress: () => {
            haptics.mediumImpact();
            for (const item of targets) {
              extensionStorage.uninstallProvider(
                item.value,
                item.source?.author,
              );
            }
            loadProviders();
            const remaining = extensionStorage.getInstalledProviders() || [];
            setInstalledProviders(remaining);

            const currentActive = useContentStore.getState().provider;
            const activeRemoved = targets.some(t =>
              isSameProvider(currentActive, t),
            );
            if (activeRemoved) {
              setActiveExtensionProvider(
                remaining[0] || {
                  value: '',
                  display_name: '',
                  source: {author: '', url: ''},
                  type: 'global',
                  version: '',
                  icon: '',
                  disabled: false,
                  installed: false,
                },
              );
            }
            exitSelectionMode();
            showPrismToast({
              title: `Uninstalled ${targets.length} ${targets.length === 1 ? 'provider' : 'providers'}`,
              variant: 'orange',
              icon: 'trash-outline',
            });
          },
        },
      ],
    );
  };

  const updatesByKey = useMemo(
    () => new Map(updateInfos.map(info => [providerListKey(info.provider), info])),
    [updateInfos],
  );

  const renderProviderCard = useCallback(
    ({item}: {item: ProviderExtension}) => {
      if (!item || !item.value) {
        return null;
      }
      const itemKey = `${item.source?.author || ''}:${item.value}`;
      const isActive =
        activeExtensionProvider?.value === item.value &&
        activeExtensionProvider?.source?.author === item.source?.author;
      const isInstalled = installedKeys.has(itemKey);
      const isInstalling =
        installingProvider === itemKey || batchInstallingKeys.has(itemKey);
      const isUpdating = updatingProvider === itemKey;
      const updateInfo = updatesByKey.get(itemKey);
      const hasUpdate = updateInfo?.hasUpdate || false;

      return (
        <ProviderCard
          provider={item}
          itemKey={itemKey}
          installed={isInstalled}
          active={isActive}
          installing={isInstalling}
          updating={isUpdating}
          testStatus={providerTestStatuses[itemKey] || 'untested'}
          hasUpdate={hasUpdate}
          hasSettings={item.hasSettings}
          deprecated={isInstalled && deprecatedKeys.has(itemKey)}
          selectionMode={selectionMode}
          selected={selectedKeys.has(itemKey)}
          onToggleSelect={() => toggleSelectKey(itemKey)}
          onLongPress={() => enterSelectionWithKey(itemKey)}
          onDeprecatedPress={() =>
            showDialog(
              'Provider removed by its author',
              `${
                item.display_name || 'This provider'
              } was withdrawn by its author and is no longer listed. It still works from the installed copy, but it will not receive fixes or updates. Uninstalling it is recommended.`,
              'warning',
              [
                {label: 'Keep', variant: 'default'},
                {
                  label: 'Uninstall',
                  variant: 'destructive',
                  testID: `deprecated-uninstall-${item.value}`,
                  onPress: () => handleUninstallProvider(item),
                },
              ],
            )
          }
          primary={primary}
          onActivate={() => handleSetActiveProvider(item)}
          onInstall={() => handleInstallProvider(item)}
          onUpdate={() =>
            updateInfo && handleUpdateProvider(updateInfo.provider)
          }
          onTest={() => handleTestProvider(item)}
          onUninstall={() => handleUninstallProvider(item)}
          onOpenSettings={() => setSettingsProvider(item)}
        />
      );
    },
    [
      activeExtensionProvider,
      batchInstallingKeys,
      deprecatedKeys,
      enterSelectionWithKey,
      installedKeys,
      installingProvider,
      primary,
      providerTestStatuses,
      selectedKeys,
      selectionMode,
      toggleSelectKey,
      updatesByKey,
      updatingProvider,
    ],
  );

  return (
    <TVFocusGuide autoFocus={true} trapFocusRight={true} trapFocusDown={true} style={{flex: 1, backgroundColor: '#F8FAFC'}}>
      <AmbientMeshBackground variant="sky" />
      <View style={{flex: 1, height: '100%', width: '100%', backgroundColor: 'transparent', paddingTop: isTV ? 22 : 20}}>

        <View className="flex-row items-center justify-between px-4 pb-4 pt-2">
          <TVFocusable
            ref={backButtonRef}
            onLayout={registerBackFocus}
            onFocus={registerBackFocus}
            hasTVPreferredFocus={isTV}
            accessibilityRole="button"
            accessibilityLabel="Back to settings"
            onPress={goBackToSettings}
            borderRadius={16}
            focusScale={1.12}
            style={{
              height: 48,
              width: 48,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: colors.surfaceContainerHigh,
              borderRadius: 16,
            }}>
            <FontAwesome6 name="arrow-left" size={20} color={colors.onSurface} />
          </TVFocusable>
          <View className="mx-4 flex-1">
            <AppText
              role="headlineSmallEmphasized"
            className="text-m3-on-background">
            Providers
          </AppText>
          <AppText role="bodySmall" className="text-m3-on-surface-variant">
            Install and test streaming sources
          </AppText>
        </View>
        <TVFocusable
          accessibilityRole="button"
          accessibilityLabel="Refresh providers"
          onPress={handleRefresh}
          borderRadius={16}
          focusScale={1.12}
          style={{
            height: 48,
            width: 48,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: colors.surfaceContainerHigh,
            borderRadius: 16,
          }}>
          <MaterialCommunityIcons
            name="refresh"
            size={22}
            color={colors.primary}
          />
        </TVFocusable>
      </View>
      {/* Search Bar + Tabs + Select Controls */}
      <View style={[extStyles.controlsWrap, isTV && {paddingHorizontal: 26}]}>
        {/* Provider Search Bar */}
        <PrismGlassCard accent="sky" radius={18} elevation="soft" padding={0}>
          <View style={extStyles.searchRow}>
            <MaterialCommunityIcons
              name="magnify"
              size={20}
              color={ALTSTREAM_COLORS.accents.skyDeep}
            />
            <TextInput
              value={searchQuery}
              onChangeText={setSearchQuery}
              placeholder="Search providers by name, language, or type..."
              placeholderTextColor="#64748B"
              autoCapitalize="none"
              autoCorrect={false}
              returnKeyType="search"
              accessibilityLabel="Search providers"
              style={extStyles.searchInput}
            />
            {searchQuery.length > 0 ? (
              <BouncyPressable
                onPress={() => setSearchQuery('')}
                accessibilityRole="button"
                accessibilityLabel="Clear provider search"
                style={extStyles.clearSearchBtn}>
                <MaterialCommunityIcons
                  name="close"
                  size={16}
                  color={ALTSTREAM_COLORS.accents.coralDeep}
                />
              </BouncyPressable>
            ) : null}
          </View>
        </PrismGlassCard>

        {/* Available / Installed Tabs + Select Mode Toggle */}
        <View style={extStyles.tabsOuterRow}>
          <View style={[extStyles.tabsRow, isTV && {maxWidth: 460}, {flex: 1}]}>
            {[
              {
                key: 'available' as const,
                label: `Available (${currentData.length})`,
              },
              {
                key: 'installed' as const,
                label: `Installed (${visibleInstalledData.length})`,
              },
            ].map(tab => {
              const active = providerTab === tab.key;
              const pillContent = active ? (
                <LinearGradient
                  colors={['#0EA5E9', '#10B981']}
                  start={{x: 0, y: 0}}
                  end={{x: 1, y: 0}}
                  style={[extStyles.tabPill, extStyles.tabPillActive]}>
                  <Text
                    numberOfLines={1}
                    style={[extStyles.tabPillText, extStyles.tabPillTextActive]}>
                    {tab.label}
                  </Text>
                </LinearGradient>
              ) : (
                <View style={[extStyles.tabPill, extStyles.tabPillInactive]}>
                  <Text
                    numberOfLines={1}
                    style={[
                      extStyles.tabPillText,
                      extStyles.tabPillTextInactive,
                    ]}>
                    {tab.label}
                  </Text>
                </View>
              );
              if (isTV) {
                return (
                  <TVFocusable
                    key={tab.key}
                    onPress={() => setProviderTab(tab.key)}
                    borderRadius={21}
                    focusScale={1.04}
                    accessibilityRole="tab"
                    accessibilityState={{selected: active}}
                    style={extStyles.tabFlex}>
                    {pillContent}
                  </TVFocusable>
                );
              }
              return (
                <BouncyPressable
                  key={tab.key}
                  onPress={() => setProviderTab(tab.key)}
                  pressScale={0.94}
                  hapticPreset="softSelect"
                  accessibilityRole="tab"
                  accessibilityState={{selected: active}}
                  containerStyle={extStyles.tabFlex}>
                  {pillContent}
                </BouncyPressable>
              );
            })}
          </View>

          {isTV ? (
            <TVFocusable
              onPress={() => {
                if (selectionMode) exitSelectionMode();
                else {
                  haptics.softSelect();
                  setSelectionMode(true);
                }
              }}
              borderRadius={21}
              focusScale={1.05}
              accessibilityRole="button"
              accessibilityLabel={selectionMode ? 'Cancel selection' : 'Select providers'}>
              <View
                style={[
                  extStyles.selectTogglePill,
                  selectionMode && extStyles.selectTogglePillActive,
                ]}>
                <MaterialCommunityIcons
                  name={selectionMode ? 'close' : 'checkbox-multiple-marked-outline'}
                  size={17}
                  color={selectionMode ? '#FFFFFF' : ALTSTREAM_COLORS.accents.skyDeep}
                />
                <Text
                  style={[
                    extStyles.selectToggleText,
                    selectionMode && {color: '#FFFFFF'},
                  ]}>
                  {selectionMode ? 'Done' : 'Select'}
                </Text>
              </View>
            </TVFocusable>
          ) : (
            <BouncyPressable
              onPress={() => {
                if (selectionMode) exitSelectionMode();
                else {
                  haptics.softSelect();
                  setSelectionMode(true);
                }
              }}
              pressScale={0.94}
              hapticPreset="softSelect"
              accessibilityRole="button"
              accessibilityLabel={selectionMode ? 'Cancel selection' : 'Select providers'}>
              <View
                style={[
                  extStyles.selectTogglePill,
                  selectionMode && extStyles.selectTogglePillActive,
                ]}>
                <MaterialCommunityIcons
                  name={selectionMode ? 'close' : 'checkbox-multiple-marked-outline'}
                  size={17}
                  color={selectionMode ? '#FFFFFF' : ALTSTREAM_COLORS.accents.skyDeep}
                />
                <Text
                  style={[
                    extStyles.selectToggleText,
                    selectionMode && {color: '#FFFFFF'},
                  ]}>
                  {selectionMode ? 'Done' : 'Select'}
                </Text>
              </View>
            </BouncyPressable>
          )}
        </View>

        {/* Selection Mode Toolbar */}
        {selectionMode ? (
          <View style={extStyles.selectionToolbar}>
            <Text style={extStyles.selectionCountText}>
              {selectedKeys.size} selected
            </Text>
            <View style={extStyles.selectionToolbarActions}>
              {providerTab === 'available' && visibleUninstalledKeys.length > 0 ? (
                <BouncyPressable
                  onPress={handleSelectUninstalled}
                  pressScale={0.94}
                  hapticPreset="softSelect"
                  style={extStyles.toolbarChipEmerald}>
                  <Text style={extStyles.toolbarChipEmeraldText}>
                    Not Installed ({visibleUninstalledKeys.length})
                  </Text>
                </BouncyPressable>
              ) : null}
              <BouncyPressable
                onPress={handleToggleSelectAll}
                pressScale={0.94}
                hapticPreset="softSelect"
                style={extStyles.toolbarChipSky}>
                <Text style={extStyles.toolbarChipSkyText}>
                  {allVisibleSelected ? 'Deselect All' : 'Select All'}
                </Text>
              </BouncyPressable>
            </View>
          </View>
        ) : null}
      </View>

      {/* Keep all TV focus targets attached; window phone cards. */}
      {isTV ? (
<ScrollView
        focusable={false}
        accessible={false}
        style={{flex: 1, marginTop: 8}}
        contentContainerStyle={{
          paddingBottom: selectionMode && selectedKeys.size > 0 ? 110 : 48,
        }}
        onScroll={handleScroll}
        scrollEventThrottle={16}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            colors={[primary]}
            tintColor={primary}
            progressBackgroundColor={colors.surfaceContainerHigh}
            enabled={isAtTop || refreshing}
          />
        }>
        <View style={searchQuery.trim().length > 0 || selectionMode ? {display: 'none'} : {marginBottom: 10}}>
          <ProviderSourceManager
            visible
            primary={primary}
            pendingSource={route.params?.addSource}
            pendingSourceRequestId={route.params?.requestId}
            onSourceChanged={async (source: ProviderSource | undefined) => {
              const author = source?.author || '';
              setActiveSourceAuthor(author);
              loadProviders(author);
              await refreshProviders(author);
            }}
          />
        </View>
        {displayData.length === 0 ? (
          <View className="flex-1 justify-center items-center py-20">
            <MaterialCommunityIcons
              name={searchQuery.trim() ? 'magnify-close' : 'package-variant'}
              size={64}
              color={colors.onSecondaryContainer}
            />
            <AppText
              role="titleLargeEmphasized"
              className="mt-4 text-m3-on-surface">
              {searchQuery.trim()
                ? 'No matching providers'
                : providerTab === 'installed'
                  ? 'No installed providers yet'
                  : 'No providers available'}
            </AppText>
            <AppText
              role="bodyMedium"
              className="mt-2 px-8 text-center text-m3-on-surface-variant">
              {searchQuery.trim()
                ? `No providers matched "${searchQuery.trim()}"`
                : providerTab === 'installed'
                  ? 'Switch to Available above and tap Install on the providers you want'
                  : 'Add or refresh a source to check for available providers'}
            </AppText>
          </View>
        ) : (
          <View
            style={{
              flexDirection: 'row',
              flexWrap: 'wrap',
              paddingHorizontal: 18,
              paddingTop: 6,
            }}>
            {displayData.map((item, index) => (
              <View
                key={`${item?.source?.author || 'none'}:${item?.value || index}`}
                style={{
                  width: tvGridColumns === 3 ? '33.333%' : '50%',
                  paddingHorizontal: 8,
                }}>
                {renderProviderCard({item})}
              </View>
            ))}
          </View>
        )}
      </ScrollView>
      ) : (
      <FlatList
        style={{flex: 1, marginTop: 8}}
        contentContainerStyle={{
          paddingBottom:
            (selectionMode && selectedKeys.size > 0 ? 116 : 48) +
            floatingTabBarInset,
        }}
        keyboardShouldPersistTaps="handled"
        data={displayData}
        keyExtractor={providerListKey}
        renderItem={renderProviderCard}
        initialNumToRender={5}
        maxToRenderPerBatch={4}
        windowSize={7}
        updateCellsBatchingPeriod={32}
        onScroll={handleScroll}
        scrollEventThrottle={32}
        ListHeaderComponent={
          <View
            style={
              searchQuery.trim().length > 0 || selectionMode
                ? {display: 'none'}
                : {marginBottom: 10}
            }>
            <ProviderSourceManager
              visible
              primary={primary}
              pendingSource={route.params?.addSource}
              pendingSourceRequestId={route.params?.requestId}
              onSourceChanged={async (source: ProviderSource | undefined) => {
                const author = source?.author || '';
                setActiveSourceAuthor(author);
                loadProviders(author);
                await refreshProviders(author);
              }}
            />
          </View>
        }
        ListEmptyComponent={<View className="flex-1 justify-center items-center py-20">
            <MaterialCommunityIcons
              name={searchQuery.trim() ? 'magnify-close' : 'package-variant'}
              size={64}
              color={colors.onSecondaryContainer}
            />
            <AppText
              role="titleLargeEmphasized"
              className="mt-4 text-m3-on-surface">
              {searchQuery.trim()
                ? 'No matching providers'
                : providerTab === 'installed'
                  ? 'No installed providers yet'
                  : 'No providers available'}
            </AppText>
            <AppText
              role="bodyMedium"
              className="mt-2 px-8 text-center text-m3-on-surface-variant">
              {searchQuery.trim()
                ? `No providers matched "${searchQuery.trim()}"`
                : providerTab === 'installed'
                  ? 'Switch to Available above and install providers'
                  : 'Add or refresh a source to check for available providers'}
            </AppText>
          </View>}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            colors={[primary]}
            tintColor={primary}
            progressBackgroundColor={colors.surfaceContainerHigh}
            enabled={isAtTop || refreshing}
          />
        }
      />
      )}

      {/* Floating Batch Action Bar */}
      {selectionMode && selectedKeys.size > 0 ? (
        <View
          pointerEvents="box-none"
          style={[
            extStyles.batchBarOuter,
            {bottom: (isTV ? 20 : 14) + floatingTabBarInset},
          ]}>
          <PrismGlassCard accent="sky" elevated radius={24} padding={10}>
            <View style={extStyles.batchBarInner}>
              {batchProgress ? (
                <View style={extStyles.batchProgressRow}>
                  <ActivityIndicator size="small" color="#0EA5E9" />
                  <Text style={extStyles.batchProgressText}>
                    Installing {batchProgress.done} / {batchProgress.total}...
                  </Text>
                </View>
              ) : (
                <>
                  {selectedInstallable.length > 0 ? (
                    <BouncyPressable
                      onPress={() => void handleBatchInstall()}
                      pressScale={0.95}
                      hapticPreset="mediumImpact"
                      accessibilityRole="button"
                      accessibilityLabel={`Install ${selectedInstallable.length} selected providers`}
                      containerStyle={{flex: 1}}>
                      <LinearGradient
                        colors={['#0EA5E9', '#10B981']}
                        start={{x: 0, y: 0}}
                        end={{x: 1, y: 0}}
                        style={extStyles.batchActionBtn}>
                        <MaterialCommunityIcons
                          name="download"
                          size={18}
                          color="#FFFFFF"
                        />
                        <Text numberOfLines={1} style={extStyles.batchActionText}>
                          Install ({selectedInstallable.length})
                        </Text>
                      </LinearGradient>
                    </BouncyPressable>
                  ) : null}

                  {selectedUninstallable.length > 0 ? (
                    <BouncyPressable
                      onPress={handleBatchUninstall}
                      pressScale={0.95}
                      hapticPreset="mediumImpact"
                      accessibilityRole="button"
                      accessibilityLabel={`Uninstall ${selectedUninstallable.length} selected providers`}
                      containerStyle={{flex: 1}}>
                      <LinearGradient
                        colors={['#F43F5E', '#E11D48']}
                        start={{x: 0, y: 0}}
                        end={{x: 1, y: 0}}
                        style={extStyles.batchActionBtn}>
                        <MaterialCommunityIcons
                          name="delete-outline"
                          size={18}
                          color="#FFFFFF"
                        />
                        <Text numberOfLines={1} style={extStyles.batchActionText}>
                          Uninstall ({selectedUninstallable.length})
                        </Text>
                      </LinearGradient>
                    </BouncyPressable>
                  ) : null}
                </>
              )}
            </View>
          </PrismGlassCard>
        </View>
      ) : null}
      <AppDialog
        visible={dialog !== null}
        title={dialog?.title || ''}
        message={dialog?.message || ''}
        primary={primary}
        variant={dialog?.variant}
        actions={dialog?.actions}
        onDismiss={() => setDialog(null)}
      />
      <ProviderTestProgressDialog
        visible={providerTest !== null}
        providerName={providerTest?.providerName || ''}
        steps={providerTest?.steps || createProviderTestSteps()}
        resultMessage={providerTest?.resultMessage}
        primary={primary}
        onClose={handleCloseProviderTest}
      />
      <ProviderSettingsModal
        visible={settingsProvider !== null}
        provider={settingsProvider}
        onClose={() => setSettingsProvider(null)}
      />
    </View>
  </TVFocusGuide>
  );
};

export default Extensions;

const extStyles = StyleSheet.create({
  controlsWrap: {
    paddingHorizontal: 16,
    paddingTop: 2,
    paddingBottom: 6,
    gap: 10,
  },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    height: 44,
    gap: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    fontWeight: '600',
    color: ALTSTREAM_COLORS.text.primary,
    paddingVertical: 0,
  },
  clearSearchBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: ALTSTREAM_COLORS.accents.coralSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabsOuterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  tabsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  selectTogglePill: {
    height: 42,
    paddingHorizontal: 13,
    borderRadius: 21,
    backgroundColor: 'rgba(255, 255, 255, 0.92)',
    borderWidth: 1.5,
    borderColor: 'rgba(14, 165, 233, 0.3)',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
  },
  selectTogglePillActive: {
    backgroundColor: '#0EA5E9',
    borderColor: '#0EA5E9',
  },
  selectToggleText: {
    fontSize: 13,
    fontWeight: '800',
    color: ALTSTREAM_COLORS.accents.skyDeep,
  },
  selectionToolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 4,
    gap: 8,
  },
  selectionCountText: {
    fontSize: 13,
    fontWeight: '800',
    color: ALTSTREAM_COLORS.text.primary,
  },
  selectionToolbarActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  toolbarChipSky: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: ALTSTREAM_COLORS.accents.skySoft,
    borderWidth: 1,
    borderColor: ALTSTREAM_BORDERS.sky,
  },
  toolbarChipSkyText: {
    fontSize: 12,
    fontWeight: '800',
    color: ALTSTREAM_COLORS.accents.skyDeep,
  },
  toolbarChipEmerald: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: ALTSTREAM_COLORS.accents.emeraldSoft,
    borderWidth: 1,
    borderColor: 'rgba(16, 185, 129, 0.35)',
  },
  toolbarChipEmeraldText: {
    fontSize: 12,
    fontWeight: '800',
    color: ALTSTREAM_COLORS.accents.emeraldDeep,
  },
  batchBarOuter: {
    position: 'absolute',
    left: 16,
    right: 16,
    zIndex: 40,
    ...ALTSTREAM_SHADOWS.sky,
  },
  batchBarInner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  batchActionBtn: {
    height: 44,
    borderRadius: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingHorizontal: 14,
  },
  batchActionText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
  },
  batchProgressRow: {
    flex: 1,
    height: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  batchProgressText: {
    fontSize: 14,
    fontWeight: '800',
    color: ALTSTREAM_COLORS.text.primary,
  },
  tabFlex: {
    flex: 1,
  },
  tabPill: {
    width: '100%',
    height: 42,
    borderRadius: 21,
    overflow: 'hidden',
    borderWidth: 1.5,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
    shadowColor: '#0F172A',
    shadowOffset: {width: 0, height: 3},
    shadowOpacity: 0.06,
    shadowRadius: 6,
    elevation: 2,
  },
  tabPillActive: {
    backgroundColor: '#0EA5E9',
    borderColor: 'rgba(255, 255, 255, 0.56)',
    shadowColor: '#0EA5E9',
    shadowOpacity: 0.24,
  },
  tabPillInactive: {
    backgroundColor: 'rgba(255, 255, 255, 0.9)',
    borderColor: 'rgba(14, 165, 233, 0.28)',
  },
  tabPillText: {
    fontSize: 13.5,
    fontWeight: '800',
  },
  tabPillTextActive: {
    color: '#FFFFFF',
  },
  tabPillTextInactive: {
    color: ALTSTREAM_COLORS.text.primary,
  },
});
