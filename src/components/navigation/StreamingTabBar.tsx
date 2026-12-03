import type {BottomTabBarProps} from '@react-navigation/bottom-tabs';
import React, {useState} from 'react';
import LinearGradient from 'react-native-linear-gradient';
import {
  StyleSheet,
  View,
  findNodeHandle,
} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {settingsStorage} from '../../lib/storage';
import useNavigationPreferencesStore from '../../lib/zustand/navigationPreferencesStore';
import {useTabVisibilityStore} from '../../lib/zustand/tabVisibilityStore';
import {useM3Colors} from '../../theme/M3PaletteContext';
import {ALTSTREAM_COLORS} from '../ui/altstreamTheme';
import BouncyPressable from '../ui/BouncyPressable';
import {haptics} from '../ui/haptics';
import AppText from '../ui/Text';
import {AnimatedTabIcon, type AnimatedTabIconName} from './AnimatedTabIcon';
import {isTabRouteOnSubpage} from './FloatingTabBarInsetContext';
import {GlassTabBar, type GlassTabItem} from './GlassTabBar';
import {TAB_ACCENT_COLORS} from './GlassTabBarItem';
import {isTV} from '../../lib/tv/constants';
import {useTVFocusBorderColor} from '../../lib/tv/useTVFocusBorderColor';

const TAB_ICONS: Record<string, AnimatedTabIconName> = {
  HomeStack: 'home',
  SearchStack: 'search',
  WatchListStack: 'watchlist',
  DownloadsStack: 'download',
  SettingsStack: 'settings',
};

interface TabButtonProps {
  routeKey: string;
  routeName: string;
  isFocused: boolean;
  label: string;
  icon: AnimatedTabIconName;
  accessibilityLabel?: string;
  isNavigationRail: boolean;
  showLabels: boolean;
  colors: any;
  onPress: () => void;
  onLongPress: () => void;
}

import {TVFocusable} from '../tv';

import useTVNavigationStore, {
  selectRailFocusHandle,
} from '../../lib/zustand/tvNavigationStore';

const useRailFocusHandle = isTV
  ? () => useTVNavigationStore(selectRailFocusHandle)
  : () => null;

const StreamingTabButton = ({
  routeKey,
  isFocused,
  label,
  icon,
  accessibilityLabel,
  isNavigationRail,
  showLabels,
  colors,
  onPress,
  onLongPress,
}: TabButtonProps) => {
  const focusBorderColor = useTVFocusBorderColor();
  const railFocusHandle = useRailFocusHandle();
  const tabRef = React.useRef<View>(null);
  const [tabHandle, setTabHandle] = useState<number | null>(null);

  if (isTV) {
    return (
      <TVFocusable
        ref={tabRef}
        registerScreenFocus={false}
        onLayout={() => {
          if (tabRef.current) {
            setTabHandle(findNodeHandle(tabRef.current));
          }
        }}
        nextFocusLeft={tabHandle}
        nextFocusRight={railFocusHandle ?? undefined}
        key={routeKey}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel || label}
        onPress={onPress}
        onLongPress={onLongPress}
        focusScale={1.06}
        showFocusBorder={false}
        style={{
          alignItems: 'center',
          height: showLabels ? 74 : 56,
          justifyContent: 'center',
          width: 92,
          marginVertical: 3,
        }}>
        {({focused}) => (
          <>
            {isFocused ? (
              <LinearGradient
                colors={['#0EA5E9', '#10B981']}
                start={{x: 0, y: 0}}
                end={{x: 1, y: 1}}
                style={{
                  alignItems: 'center',
                  justifyContent: 'center',
                  width: 64,
                  height: 38,
                  borderRadius: 14,
                  overflow: 'hidden',
                  borderWidth: focused ? 2.5 : 1.5,
                  borderColor: focused ? '#0F172A' : 'rgba(255, 255, 255, 0.72)',
                  shadowColor: '#0EA5E9',
                  shadowOffset: {width: 0, height: 4},
                  shadowOpacity: 0.28,
                  shadowRadius: 8,
                  elevation: 4,
                }}>
                <AnimatedTabIcon
                  name={icon}
                  active={true}
                  color="#FFFFFF"
                  size={23}
                />
              </LinearGradient>
            ) : (
              <View
                pointerEvents="none"
                style={{
                  alignItems: 'center',
                  justifyContent: 'center',
                  width: 64,
                  height: 38,
                  borderRadius: 14,
                  overflow: 'hidden',
                  backgroundColor: focused
                    ? '#E0F2FE'
                    : 'rgba(241, 245, 249, 0.75)',
                  borderColor: focused
                    ? '#0EA5E9'
                    : 'rgba(14, 165, 233, 0.14)',
                  borderWidth: focused ? 2.5 : 1,
                }}>
                <AnimatedTabIcon
                  name={icon}
                  active={focused}
                  color={focused ? '#0284C7' : '#64748B'}
                  size={23}
                />
              </View>
            )}
            {showLabels ? (
              <AppText
                role={
                  isFocused || focused ? 'labelMediumEmphasized' : 'labelMedium'
                }
                numberOfLines={1}
                style={{
                  color: focused
                    ? '#0284C7'
                    : isFocused
                      ? '#0F172A'
                      : '#64748B',
                  marginTop: 5,
                  textAlign: 'center',
                  fontSize: 11.5,
                  fontWeight: focused || isFocused ? '700' : '500',
                }}>
                {label}
              </AppText>
            ) : null}
          </>
        )}
      </TVFocusable>
    );
  }

  const tabAccent = TAB_ACCENT_COLORS[icon] ?? colors.primary;

  return (
    <BouncyPressable
      key={routeKey}
      accessibilityRole="button"
      accessibilityState={isFocused ? {selected: true} : {}}
      accessibilityLabel={accessibilityLabel || label}
      haptic={false}
      pressScale={0.93}
      onLongPress={onLongPress}
      onPress={onPress}
      containerStyle={{
        flex: isNavigationRail ? undefined : 1,
        width: isNavigationRail ? 88 : undefined,
      }}
      style={{
        alignItems: 'center',
        height: isNavigationRail
          ? showLabels
            ? 72
            : 56
          : showLabels
            ? 58
            : 42,
        justifyContent: 'center',
        minWidth: 48,
        width: isNavigationRail ? 88 : undefined,
      }}>
      <View
        pointerEvents="none"
        style={{
          alignItems: 'center',
          backgroundColor: isFocused ? `${tabAccent}20` : 'transparent',
          borderRadius: 16,
          height: 34,
          justifyContent: 'center',
          overflow: 'hidden',
          width: 58,
        }}>
        <AnimatedTabIcon
          name={icon}
          active={isFocused}
          color={isFocused ? tabAccent : ALTSTREAM_COLORS.text.secondary}
          size={24}
        />
      </View>
      {showLabels ? (
        <AppText
          role={isFocused ? 'labelMediumEmphasized' : 'labelMedium'}
          numberOfLines={1}
          style={{
            color: isFocused ? tabAccent : ALTSTREAM_COLORS.text.secondary,
            marginTop: 4,
            textAlign: 'center',
            fontWeight: isFocused ? '700' : '500',
          }}>
          {label}
        </AppText>
      ) : null}
    </BouncyPressable>
  );
};

const getTabLabel = (
  descriptors: BottomTabBarProps['descriptors'],
  routeKey: string,
  routeName: string,
) => {
  const descriptor = descriptors[routeKey];
  return typeof descriptor?.options.tabBarLabel === 'string'
    ? descriptor.options.tabBarLabel
    : typeof descriptor?.options.title === 'string'
      ? descriptor.options.title
      : routeName;
};

const StreamingTabBar = ({
  state,
  descriptors,
  navigation,
  blurTarget,
}: BottomTabBarProps & {blurTarget?: View}) => {
  const colors = useM3Colors();
  const insets = useSafeAreaInsets();
  const isNavigationRail = isTV;
  const glassEnabled = useNavigationPreferencesStore(
    state => state.glassTabBar,
  );
  const hideGlassTabBarInSubpages = useNavigationPreferencesStore(
    state => state.hideGlassTabBarInSubpages,
  );
  const glass = glassEnabled && !isNavigationRail;
  const showLabels = settingsStorage.showTabBarLabels();
  const bottomBarPadding = Math.max(insets.bottom, 8);
  const activeTabKey = state.routes[state.index]?.key ?? null;
  const activeSubpage = useTabVisibilityStore(s => activeTabKey ? s.subpages[activeTabKey] : undefined);
  const stateRef = React.useRef(state);
  const navigationRef = React.useRef(navigation);

  React.useLayoutEffect(() => {
    stateRef.current = state;
    navigationRef.current = navigation;
  }, [navigation, state]);

  React.useLayoutEffect(() => {
    if (isTV) useTVNavigationStore.getState().setActiveTabKey(activeTabKey);
  }, [activeTabKey]);

  const activateTab = React.useCallback(
    (index: number, options?: {skipHaptic?: boolean}) => {
      const currentState = stateRef.current;
      const currentNavigation = navigationRef.current;
      const route = currentState.routes[index];
      if (!route) return false;

      const event = currentNavigation.emit({
        type: 'tabPress',
        target: route.key,
        canPreventDefault: true,
      });
      if (event.defaultPrevented) return false;

      if (index !== currentState.index) {
        if (!options?.skipHaptic) {
          haptics.lightTap();
        }
        currentNavigation.navigate(route.name, route.params);
      }
      return true;
    },
    [],
  );

  const glassItems: GlassTabItem[] = React.useMemo(
    () =>
      state.routes.map(route => {
        const descriptor = descriptors[route.key];
        return {
          key: route.key,
          label: getTabLabel(descriptors, route.key, route.name),
          icon: TAB_ICONS[route.name] ?? 'home',
          accessibilityLabel: descriptor?.options.tabBarAccessibilityLabel,
        };
      }),
    [descriptors, state.routes],
  );

  if (glass) {
    const activeRoute = state.routes[state.index];
    const hiddenOnSubpage =
      hideGlassTabBarInSubpages && (activeSubpage ?? isTabRouteOnSubpage(activeRoute));
    const hideOnKeyboard = Boolean(
      activeRoute
        ? descriptors[activeRoute.key]?.options.tabBarHideOnKeyboard
        : false,
    );

    return (
      <GlassTabBar
        blurTarget={blurTarget}
        items={glassItems}
        selectedIndex={state.index}
        showLabels={showLabels}
        hideOnKeyboard={hideOnKeyboard}
        hidden={hiddenOnSubpage}
        onSelect={activateTab}
      />
    );
  }

  const tabs = state.routes.map((route, index) => {
    const descriptor = descriptors[route.key];
    return (
      <StreamingTabButton
        key={route.key}
        routeKey={route.key}
        routeName={route.name}
        isFocused={state.index === index}
        label={getTabLabel(descriptors, route.key, route.name)}
        icon={TAB_ICONS[route.name] ?? 'home'}
        accessibilityLabel={descriptor.options.tabBarAccessibilityLabel}
        isNavigationRail={isNavigationRail}
        showLabels={showLabels}
        colors={colors}
        onPress={() => activateTab(index)}
        onLongPress={() =>
          navigation.emit({type: 'tabLongPress', target: route.key})
        }
      />
    );
  });

  return (
    <View
      style={{
        backgroundColor: isNavigationRail
          ? 'rgba(255, 255, 255, 0.95)'
          : 'rgba(255, 255, 255, 0.90)',
        borderRightColor: isNavigationRail
          ? 'rgba(14, 165, 233, 0.18)'
          : undefined,
        borderRightWidth: isNavigationRail ? 1.5 : 0,
        borderTopColor: isNavigationRail ? undefined : 'rgba(15, 23, 42, 0.08)',
        borderTopWidth: isNavigationRail ? 0 : StyleSheet.hairlineWidth,
        height: isNavigationRail ? '100%' : undefined,
        paddingBottom: isNavigationRail
          ? Math.max(insets.bottom, 16)
          : bottomBarPadding,
        paddingLeft: isNavigationRail ? insets.left : 4,
        paddingRight: 4,
        paddingTop: isNavigationRail ? Math.max(insets.top, 20) : 6,
        width: isNavigationRail ? 108 + insets.left : undefined,
        shadowColor: isNavigationRail ? '#0F172A' : undefined,
        shadowOffset: isNavigationRail ? {width: 4, height: 0} : undefined,
        shadowOpacity: isNavigationRail ? 0.06 : undefined,
        shadowRadius: isNavigationRail ? 12 : undefined,
        elevation: isNavigationRail ? 6 : 0,
      }}>
      {isNavigationRail ? (
        <View
          pointerEvents="none"
          style={{
            alignItems: 'center',
            marginBottom: 18,
            paddingBottom: 14,
            borderBottomWidth: 1,
            borderBottomColor: 'rgba(14, 165, 233, 0.14)',
            width: 84,
            alignSelf: 'center',
          }}>
          <LinearGradient
            colors={['#0EA5E9', '#10B981']}
            start={{x: 0, y: 0}}
            end={{x: 1, y: 1}}
            style={{
              width: 42,
              height: 42,
              borderRadius: 14,
              overflow: 'hidden',
              alignItems: 'center',
              justifyContent: 'center',
              shadowColor: '#0EA5E9',
              shadowOffset: {width: 0, height: 4},
              shadowOpacity: 0.25,
              shadowRadius: 8,
              elevation: 4,
            }}>
            <AppText
              role="titleMediumEmphasized"
              style={{color: '#FFFFFF', fontSize: 18, fontWeight: '800', marginLeft: 2}}>
              ▶
            </AppText>
          </LinearGradient>
          <AppText
            role="labelSmall"
            numberOfLines={1}
            style={{
              color: '#0F172A',
              fontWeight: '800',
              fontSize: 11.5,
              marginTop: 6,
            }}>
            AltStream
          </AppText>
          <AppText
            role="labelSmall"
            numberOfLines={1}
            style={{
              color: '#0284C7',
              fontWeight: '700',
              fontSize: 9.5,
              marginTop: 1,
            }}>
            by Karan
          </AppText>
        </View>
      ) : null}
      <View
        style={{
          alignItems: isNavigationRail ? 'center' : undefined,
          flex: isNavigationRail ? 1 : undefined,
          flexDirection: isNavigationRail ? 'column' : 'row',
          justifyContent: isNavigationRail ? 'center' : undefined,
          gap: isNavigationRail ? 6 : undefined,
          height: isNavigationRail ? undefined : showLabels ? 58 : 42,
        }}>
        {tabs}
      </View>
    </View>
  );
};

export default StreamingTabBar;
