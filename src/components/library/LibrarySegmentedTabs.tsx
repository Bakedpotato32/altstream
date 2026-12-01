import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import React from 'react';
import {View} from 'react-native';
import {
  ALTSTREAM_COLORS,
  BouncyPressable,
  GlassSurface,
} from '../ui';
import AppText from '../ui/Text';

export type LibraryTabSegment = 'watchlist' | 'history' | 'downloads';

// Lightweight module-level handoff so switching from Downloads -> History
// opens Library directly on the History segment without altering nav route params.
let pendingLibrarySegment: 'watchlist' | 'history' | null = null;

export function setPendingLibrarySegment(segment: 'watchlist' | 'history') {
  pendingLibrarySegment = segment;
}

export function consumePendingLibrarySegment(): 'watchlist' | 'history' | null {
  const next = pendingLibrarySegment;
  pendingLibrarySegment = null;
  return next;
}

const SEGMENTS: {
  key: LibraryTabSegment;
  label: string;
  icon: React.ComponentProps<typeof MaterialCommunityIcons>['name'];
  activeColor: string;
  activeBg: string;
  activeBorder: string;
  activeText: string;
}[] = [
  {
    key: 'watchlist',
    label: 'Watchlist',
    icon: 'bookmark-multiple-outline',
    activeColor: ALTSTREAM_COLORS.accents.emerald,
    activeBg: ALTSTREAM_COLORS.accents.emeraldSoft,
    activeBorder: 'rgba(16, 185, 129, 0.38)',
    activeText: ALTSTREAM_COLORS.accents.emeraldDeep,
  },
  {
    key: 'history',
    label: 'History',
    icon: 'history',
    activeColor: ALTSTREAM_COLORS.accents.sky,
    activeBg: ALTSTREAM_COLORS.accents.skySoft,
    activeBorder: 'rgba(14, 165, 233, 0.38)',
    activeText: ALTSTREAM_COLORS.accents.skyDeep,
  },
  {
    key: 'downloads',
    label: 'Downloads',
    icon: 'cloud-download-outline',
    activeColor: ALTSTREAM_COLORS.accents.amber,
    activeBg: ALTSTREAM_COLORS.accents.amberSoft,
    activeBorder: 'rgba(245, 158, 11, 0.38)',
    activeText: ALTSTREAM_COLORS.accents.amberDeep,
  },
];

export const LibrarySegmentedTabs: React.FC<{
  activeTab: LibraryTabSegment;
  onSelectTab: (tab: LibraryTabSegment) => void;
}> = ({activeTab, onSelectTab}) => (
  <GlassSurface
    tone="elevated"
    radius={999}
    shadowTone="soft"
    contentStyle={{
      flexDirection: 'row',
      alignItems: 'center',
      padding: 5,
      gap: 4,
    }}>
    {SEGMENTS.map(seg => {
      const active = activeTab === seg.key;
      return (
        <BouncyPressable
          key={seg.key}
          onPress={() => onSelectTab(seg.key)}
          hapticPreset="softSelect"
          accessibilityRole="tab"
          accessibilityState={{selected: active}}
          accessibilityLabel={seg.label}
          containerStyle={{flex: 1}}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 6,
            paddingVertical: 9,
            paddingHorizontal: 8,
            borderRadius: 999,
            backgroundColor: active ? seg.activeBg : 'transparent',
            borderWidth: 1,
            borderColor: active ? seg.activeBorder : 'transparent',
          }}>
          <MaterialCommunityIcons
            name={seg.icon}
            size={16}
            color={active ? seg.activeText : ALTSTREAM_COLORS.text.secondary}
          />
          <AppText
            role="labelMediumEmphasized"
            numberOfLines={1}
            style={{
              color: active ? seg.activeText : ALTSTREAM_COLORS.text.secondary,
              fontWeight: active ? '800' : '600',
            }}>
            {seg.label}
          </AppText>
        </BouncyPressable>
      );
    })}
  </GlassSurface>
);

export default LibrarySegmentedTabs;
