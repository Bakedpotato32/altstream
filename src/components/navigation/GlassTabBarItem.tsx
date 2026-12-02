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
  home: '#0EA5E9', // Sky Blue
  search: '#F43F5E', // Coral Red
  watchlist: '#10B981', // Emerald
  download: '#F59E0B', // Golden Orange
  settings: '#06B6D4', // Cyan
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
      opacity: 0.62 + 0.38 * focus,
    };
  });

  const contentLiftStyle = useAnimatedStyle(() => {
    const focus = Math.max(0, 1 - Math.abs(position.get() - index));
    return {
      transform: [
        {translateY: -2 * focus},
        {scale: 0.96 + 0.08 * focus},
      ],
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
      <Animated.View style={[styles.itemContent, contentOpacityStyle, contentLiftStyle]}>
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
