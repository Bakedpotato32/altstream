import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import React, {useEffect, useMemo, useState} from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type ViewStyle,
} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import {isTV} from '../../lib/tv';
import {useTVFocusBorderColor} from '../../lib/tv/useTVFocusBorderColor';
import {TVFocusable, TVFocusGuide} from '../tv';
import {
  ALTSTREAM_BORDERS,
  ALTSTREAM_COLORS,
  ALTSTREAM_GLASS,
  ALTSTREAM_SHADOWS,
} from './altstreamTheme';
import {BouncyPressable} from './BouncyPressable';

interface DropdownFieldProps<T> {
  options: readonly T[];
  value?: T;
  getKey: (option: T) => string;
  getLabel: (option: T) => string;
  onChange: (option: T) => void;
  placeholder?: string;
  showFullOptionLabels?: boolean;
  style?: ViewStyle;
  disabled?: boolean;
}

function resolveSelected<T>(
  options: readonly T[],
  value: T | undefined,
  getKey: (option: T) => string,
  getLabel: (option: T) => string,
  placeholder: string,
) {
  const selectedKey = value ? getKey(value) : undefined;
  const selectedOption = options.find(option => getKey(option) === selectedKey);
  const selectedLabel = selectedOption ? getLabel(selectedOption) : placeholder;
  return {selectedKey, selectedOption, selectedLabel};
}

interface PickerModalProps<T> {
  visible: boolean;
  onClose: () => void;
  options: readonly T[];
  selectedKey: string | undefined;
  getKey: (option: T) => string;
  getLabel: (option: T) => string;
  onChange: (option: T) => void;
  modalTitle: string;
  showFullOptionLabels: boolean;
  tvMode: boolean;
}

function DropdownPickerModal<T>({
  visible,
  onClose,
  options,
  selectedKey,
  getKey,
  getLabel,
  onChange,
  modalTitle,
  showFullOptionLabels,
  tvMode,
}: PickerModalProps<T>) {
  const focusBorderColor = useTVFocusBorderColor();

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}>
      <View style={styles.modalBackdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <TVFocusGuide autoFocus style={styles.modalCardWrap}>
          <LinearGradient
            colors={['rgba(255, 255, 255, 0.96)', 'rgba(240, 249, 255, 0.92)']}
            start={{x: 0, y: 0}}
            end={{x: 1, y: 1}}
            style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <View style={styles.modalTitleRow}>
                <View style={styles.modalAccentDot} />
                <Text style={styles.modalTitle} numberOfLines={1}>
                  {modalTitle}
                </Text>
              </View>
              {tvMode ? (
                <TVFocusable
                  onPress={onClose}
                  style={styles.modalCloseBtn}
                  focusedStyle={{
                    borderColor: focusBorderColor,
                    borderWidth: 2,
                    backgroundColor: ALTSTREAM_COLORS.accents.skySoft,
                  }}>
                  <MaterialCommunityIcons
                    name="close"
                    size={20}
                    color={ALTSTREAM_COLORS.text.primary}
                  />
                </TVFocusable>
              ) : (
                <BouncyPressable
                  onPress={onClose}
                  hapticPreset="lightTap"
                  style={styles.modalCloseBtn}>
                  <MaterialCommunityIcons
                    name="close"
                    size={18}
                    color={ALTSTREAM_COLORS.text.primary}
                  />
                </BouncyPressable>
              )}
            </View>

            <ScrollView
              showsVerticalScrollIndicator={false}
              contentContainerStyle={styles.optionsList}>
              {options.map(option => {
                const key = getKey(option);
                const selected = key === selectedKey;
                const handleSelect = () => {
                  onChange(option);
                  onClose();
                };

                if (tvMode) {
                  return (
                    <TVFocusable
                      key={key}
                      hasTVPreferredFocus={selected}
                      onPress={handleSelect}
                      focusedStyle={{
                        borderColor: focusBorderColor,
                        borderWidth: 2,
                        backgroundColor: ALTSTREAM_COLORS.accents.skySoft,
                      }}
                      style={[
                        styles.optionRow,
                        selected && styles.optionRowSelected,
                      ]}>
                      <OptionContent
                        label={getLabel(option)}
                        selected={selected}
                        showFullOptionLabels={showFullOptionLabels}
                      />
                    </TVFocusable>
                  );
                }

                return (
                  <BouncyPressable
                    key={key}
                    onPress={handleSelect}
                    hapticPreset="softSelect"
                    style={[
                      styles.optionRow,
                      selected && styles.optionRowSelected,
                    ]}>
                    <OptionContent
                      label={getLabel(option)}
                      selected={selected}
                      showFullOptionLabels={showFullOptionLabels}
                    />
                  </BouncyPressable>
                );
              })}
            </ScrollView>
          </LinearGradient>
        </TVFocusGuide>
      </View>
    </Modal>
  );
}

function OptionContent({
  label,
  selected,
  showFullOptionLabels,
}: {
  label: string;
  selected: boolean;
  showFullOptionLabels: boolean;
}) {
  return (
    <View style={styles.optionContent}>
      <Text
        numberOfLines={showFullOptionLabels ? undefined : 2}
        style={[
          styles.optionLabel,
          selected && styles.optionLabelSelected,
        ]}>
        {label}
      </Text>
      {selected ? (
        <View style={styles.checkBadge}>
          <MaterialCommunityIcons
            name="check"
            size={15}
            color={ALTSTREAM_COLORS.accents.skyDeep}
          />
        </View>
      ) : null}
    </View>
  );
}

const TVDropdownField = <T,>({
  options,
  value,
  getKey,
  getLabel,
  onChange,
  placeholder = 'Select',
  showFullOptionLabels = false,
  style,
  disabled = false,
}: DropdownFieldProps<T>) => {
  const focusBorderColor = useTVFocusBorderColor();
  const [expanded, setExpanded] = useState(false);

  const {selectedKey, selectedLabel} = useMemo(
    () => resolveSelected(options, value, getKey, getLabel, placeholder),
    [options, value, getKey, getLabel, placeholder],
  );

  const modalTitle =
    placeholder && placeholder !== 'Select' ? placeholder : 'Select Option';

  return (
    <View style={style}>
      <TVFocusable
        onPress={() => !disabled && setExpanded(true)}
        disabled={disabled}
        focusedStyle={{
          borderColor: focusBorderColor,
          borderWidth: 2,
          backgroundColor: ALTSTREAM_COLORS.accents.skySoft,
        }}
        style={[styles.triggerBase, disabled && styles.triggerDisabled]}>
        <Text
          numberOfLines={showFullOptionLabels ? undefined : 1}
          style={[
            styles.triggerText,
            !value && styles.triggerPlaceholder,
          ]}>
          {selectedLabel}
        </Text>
        <View style={styles.chevronBadge}>
          <MaterialCommunityIcons
            name={expanded ? 'chevron-up' : 'chevron-down'}
            size={18}
            color={ALTSTREAM_COLORS.accents.skyDeep}
          />
        </View>
      </TVFocusable>

      <DropdownPickerModal
        visible={expanded}
        onClose={() => setExpanded(false)}
        options={options}
        selectedKey={selectedKey}
        getKey={getKey}
        getLabel={getLabel}
        onChange={onChange}
        modalTitle={modalTitle}
        showFullOptionLabels={showFullOptionLabels}
        tvMode
      />
    </View>
  );
};

const MobileDropdownField = <T,>({
  options,
  value,
  getKey,
  getLabel,
  onChange,
  placeholder = 'Select',
  showFullOptionLabels = false,
  style,
  disabled = false,
}: DropdownFieldProps<T>) => {
  const [expanded, setExpanded] = useState(false);

  const {selectedKey, selectedLabel} = useMemo(
    () => resolveSelected(options, value, getKey, getLabel, placeholder),
    [options, value, getKey, getLabel, placeholder],
  );

  useEffect(() => {
    if (disabled) {
      setExpanded(false);
    }
  }, [disabled]);

  const modalTitle =
    placeholder && placeholder !== 'Select' ? placeholder : 'Select Option';

  return (
    <View style={style}>
      <BouncyPressable
        onPress={() => {
          if (!disabled) {
            setExpanded(true);
          }
        }}
        disabled={disabled}
        hapticPreset="lightTap"
        style={[styles.triggerBase, disabled && styles.triggerDisabled]}>
        <LinearGradient
          colors={['rgba(255, 255, 255, 0.92)', 'rgba(240, 249, 255, 0.82)']}
          start={{x: 0, y: 0}}
          end={{x: 1, y: 1}}
          style={StyleSheet.absoluteFill}
        />
        <Text
          numberOfLines={showFullOptionLabels ? undefined : 1}
          style={[
            styles.triggerText,
            !value && styles.triggerPlaceholder,
          ]}>
          {selectedLabel}
        </Text>
        <View style={styles.chevronBadge}>
          <MaterialCommunityIcons
            name={expanded ? 'chevron-up' : 'chevron-down'}
            size={18}
            color={ALTSTREAM_COLORS.accents.skyDeep}
          />
        </View>
      </BouncyPressable>

      <DropdownPickerModal
        visible={expanded}
        onClose={() => setExpanded(false)}
        options={options}
        selectedKey={selectedKey}
        getKey={getKey}
        getLabel={getLabel}
        onChange={onChange}
        modalTitle={modalTitle}
        showFullOptionLabels={showFullOptionLabels}
        tvMode={false}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  triggerBase: {
    minHeight: 48,
    backgroundColor: ALTSTREAM_GLASS.surfaceElevated,
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 11,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderColor: ALTSTREAM_BORDERS.hairlineWhite,
    overflow: 'hidden',
    ...ALTSTREAM_SHADOWS.soft,
  },
  triggerDisabled: {
    opacity: 0.45,
  },
  triggerText: {
    fontSize: 14,
    color: ALTSTREAM_COLORS.text.primary,
    fontWeight: '700',
    flex: 1,
    marginRight: 10,
  },
  triggerPlaceholder: {
    color: ALTSTREAM_COLORS.text.secondary,
    fontWeight: '500',
  },
  chevronBadge: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: ALTSTREAM_COLORS.accents.skySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.34)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  modalCardWrap: {
    width: '92%',
    maxWidth: 460,
    maxHeight: '78%',
  },
  modalCard: {
    borderRadius: 24,
    padding: 18,
    borderWidth: 1,
    borderColor: ALTSTREAM_BORDERS.hairlineWhite,
    overflow: 'hidden',
    ...ALTSTREAM_SHADOWS.sky,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
    paddingHorizontal: 4,
  },
  modalTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
    marginRight: 10,
  },
  modalAccentDot: {
    width: 9,
    height: 9,
    borderRadius: 5,
    backgroundColor: ALTSTREAM_COLORS.accents.sky,
  },
  modalTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: ALTSTREAM_COLORS.text.primary,
    flex: 1,
  },
  modalCloseBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: ALTSTREAM_COLORS.accents.skySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  optionsList: {
    paddingHorizontal: 2,
    paddingVertical: 2,
    gap: 8,
  },
  optionRow: {
    paddingVertical: 13,
    paddingHorizontal: 14,
    borderRadius: 14,
    backgroundColor: 'rgba(248, 250, 252, 0.9)',
    borderWidth: 1,
    borderColor: ALTSTREAM_BORDERS.subtleSlate,
  },
  optionRowSelected: {
    backgroundColor: ALTSTREAM_COLORS.accents.skySoft,
    borderColor: 'rgba(14, 165, 233, 0.38)',
  },
  optionContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    width: '100%',
  },
  optionLabel: {
    fontSize: 15,
    fontWeight: '600',
    color: ALTSTREAM_COLORS.text.primary,
    flex: 1,
    marginRight: 10,
  },
  optionLabelSelected: {
    fontWeight: '800',
    color: ALTSTREAM_COLORS.accents.skyDeep,
  },
  checkBadge: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: 'rgba(255, 255, 255, 0.92)',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(14, 165, 233, 0.25)',
  },
});

const DropdownField = <T,>(props: DropdownFieldProps<T>) =>
  isTV ? <TVDropdownField {...props} /> : <MobileDropdownField {...props} />;

export default DropdownField;
