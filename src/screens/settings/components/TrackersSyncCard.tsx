import React, {useState} from 'react';
import {
  ActivityIndicator,
  Linking,
  Switch,
  TextInput,
  View,
} from 'react-native';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import {
  FluidPressable,
  PrismGlassCard,
  PrismPill,
  haptics,
} from '../../../components/ui';
import AppText from '../../../components/ui/Text';
import {
  ALTSTREAM_BORDERS,
  ALTSTREAM_COLORS,
  ALTSTREAM_GLASS,
} from '../../../components/ui/altstreamTheme';
import {useTrackerStore} from '../../../lib/trackers';
import {showPrismToast} from '../../../lib/zustand/prismToastStore';

const ANILIST_TOKEN_HELPER_URL = 'https://anilist.co/settings/developer';
const SIMKL_TOKEN_HELPER_URL = 'https://simkl.com/settings/developer/';

export const TrackersSyncCard: React.FC = () => {
  const {
    anilistProfile,
    simklProfile,
    simklClientId,
    autoScrobble,
    syncing,
    syncedEntries,
    lastError,
    setAutoScrobble,
    connectAniList,
    disconnectAniList,
    connectSimkl,
    disconnectSimkl,
    refreshSyncedLists,
  } = useTrackerStore();

  const [anilistInput, setAnilistInput] = useState('');
  const [simklTokenInput, setSimklTokenInput] = useState('');
  const [simklClientInput, setSimklClientInput] = useState(simklClientId || '');
  const [busyProvider, setBusyProvider] = useState<'anilist' | 'simkl' | null>(null);

  const handleConnectAniList = async () => {
    setBusyProvider('anilist');
    try {
      const profile = await connectAniList(anilistInput);
      setAnilistInput('');
      haptics.success();
      showPrismToast({
        title: `AniList connected (@${profile.username}) ✓`,
        variant: 'emerald',
        icon: 'check-circle-outline',
      });
    } catch (err) {
      showPrismToast({
        title: 'AniList connection failed',
        message: err instanceof Error ? err.message : 'Check personal access token.',
        variant: 'coral',
        icon: 'alert-circle-outline',
      });
    } finally {
      setBusyProvider(null);
    }
  };

  const handleConnectSimkl = async () => {
    setBusyProvider('simkl');
    try {
      const profile = await connectSimkl(simklTokenInput, simklClientInput);
      setSimklTokenInput('');
      haptics.success();
      showPrismToast({
        title: `Simkl connected (@${profile.username}) ✓`,
        variant: 'emerald',
        icon: 'check-circle-outline',
      });
    } catch (err) {
      showPrismToast({
        title: 'Simkl connection failed',
        message: err instanceof Error ? err.message : 'Check API Key & OAuth token.',
        variant: 'coral',
        icon: 'alert-circle-outline',
      });
    } finally {
      setBusyProvider(null);
    }
  };

  const handleSyncNow = async () => {
    haptics.lightTap();
    try {
      const entries = await refreshSyncedLists();
      showPrismToast({
        title: `Synced ${entries.length} tracker items ✓`,
        variant: 'emerald',
        icon: 'sync',
      });
    } catch (err) {
      showPrismToast({
        title: 'Tracker sync failed',
        message: err instanceof Error ? err.message : 'Try again shortly.',
        variant: 'coral',
        icon: 'alert-circle-outline',
      });
    }
  };

  const isAnyConnected = Boolean(anilistProfile || simklProfile);

  return (
    <PrismGlassCard
      accent="sky"
      radius={24}
      elevation="soft"
      style={{marginBottom: 22}}>
      <View style={{padding: 16, gap: 14}}>
        {/* Header */}
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 10,
          }}>
          <View style={{flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1}}>
            <View
              style={{
                width: 38,
                height: 38,
                borderRadius: 19,
                backgroundColor: ALTSTREAM_COLORS.accents.skySoft,
                borderWidth: 1,
                borderColor: 'rgba(14, 165, 233, 0.25)',
                alignItems: 'center',
                justifyContent: 'center',
              }}>
              <MaterialCommunityIcons
                name="sync-circle"
                size={22}
                color={ALTSTREAM_COLORS.accents.skyDeep}
              />
            </View>
            <View style={{flex: 1}}>
              <AppText
                role="titleMediumEmphasized"
                style={{color: ALTSTREAM_COLORS.text.primary, fontWeight: '800'}}>
                Trackers &amp; Sync
              </AppText>
              <AppText
                role="bodySmall"
                style={{color: ALTSTREAM_COLORS.text.secondary}}>
                2-way AniList &amp; Simkl lists + 85% auto-scrobble
              </AppText>
            </View>
          </View>
          {isAnyConnected ? (
            <PrismPill
              label={syncing ? 'Syncing…' : `Sync (${syncedEntries.length})`}
              icon="refresh"
              accent="emerald"
              active
              onPress={syncing ? undefined : () => void handleSyncNow()}
            />
          ) : null}
        </View>

        {/* Auto-scrobble switch row */}
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            backgroundColor: ALTSTREAM_GLASS.surfaceElevated,
            borderRadius: 16,
            borderWidth: 1,
            borderColor: ALTSTREAM_BORDERS.subtleSlate,
            paddingHorizontal: 12,
            paddingVertical: 10,
          }}>
          <View style={{flex: 1, paddingRight: 10}}>
            <AppText
              role="labelLarge"
              style={{color: ALTSTREAM_COLORS.text.primary, fontWeight: '700'}}>
              Auto-scrobble at 85%
            </AppText>
            <AppText
              role="bodySmall"
              style={{color: ALTSTREAM_COLORS.text.secondary}}>
              Mark episode progress automatically when crossing 85%
            </AppText>
          </View>
          <Switch
            value={autoScrobble}
            onValueChange={val => {
              haptics.softSelect();
              setAutoScrobble(val);
            }}
            trackColor={{
              false: 'rgba(148, 163, 184, 0.35)',
              true: ALTSTREAM_COLORS.accents.emerald,
            }}
            thumbColor="#FFFFFF"
          />
        </View>

        {/* AniList block */}
        <View
          style={{
            backgroundColor: ALTSTREAM_GLASS.surfaceElevated,
            borderRadius: 18,
            borderWidth: 1,
            borderColor: anilistProfile
              ? 'rgba(14, 165, 233, 0.35)'
              : ALTSTREAM_BORDERS.subtleSlate,
            padding: 12,
            gap: 10,
          }}>
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 8,
            }}>
            <View style={{flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1}}>
              <View
                style={{
                  width: 30,
                  height: 30,
                  borderRadius: 15,
                  backgroundColor: ALTSTREAM_COLORS.accents.skySoft,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}>
                <MaterialCommunityIcons
                  name="television-classic"
                  size={16}
                  color={ALTSTREAM_COLORS.accents.skyDeep}
                />
              </View>
              <View style={{flex: 1}}>
                <AppText
                  role="labelLarge"
                  style={{color: ALTSTREAM_COLORS.text.primary, fontWeight: '800'}}>
                  AniList
                </AppText>
                <AppText
                  role="bodySmall"
                  style={{
                    color: anilistProfile
                      ? ALTSTREAM_COLORS.accents.emeraldDeep
                      : ALTSTREAM_COLORS.text.secondary,
                  }}>
                  {anilistProfile
                    ? `Connected as @${anilistProfile.username}`
                    : 'Not connected'}
                </AppText>
              </View>
            </View>
            {anilistProfile ? (
              <PrismPill
                label="Disconnect"
                accent="coral"
                onPress={() => {
                  haptics.lightTap();
                  disconnectAniList();
                  showPrismToast({
                    title: 'AniList disconnected',
                    variant: 'orange',
                    icon: 'link-off',
                  });
                }}
              />
            ) : (
              <PrismPill
                label="Get Token"
                icon="open-in-new"
                accent="sky"
                active
                onPress={() => {
                  void Linking.openURL(ANILIST_TOKEN_HELPER_URL).catch(() => {});
                }}
              />
            )}
          </View>

          {!anilistProfile ? (
            <View style={{flexDirection: 'row', alignItems: 'center', gap: 8}}>
              <TextInput
                value={anilistInput}
                onChangeText={setAnilistInput}
                placeholder="Paste AniList personal access token…"
                placeholderTextColor={ALTSTREAM_COLORS.text.muted}
                secureTextEntry
                autoCapitalize="none"
                autoCorrect={false}
                style={{
                  flex: 1,
                  height: 40,
                  borderRadius: 12,
                  borderWidth: 1,
                  borderColor: ALTSTREAM_BORDERS.subtleSlate,
                  backgroundColor: '#FFFFFF',
                  paddingHorizontal: 10,
                  color: ALTSTREAM_COLORS.text.primary,
                  fontSize: 13,
                }}
              />
              <FluidPressable
                onPress={() => void handleConnectAniList()}
                disabled={busyProvider === 'anilist'}
                sheenBorderRadius={12}
                style={{
                  height: 40,
                  paddingHorizontal: 14,
                  borderRadius: 12,
                  backgroundColor: ALTSTREAM_COLORS.accents.sky,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}>
                {busyProvider === 'anilist' ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <AppText
                    role="labelMedium"
                    style={{color: '#FFFFFF', fontWeight: '800'}}>
                    Connect
                  </AppText>
                )}
              </FluidPressable>
            </View>
          ) : null}
        </View>

        {/* Simkl block */}
        <View
          style={{
            backgroundColor: ALTSTREAM_GLASS.surfaceElevated,
            borderRadius: 18,
            borderWidth: 1,
            borderColor: simklProfile
              ? 'rgba(245, 158, 11, 0.35)'
              : ALTSTREAM_BORDERS.subtleSlate,
            padding: 12,
            gap: 10,
          }}>
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 8,
            }}>
            <View style={{flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1}}>
              <View
                style={{
                  width: 30,
                  height: 30,
                  borderRadius: 15,
                  backgroundColor: ALTSTREAM_COLORS.accents.amberSoft,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}>
                <MaterialCommunityIcons
                  name="bookmark-check-outline"
                  size={16}
                  color={ALTSTREAM_COLORS.accents.amberDeep}
                />
              </View>
              <View style={{flex: 1}}>
                <AppText
                  role="labelLarge"
                  style={{color: ALTSTREAM_COLORS.text.primary, fontWeight: '800'}}>
                  Simkl
                </AppText>
                <AppText
                  role="bodySmall"
                  style={{
                    color: simklProfile
                      ? ALTSTREAM_COLORS.accents.emeraldDeep
                      : ALTSTREAM_COLORS.text.secondary,
                  }}>
                  {simklProfile
                    ? `Connected as @${simklProfile.username}`
                    : 'Not connected'}
                </AppText>
              </View>
            </View>
            {simklProfile ? (
              <PrismPill
                label="Disconnect"
                accent="coral"
                onPress={() => {
                  haptics.lightTap();
                  disconnectSimkl();
                  showPrismToast({
                    title: 'Simkl disconnected',
                    variant: 'orange',
                    icon: 'link-off',
                  });
                }}
              />
            ) : (
              <PrismPill
                label="Get Key"
                icon="open-in-new"
                accent="orange"
                active
                onPress={() => {
                  void Linking.openURL(SIMKL_TOKEN_HELPER_URL).catch(() => {});
                }}
              />
            )}
          </View>

          {!simklProfile ? (
            <View style={{gap: 8}}>
              <TextInput
                value={simklClientInput}
                onChangeText={setSimklClientInput}
                placeholder="Simkl Client ID (API key)…"
                placeholderTextColor={ALTSTREAM_COLORS.text.muted}
                autoCapitalize="none"
                autoCorrect={false}
                style={{
                  height: 38,
                  borderRadius: 12,
                  borderWidth: 1,
                  borderColor: ALTSTREAM_BORDERS.subtleSlate,
                  backgroundColor: '#FFFFFF',
                  paddingHorizontal: 10,
                  color: ALTSTREAM_COLORS.text.primary,
                  fontSize: 13,
                }}
              />
              <View style={{flexDirection: 'row', alignItems: 'center', gap: 8}}>
                <TextInput
                  value={simklTokenInput}
                  onChangeText={setSimklTokenInput}
                  placeholder="Paste Simkl OAuth token…"
                  placeholderTextColor={ALTSTREAM_COLORS.text.muted}
                  secureTextEntry
                  autoCapitalize="none"
                  autoCorrect={false}
                  style={{
                    flex: 1,
                    height: 40,
                    borderRadius: 12,
                    borderWidth: 1,
                    borderColor: ALTSTREAM_BORDERS.subtleSlate,
                    backgroundColor: '#FFFFFF',
                    paddingHorizontal: 10,
                    color: ALTSTREAM_COLORS.text.primary,
                    fontSize: 13,
                  }}
                />
                <FluidPressable
                  onPress={() => void handleConnectSimkl()}
                  disabled={busyProvider === 'simkl'}
                  sheenBorderRadius={12}
                  style={{
                    height: 40,
                    paddingHorizontal: 14,
                    borderRadius: 12,
                    backgroundColor: ALTSTREAM_COLORS.accents.amber,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}>
                  {busyProvider === 'simkl' ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <AppText
                      role="labelMedium"
                      style={{color: '#FFFFFF', fontWeight: '800'}}>
                      Connect
                    </AppText>
                  )}
                </FluidPressable>
              </View>
            </View>
          ) : null}
        </View>

        {lastError ? (
          <AppText
            role="bodySmall"
            style={{color: ALTSTREAM_COLORS.accents.coralDeep, fontWeight: '600'}}>
            {lastError}
          </AppText>
        ) : null}
      </View>
    </PrismGlassCard>
  );
};
