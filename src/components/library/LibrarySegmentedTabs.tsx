import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import React from 'react';
import {View} from 'react-native';
import {ALTSTREAM_COLORS, FluidPressable, PrismGlassCard} from '../ui';
import AppText from '../ui/Text';

export type LibraryTabSegment =
  | 'watchlist'
  | 'history'
  | 'progress'
  | 'downloads';

// Lightweight module-level handoff so switching between Library and Downloads
// opens the target segment cleanly without altering nav route params.
let pendingLibrarySegment: 'watchlist' | 'history' | 'progress' | null = null;

export function setPendingLibrarySegment(
  segment: 'watchlist' | 'history' | 'progress',
) {
  pendingLibrarySegment = segment;
}

export function consumePendingLibrarySegment():
  | 'watchlist'
  | 'history'
  | 'progress'
  | null {
  const next = pendingLibrarySegment;
  pendingLibrarySegment = null;
  return next;
}

const SEGMENT_META: Record<
  LibraryTabSegment,
  {
    key: LibraryTabSegment;
    label: string;
    icon: React.ComponentProps<typeof MaterialCommunityIcons>['name'];
    activeBg: string;
    activeBorder: string;
    activeText: string;
  }
> = {
  watchlist: {
    key: 'watchlist',
    label: 'Watchlist',
    icon: 'bookmark-multiple-outline',
    activeBg: ALTSTREAM_COLORS.accents.emeraldSoft,
    activeBorder: 'rgba(16, 185, 129, 0.38)',
    activeText: ALTSTREAM_COLORS.accents.emeraldDeep,
  },
  history: {
    key: 'history',
    label: 'History',
    icon: 'history',
    activeBg: ALTSTREAM_COLORS.accents.skySoft,
    activeBorder: 'rgba(14, 165, 233, 0.38)',
    activeText: ALTSTREAM_COLORS.accents.skyDeep,
  },
  progress: {
    key: 'progress',
    label: 'In Progress',
    icon: 'progress-clock',
    activeBg: ALTSTREAM_COLORS.accents.amberSoft,
    activeBorder: 'rgba(245, 158, 11, 0.40)',
    activeText: ALTSTREAM_COLORS.accents.amberDeep,
  },
  downloads: {
    key: 'downloads',
    label: 'Downloads',
    icon: 'cloud-download-outline',
    activeBg: ALTSTREAM_COLORS.accents.amberSoft,
    activeBorder: 'rgba(245, 158, 11, 0.38)',
    activeText: ALTSTREAM_COLORS.accents.amberDeep,
  },
};

export const LibrarySegmentedTabs: React.FC<{
  activeTab: LibraryTabSegment;
  onSelectTab: (tab: LibraryTabSegment) => void;
  segments?: LibraryTabSegment[];
}> = ({
  activeTab,
  onSelectTab,
  segments = ['watchlist', 'history', 'progress'],
}) => (
  <PrismGlassCard accent="emerald" radius={999} elevation="soft">
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        padding: 5,
        gap: 4,
      }}>
      {segments.map(segKey => {
        const seg = SEGMENT_META[segKey];
        const active = activeTab === seg.key;
        return (
          <FluidPressable
            key={seg.key}
            onPress={() => onSelectTab(seg.key)}
            hapticPreset="softSelect"
            sheenBorderRadius={999}
            accessibilityRole="tab"
            accessibilityState={{selected: active}}
            accessibilityLabel={seg.label}
            containerStyle={{flex: 1}}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 5,
              paddingVertical: 9,
              paddingHorizontal: 6,
              borderRadius: 999,
              backgroundColor: active ? seg.activeBg : 'transparent',
              borderWidth: 1,
              borderColor: active ? seg.activeBorder : 'transparent',
            }}>
            <MaterialCommunityIcons
              name={seg.icon}
              size={15}
              color={active ? seg.activeText : ALTSTREAM_COLORS.text.secondary}
            />
            <AppText
              role="labelMediumEmphasized"
              numberOfLines={1}
              style={{
                color: active ? seg.activeText : ALTSTREAM_COLORS.text.secondary,
                fontWeight: active ? '800' : '600',
                fontSize: 12,
              }}>
              {seg.label}
            </AppText>
          </FluidPressable>
        );
      })}
    </View>
  </PrismGlassCard>
);

export default LibrarySegmentedTabs;
