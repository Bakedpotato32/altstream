import React from 'react';
import {ScrollView, useWindowDimensions, View} from 'react-native';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import {useM3Colors} from '../../theme/M3PaletteContext';
import {isTV} from '../../lib/tv';
import {PRISM_TEXT} from '../../theme/prismTheme';
import {TVFocusable} from '../tv';
import {FluidPressable} from './FluidPressable';
import {haptics} from './haptics';
import MaterialDialogSurface from './MaterialDialogSurface';
import {PrismBottomSheet} from './PrismBottomSheet';
import AppText from './Text';

type Props<T extends string> = {
  title: string;
  choices: readonly {value: T; label: string; description: string}[];
  selected: T;
  onSelect: (value: T) => void;
  onDismiss: () => void;
  scrollable?: boolean;
};

export default function SettingsChoiceDialog<T extends string>({
  title,
  choices,
  selected,
  onSelect,
  onDismiss,
  scrollable = false,
}: Props<T>) {
  const colors = useM3Colors();
  const {height} = useWindowDimensions();

  if (!isTV) {
    return (
      <PrismBottomSheet
        visible
        onClose={onDismiss}
        title={title}
        accent="sky">
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{gap: 10}}>
          {choices.map(choice => {
            const checked = choice.value === selected;
            return (
              <FluidPressable
                key={choice.value}
                onPress={() => {
                  haptics.softSelect();
                  onSelect(choice.value);
                }}
                sheenBorderRadius={18}
                accessibilityRole="radio"
                accessibilityState={{checked}}
                accessibilityLabel={`${choice.label}. ${choice.description}`}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 12,
                  padding: 14,
                  borderRadius: 18,
                  backgroundColor: checked
                    ? 'rgba(224, 242, 254, 0.90)'
                    : 'rgba(255, 255, 255, 0.78)',
                  borderWidth: 1,
                  borderColor: checked
                    ? 'rgba(14, 165, 233, 0.45)'
                    : 'rgba(255, 255, 255, 0.94)',
                }}>
                <MaterialCommunityIcons
                  name={checked ? 'radiobox-marked' : 'radiobox-blank'}
                  size={22}
                  color={checked ? '#0EA5E9' : '#64748B'}
                />
                <View style={{flex: 1}}>
                  <AppText
                    role="bodyLarge"
                    style={{
                      color: PRISM_TEXT.primary,
                      fontWeight: checked ? '800' : '600',
                    }}>
                    {choice.label}
                  </AppText>
                  <AppText
                    role="bodySmall"
                    style={{color: PRISM_TEXT.secondary, marginTop: 2}}>
                    {choice.description}
                  </AppText>
                </View>
                {checked ? (
                  <MaterialCommunityIcons
                    name="check-circle"
                    size={20}
                    color="#0EA5E9"
                  />
                ) : null}
              </FluidPressable>
            );
          })}
        </ScrollView>
      </PrismBottomSheet>
    );
  }

  const rows = choices.map(choice => {
    const checked = choice.value === selected;
    return (
      <TVFocusable
        key={choice.value}
        registerScreenFocus={false}
        hasTVPreferredFocus={checked}
        accessibilityRole="radio"
        accessibilityLabel={`${choice.label}. ${choice.description}`}
        accessibilityState={{checked}}
        borderRadius={12}
        onPress={() => onSelect(choice.value)}
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 12,
          padding: 12,
          borderRadius: 12,
          backgroundColor: checked ? colors.secondaryContainer : colors.surfaceContainerHighest,
        }}>
        <MaterialIcons
          name={checked ? 'radio-button-checked' : 'radio-button-unchecked'}
          size={24}
          color={colors.primary}
        />
        <View style={{flex: 1}}>
          <AppText role="bodyLarge" style={{color: colors.onSurface}}>
            {choice.label}
          </AppText>
          <AppText role="bodySmall" style={{color: colors.onSurfaceVariant, marginTop: 4}}>
            {choice.description}
          </AppText>
        </View>
      </TVFocusable>
    );
  });

  return (
    <MaterialDialogSurface visible onDismiss={onDismiss}>
      <AppText role="titleLarge" style={{color: colors.onSurface, marginBottom: 16}}>
        {title}
      </AppText>
      {scrollable ? (
        <ScrollView style={{maxHeight: height * 0.62}} contentContainerStyle={{gap: 8}} focusable={false}>
          {rows}
        </ScrollView>
      ) : (
        <View style={{gap: 8}}>{rows}</View>
      )}
    </MaterialDialogSurface>
  );
}
