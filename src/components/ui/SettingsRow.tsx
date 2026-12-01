import {SettingsSearchAnchor} from './SettingsSearchTarget';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import React, {ReactNode} from 'react';
import {findNodeHandle, Platform, Pressable, View} from 'react-native';
import {useM3Colors} from '../../theme/M3PaletteContext';
import {isTV} from '../../lib/tv';
import {TVFocusable} from '../tv';
import AppText from './Text';
import {rippleColor} from './rippleColor';
import {ALTSTREAM_COLORS} from './altstreamTheme';

const SETTINGS_ACCENTS = [
  {color: ALTSTREAM_COLORS.accents.skyDeep, bg: ALTSTREAM_COLORS.accents.skySoft},
  {color: ALTSTREAM_COLORS.accents.emeraldDeep, bg: ALTSTREAM_COLORS.accents.emeraldSoft},
  {color: ALTSTREAM_COLORS.accents.amberDeep, bg: ALTSTREAM_COLORS.accents.amberSoft},
  {color: ALTSTREAM_COLORS.accents.coralDeep, bg: ALTSTREAM_COLORS.accents.coralSoft},
  {color: ALTSTREAM_COLORS.accents.cyanDeep, bg: ALTSTREAM_COLORS.accents.cyanSoft},
] as const;

function resolveSettingsIconAccent(icon?: string, title?: string) {
  const key = `${icon ?? ''} ${title ?? ''}`.toLowerCase();
  if (/palette|appearance|theme|color|display|home/.test(key)) {
    return SETTINGS_ACCENTS[0]; // Sky Blue
  }
  if (/play|video|player|gesture|seek|subtitle|caption|tune/.test(key)) {
    return SETTINGS_ACCENTS[1]; // Emerald
  }
  if (/download|storage|database|backup|sync|folder|sd/.test(key)) {
    return SETTINGS_ACCENTS[2]; // Golden Orange
  }
  if (/bell|update|history|puzzle|extension|provider|clear|delete|warning/.test(key)) {
    return SETTINGS_ACCENTS[3]; // Coral Red
  }
  if (/dns|web|wifi|network|info|about|proxy|server/.test(key)) {
    return SETTINGS_ACCENTS[4]; // Cyan
  }
  let hash = 0;
  for (let i = 0; i < key.length; i += 1) {
    hash = (hash * 31 + key.charCodeAt(i)) >>> 0;
  }
  return SETTINGS_ACCENTS[hash % SETTINGS_ACCENTS.length];
}

import useTVNavigationStore from '../../lib/zustand/tvNavigationStore';
import {useSafeIsNavFocused} from '../../lib/tv/useTVNavFocusMemory';

interface SettingsRowProps {
  title: string;
  description?: string;
  icon?: React.ComponentProps<typeof MaterialCommunityIcons>['name'];
  onPress?: () => void;
  onFocus?: () => void;
  trailing?: ReactNode;
  divider?: boolean;
  hasTVPreferredFocus?: boolean;
}

interface SettingsRowContentProps {
  title: string;
  description?: string;
  icon?: React.ComponentProps<typeof MaterialCommunityIcons>['name'];
  trailing?: ReactNode;
  divider: boolean;
  isFocused: boolean;
  showChevron: boolean;
  colors: ReturnType<typeof useM3Colors>;
}

const SettingsRowContent = ({
  title,
  description,
  icon,
  trailing,
  divider,
  isFocused,
  showChevron,
  colors,
}: SettingsRowContentProps) => {
  const iconAccent = resolveSettingsIconAccent(icon, title);
  return (
    <SettingsSearchAnchor label={title}>
      <View
        className="min-h-16 flex-row items-center px-4 py-3"
        style={{
          backgroundColor: isFocused
            ? colors.surfaceContainerHighest
            : 'transparent',
          borderRadius: isFocused ? 12 : 0,
          borderBottomColor: divider ? 'rgba(15, 23, 42, 0.08)' : 'transparent',
          borderBottomWidth: divider ? 1 : 0,
        }}>
        {icon ? (
          <View
            className="mr-4 h-10 w-10 items-center justify-center rounded-full"
            style={{backgroundColor: iconAccent.bg}}>
            <MaterialCommunityIcons
              name={icon}
              size={21}
              color={iconAccent.color}
              pointerEvents="none"
            />
          </View>
        ) : null}
        <View className="mr-3 flex-1">
          <AppText
            role="bodyLarge"
            style={{color: ALTSTREAM_COLORS.text.primary, fontWeight: '600'}}>
            {title}
          </AppText>
          {description ? (
            <AppText
              role="bodySmall"
              style={{color: ALTSTREAM_COLORS.text.secondary, marginTop: 2}}>
              {description}
            </AppText>
          ) : null}
        </View>
        {trailing ??
          (showChevron ? (
            <MaterialCommunityIcons
              name="chevron-right"
              size={22}
              color={ALTSTREAM_COLORS.text.muted}
              pointerEvents="none"
            />
          ) : null)}
      </View>
    </SettingsSearchAnchor>
  );
};

const TVSettingsRow = React.forwardRef<View, SettingsRowProps>(({
  title,
  description,
  icon,
  onPress,
  onFocus,
  trailing,
  divider = true,
  hasTVPreferredFocus,
}: SettingsRowProps, ref) => {
  const colors = useM3Colors();
  const internalRowRef = React.useRef<View>(null);
  const rowRef = (ref as React.RefObject<View>) || internalRowRef;
  const [rowHandle, setRowHandle] = React.useState<number | null>(null);
  const isNavFocused = useSafeIsNavFocused();

  const onLayout = React.useCallback(() => {
    if (rowRef.current) {
      const handle = findNodeHandle(rowRef.current);
      setRowHandle(handle);
      if (hasTVPreferredFocus && handle && isNavFocused) {
        useTVNavigationStore.getState().setActiveScreenFocusHandle(handle);
      }
    }
  }, [rowRef, hasTVPreferredFocus, isNavFocused]);

  const handleFocus = React.useCallback(() => {
    if (rowRef.current) {
      const handle = findNodeHandle(rowRef.current);
      if (handle) {
        useTVNavigationStore.getState().setActiveScreenFocusHandle(handle);
      }
    }
    onFocus?.();
  }, [onFocus, rowRef]);

  if (!onPress) {
    return (
      <SettingsRowContent
        title={title}
        description={description}
        icon={icon}
        trailing={trailing}
        divider={divider}
        isFocused={false}
        showChevron={false}
        colors={colors}
      />
    );
  }

  return (
    <TVFocusable
      ref={rowRef}
      onLayout={onLayout}
      onPress={onPress}
      onFocus={handleFocus}
      hasTVPreferredFocus={hasTVPreferredFocus}
      nextFocusRight={rowHandle}
      focusScale={1.02}
      borderRadius={12}
      accessibilityRole="button"
      accessibilityLabel={title}
      style={{width: '100%'}}>
      {({focused}) => (
        <SettingsRowContent
          title={title}
          description={description}
          icon={icon}
          trailing={trailing}
          divider={divider}
          isFocused={focused}
          showChevron={true}
          colors={colors}
        />
      )}
    </TVFocusable>
  );
});

const MobileSettingsRow = React.forwardRef<View, SettingsRowProps>(({
  title,
  description,
  icon,
  onPress,
  trailing,
  divider = true,
}: SettingsRowProps, ref) => {
  const colors = useM3Colors();

  if (!onPress) {
    return (
      <SettingsRowContent
        title={title}
        description={description}
        icon={icon}
        trailing={trailing}
        divider={divider}
        isFocused={false}
        showChevron={false}
        colors={colors}
      />
    );
  }

  return (
    <Pressable
      ref={ref as any}
      accessibilityRole="button"
      onPress={onPress}
      // Ripple keeps playing after a quick tap, unlike a pressed-state
      // opacity change that flips back before it can be seen.
      android_ripple={{color: rippleColor(colors.onSurface)}}
      style={({pressed}) => ({
        backgroundColor:
          pressed && Platform.OS !== 'android'
            ? colors.surfaceContainerHighest
            : 'transparent',
      })}>
      <SettingsRowContent
        title={title}
        description={description}
        icon={icon}
        trailing={trailing}
        divider={divider}
        isFocused={false}
        showChevron={true}
        colors={colors}
      />
    </Pressable>
  );
});

const SettingsRow = React.memo(isTV ? TVSettingsRow : MobileSettingsRow);

export default SettingsRow;
