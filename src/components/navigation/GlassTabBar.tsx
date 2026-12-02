import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import LinearGradient from 'react-native-linear-gradient';
import {GestureDetector} from 'react-native-gesture-handler';

const ExpoBlurView: React.ComponentType<any> | null =
  Platform.OS === 'ios' ? require('expo-blur').BlurView : null;
import Animated, {
  Easing,
  runOnJS,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import {
  I18nManager,
  Keyboard,
  type LayoutChangeEvent,
  Platform,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {
  GLASS_BAR_BOTTOM_MARGIN,
  GLASS_BAR_HEIGHT_COMPACT,
  GLASS_BAR_HEIGHT_WITH_LABELS,
  GLASS_BAR_MIN_BOTTOM_INSET,
  GLASS_BAR_PADDING,
} from './FloatingTabBarInsetContext';
import {
  GlassTabBarItem,
  TAB_ACCENT_COLORS,
  type GlassTabItem,
} from './GlassTabBarItem';
import {useGlassTabBarGesture} from './useGlassTabBarGesture';

function withAlpha(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) {
    return `rgba(14, 165, 233, ${alpha})`;
  }
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export type {GlassTabItem};

interface GlassTabBarProps {
  items: GlassTabItem[];
  selectedIndex: number;
  showLabels: boolean;
  hideOnKeyboard?: boolean;
  hidden?: boolean;
  blurTarget?: View;
  onSelect: (index: number, options?: {skipHaptic?: boolean}) => boolean;
}

const SUBPAGE_TRANSITION_MS = 200;
const GLASS_GRADIENT_COLORS = [
  'rgba(255, 255, 255, 0.88)',
  'rgba(255, 255, 255, 0.72)',
];
const SPECULAR_SHEEN_COLORS = [
  'rgba(255, 255, 255, 0.78)',
  'rgba(224, 242, 254, 0.22)',
  'rgba(209, 250, 229, 0.14)',
];

const GlassTabBarBackdrop = React.memo(function GlassTabBarBackdrop({
  activeAccentColor,
}: {
  blurActive?: boolean;
  blurTarget?: View;
  activeAccentColor: string;
}) {
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <LinearGradient
        colors={GLASS_GRADIENT_COLORS}
        start={{x: 0, y: 0}}
        end={{x: 0, y: 1}}
        style={StyleSheet.absoluteFill}
      />
      <LinearGradient
        colors={SPECULAR_SHEEN_COLORS}
        start={{x: 0, y: 0}}
        end={{x: 1, y: 1}}
        style={StyleSheet.absoluteFill}
      />
      <LinearGradient
        colors={[withAlpha(activeAccentColor, 0.12), 'rgba(255,255,255,0)']}
        start={{x: 0.5, y: 0}}
        end={{x: 0.5, y: 1}}
        style={StyleSheet.absoluteFill}
      />
      <View
        style={{
          position: 'absolute',
          top: 0,
          left: 16,
          right: 16,
          height: 1,
          backgroundColor: 'rgba(255, 255, 255, 0.96)',
        }}
      />
    </View>
  );
});

export const GlassTabBar = React.memo(function GlassTabBar({
  items,
  selectedIndex,
  showLabels,
  hideOnKeyboard = false,
  hidden = false,
  blurTarget,
  onSelect,
}: GlassTabBarProps) {
  const insets = useSafeAreaInsets();
  const {width: windowWidth} = useWindowDimensions();
  const reducedMotion = Boolean(useReducedMotion());
  const rtl = I18nManager.isRTL;
  const [keyboardVisible, setKeyboardVisible] = useState(false);
  const [blurActive, setBlurActive] = useState(!hidden);
  const hiddenRef = useRef(hidden);

  useEffect(() => {
    hiddenRef.current = hidden;
  }, [hidden]);

  useEffect(() => {
    if (!hideOnKeyboard) {
      setKeyboardVisible(false);
      return;
    }
    const showEvent =
      Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent =
      Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const showSub = Keyboard.addListener(showEvent, () => {
      setKeyboardVisible(true);
    });
    const hideSub = Keyboard.addListener(hideEvent, () => {
      setKeyboardVisible(false);
    });
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, [hideOnKeyboard]);

  const hideProgress = useSharedValue(hidden ? 1 : 0);
  const windowWidthShared = useSharedValue(windowWidth);

  useEffect(() => {
    windowWidthShared.set(windowWidth);
  }, [windowWidth, windowWidthShared]);

  const handleHideFinished = useCallback(() => {
    if (hiddenRef.current) {
      setBlurActive(false);
    }
  }, []);

  useEffect(() => {
    if (reducedMotion) {
      hideProgress.set(hidden ? 1 : 0);
      setBlurActive(!hidden);
      return;
    }
    if (!hidden) {
      setBlurActive(true);
    }
    hideProgress.set(
      withTiming(
        hidden ? 1 : 0,
        {
          duration: SUBPAGE_TRANSITION_MS,
          easing: Easing.inOut(Easing.cubic),
        },
        finished => {
          'worklet';
          if (finished && hidden) {
            runOnJS(handleHideFinished)();
          }
        },
      ),
    );
  }, [handleHideFinished, hidden, hideProgress, reducedMotion]);

  const subpageStyle = useAnimatedStyle(() => {
    const progress = hideProgress.get();
    const direction = rtl ? 1 : -1;
    const offset = progress * windowWidthShared.get() * direction;
    return {
      opacity: 1 - progress,
      transform: [{translateX: offset === 0 ? 0 : offset}],
    };
  });

  const {barWidth, position, gesture, lens, pressHighlight, handleBarLayout} =
    useGlassTabBarGesture({
      itemCount: items.length,
      selectedIndex,
      reducedMotion,
      rtl,
      hidden,
      onSelect,
    });

  const onBarLayout = useCallback(
    (event: LayoutChangeEvent) => {
      handleBarLayout(event.nativeEvent.layout.width);
    },
    [handleBarLayout],
  );

  const activeItem = items[selectedIndex];
  const activeAccentColor =
    (activeItem && TAB_ACCENT_COLORS[activeItem.icon]) || '#0EA5E9';
  const selectionStyle = useMemo(
    () => ({
      backgroundColor: withAlpha(activeAccentColor, 0.16),
      borderColor: withAlpha(activeAccentColor, 0.42),
      shadowColor: activeAccentColor,
      shadowOffset: {width: 0, height: 4},
      shadowOpacity: 0.22,
      shadowRadius: 10,
    }),
    [activeAccentColor],
  );

  if (hideOnKeyboard && keyboardVisible) {
    return null;
  }

  const pillHeight = showLabels
    ? GLASS_BAR_HEIGHT_WITH_LABELS
    : GLASS_BAR_HEIGHT_COMPACT;
  const pillRadius = pillHeight / 2;
  const selectionRadius = showLabels ? 28 : 22;
  const compactText = items.length >= 5;
  const sidePadding = 16;
  const tabWidth =
    barWidth > 0
      ? Math.max(0, barWidth - GLASS_BAR_PADDING * 2) /
        Math.max(1, items.length)
      : 0;

  return (
    <Animated.View
      pointerEvents={hidden ? 'none' : 'box-none'}
      accessibilityElementsHidden={hidden}
      importantForAccessibility={hidden ? 'no-hide-descendants' : 'auto'}
      style={[
        styles.overlay,
        {
          paddingBottom:
            Math.max(insets.bottom, GLASS_BAR_MIN_BOTTOM_INSET) +
            GLASS_BAR_BOTTOM_MARGIN,
          paddingLeft: Math.max(insets.left, sidePadding),
          paddingRight: Math.max(insets.right, sidePadding),
        },
        subpageStyle,
      ]}>
      <View
        style={[
          styles.shadowShell,
          {
            borderRadius: pillRadius,
            width: items.length * 68 + GLASS_BAR_PADDING * 2,
            shadowColor: activeAccentColor,
          },
        ]}>
        <GestureDetector gesture={gesture}>
          <View
            onLayout={onBarLayout}
            style={[
              styles.glassBar,
              {
                height: pillHeight,
                borderRadius: pillRadius,
                paddingHorizontal: GLASS_BAR_PADDING,
                backgroundColor: 'rgba(255, 255, 255, 0.78)',
                borderColor: 'rgba(255, 255, 255, 0.94)',
              },
            ]}>
            <GlassTabBarBackdrop
              blurActive={blurActive}
              blurTarget={blurTarget}
              activeAccentColor={activeAccentColor}
            />
            <Animated.View
              pointerEvents="none"
              style={[
                styles.glassSelection,
                selectionStyle,
                {width: tabWidth, borderRadius: selectionRadius, overflow: 'hidden'},
                lens,
              ]}>
              <LinearGradient
                colors={[
                  withAlpha(activeAccentColor, 0.20),
                  withAlpha(activeAccentColor, 0.08),
                ]}
                start={{x: 0, y: 0}}
                end={{x: 1, y: 1}}
                style={StyleSheet.absoluteFill}
              />
              <Animated.View
                pointerEvents="none"
                style={[
                  StyleSheet.absoluteFill,
                  styles.glassSelectionHighlight,
                  {borderRadius: selectionRadius},
                  pressHighlight,
                ]}
              />
            </Animated.View>
            {items.map((item, index) => (
              <GlassTabBarItem
                key={item.key}
                item={item}
                index={index}
                isFocused={index === selectedIndex}
                showLabels={showLabels}
                compactText={compactText}
                position={position}
                onSelect={onSelect}
              />
            ))}
          </View>
        </GestureDetector>
      </View>
    </Animated.View>
  );
});

const styles = StyleSheet.create({
  overlay: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'transparent',
    zIndex: 20,
  },
  shadowShell: {
    maxWidth: '100%',
    alignSelf: 'center',
    shadowColor: '#0EA5E9',
    shadowOffset: {width: 0, height: 8},
    shadowOpacity: 0.16,
    shadowRadius: 20,
    elevation: 10,
  },
  glassBar: {
    alignItems: 'center',
    flexDirection: 'row',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.92)',
    overflow: 'hidden',
  },
  glassSelection: {
    position: 'absolute',
    top: GLASS_BAR_PADDING,
    bottom: GLASS_BAR_PADDING,
    start: GLASS_BAR_PADDING,
    borderWidth: 1,
    backgroundColor: 'rgba(14, 165, 233, 0.14)',
    borderColor: 'rgba(14, 165, 233, 0.28)',
  },
  glassSelectionHighlight: {
    borderWidth: StyleSheet.hairlineWidth,
    backgroundColor: 'rgba(255, 255, 255, 0.55)',
    borderColor: 'rgba(255, 255, 255, 0.92)',
  },
});
