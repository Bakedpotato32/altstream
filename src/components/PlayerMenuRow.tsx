import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import React, {useState} from 'react';
import {Pressable, Text, View} from 'react-native';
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
      <View className="min-w-0 flex-1">
        <Text
          className="text-base font-semibold"
          style={{color: ALTSTREAM_COLORS.text.primary}}
          numberOfLines={1}>
          {title}
        </Text>
        {allTags.length > 0 && (
          <View className="flex-row items-center gap-1.5 flex-wrap mt-1">
            {allTags.map((t, idx) => (
              <View
                key={idx}
                className="rounded-md px-2 py-0.5"
                style={{backgroundColor: ALTSTREAM_COLORS.accents.skySoft}}>
                <Text
                  className="text-[10px] font-bold uppercase tracking-wider"
                  style={{color: ALTSTREAM_COLORS.accents.skyDark}}>
                  {t}
                </Text>
              </View>
            ))}
          </View>
        )}
        {!!detail && (
          <Text
            className="mt-0.5 text-xs"
            style={{color: ALTSTREAM_COLORS.text.secondary}}
            numberOfLines={1}>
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
        className="mx-1 my-1 min-h-12 flex-row items-center rounded-xl px-3 py-2.5"
        style={{
          backgroundColor: selected
            ? ALTSTREAM_COLORS.accents.skySoft
            : ALTSTREAM_GLASS.surface,
          borderWidth: 1,
          borderColor: selected
            ? accentColor
            : ALTSTREAM_BORDERS.subtleSlate,
        }}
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
      className="mx-1 my-1 min-h-12 flex-row items-center rounded-xl px-3 py-2.5"
      style={{
        backgroundColor: tvFocused
          ? ALTSTREAM_GLASS.surfaceElevated
          : selected
            ? ALTSTREAM_COLORS.accents.skySoft
            : ALTSTREAM_GLASS.surface,
        borderWidth: tvFocused ? 2.5 : 1,
        borderColor: tvFocused
          ? focusBorderColor
          : selected
            ? accentColor
            : ALTSTREAM_BORDERS.subtleSlate,
      }}
      onPress={onPress}>
      {content}
    </Pressable>
  );
});

export default PlayerMenuRow;

