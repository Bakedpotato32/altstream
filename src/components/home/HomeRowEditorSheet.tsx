import React, {useMemo} from 'react';
import {ScrollView, View} from 'react-native';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import useHomeRowsStore, {
  applyHomeRowCustomization,
} from '../../lib/zustand/homeRowsStore';
import {showPrismToast} from '../../lib/zustand/prismToastStore';
import {PRISM_TEXT} from '../../theme/prismTheme';
import {FluidPressable} from '../ui/FluidPressable';
import {haptics} from '../ui/haptics';
import {PrismBottomSheet} from '../ui/PrismBottomSheet';
import {PrismGlassCard, PrismPill} from '../ui/PrismGlassCard';
import AppText from '../ui/Text';

export interface HomeRowDescriptor {
  id: string;
  title: string;
}

interface HomeRowEditorSheetProps {
  visible: boolean;
  onClose: () => void;
  rows: HomeRowDescriptor[];
}

export function HomeRowEditorSheet({
  visible,
  onClose,
  rows,
}: HomeRowEditorSheetProps) {
  const config = useHomeRowsStore(state => state.config);
  const togglePinned = useHomeRowsStore(state => state.togglePinned);
  const toggleHidden = useHomeRowsStore(state => state.toggleHidden);
  const moveRow = useHomeRowsStore(state => state.moveRow);
  const resetAll = useHomeRowsStore(state => state.resetAll);

  const orderedRows = useMemo(() => {
    const mapped = rows.map(r => ({filter: r.id, title: r.title}));
    return applyHomeRowCustomization(mapped, config).orderedAll;
  }, [config, rows]);

  const allIds = useMemo(() => orderedRows.map(r => r.filter), [orderedRows]);

  return (
    <PrismBottomSheet
      visible={visible}
      onClose={onClose}
      title="Customize Home Rows"
      subtitle="Pin favorites to the top, reorder rails, or hide rows."
      accent="sky"
      maxHeightPct={0.82}
      rightHeaderAction={
        <PrismPill
          label="Reset"
          icon="restore"
          accent="coral"
          onPress={() => {
            haptics.softSelect();
            resetAll();
            showPrismToast({
              title: 'Home rows reset to default',
              variant: 'sky',
              icon: 'restore',
            });
          }}
        />
      }>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{gap: 10, paddingBottom: 16}}>
        {orderedRows.map((row, index) => {
          const rule = config[row.filter];
          const isPinned = Boolean(rule?.pinned);
          const isHidden = Boolean(rule?.hidden);
          return (
            <PrismGlassCard
              key={row.filter}
              accent={isHidden ? 'neutral' : isPinned ? 'orange' : 'sky'}
              radius={20}
              elevation="soft"
              style={{opacity: isHidden ? 0.65 : 1}}>
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  paddingHorizontal: 14,
                  paddingVertical: 12,
                  gap: 10,
                }}>
                <View style={{flex: 1, minWidth: 0}}>
                  <View
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 6,
                    }}>
                    {isPinned ? (
                      <MaterialCommunityIcons
                        name="pin"
                        size={15}
                        color="#D97706"
                      />
                    ) : null}
                    <AppText
                      role="titleSmall"
                      numberOfLines={1}
                      style={{
                        color: PRISM_TEXT.primary,
                        fontWeight: '700',
                        flexShrink: 1,
                      }}>
                      {row.title}
                    </AppText>
                  </View>
                  <AppText
                    role="labelSmall"
                    style={{color: PRISM_TEXT.secondary, marginTop: 2}}>
                    {isHidden
                      ? 'Hidden from Home'
                      : isPinned
                        ? 'Pinned near top'
                        : `Position #${index + 1}`}
                  </AppText>
                </View>

                <View style={{flexDirection: 'row', alignItems: 'center', gap: 6}}>
                  <FluidPressable
                    disabled={index === 0}
                    onPress={() => {
                      haptics.lightTap();
                      moveRow(row.filter, 'up', allIds);
                    }}
                    accessibilityRole="button"
                    accessibilityLabel={`Move ${row.title} up`}
                    style={{
                      width: 34,
                      height: 34,
                      borderRadius: 12,
                      backgroundColor: 'rgba(255,255,255,0.84)',
                      borderWidth: 1,
                      borderColor: 'rgba(15,23,42,0.08)',
                      alignItems: 'center',
                      justifyContent: 'center',
                      opacity: index === 0 ? 0.35 : 1,
                    }}>
                    <MaterialCommunityIcons
                      name="chevron-up"
                      size={20}
                      color={PRISM_TEXT.primary}
                    />
                  </FluidPressable>

                  <FluidPressable
                    disabled={index === orderedRows.length - 1}
                    onPress={() => {
                      haptics.lightTap();
                      moveRow(row.filter, 'down', allIds);
                    }}
                    accessibilityRole="button"
                    accessibilityLabel={`Move ${row.title} down`}
                    style={{
                      width: 34,
                      height: 34,
                      borderRadius: 12,
                      backgroundColor: 'rgba(255,255,255,0.84)',
                      borderWidth: 1,
                      borderColor: 'rgba(15,23,42,0.08)',
                      alignItems: 'center',
                      justifyContent: 'center',
                      opacity: index === orderedRows.length - 1 ? 0.35 : 1,
                    }}>
                    <MaterialCommunityIcons
                      name="chevron-down"
                      size={20}
                      color={PRISM_TEXT.primary}
                    />
                  </FluidPressable>

                  <FluidPressable
                    onPress={() => {
                      haptics.softSelect();
                      togglePinned(row.filter, allIds);
                    }}
                    accessibilityRole="button"
                    accessibilityLabel={isPinned ? `Unpin ${row.title}` : `Pin ${row.title}`}
                    style={{
                      width: 34,
                      height: 34,
                      borderRadius: 12,
                      backgroundColor: isPinned
                        ? 'rgba(254, 243, 199, 0.95)'
                        : 'rgba(255,255,255,0.84)',
                      borderWidth: 1,
                      borderColor: isPinned
                        ? 'rgba(245, 158, 11, 0.45)'
                        : 'rgba(15,23,42,0.08)',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}>
                    <MaterialCommunityIcons
                      name={isPinned ? 'pin' : 'pin-outline'}
                      size={18}
                      color={isPinned ? '#D97706' : PRISM_TEXT.secondary}
                    />
                  </FluidPressable>

                  <FluidPressable
                    onPress={() => {
                      haptics.softSelect();
                      toggleHidden(row.filter, allIds);
                    }}
                    accessibilityRole="button"
                    accessibilityLabel={isHidden ? `Show ${row.title}` : `Hide ${row.title}`}
                    style={{
                      width: 34,
                      height: 34,
                      borderRadius: 12,
                      backgroundColor: isHidden
                        ? 'rgba(255, 228, 230, 0.95)'
                        : 'rgba(209, 250, 229, 0.92)',
                      borderWidth: 1,
                      borderColor: isHidden
                        ? 'rgba(244, 63, 94, 0.38)'
                        : 'rgba(16, 185, 129, 0.38)',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}>
                    <MaterialCommunityIcons
                      name={isHidden ? 'eye-off-outline' : 'eye-outline'}
                      size={18}
                      color={isHidden ? '#E11D48' : '#059669'}
                    />
                  </FluidPressable>
                </View>
              </View>
            </PrismGlassCard>
          );
        })}
      </ScrollView>
    </PrismBottomSheet>
  );
}
