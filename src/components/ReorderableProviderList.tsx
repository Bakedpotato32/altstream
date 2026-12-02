import React, {memo, useCallback, useLayoutEffect, useState} from 'react';
import {LayoutChangeEvent, Text, View} from 'react-native';
import {Gesture, GestureDetector} from 'react-native-gesture-handler';
import Animated, {
  runOnJS,
  SharedValue,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import ReactNativeHapticFeedback from 'react-native-haptic-feedback';
import {MaterialIcons} from '@expo/vector-icons';
import type {ProviderExtension} from '../lib/storage/extensionStorage';
import {settingsStorage} from '../lib/storage/SettingsStorage';
import useContentStore from '../lib/zustand/contentStore';
import useDiscoveryStore from '../lib/zustand/discoveryStore';
import {
  moveItem,
  providerOrderKey,
  sortInstalledProviders,
} from '../lib/providerOrder';
import ProviderIcon from './ProviderIcon';
import ProviderAdultBadge from './ProviderAdultBadge';
import {ALTSTREAM_BORDERS, ALTSTREAM_COLORS} from './ui/altstreamTheme';
import {BouncyPressable} from './ui/BouncyPressable';
import {PrismGlassCard} from './ui/PrismGlassCard';
import {haptics} from './ui/haptics';
import {
  getProviderHealthKey,
  type ProviderHealthEntry,
} from '../lib/providers/providerHealth';

const CIRCLE_ACCENTS = ['sky', 'emerald', 'orange', 'coral', 'cyan'] as const;
const CIRCLE_COLORS: Record<
  (typeof CIRCLE_ACCENTS)[number],
  {bg: string; fg: string}
> = {
  sky: {bg: '#E0F2FE', fg: '#0284C7'},
  emerald: {bg: '#D1FAE5', fg: '#059669'},
  orange: {bg: '#FEF3C7', fg: '#D97706'},
  coral: {bg: '#FFE4E6', fg: '#E11D48'},
  cyan: {bg: '#CFFAFE', fg: '#0E7490'},
};

const LONG_PRESS_MS = 300;
const SETTLE_MS = 120;

interface ReorderableProviderListProps {
  providers: ProviderExtension[];
  selectedValue: string;
  primary: string;
  healthMap?: Record<string, ProviderHealthEntry>;
  onSelect: (provider: ProviderExtension) => void;
}

/**
 * Provider rows for the phone drawer. Tap selects; 1-tap up/top priority controls
 * or hold-and-drag reorder providers everywhere in the app.
 */
const ReorderableProviderList = ({
  providers,
  selectedValue,
  primary,
  healthMap,
  onSelect,
}: ReorderableProviderListProps) => {
  const [order, setOrder] = useState(providers);
  const rowHeight = useSharedValue(64);
  const dragFrom = useSharedValue(-1);
  const dragY = useSharedValue(0);
  const [dragging, setDragging] = useState(false);

  useLayoutEffect(() => {
    if (!dragging) {
      setOrder(providers);
    }
  }, [providers, dragging]);

  useLayoutEffect(() => {
    dragFrom.set(-1);
    dragY.set(0);
  }, [order, dragFrom, dragY]);

  const commit = useCallback(
    (from: number, to: number) => {
      setDragging(false);
      if (from < 0 || from === to || to < 0 || to >= order.length) {
        dragFrom.set(-1);
        dragY.set(0);
        return;
      }
      const store = useContentStore.getState();
      const visible = new Set(providers.map(providerOrderKey));
      const next = sortInstalledProviders(
        providers,
        moveItem(order, from, to).map(providerOrderKey),
      );
      const reorderedKeys = next.map(providerOrderKey).values();
      const fullOrder = store.installedProviders.map(provider => {
        const key = providerOrderKey(provider);
        return visible.has(key) ? reorderedKeys.next().value ?? key : key;
      });
      setOrder(next);
      settingsStorage.setProviderOrder(fullOrder);
      store.setInstalledProviders(store.installedProviders);

      // Sync priority order for discovery sources when user reorders top items.
      const discovery = useDiscoveryStore.getState();
      const nextPriorityKeys = next.map(providerOrderKey).filter(k =>
        discovery.priorityProviderKeys.includes(k),
      );
      if (nextPriorityKeys.length > 0) {
        discovery.setPriorityProviderKeys(nextPriorityKeys);
      }
    },
    [providers, order, dragFrom, dragY],
  );

  const handleQuickMove = useCallback(
    (fromIndex: number, targetIndex: number) => {
      haptics.softSelect();
      commit(fromIndex, targetIndex);
    },
    [commit],
  );

  const onRowLayout = useCallback(
    (event: LayoutChangeEvent) => {
      rowHeight.set(event.nativeEvent.layout.height);
    },
    [rowHeight],
  );

  return (
    <>
      {order.map((item, index) => (
        <ProviderRow
          key={providerOrderKey(item)}
          item={item}
          index={index}
          count={order.length}
          isSelected={item.value === selectedValue}
          primary={primary}
          health={healthMap?.[getProviderHealthKey(item)]}
          rowHeight={rowHeight}
          dragFrom={dragFrom}
          dragY={dragY}
          onSelect={onSelect}
          onDrop={commit}
          onQuickMove={handleQuickMove}
          onDragChange={setDragging}
          onLayout={index === 0 ? onRowLayout : undefined}
        />
      ))}
    </>
  );
};

interface ProviderRowProps {
  item: ProviderExtension;
  index: number;
  count: number;
  isSelected: boolean;
  primary: string;
  health?: ProviderHealthEntry;
  rowHeight: SharedValue<number>;
  dragFrom: SharedValue<number>;
  dragY: SharedValue<number>;
  onSelect: (provider: ProviderExtension) => void;
  onDrop: (from: number, to: number) => void;
  onQuickMove: (from: number, to: number) => void;
  onDragChange: (dragging: boolean) => void;
  onLayout?: (event: LayoutChangeEvent) => void;
}

const triggerHaptic = () => {
  if (settingsStorage.isHapticFeedbackEnabled()) {
    ReactNativeHapticFeedback.trigger('effectHeavyClick', {
      enableVibrateFallback: true,
      ignoreAndroidSystemSettings: false,
    });
  }
};

const ProviderRow = memo(
  ({
    item,
    index,
    count,
    isSelected,
    primary,
    health,
    rowHeight,
    dragFrom,
    dragY,
    onSelect,
    onDrop,
    onQuickMove,
    onDragChange,
    onLayout,
  }: ProviderRowProps) => {
    const pressed = useSharedValue(0);

    const targetIndex = () => {
      'worklet';
      const to = Math.round(dragFrom.get() + dragY.get() / rowHeight.get());
      return Math.max(0, Math.min(count - 1, to));
    };

    const pan = Gesture.Pan()
      .activateAfterLongPress(LONG_PRESS_MS)
      .onStart(() => {
        dragFrom.set(index);
        dragY.set(0);
        runOnJS(onDragChange)(true);
        runOnJS(triggerHaptic)();
      })
      .onUpdate(event => {
        dragY.set(event.translationY);
      })
      .onEnd(() => {
        const from = dragFrom.get();
        if (from < 0) {
          dragY.set(0);
          runOnJS(onDrop)(-1, -1);
          return;
        }
        const to = targetIndex();
        dragY.set(
          withTiming(
            (to - from) * rowHeight.get(),
            {duration: SETTLE_MS},
            finished => {
              if (finished) runOnJS(onDrop)(from, to);
            },
          ),
        );
      })
      .onFinalize((_event, success) => {
        if (!success && dragFrom.get() === index) {
          dragFrom.set(-1);
          dragY.set(0);
          runOnJS(onDragChange)(false);
        }
      });

    const tap = Gesture.Tap()
      .onBegin(() => {
        pressed.set(1);
      })
      .onEnd(() => {
        runOnJS(onSelect)(item);
      })
      .onFinalize(() => {
        pressed.set(0);
      });

    const gesture = Gesture.Exclusive(pan, tap);

    const rowStyle = useAnimatedStyle(() => {
      const from = dragFrom.get();
      if (from < 0) {
        return {transform: [{translateY: 0}, {scale: 1}], zIndex: 0};
      }
      if (from === index) {
        return {
          transform: [{translateY: dragY.get()}, {scale: 1.02}],
          zIndex: 10,
        };
      }
      const to = targetIndex();
      let shift = 0;
      if (from < to && index > from && index <= to) shift = -rowHeight.get();
      if (from > to && index < from && index >= to) shift = rowHeight.get();
      return {
        transform: [
          {translateY: withTiming(shift, {duration: SETTLE_MS})},
          {scale: 1},
        ],
        zIndex: 0,
      };
    });

    const backgroundStyle = useAnimatedStyle(() => {
      const lifted = dragFrom.get() === index;
      let opacity = isSelected ? 0.14 : 0;
      if (pressed.get()) opacity = Math.max(opacity, 0.08);
      if (lifted) opacity = 0.2;
      return {backgroundColor: `rgba(14, 165, 233, ${opacity})`};
    });

    const circleTone =
      CIRCLE_COLORS[CIRCLE_ACCENTS[index % CIRCLE_ACCENTS.length]];
    const healthLabel =
      health?.status === 'fast'
        ? `Fast • ${health.latencyMs ?? 80}ms`
        : health?.status === 'slow'
          ? `Slow • ${health.latencyMs ?? 800}ms`
          : health?.status === 'offline'
            ? 'Offline'
            : undefined;
    const healthBadgeColors =
      health?.status === 'fast'
        ? {bg: '#D1FAE5', text: '#059669', dot: '#10B981'}
        : health?.status === 'slow'
          ? {bg: '#FEF3C7', text: '#D97706', dot: '#F59E0B'}
          : {bg: '#FFE4E6', text: '#E11D48', dot: '#F43F5E'};

    return (
      <Animated.View
        onLayout={onLayout}
        style={[{paddingVertical: 4}, rowStyle]}
        accessibilityRole="button"
        accessibilityLabel={item.display_name}
        accessibilityHint="Tap to select, hold and drag or use priority arrows to reorder"
        accessibilityState={{selected: isSelected}}>
        <PrismGlassCard
          accent={
            isSelected
              ? 'sky'
              : CIRCLE_ACCENTS[index % CIRCLE_ACCENTS.length]
          }
          elevated={isSelected}
          radius={18}
          padding={0}>
          <Animated.View
            style={[
              {
                alignItems: 'center',
                borderRadius: 18,
                flexDirection: 'row',
                justifyContent: 'space-between',
                paddingHorizontal: 10,
                paddingVertical: 9,
                gap: 6,
              },
              backgroundStyle,
            ]}>
            <GestureDetector gesture={gesture}>
              <View
                style={{
                  alignItems: 'center',
                  flexDirection: 'row',
                  flex: 1,
                  minWidth: 0,
                  gap: 9,
                }}>
                <View
                  style={{
                    width: 34,
                    height: 34,
                    borderRadius: 17,
                    backgroundColor: circleTone.bg,
                    borderWidth: 1,
                    borderColor: 'rgba(255, 255, 255, 0.94)',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}>
                  <ProviderIcon
                    uri={item.icon}
                    name={item.display_name}
                    size={18}
                    background={circleTone.bg}
                    color={isSelected ? primary : circleTone.fg}
                  />
                </View>
                <View style={{flex: 1, minWidth: 0}}>
                  <View
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 4,
                    }}>
                    <Text
                      numberOfLines={1}
                      style={{
                        flexShrink: 1,
                        fontSize: 13.5,
                        color: ALTSTREAM_COLORS.text.primary,
                        fontWeight: isSelected ? '800' : '600',
                      }}>
                      {item.display_name}
                    </Text>
                    {item.adult === true && <ProviderAdultBadge />}
                  </View>
                  {healthLabel ? (
                    <View
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        alignSelf: 'flex-start',
                        gap: 4,
                        marginTop: 3,
                        paddingHorizontal: 6,
                        paddingVertical: 2,
                        borderRadius: 999,
                        backgroundColor: healthBadgeColors.bg,
                      }}>
                      <View
                        style={{
                          width: 5,
                          height: 5,
                          borderRadius: 3,
                          backgroundColor: healthBadgeColors.dot,
                        }}
                      />
                      <Text
                        numberOfLines={1}
                        style={{
                          fontSize: 10,
                          fontWeight: '700',
                          color: healthBadgeColors.text,
                        }}>
                        {healthLabel}
                      </Text>
                    </View>
                  ) : null}
                </View>
              </View>
            </GestureDetector>

            {/* 1-Tap Priority Reordering Controls */}
            <View style={{flexDirection: 'row', alignItems: 'center', gap: 4}}>
              {isSelected && (
                <MaterialIcons name="check-circle" size={17} color={primary} />
              )}
              <BouncyPressable
                disabled={index === 0}
                onPress={() => onQuickMove(index, index - 1)}
                accessibilityLabel={`Move ${item.display_name} up`}
                style={{
                  width: 26,
                  height: 26,
                  borderRadius: 13,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: 'rgba(255, 255, 255, 0.85)',
                  borderWidth: 1,
                  borderColor: ALTSTREAM_BORDERS.subtleSlate,
                  opacity: index === 0 ? 0.35 : 1,
                }}>
                <MaterialIcons
                  name="keyboard-arrow-up"
                  size={17}
                  color={ALTSTREAM_COLORS.text.secondary}
                />
              </BouncyPressable>
              <BouncyPressable
                disabled={index >= count - 1}
                onPress={() => onQuickMove(index, index + 1)}
                accessibilityLabel={`Move ${item.display_name} down`}
                style={{
                  width: 26,
                  height: 26,
                  borderRadius: 13,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: 'rgba(255, 255, 255, 0.85)',
                  borderWidth: 1,
                  borderColor: ALTSTREAM_BORDERS.subtleSlate,
                  opacity: index >= count - 1 ? 0.35 : 1,
                }}>
                <MaterialIcons
                  name="keyboard-arrow-down"
                  size={17}
                  color={ALTSTREAM_COLORS.text.secondary}
                />
              </BouncyPressable>
            </View>
          </Animated.View>
        </PrismGlassCard>
      </Animated.View>
    );
  },
);

export default memo(ReorderableProviderList);
