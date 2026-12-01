import React, {useCallback} from 'react';
import {StyleSheet, View} from 'react-native';
import Animated, {
  type SharedValue,
  useAnimatedStyle,
} from 'react-native-reanimated';
import {ALTSTREAM_COLORS} from '../ui/altstreamTheme';
import AppText from '../ui/Text';
import {AnimatedTabIcon, type AnimatedTabIconName} from './AnimatedTabIcon';
import {GLASS_BAR_PADDING} from './FloatingTabBarInsetContext';

export const TAB_ACCENT_COLORS: Record<AnimatedTabIconName, string> = {
  home: ALTSTREAM_COLORS.accents.sky,
  search: ALTSTREAM_COLORS.accents.cyan,
  watchlist: ALTSTREAM_COLORS.accents.emerald,
  download: ALTSTREAM_COLORS.accents.amber,
  settings: ALTSTREAM_COLORS.accents.coral,
};

export interface GlassTabItem {
  key: string;
  label: string;
  icon: AnimatedTabIconName;
  accessibilityLabel?: string;
}

interface GlassTabBarItemProps {
  item: GlassTabItem;
  index: number;
  isFocused: boolean;
  showLabels: boolean;
  compactText: boolean;
  position: SharedValue<number>;
  onSelect: (index: number, options?: {skipHaptic?: boolean}) => boolean;
}

export const GlassTabBarItem = React.memo(function GlassTabBarItem({
  item,
  index,
  isFocused,
  showLabels,
  compactText,
  position,
  onSelect,
}: GlassTabBarItemProps) {
  const activeAccent = TAB_ACCENT_COLORS[item.icon] ?? ALTSTREAM_COLORS.accents.sky;
  const itemColor = isFocused ? activeAccent : ALTSTREAM_COLORS.text.secondary;

  const contentOpacityStyle = useAnimatedStyle(() => {
    const focus = Math.max(0, 1 - Math.abs(position.get() - index));
    return {
      opacity: 0.56 + 0.44 * focus,
    };
  });

  const contentScaleStyle = useAnimatedStyle(() => {
    const focus = Math.max(0, 1 - Math.abs(position.get() - index));
    return {
      transform: [{scale: 0.96 + 0.06 * focus}],
    };
  });

  const handleAccessibilityActivate = useCallback(() => {
    onSelect(index);
  }, [index, onSelect]);

  return (
    <View
      accessible
      accessibilityRole="tab"
      accessibilityState={isFocused ? {selected: true} : {}}
      accessibilityLabel={item.accessibilityLabel || item.label}
      accessibilityActions={[{name: 'activate'}]}
      onAccessibilityAction={handleAccessibilityActivate}
      style={[styles.tabItem, showLabels && styles.tabItemWithLabel]}>
      <Animated.View style={[styles.itemContent, contentOpacityStyle, contentScaleStyle]}>
        <AnimatedTabIcon
          name={item.icon}
          active={isFocused}
          color={itemColor}
          size={22}
        />
        {showLabels ? (
          <AppText
            role={isFocused ? 'labelMediumEmphasized' : 'labelMedium'}
            numberOfLines={1}
            ellipsizeMode="tail"
            maxFontSizeMultiplier={1.15}
            adjustsFontSizeToFit
            minimumFontScale={0.85}
            style={{
              color: itemColor,
              fontSize: compactText ? 10.5 : 11.5,
              lineHeight: compactText ? 13 : 14,
              letterSpacing: compactText ? 0.1 : 0.15,
              fontWeight: isFocused ? '700' : '500',
              marginTop: 2,
              textAlign: 'center',
              alignSelf: 'stretch',
            }}>
            {item.label}
          </AppText>
        ) : null}
      </Animated.View>
    </View>
  );
});

const styles = StyleSheet.create({
  tabItem: {
    flex: 1,
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: GLASS_BAR_PADDING,
  },
  tabItemWithLabel: {
    paddingHorizontal: 6,
    paddingBottom: 6,
  },
  itemContent: {
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
