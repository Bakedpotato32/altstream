import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {View, Text, BackHandler, findNodeHandle} from 'react-native';
// The gesture handler ScrollView lets a held row take over from scrolling.
import {ScrollView} from 'react-native-gesture-handler';
import React, {useEffect} from 'react';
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
import {FluidPressable, PrismGlassCard, PrismPill} from './ui';
import {
  getCachedProviderHealth,
  getProviderHealthKey,
  isSkipOfflineProvidersEnabled,
  pingAllProvidersHealth,
  setSkipOfflineProvidersEnabled,
  type ProviderHealthEntry,
} from '../lib/providers/providerHealth';
import {Switch} from 'react-native';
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
        backgroundColor: isTV ? ALTSTREAM_COLORS.canvas.alabaster : 'rgba(248, 250, 252, 0.96)',
        borderRightColor: ALTSTREAM_BORDERS.subtleSlate,
        borderRightWidth: 1,
      }}>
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
          }}>
          <View>
            <Text style={{color: ALTSTREAM_COLORS.text.primary}} className="text-xl font-extrabold">
              Sources
            </Text>
            <Text style={{color: ALTSTREAM_COLORS.text.secondary}} className="text-xs font-medium">
              Live provider health & order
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
              label={pinging ? 'Pinging' : 'Ping'}
              icon="radar"
              accent="sky"
              onPress={() => {
                haptics.lightTap();
                runHealthCheck(true);
              }}
            />
          )}
        </View>

        {!isTV && (
          <PrismGlassCard accent={skipOffline ? 'emerald' : 'neutral'} radius={16}>
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                paddingHorizontal: 10,
                paddingVertical: 7,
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
              // One preferred item only: the selected provider, else the first.
              const isPreferred = hasSelectedProvider
                ? isSelected
                : index === 0;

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
                        style={{alignItems: 'center', flexDirection: 'row'}}>
                        <ProviderIcon
                          uri={item.icon}
                          name={item.display_name}
                          size={24}
                          background={ALTSTREAM_COLORS.canvas.skyMist}
                          color={focused || isSelected ? ALTSTREAM_COLORS.accents.sky : ALTSTREAM_COLORS.text.secondary}
                        />
                        <Text
                          style={{
                            color:
                              focused || isSelected ? ALTSTREAM_COLORS.text.primary : ALTSTREAM_COLORS.text.secondary,
                            fontSize: 16.5,
                            fontWeight: focused || isSelected ? '700' : '500',
                            marginLeft: 10,
                          }}>
                          {item.display_name}
                        </Text>
                        {item.adult === true && <ProviderAdultBadge />}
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
