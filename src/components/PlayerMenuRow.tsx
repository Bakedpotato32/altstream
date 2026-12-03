import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import React, {useState} from 'react';
import {Pressable, StyleSheet, Text, View} from 'react-native';
import {useTVFocusBorderColor} from '../lib/tv/useTVFocusBorderColor';
import {isTV} from '../lib/tv/constants';
import {BouncyPressable} from './ui/BouncyPressable';
import {
  ALTSTREAM_BORDERS,
  ALTSTREAM_COLORS,
  ALTSTREAM_GLASS,
} from './ui/altstreamTheme';

type PlayerMenuRowProps = {
  title: string;
  detail?: string;
  quality?: string;
  tags?: string[];
  selected?: boolean;
  accentColor: string;
  icon?: keyof typeof MaterialIcons.glyphMap;
  hasTVPreferredFocus?: boolean;
  onTVFocus?: () => void;
  onPress: () => void;
};

const PlayerMenuRow = React.forwardRef<View, PlayerMenuRowProps>(({
  title,
  detail,
  quality,
  tags,
  selected = false,
  accentColor,
  icon,
  hasTVPreferredFocus = false,
  onTVFocus,
  onPress,
}, ref) => {
  const focusBorderColor = useTVFocusBorderColor(accentColor);
  const [tvFocused, setTvFocused] = useState(false);
  const allTags = [
    ...(quality && quality.trim() ? [quality.trim()] : []),
    ...(tags || []),
  ];

  const content = (
    <>
      {icon && (
        <MaterialIcons
          name={icon}
          size={21}
          color={selected ? accentColor : ALTSTREAM_COLORS.text.secondary}
          style={{marginRight: 12}}
        />
      )}
      <View style={rowStyles.textCol}>
        <Text
          style={rowStyles.title}
          numberOfLines={1}>
          {title}
        </Text>
        {allTags.length > 0 && (
          <View style={rowStyles.tagsRow}>
            {allTags.map((t, idx) => (
              <View key={idx} style={rowStyles.tagPill}>
                <Text style={rowStyles.tagText}>{t}</Text>
              </View>
            ))}
          </View>
        )}
        {!!detail && (
          <Text style={rowStyles.detail} numberOfLines={1}>
            {detail}
          </Text>
        )}
      </View>
      {selected && (
        <MaterialIcons
          name="check-circle"
          size={22}
          color={accentColor}
          style={{marginLeft: 12}}
        />
      )}
    </>
  );

  if (!isTV) {
    return (
      <BouncyPressable
        hapticPreset="softSelect"
        accessibilityRole="button"
        accessibilityState={{selected}}
        style={[
          rowStyles.row,
          {
            backgroundColor: selected
              ? ALTSTREAM_COLORS.accents.skySoft
              : ALTSTREAM_GLASS.surface,
            borderWidth: 1,
            borderColor: selected
              ? accentColor
              : ALTSTREAM_BORDERS.subtleSlate,
          },
        ]}
        onPress={onPress}>
        {content}
      </BouncyPressable>
    );
  }

  return (
    <Pressable
      ref={ref as any}
      accessibilityRole="button"
      accessibilityState={{selected}}
      focusable
      isTVSelectable
      hasTVPreferredFocus={hasTVPreferredFocus}
      onFocus={() => {
        setTvFocused(true);
        onTVFocus?.();
      }}
      onBlur={() => setTvFocused(false)}
      style={[
        rowStyles.row,
        {
          backgroundColor: tvFocused
            ? '#E0F2FE'
            : selected
              ? ALTSTREAM_COLORS.accents.skySoft
              : ALTSTREAM_GLASS.surface,
          borderWidth: tvFocused ? 2.5 : 1,
          borderColor: tvFocused
            ? focusBorderColor
            : selected
              ? accentColor
              : ALTSTREAM_BORDERS.subtleSlate,
        },
      ]}
      onPress={onPress}>
      {content}
    </Pressable>
  );
});

const rowStyles = StyleSheet.create({
  row: {
    marginHorizontal: 4,
    marginVertical: 4,
    minHeight: 50,
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  textCol: {
    minWidth: 0,
    flex: 1,
  },
  title: {
    fontSize: 15,
    fontWeight: '700',
    color: ALTSTREAM_COLORS.text.primary,
  },
  tagsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 4,
  },
  tagPill: {
    borderRadius: 6,
    paddingHorizontal: 7,
    paddingVertical: 2,
    backgroundColor: ALTSTREAM_COLORS.accents.skySoft,
  },
  tagText: {
    fontSize: 10,
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
    color: ALTSTREAM_COLORS.accents.skyDeep,
  },
  detail: {
    marginTop: 2,
    fontSize: 12,
    color: ALTSTREAM_COLORS.text.secondary,
  },
});

export default PlayerMenuRow;
