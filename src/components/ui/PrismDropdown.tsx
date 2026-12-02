import React, {useEffect, useMemo, useState} from 'react';
import {
  ScrollView,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import Ionicons from '@expo/vector-icons/Ionicons';
import {
  PRISM_ACCENTS,
  PRISM_GLASS_LAYERS,
  PRISM_RADII,
  PRISM_TEXT,
  type PrismAccent,
} from '../../theme/prismTheme';
import {FluidPressable} from './FluidPressable';
import {PrismBottomSheet} from './PrismBottomSheet';

export interface PrismDropdownProps<T> {
  options: readonly T[];
  value?: T;
  getKey: (option: T) => string;
  getLabel: (option: T) => string;
  getDescription?: (option: T) => string | undefined;
  onChange: (option: T) => void;
  placeholder?: string;
  title?: string;
  accent?: PrismAccent;
  showFullOptionLabels?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}

/**
 * Custom translucent frosted-glass dropdown picker backed by PrismBottomSheet.
 * Replaces native Android spinners and plain white boxes with vibrant light glass.
 */
export function PrismDropdown<T>({
  options,
  value,
  getKey,
  getLabel,
  getDescription,
  onChange,
  placeholder = 'Select',
  title,
  accent = 'sky',
  showFullOptionLabels = false,
  disabled = false,
  style,
}: PrismDropdownProps<T>) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (disabled) {
      setOpen(false);
    }
  }, [disabled]);

  const {selectedKey, selectedLabel} = useMemo(() => {
    const key = value !== undefined ? getKey(value) : undefined;
    const match = options.find(opt => getKey(opt) === key);
    return {
      selectedKey: key,
      selectedLabel: match ? getLabel(match) : placeholder,
    };
  }, [getKey, getLabel, options, placeholder, value]);

  const token = PRISM_ACCENTS[accent];
  const sheetTitle =
    title || (placeholder && placeholder !== 'Select' ? placeholder : 'Select Option');

  return (
    <View style={style}>
      <FluidPressable
        onPress={() => {
          if (!disabled) {
            setOpen(true);
          }
        }}
        disabled={disabled}
        hapticPreset="lightTap"
        sheenBorderRadius={PRISM_RADII.md}
        accessibilityRole="button"
        accessibilityLabel={sheetTitle}
        style={[
          styles.trigger,
          token.shadow,
          {
            borderColor: token.border,
          },
          disabled && styles.triggerDisabled,
        ]}>
        <LinearGradient
          pointerEvents="none"
          colors={[...token.sheen]}
          start={{x: 0, y: 0}}
          end={{x: 1, y: 1}}
          style={[StyleSheet.absoluteFill, styles.triggerSheen]}
        />
        <Text
          numberOfLines={showFullOptionLabels ? undefined : 1}
          style={[
            styles.triggerLabel,
            value === undefined && styles.triggerPlaceholder,
          ]}>
          {selectedLabel}
        </Text>
        <View style={[styles.chevronPill, {backgroundColor: token.soft}]}>
          <Ionicons
            name={open ? 'chevron-up' : 'chevron-down'}
            size={16}
            color={token.deep}
          />
        </View>
      </FluidPressable>

      <PrismBottomSheet
        visible={open}
        onClose={() => setOpen(false)}
        title={sheetTitle}
        accent={accent}>
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.listContent}>
          {options.map(option => {
            const key = getKey(option);
            const selected = key === selectedKey;
            const description = getDescription?.(option);
            return (
              <FluidPressable
                key={key}
                onPress={() => {
                  onChange(option);
                  setOpen(false);
                }}
                hapticPreset="softSelect"
                sheenBorderRadius={16}
                accessibilityRole="button"
                accessibilityState={{selected}}
                style={[
                  styles.optionRow,
                  {
                    backgroundColor: selected
                      ? token.glassStrong
                      : PRISM_GLASS_LAYERS.translucentLight,
                    borderColor: selected
                      ? token.main
                      : PRISM_GLASS_LAYERS.subtleSlateBorder,
                  },
                ]}>
                <View style={styles.optionTextWrap}>
                  <Text
                    numberOfLines={showFullOptionLabels ? undefined : 2}
                    style={[
                      styles.optionLabel,
                      selected && {color: token.deep, fontWeight: '800'},
                    ]}>
                    {getLabel(option)}
                  </Text>
                  {description ? (
                    <Text style={styles.optionDescription}>{description}</Text>
                  ) : null}
                </View>
                {selected ? (
                  <View
                    style={[
                      styles.checkCircle,
                      {backgroundColor: token.soft, borderColor: token.border},
                    ]}>
                    <Ionicons name="checkmark" size={15} color={token.deep} />
                  </View>
                ) : null}
              </FluidPressable>
            );
          })}
        </ScrollView>
      </PrismBottomSheet>
    </View>
  );
}

const styles = StyleSheet.create({
  trigger: {
    minHeight: 48,
    borderRadius: PRISM_RADII.md,
    backgroundColor: PRISM_GLASS_LAYERS.translucentElevated,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 11,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    overflow: 'hidden',
  },
  triggerSheen: {
    opacity: 0.5,
  },
  triggerDisabled: {
    opacity: 0.45,
  },
  triggerLabel: {
    flex: 1,
    fontSize: 14,
    fontWeight: '700',
    color: PRISM_TEXT.primary,
    marginRight: 10,
  },
  triggerPlaceholder: {
    color: PRISM_TEXT.secondary,
    fontWeight: '500',
  },
  chevronPill: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  listContent: {
    gap: 8,
    paddingBottom: 12,
  },
  optionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 13,
    borderRadius: 16,
    borderWidth: 1,
  },
  optionTextWrap: {
    flex: 1,
    gap: 2,
  },
  optionLabel: {
    fontSize: 15,
    fontWeight: '600',
    color: PRISM_TEXT.primary,
  },
  optionDescription: {
    fontSize: 12,
    fontWeight: '500',
    color: PRISM_TEXT.secondary,
  },
  checkCircle: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
});

export default PrismDropdown;
