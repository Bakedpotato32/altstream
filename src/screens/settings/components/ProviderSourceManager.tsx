import {scheduleWhenIdle} from '../../../lib/performance/idleWork';
import React, {useCallback, useEffect, useMemo, useState} from 'react';
import {StyleSheet, Text as RNText, View} from 'react-native';
import {MaterialCommunityIcons, MaterialIcons} from '@expo/vector-icons';
import {
  extensionStorage,
  type ProviderExtension,
  ProviderSource,
} from '../../../lib/storage/extensionStorage';
import {settingsStorage} from '../../../lib/storage/SettingsStorage';
import {createProviderSource} from '../../../lib/utils/helpers';
import {
  normalizeSourceToken,
  sourceTokenStorage,
} from '../../../lib/storage/sourceTokenStorage';
import {
  clearPendingSourceToken,
  getPendingSourceToken,
} from '../../../lib/services/sourceIntent';
import {useM3Colors} from '../../../theme/M3PaletteContext';
import AppDialog from '../../../components/AppDialog';
import Text from '../../../components/ui/Text';
import {TVFocusable} from '../../../components/tv';
import {isTV} from '../../../lib/tv/constants';
import {AddSourceModal} from './AddSourceModal';
import {SourcePickerModal} from './SourcePickerModal';
import {
  BouncyPressable,
  FluidPressable,
  PrismGlassCard,
  haptics,
} from '../../../components/ui';
import {LiquidRingSpinner} from '../../../components/player/LiquidRingSpinner';
import {ensureDefaultSourcesInstalled} from '../../../lib/bootstrapDefaultSources';
import {
  ALTSTREAM_BORDERS,
  ALTSTREAM_COLORS,
} from '../../../components/ui/altstreamTheme';
import {
  getCachedProviderHealth,
  getProviderHealthKey,
  pingAllProvidersHealth,
  type ProviderHealthEntry,
} from '../../../lib/providers/providerHealth';
import {
  moveItem,
  providerOrderKey,
  sortInstalledProviders,
} from '../../../lib/providerOrder';
import useContentStore from '../../../lib/zustand/contentStore';
import useDiscoveryStore from '../../../lib/zustand/discoveryStore';
import {showPrismToast} from '../../../lib/zustand/prismToastStore';

const RAW_GITHUB_PREFIX = 'https://raw.githubusercontent.com/';
const INVALID_SOURCE_MESSAGE =
  'Enter a GitHub, Codeberg, Bitbucket or GitLab repo URL, an HTTP or HTTPS link to a manifest.json, or an author name such as author, author@cb, author@bb or author@gl.';

type Props = {
  primary: string;
  visible: boolean;
  onSourceChanged: (source: ProviderSource | undefined) => void | Promise<void>;
  // Source URL from the add source intent. Opens the add dialog prefilled.
  pendingSource?: string;
  pendingSourceRequestId?: number;
};

const readOrderedProvidersSafe = (): ProviderExtension[] => {
  try {
    const raw = extensionStorage.getInstalledProviders?.() ?? [];
    const order = settingsStorage.getProviderOrder?.() ?? [];
    return sortInstalledProviders(raw, order);
  } catch {
    return [];
  }
};

const ProviderSourceManager = ({
  primary,
  visible,
  onSourceChanged,
  pendingSource,
  pendingSourceRequestId,
}: Props) => {
  const colors = useM3Colors();
  const [sources, setSources] = useState<ProviderSource[]>([]);
  const [installedProviders, setInstalledProviders] = useState<
    ProviderExtension[]
  >(() => readOrderedProvidersSafe());
  const [healthMap, setHealthMap] = useState<
    Record<string, ProviderHealthEntry>
  >(() => {
    const initial: Record<string, ProviderHealthEntry> = {};
    readOrderedProvidersSafe().forEach(p => {
      const cached = getCachedProviderHealth(p);
      if (cached) {
        initial[getProviderHealthKey(p)] = cached;
      }
    });
    return initial;
  });
  const [pingingAll, setPingingAll] = useState(false);
  const [showPriorityPanel, setShowPriorityPanel] = useState(false);
  const [showAddDialog, setShowAddDialog] = useState(false);
  const [showSourcePicker, setShowSourcePicker] = useState(false);
  const [invalidSourceMessage, setInvalidSourceMessage] = useState<string>();
  const [sourceToRemove, setSourceToRemove] = useState<string>();
  const [prefillValue, setPrefillValue] = useState<string>();
  const [prefillToken, setPrefillToken] = useState<string>();
  const [restoringDefaults, setRestoringDefaults] = useState(false);
  const [confirmUninstallAllVisible, setConfirmUninstallAllVisible] =
    useState(false);

  const defaultSource = useMemo(() => {
    return sources.find(item => item.isDefault) || sources[0];
  }, [sources]);

  const healthCounts = useMemo(() => {
    let fast = 0;
    let slow = 0;
    let offline = 0;
    for (const p of installedProviders) {
      const entry = healthMap[getProviderHealthKey(p)];
      if (entry?.status === 'fast') fast += 1;
      else if (entry?.status === 'slow') slow += 1;
      else if (entry?.status === 'offline') offline += 1;
    }
    return {fast, slow, offline};
  }, [healthMap, installedProviders]);

  const refreshProviders = useCallback(() => {
    setInstalledProviders(readOrderedProvidersSafe());
  }, []);

  const reloadSources = () => {
    const nextSources = extensionStorage.getProviderSources();
    setSources(nextSources);
    refreshProviders();
    if (nextSources.length === 0) {
      setShowSourcePicker(false);
      setShowAddDialog(true);
    }
  };

  useEffect(() => {
    if (!visible) {
      return;
    }

    const currentSources = extensionStorage.getProviderSources();
    setSources(currentSources);
    refreshProviders();

    if (currentSources.length === 0) {
      // Opening a native modal while the stack screen is attaching can lose
      // its Fabric surface on TV. Wait for the navigation transition to finish.
      return scheduleWhenIdle(() => setShowAddDialog(true), 300, true);
    }
  }, [visible, refreshProviders]);

  useEffect(() => {
    if (!pendingSource) {
      return;
    }
    setShowSourcePicker(false);
    setPrefillValue(pendingSource);
    setPrefillToken(getPendingSourceToken(pendingSourceRequestId));
    setShowAddDialog(true);
  }, [pendingSource, pendingSourceRequestId]);

  const handlePingAll = async () => {
    const current = readOrderedProvidersSafe();
    setInstalledProviders(current);
    if (current.length === 0 || pingingAll) return;
    haptics.lightTap();
    setPingingAll(true);
    try {
      await pingAllProvidersHealth(
        current,
        updated => setHealthMap(prev => ({...prev, ...updated})),
        true,
      );
    } finally {
      setPingingAll(false);
    }
  };

  const handleQuickMovePriority = (fromIdx: number, toIdx: number) => {
    if (
      fromIdx < 0 ||
      toIdx < 0 ||
      fromIdx >= installedProviders.length ||
      toIdx >= installedProviders.length ||
      fromIdx === toIdx
    ) {
      return;
    }
    haptics.softSelect();
    const reordered = moveItem(installedProviders, fromIdx, toIdx);
    const nextKeys = reordered.map(providerOrderKey);
    setInstalledProviders(reordered);
    try {
      settingsStorage.setProviderOrder?.(nextKeys);
      const store = useContentStore.getState?.();
      if (store?.setInstalledProviders) {
        store.setInstalledProviders(reordered);
      }
      const discovery = useDiscoveryStore.getState?.();
      if (discovery?.setPriorityProviderKeys) {
        const nextPriority = nextKeys.filter(k =>
          discovery.priorityProviderKeys.includes(k),
        );
        if (nextPriority.length > 0) {
          discovery.setPriorityProviderKeys(nextPriority);
        }
      }
    } catch {}
  };

  const closeAddDialog = () => {
    setShowAddDialog(false);
    setPrefillValue(undefined);
    setPrefillToken(undefined);
    clearPendingSourceToken();
  };

  const handleSelectSource = async (source: ProviderSource) => {
    setShowSourcePicker(false);
    extensionStorage.setDefaultProviderSource(source.author);
    reloadSources();
    await onSourceChanged(extensionStorage.getProviderSource());
  };

  // token is undefined for a public source.
  const handleConfirmAdd = async (value: string, token?: string) => {
    try {
      const source = createProviderSource(value);
      if (token !== undefined) {
        const normalizedToken = normalizeSourceToken(token);
        if (!normalizedToken) {
          setInvalidSourceMessage('Enter a valid GitHub token.');
          return;
        }
        // GitHub raw files and custom HTTP/HTTPS sources take a token; the other
        // hosts use their own auth schemes.
        if (!source.url.startsWith(RAW_GITHUB_PREFIX) && !source.manifestUrl) {
          setInvalidSourceMessage(
            'Private sources are supported only on GitHub or a custom manifest URL.',
          );
          return;
        }
        sourceTokenStorage.set(source.author, normalizedToken);
      } else {
        sourceTokenStorage.delete(source.author);
      }
      extensionStorage.addProviderSources(
        source.author,
        source.url,
        source.manifestUrl,
      );
      extensionStorage.setDefaultProviderSource(source.author);
      closeAddDialog();
      reloadSources();
      await onSourceChanged(source);
    } catch {
      setInvalidSourceMessage(INVALID_SOURCE_MESSAGE);
    }
  };

  const confirmRemoveSource = async () => {
    if (!sourceToRemove) {
      return;
    }

    const targetAuthor = sourceToRemove;
    setSourceToRemove(undefined);

    const installed = extensionStorage.getInstalledProviders?.() ?? [];
    const remainingInstalled = installed.filter(
      item => item.source?.author !== targetAuthor,
    );
    extensionStorage.setInstalledProviders(remainingInstalled);

    extensionStorage.removeProviderSource(targetAuthor);
    reloadSources();
    await onSourceChanged(extensionStorage.getProviderSource());
  };

  const handleRestoreDefaults = async () => {
    if (restoringDefaults) return;
    haptics.lightTap();
    setRestoringDefaults(true);
    try {
      await ensureDefaultSourcesInstalled({force: true});
      const nextSources = extensionStorage.getProviderSources();
      setSources(nextSources);
      refreshProviders();
      setShowAddDialog(false);
      await onSourceChanged(extensionStorage.getProviderSource());
    } finally {
      setRestoringDefaults(false);
    }
  };

  const confirmUninstallAllProviders = async () => {
    setConfirmUninstallAllVisible(false);
    haptics.mediumImpact();
    const currentInstalled = extensionStorage.getInstalledProviders() || [];
    for (const item of currentInstalled) {
      try {
        extensionStorage.removeProviderModules(
          item.value,
          item.source?.author,
        );
      } catch {}
    }
    extensionStorage.setInstalledProviders([]);
    useContentStore.getState().setInstalledProviders([]);
    useContentStore.getState().setProvider({
      value: '',
      display_name: '',
      source: {author: '', url: ''},
      type: 'global',
      version: '',
      icon: '',
      disabled: false,
      installed: false,
    });
    useDiscoveryStore.getState().setPriorityProviderKeys([]);
    refreshProviders();
    await onSourceChanged(extensionStorage.getProviderSource());
    showPrismToast({
      title: 'All providers uninstalled',
      message: 'Your vega-org repository and watchlist remain intact.',
      variant: 'emerald',
      icon: 'checkmark-circle',
    });
  };

  if (!visible) {
    return null;
  }

  return (
    <View className="px-5">
      <Text
        role="labelLarge"
        className="mb-2"
        style={{color: colors.onSurfaceVariant}}>
        Provider source
      </Text>
      <View className="flex-row items-stretch gap-2">
        {/* Active source selector card */}
        <PrismGlassCard accent="sky" radius={20} padding={0} style={{flex: 1}}>
          <TVFocusable
            accessibilityRole="button"
            accessibilityLabel="Select provider source"
            onPress={() => setShowSourcePicker(true)}
            borderRadius={20}
            focusScale={1.03}
            style={{
              height: 64,
              flexDirection: 'row',
              alignItems: 'center',
              paddingHorizontal: 14,
            }}>
            <View
              className="h-10 w-10 items-center justify-center"
              style={{
                backgroundColor: '#E0F2FE',
                borderColor: 'rgba(14, 165, 233, 0.28)',
                borderRadius: 20,
                borderWidth: 1,
              }}>
              <MaterialCommunityIcons
                name="source-repository"
                size={20}
                color="#0284C7"
              />
            </View>
            <View className="ml-3 flex-1">
              <Text
                className="text-xs font-medium"
                style={{color: '#475569'}}>
                Active source
              </Text>
              <Text
                className="mt-0.5 text-base font-bold"
                style={{
                  color: '#0F172A',
                }}
                numberOfLines={1}>
                {defaultSource?.author || 'Add a provider source'}
              </Text>
            </View>
            <MaterialIcons name="expand-more" size={24} color="#475569" />
          </TVFocusable>
        </PrismGlassCard>

        {/* Plus button to add a source */}
        <PrismGlassCard accent="emerald" radius={20} padding={0}>
          <TVFocusable
            accessibilityRole="button"
            accessibilityLabel="Add provider source"
            onPress={() => setShowAddDialog(true)}
            borderRadius={20}
            focusScale={1.08}
            style={{
              height: 64,
              width: 64,
              alignItems: 'center',
              justifyContent: 'center',
            }}>
            <MaterialCommunityIcons name="plus" size={28} color="#059669" />
          </TVFocusable>
        </PrismGlassCard>
      </View>

      {/* Live Latency Health Strip + Ping All + 1-Tap Priority Order Toggle */}
      {installedProviders.length > 0 && (
        <View className="mt-2.5 gap-2">
          <PrismGlassCard accent="sky" radius={18} padding={10}>
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 8,
                flexWrap: 'wrap',
              }}>
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 6,
                  flexWrap: 'wrap',
                  flex: 1,
                }}>
                <View
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 4,
                    paddingHorizontal: 8,
                    paddingVertical: 3,
                    borderRadius: 999,
                    backgroundColor: ALTSTREAM_COLORS.accents.emeraldSoft,
                  }}>
                  <View
                    style={{
                      width: 6,
                      height: 6,
                      borderRadius: 3,
                      backgroundColor: '#10B981',
                    }}
                  />
                  <Text style={{color: '#059669', fontSize: 11, fontWeight: '800'}}>
                    Fast {healthCounts.fast}
                  </Text>
                </View>
                <View
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 4,
                    paddingHorizontal: 8,
                    paddingVertical: 3,
                    borderRadius: 999,
                    backgroundColor: ALTSTREAM_COLORS.accents.amberSoft,
                  }}>
                  <View
                    style={{
                      width: 6,
                      height: 6,
                      borderRadius: 3,
                      backgroundColor: '#F59E0B',
                    }}
                  />
                  <Text style={{color: '#D97706', fontSize: 11, fontWeight: '800'}}>
                    Slow {healthCounts.slow}
                  </Text>
                </View>
                <View
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 4,
                    paddingHorizontal: 8,
                    paddingVertical: 3,
                    borderRadius: 999,
                    backgroundColor: ALTSTREAM_COLORS.accents.coralSoft,
                  }}>
                  <View
                    style={{
                      width: 6,
                      height: 6,
                      borderRadius: 3,
                      backgroundColor: '#F43F5E',
                    }}
                  />
                  <Text style={{color: '#E11D48', fontSize: 11, fontWeight: '800'}}>
                    Offline {healthCounts.offline}
                  </Text>
                </View>
              </View>

              <View style={{flexDirection: 'row', alignItems: 'center', gap: 6}}>
                <BouncyPressable
                  onPress={() => {
                    haptics.softSelect();
                    setShowPriorityPanel(prev => !prev);
                  }}
                  accessibilityRole="button"
                  accessibilityLabel="Priority Order"
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 4,
                    paddingHorizontal: 10,
                    paddingVertical: 5,
                    borderRadius: 999,
                    backgroundColor: showPriorityPanel
                      ? ALTSTREAM_COLORS.accents.cyanSoft
                      : 'rgba(255, 255, 255, 0.88)',
                    borderWidth: 1,
                    borderColor: showPriorityPanel
                      ? ALTSTREAM_COLORS.accents.cyan
                      : ALTSTREAM_BORDERS.subtleSlate,
                  }}>
                  <MaterialIcons
                    name="swap-vert"
                    size={14}
                    color={ALTSTREAM_COLORS.accents.cyanDeep}
                  />
                  <Text
                    style={{
                      color: ALTSTREAM_COLORS.accents.cyanDeep,
                      fontSize: 11,
                      fontWeight: '800',
                    }}>
                    Priority
                  </Text>
                </BouncyPressable>

                <BouncyPressable
                  onPress={() => void handlePingAll()}
                  disabled={pingingAll}
                  accessibilityRole="button"
                  accessibilityLabel="Ping All"
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 5,
                    paddingHorizontal: 11,
                    paddingVertical: 5,
                    borderRadius: 999,
                    backgroundColor: ALTSTREAM_COLORS.accents.skySoft,
                    borderWidth: 1,
                    borderColor: ALTSTREAM_BORDERS.sky,
                  }}>
                  {pingingAll ? (
                    <LiquidRingSpinner size={13} strokeWidth={2} />
                  ) : (
                    <MaterialIcons
                      name="network-check"
                      size={14}
                      color={ALTSTREAM_COLORS.accents.skyDeep}
                    />
                  )}
                  <Text
                    style={{
                      color: ALTSTREAM_COLORS.accents.skyDeep,
                      fontSize: 11,
                      fontWeight: '800',
                    }}>
                    {pingingAll ? 'Pinging…' : 'Ping All'}
                  </Text>
                </BouncyPressable>
              </View>
            </View>

            {/* 1-Tap Priority Reordering Panel */}
            {showPriorityPanel && (
              <View
                style={{
                  marginTop: 10,
                  paddingTop: 8,
                  borderTopWidth: 1,
                  borderTopColor: ALTSTREAM_BORDERS.subtleSlate,
                  gap: 6,
                }}>
                {installedProviders.map((prov, index) => {
                  const health = healthMap[getProviderHealthKey(prov)];
                  const statusLabel =
                    health?.status === 'fast'
                      ? `Fast • ${health.latencyMs ?? 80}ms`
                      : health?.status === 'slow'
                        ? `Slow • ${health.latencyMs ?? 800}ms`
                        : health?.status === 'offline'
                          ? 'Offline'
                          : 'Unchecked';
                  const statusColor =
                    health?.status === 'fast'
                      ? '#059669'
                      : health?.status === 'slow'
                        ? '#D97706'
                        : health?.status === 'offline'
                          ? '#E11D48'
                          : ALTSTREAM_COLORS.text.muted;
                  return (
                    <View
                      key={providerOrderKey(prov)}
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        paddingHorizontal: 10,
                        paddingVertical: 7,
                        borderRadius: 12,
                        backgroundColor: 'rgba(255, 255, 255, 0.85)',
                        borderWidth: 1,
                        borderColor: ALTSTREAM_BORDERS.subtleSlate,
                        gap: 8,
                      }}>
                      <View style={{flex: 1, minWidth: 0}}>
                        <Text
                          numberOfLines={1}
                          style={{
                            color: ALTSTREAM_COLORS.text.primary,
                            fontSize: 12.5,
                            fontWeight: '700',
                          }}>
                          {index + 1}. {prov.display_name}
                        </Text>
                        <Text
                          style={{
                            color: statusColor,
                            fontSize: 10.5,
                            fontWeight: '700',
                          }}>
                          {statusLabel}
                        </Text>
                      </View>
                      <View style={{flexDirection: 'row', gap: 4}}>
                        <BouncyPressable
                          disabled={index === 0}
                          onPress={() =>
                            handleQuickMovePriority(index, index - 1)
                          }
                          accessibilityLabel={`Move ${prov.display_name} up`}
                          style={{
                            width: 28,
                            height: 28,
                            borderRadius: 14,
                            alignItems: 'center',
                            justifyContent: 'center',
                            backgroundColor: ALTSTREAM_COLORS.accents.skySoft,
                            opacity: index === 0 ? 0.35 : 1,
                          }}>
                          <MaterialIcons
                            name="keyboard-arrow-up"
                            size={18}
                            color={ALTSTREAM_COLORS.accents.skyDeep}
                          />
                        </BouncyPressable>
                        <BouncyPressable
                          disabled={index >= installedProviders.length - 1}
                          onPress={() =>
                            handleQuickMovePriority(index, index + 1)
                          }
                          accessibilityLabel={`Move ${prov.display_name} down`}
                          style={{
                            width: 28,
                            height: 28,
                            borderRadius: 14,
                            alignItems: 'center',
                            justifyContent: 'center',
                            backgroundColor: ALTSTREAM_COLORS.accents.skySoft,
                            opacity:
                              index >= installedProviders.length - 1 ? 0.35 : 1,
                          }}>
                          <MaterialIcons
                            name="keyboard-arrow-down"
                            size={18}
                            color={ALTSTREAM_COLORS.accents.skyDeep}
                          />
                        </BouncyPressable>
                      </View>
                    </View>
                  );
                })}
              </View>
            )}
          </PrismGlassCard>
        </View>
      )}

      {/* Restore Default Sources & Safe Uninstall All Controls */}
      <View style={[managerStyles.repoActionsRow, isTV && {paddingHorizontal: 26}]}>
        {isTV ? (
          <TVFocusable
            onPress={() => void handleRestoreDefaults()}
            disabled={restoringDefaults}
            borderRadius={999}
            focusScale={1.04}
            accessibilityRole="button"
            accessibilityLabel="Restore Default Sources">
            <View style={[managerStyles.repoActionPill, managerStyles.restoreRepoPill]}>
              {restoringDefaults ? (
                <LiquidRingSpinner
                  size={17}
                  strokeWidth={2.5}
                  accessibilityLabel="Restoring default sources"
                />
              ) : (
                <MaterialCommunityIcons
                  name="backup-restore"
                  size={17}
                  color={ALTSTREAM_COLORS.accents.emeraldDeep}
                />
              )}
              <RNText numberOfLines={1} style={managerStyles.restoreRepoText}>
                {restoringDefaults ? 'Syncing...' : 'Restore Default Sources'}
              </RNText>
            </View>
          </TVFocusable>
        ) : (
          <BouncyPressable
            onPress={() => void handleRestoreDefaults()}
            disabled={restoringDefaults}
            pressScale={0.94}
            hapticPreset="lightTap"
            accessibilityRole="button"
            accessibilityLabel="Restore Default Sources">
            <View style={[managerStyles.repoActionPill, managerStyles.restoreRepoPill]}>
              {restoringDefaults ? (
                <LiquidRingSpinner
                  size={17}
                  strokeWidth={2.5}
                  accessibilityLabel="Restoring default sources"
                />
              ) : (
                <MaterialCommunityIcons
                  name="backup-restore"
                  size={17}
                  color={ALTSTREAM_COLORS.accents.emeraldDeep}
                />
              )}
              <RNText numberOfLines={1} style={managerStyles.restoreRepoText}>
                {restoringDefaults ? 'Syncing...' : 'Restore Default Sources'}
              </RNText>
            </View>
          </BouncyPressable>
        )}

        {installedProviders.length > 0 ? (
          isTV ? (
            <TVFocusable
              onPress={() => {
                haptics.lightTap();
                setConfirmUninstallAllVisible(true);
              }}
              borderRadius={999}
              focusScale={1.04}
              accessibilityRole="button"
              accessibilityLabel="Uninstall All Providers">
              <View
                style={[
                  managerStyles.repoActionPill,
                  managerStyles.uninstallAllPill,
                ]}>
                <MaterialCommunityIcons
                  name="delete-sweep-outline"
                  size={17}
                  color={ALTSTREAM_COLORS.accents.coralDeep}
                />
                <RNText numberOfLines={1} style={managerStyles.uninstallAllText}>
                  Uninstall All ({installedProviders.length})
                </RNText>
              </View>
            </TVFocusable>
          ) : (
            <BouncyPressable
              onPress={() => {
                haptics.lightTap();
                setConfirmUninstallAllVisible(true);
              }}
              pressScale={0.94}
              hapticPreset="lightTap"
              accessibilityRole="button"
              accessibilityLabel="Uninstall All Providers">
              <View
                style={[
                  managerStyles.repoActionPill,
                  managerStyles.uninstallAllPill,
                ]}>
                <MaterialCommunityIcons
                  name="delete-sweep-outline"
                  size={17}
                  color={ALTSTREAM_COLORS.accents.coralDeep}
                />
                <RNText numberOfLines={1} style={managerStyles.uninstallAllText}>
                  Uninstall All ({installedProviders.length})
                </RNText>
              </View>
            </BouncyPressable>
          )
        ) : null}
      </View>

      <AppDialog
        visible={confirmUninstallAllVisible}
        title="Uninstall All Providers?"
        message={`This removes all ${installedProviders.length} installed providers so you can hand-pick only the ones you want. Your vega-org repository and watchlist will NOT be deleted.`}
        primary={primary}
        variant="warning"
        actions={[
          {label: 'Cancel'},
          {
            label: 'Uninstall All',
            variant: 'destructive',
            onPress: () => void confirmUninstallAllProviders(),
          },
        ]}
        onDismiss={() => setConfirmUninstallAllVisible(false)}
      />

      <SourcePickerModal
        visible={showSourcePicker}
        sources={sources}
        defaultSource={defaultSource}
        onDismiss={() => setShowSourcePicker(false)}
        onSelectSource={handleSelectSource}
        onRequestRemoveSource={author => setSourceToRemove(author)}
      />

      {showAddDialog && (
        <AddSourceModal
          visible
          initialValue={prefillValue}
          initialToken={prefillToken}
          onClose={closeAddDialog}
          onAdd={handleConfirmAdd}
        />
      )}

      <AppDialog
        visible={Boolean(invalidSourceMessage)}
        title="Invalid source"
        message={invalidSourceMessage || ''}
        primary={primary}
        variant="error"
        onDismiss={() => setInvalidSourceMessage(undefined)}
      />

      <AppDialog
        visible={Boolean(sourceToRemove)}
        title="Remove source?"
        message={`Remove ${sourceToRemove || 'this source'} from provider sources? Installed providers from it will also be removed.`}
        primary={primary}
        variant="warning"
        actions={[
          {label: 'Cancel'},
          {
            label: 'Remove',
            variant: 'destructive',
            onPress: confirmRemoveSource,
          },
        ]}
        onDismiss={() => setSourceToRemove(undefined)}
      />
    </View>
  );
};

export default ProviderSourceManager;

const managerStyles = StyleSheet.create({
  repoActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 10,
  },
  repoActionPill: {
    alignSelf: 'flex-start',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
    overflow: 'hidden',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  restoreRepoPill: {
    backgroundColor: 'rgba(16, 185, 129, 0.10)',
    borderColor: 'rgba(16, 185, 129, 0.30)',
  },
  restoreRepoText: {
    fontSize: 12.5,
    fontWeight: '800',
    color: ALTSTREAM_COLORS.accents.emeraldDeep,
  },
  uninstallAllPill: {
    backgroundColor: 'rgba(244, 63, 94, 0.10)',
    borderColor: 'rgba(244, 63, 94, 0.32)',
  },
  uninstallAllText: {
    fontSize: 12.5,
    fontWeight: '800',
    color: ALTSTREAM_COLORS.accents.coralDeep,
  },
});
