import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {View, Text, BackHandler, findNodeHandle, Switch} from 'react-native';
// The gesture handler ScrollView lets a held row take over from scrolling.
import {ScrollView} from 'react-native-gesture-handler';
import React, {useEffect, useMemo} from 'react';
import LinearGradient from 'react-native-linear-gradient';
import useContentStore from '../lib/zustand/contentStore';
import {MaterialIcons} from '@expo/vector-icons';
import {useM3Colors} from '../theme/M3PaletteContext';
import {isTV} from '../lib/tv';
import {TVFocusable, TVFocusGuide} from './tv';
import {useTVFocusBorderColor} from '../lib/tv/useTVFocusBorderColor';
import ProviderIcon from './ProviderIcon';
import ProviderAdultBadge from './ProviderAdultBadge';
import {useBrowsingProvider, useVisibleInstalledProviders} from '../lib/hooks/useVisibleProviders';
import ReorderableProviderList from './ReorderableProviderList';
import {ALTSTREAM_BORDERS, ALTSTREAM_COLORS, ALTSTREAM_GLASS} from './ui/altstreamTheme';
import {haptics} from './ui/haptics';
import {PrismGlassCard, PrismPill} from './ui';
import {
  getCachedProviderHealth,
  getProviderHealthKey,
  isSkipOfflineProvidersEnabled,
  pingAllProvidersHealth,
  setSkipOfflineProvidersEnabled,
  type ProviderHealthEntry,
} from '../lib/providers/providerHealth';
import {useFloatingTabBarInset} from './navigation/FloatingTabBarInsetContext';

interface ProviderDrawerProps {
  onClose: () => void;
  /** The mobile drawer renders its content while closed. */
  isOpen?: boolean;
  onSelectProvider?: (
    provider: import('../lib/storage/extensionStorage').ProviderExtension,
  ) => void;
}

const ProviderDrawer = ({
  onClose,
  isOpen = true,
  onSelectProvider,
}: ProviderDrawerProps) => {
  const provider = useBrowsingProvider();
  const setProvider = useContentStore(state => state.setProvider);
  const installedProviders = useVisibleInstalledProviders();
  const hasSelectedProvider = installedProviders.some(
    item => item.value === provider.value,
  );
  const primary = useM3Colors().primary;
  const insets = useSafeAreaInsets();
  const floatingTabBarInset = useFloatingTabBarInset();
  const focusBorderColor = useTVFocusBorderColor(primary);
  const mountTimeRef = React.useRef<number>(Date.now());
  const closeRef = React.useRef<View>(null);
  const firstProviderRef = React.useRef<View>(null);
  const [closeNode, setCloseNode] = React.useState<number | null>(null);
  const [firstProviderNode, setFirstProviderNode] = React.useState<number | null>(null);
  const [healthMap, setHealthMap] = React.useState<Record<string, ProviderHealthEntry>>(() => {
    const initial: Record<string, ProviderHealthEntry> = {};
    installedProviders.forEach(p => {
      const cached = getCachedProviderHealth(p);
      if (cached) {
        initial[getProviderHealthKey(p)] = cached;
      }
    });
    return initial;
  });
  const [pinging, setPinging] = React.useState(false);
  const [skipOffline, setSkipOffline] = React.useState(() =>
    isSkipOfflineProvidersEnabled(),
  );

  const runHealthCheck = React.useCallback(
    (force = false) => {
      if (installedProviders.length === 0) return;
      setPinging(true);
      pingAllProvidersHealth(
        installedProviders,
        updated => setHealthMap(prev => ({...prev, ...updated})),
        force,
      )
        .catch(() => {})
        .finally(() => setPinging(false));
    },
    [installedProviders],
  );

  useEffect(() => {
    if (!isOpen) return;
    runHealthCheck(false);
  }, [isOpen, runHealthCheck]);

  const healthCounts = useMemo(() => {
    let fast = 0;
    let slow = 0;
    let offline = 0;
    for (const item of installedProviders) {
      const entry = healthMap[getProviderHealthKey(item)];
      if (entry?.status === 'fast') fast += 1;
      else if (entry?.status === 'slow') slow += 1;
      else if (entry?.status === 'offline') offline += 1;
    }
    return {fast, slow, offline};
  }, [healthMap, installedProviders]);

  const handleClose = React.useCallback(() => {
    if (Date.now() - mountTimeRef.current < 350) return;
    onClose();
  }, [onClose]);

  const handleSelectProvider = React.useCallback(
    (item: any) => {
      if (Date.now() - mountTimeRef.current < 350) return;
      haptics.softSelect();
      if (onSelectProvider) onSelectProvider(item);
      else {
        setProvider(item);
        onClose();
      }
    },
    [setProvider, onClose, onSelectProvider],
  );

  useEffect(() => {
    // A closed drawer must not swallow back presses for the whole app.
    if (!isOpen) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      handleClose();
      return true;
    });
    return () => sub.remove();
  }, [handleClose, isOpen]);

  return (
    <TVFocusGuide
      trapFocusLeft={true}
      trapFocusRight={true}
      trapFocusUp={true}
      trapFocusDown={true}
      style={{
        flex: 1,
        backgroundColor: isTV
          ? ALTSTREAM_COLORS.canvas.alabaster
          : 'rgba(248, 250, 252, 0.96)',
        borderRightColor: ALTSTREAM_BORDERS.hairlineWhite,
        borderRightWidth: 1,
      }}>
      {!isTV && (
        <LinearGradient
          pointerEvents="none"
          colors={[
            'rgba(224, 242, 254, 0.52)',
            'rgba(248, 250, 252, 0.92)',
            'rgba(236, 253, 245, 0.48)',
          ]}
          start={{x: 0, y: 0}}
          end={{x: 1, y: 1}}
          style={{position: 'absolute', top: 0, left: 0, right: 0, bottom: 0}}
        />
      )}
      <View
        style={{
          borderBottomColor: ALTSTREAM_BORDERS.subtleSlate,
          borderBottomWidth: 1,
          paddingBottom: 12,
          paddingHorizontal: 14,
          paddingTop: isTV ? 28 : insets.top + 12,
          gap: 10,
        }}>
        <View
          style={{
            flexDirection: 'row',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 8,
          }}>
          <View style={{flex: 1}}>
            <Text style={{color: ALTSTREAM_COLORS.text.primary}} className="text-xl font-extrabold">
              Sources
            </Text>
            <Text style={{color: ALTSTREAM_COLORS.text.secondary}} className="text-xs font-medium">
              Live latency & 1-tap priority order
            </Text>
          </View>
          {isTV ? (
            <TVFocusable
              ref={closeRef}
              onLayout={() => setCloseNode(findNodeHandle(closeRef.current))}
              nextFocusDown={firstProviderNode}
              accessibilityRole="button"
              accessibilityLabel="Close drawer"
              hasTVPreferredFocus={false}
              onPress={handleClose}
              borderRadius={20}
              focusScale={1.1}
              focusBorderColor={focusBorderColor}
              style={{
                alignItems: 'center',
                backgroundColor: ALTSTREAM_GLASS.surfaceElevated,
                borderColor: ALTSTREAM_BORDERS.subtleSlate,
                borderWidth: 1,
                borderRadius: 20,
                height: 40,
                justifyContent: 'center',
                width: 40,
              }}>
              <MaterialIcons name="close" size={24} color={ALTSTREAM_COLORS.text.primary} />
            </TVFocusable>
          ) : (
            <PrismPill
              label={pinging ? 'Pinging…' : 'Ping All'}
              icon={
                <MaterialIcons
                  name="network-check"
                  size={15}
                  color={ALTSTREAM_COLORS.accents.skyDeep}
                />
              }
              accent="sky"
              disabled={pinging}
              accessibilityLabel="Ping All"
              onPress={() => {
                haptics.lightTap();
                runHealthCheck(true);
              }}
            />
          )}
        </View>

        {/* Live Latency Summary Badges */}
        {installedProviders.length > 0 && (
          <View style={{flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap'}}>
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
              <View style={{width: 6, height: 6, borderRadius: 3, backgroundColor: '#10B981'}} />
              <Text style={{color: '#059669', fontSize: 10.5, fontWeight: '800'}}>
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
              <View style={{width: 6, height: 6, borderRadius: 3, backgroundColor: '#F59E0B'}} />
              <Text style={{color: '#D97706', fontSize: 10.5, fontWeight: '800'}}>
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
              <View style={{width: 6, height: 6, borderRadius: 3, backgroundColor: '#F43F5E'}} />
              <Text style={{color: '#E11D48', fontSize: 10.5, fontWeight: '800'}}>
                Offline {healthCounts.offline}
              </Text>
            </View>
          </View>
        )}

        {!isTV && (
          <PrismGlassCard
            accent={skipOffline ? 'emerald' : 'neutral'}
            radius={16}
            padding={0}>
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                paddingHorizontal: 11,
                paddingVertical: 8,
                gap: 8,
              }}>
              <Text
                numberOfLines={1}
                style={{
                  color: ALTSTREAM_COLORS.text.primary,
                  fontSize: 11.5,
                  fontWeight: '700',
                  flex: 1,
                }}>
                Skip offline in 1-Tap Search
              </Text>
              <Switch
                value={skipOffline}
                onValueChange={val => {
                  haptics.softSelect();
                  setSkipOffline(val);
                  setSkipOfflineProvidersEnabled(val);
                }}
                trackColor={{false: 'rgba(15, 23, 42, 0.14)', true: '#10B981'}}
                thumbColor="#FFFFFF"
              />
            </View>
          </PrismGlassCard>
        )}
      </View>

      <TVFocusGuide
        autoFocus={true}
        trapFocusLeft={true}
        trapFocusRight={true}
        trapFocusUp={false}
        trapFocusDown={true}
        style={{flex: 1}}>
        <ScrollView
          showsVerticalScrollIndicator={false}
          className="flex-1 px-2"
          contentContainerStyle={{paddingBottom: Math.max(64, floatingTabBarInset)}}>
          {/* TV keeps a plain list: rows are picked with the remote. */}
          {isTV &&
            installedProviders.map((item, index) => {
              const isSelected = provider.value === item.value;
              const isPreferred = hasSelectedProvider
                ? isSelected
                : index === 0;
              const health = healthMap[getProviderHealthKey(item)];
              const healthLabel =
                health?.status === 'fast'
                  ? `Fast • ${health.latencyMs ?? 80}ms`
                  : health?.status === 'slow'
                    ? `Slow • ${health.latencyMs ?? 800}ms`
                    : health?.status === 'offline'
                      ? 'Offline'
                      : undefined;

              return (
                <TVFocusable
                  key={item.value}
                  ref={index === 0 ? firstProviderRef : undefined}
                  onLayout={index === 0 ? () => setFirstProviderNode(findNodeHandle(firstProviderRef.current)) : undefined}
                  nextFocusUp={index === 0 ? closeNode : undefined}
                  hasTVPreferredFocus={isPreferred}
                  onPress={() => handleSelectProvider(item)}
                  borderRadius={12}
                  focusScale={1.03}
                  focusBorderColor={focusBorderColor}
                  style={{
                    alignItems: 'center',
                    backgroundColor: isSelected
                      ? ALTSTREAM_COLORS.accents.skySoft
                      : ALTSTREAM_GLASS.surfaceElevated,
                    borderColor: isSelected
                      ? ALTSTREAM_BORDERS.sky
                      : ALTSTREAM_BORDERS.subtleSlate,
                    borderWidth: 1,
                    borderRadius: 12,
                    flexDirection: 'row',
                    justifyContent: 'space-between',
                    marginVertical: 3,
                    paddingHorizontal: 16,
                    paddingVertical: 13,
                  }}>
                  {({focused}) => (
                    <>
                      <View
                        style={{alignItems: 'center', flexDirection: 'row', flex: 1}}>
                        <ProviderIcon
                          uri={item.icon}
                          name={item.display_name}
                          size={24}
                          background={ALTSTREAM_COLORS.canvas.skyMist}
                          color={focused || isSelected ? ALTSTREAM_COLORS.accents.sky : ALTSTREAM_COLORS.text.secondary}
                        />
                        <View style={{marginLeft: 10, flex: 1}}>
                          <View style={{flexDirection: 'row', alignItems: 'center', gap: 4}}>
                            <Text
                              style={{
                                color:
                                  focused || isSelected ? ALTSTREAM_COLORS.text.primary : ALTSTREAM_COLORS.text.secondary,
                                fontSize: 16.5,
                                fontWeight: focused || isSelected ? '700' : '500',
                              }}>
                              {item.display_name}
                            </Text>
                            {item.adult === true && <ProviderAdultBadge />}
                          </View>
                          {healthLabel ? (
                            <Text style={{fontSize: 10.5, color: ALTSTREAM_COLORS.text.muted}}>
                              {healthLabel}
                            </Text>
                          ) : null}
                        </View>
                      </View>
                      {isSelected && (
                        <MaterialIcons name="check" size={22} color={ALTSTREAM_COLORS.accents.sky} />
                      )}
                    </>
                  )}
                </TVFocusable>
              );
            })}
          {!isTV && (
            <ReorderableProviderList
              providers={installedProviders}
              selectedValue={provider.value}
              primary={primary}
              healthMap={healthMap}
              onSelect={handleSelectProvider}
            />
          )}
        </ScrollView>
      </TVFocusGuide>
    </TVFocusGuide>
  );
};

export default ProviderDrawer;
