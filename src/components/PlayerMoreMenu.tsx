import React from 'react';
import {Modal, ScrollView, StyleSheet, Text, View} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import {isTV} from '../lib/tv/constants';
import {TVFocusable, TVFocusGuide} from './tv';
import {WaterDropButton} from './player/WaterDropButton';
import {PlayerControl, PlayerControlIcon} from './PlayerControlBar';
import {PlayerControlStyle} from '../lib/player/controlStyle';
import {
  ALTSTREAM_BORDERS,
  ALTSTREAM_COLORS,
  ALTSTREAM_GLASS,
  ALTSTREAM_SHADOWS,
} from './ui/altstreamTheme';

export interface MoreMenuExtraAction {
  id: string;
  title: string;
  subtitle: string;
  icon: React.ComponentProps<typeof MaterialCommunityIcons>['name'];
  onPress: () => void;
}

export default function PlayerMoreMenu({
  controls,
  extraActions,
  appearance,
  color,
  onClose,
}: {
  controls: PlayerControl[];
  extraActions?: MoreMenuExtraAction[];
  appearance: PlayerControlStyle;
  color: string;
  onClose: () => void;
}) {
  return (
    <Modal
      visible
      transparent
      animationType="fade"
      onRequestClose={onClose}
      statusBarTranslucent
      navigationBarTranslucent>
      <View
        style={{
          flex: 1,
          backgroundColor: 'rgba(15, 23, 42, 0.36)',
          alignItems: 'center',
          justifyContent: 'center',
          padding: 16,
        }}>
        <TVFocusGuide
          trapFocusLeft
          trapFocusRight
          trapFocusUp
          trapFocusDown
          style={{
            width: '85%',
            maxWidth: 440,
            maxHeight: '90%',
            padding: 14,
            overflow: 'hidden',
            backgroundColor: ALTSTREAM_GLASS.surfaceElevated,
            borderRadius: 24,
            borderWidth: 1,
            borderColor: ALTSTREAM_BORDERS.hairlineWhite,
            ...ALTSTREAM_SHADOWS.sky,
          }}>
          <LinearGradient
            pointerEvents="none"
            colors={['rgba(255, 255, 255, 0.55)', 'rgba(224, 242, 254, 0.16)']}
            start={{x: 0, y: 0}}
            end={{x: 1, y: 1}}
            style={StyleSheet.absoluteFill}
          />
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              marginBottom: 14,
            }}>
            <Text
              numberOfLines={1}
              style={{
                color: ALTSTREAM_COLORS.text.primary,
                fontSize: 16 * appearance.scale,
                fontWeight: '700',
                flex: 1,
              }}>
              Settings
            </Text>
            {isTV ? (
              <TVFocusable
                registerScreenFocus={false}
                accessibilityRole="button"
                accessibilityLabel="Close settings"
                onPress={onClose}
                focusBorderColor={color}
                borderRadius={22}
                style={{
                  width: 44,
                  height: 44,
                  borderRadius: 22,
                  backgroundColor: ALTSTREAM_COLORS.accents.skySoft,
                  borderWidth: 1,
                  borderColor: ALTSTREAM_BORDERS.subtleSlate,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}>
                <MaterialCommunityIcons
                  name="close"
                  size={22}
                  color={ALTSTREAM_COLORS.text.primary}
                />
              </TVFocusable>
            ) : (
              <WaterDropButton
                size={42}
                backgroundColor={ALTSTREAM_COLORS.accents.skySoft}
                rimColor={ALTSTREAM_BORDERS.hairlineWhite}
                sheenColors={[
                  'rgba(255, 255, 255, 0.75)',
                  'rgba(224, 242, 254, 0.25)',
                ]}
                accessibilityLabel="Close settings"
                onPress={onClose}>
                <MaterialCommunityIcons
                  name="close"
                  size={20}
                  color={ALTSTREAM_COLORS.text.primary}
                />
              </WaterDropButton>
            )}
          </View>
          <ScrollView
            style={{flexShrink: 1}}
            showsVerticalScrollIndicator={false}>
            {controls.map((control, i) => (
              <TVFocusable
                key={control.id}
                registerScreenFocus={false}
                hasTVPreferredFocus={i === 0}
                accessibilityRole="button"
                accessibilityLabel={`${control.title}, ${control.label}`}
                focusBorderColor={color}
                borderRadius={16}
                onPress={() => {
                  onClose();
                  control.onPress();
                }}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 12,
                  padding: 12,
                  minHeight: 44,
                  marginBottom:
                    i < controls.length - 1 || (extraActions && extraActions.length > 0)
                      ? 8
                      : 0,
                  borderRadius: 16,
                  backgroundColor: ALTSTREAM_GLASS.surface,
                  borderWidth: 1,
                  borderColor: ALTSTREAM_BORDERS.subtleSlate,
                }}>
                <View
                  style={{
                    width: 40 * appearance.scale,
                    height: 40 * appearance.scale,
                    borderRadius: 12,
                    backgroundColor: ALTSTREAM_COLORS.accents.skySoft,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}>
                  <PlayerControlIcon
                    control={control}
                    size={24 * appearance.scale}
                  />
                </View>
                <View style={{flex: 1}}>
                  <Text
                    numberOfLines={1}
                    style={{
                      color: ALTSTREAM_COLORS.text.primary,
                      fontWeight: '600',
                      fontSize: 14 * appearance.scale,
                    }}>
                    {control.title}
                  </Text>
                  <Text
                    numberOfLines={1}
                    style={{
                      color: ALTSTREAM_COLORS.text.secondary,
                      fontSize: 12 * appearance.scale,
                    }}>
                    {appearance.labels === 'short'
                      ? control.shortLabel || control.label
                      : control.label}
                  </Text>
                </View>
              </TVFocusable>
            ))}
            {extraActions?.map((action, idx) => (
              <TVFocusable
                key={action.id}
                registerScreenFocus={false}
                accessibilityRole="button"
                accessibilityLabel={action.title}
                focusBorderColor={color}
                borderRadius={16}
                onPress={() => {
                  onClose();
                  action.onPress();
                }}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 12,
                  padding: 12,
                  minHeight: 44,
                  marginBottom: idx < extraActions.length - 1 ? 8 : 0,
                  borderRadius: 16,
                  backgroundColor: ALTSTREAM_GLASS.surface,
                  borderWidth: 1,
                  borderColor: ALTSTREAM_BORDERS.subtleSlate,
                }}>
                <View
                  style={{
                    width: 40 * appearance.scale,
                    height: 40 * appearance.scale,
                    borderRadius: 12,
                    backgroundColor: ALTSTREAM_COLORS.accents.skySoft,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}>
                  <MaterialCommunityIcons
                    name={action.icon}
                    size={22 * appearance.scale}
                    color={ALTSTREAM_COLORS.accents.skyDeep}
                  />
                </View>
                <View style={{flex: 1}}>
                  <Text
                    numberOfLines={1}
                    style={{
                      color: ALTSTREAM_COLORS.text.primary,
                      fontWeight: '600',
                      fontSize: 14 * appearance.scale,
                    }}>
                    {action.title}
                  </Text>
                  <Text
                    numberOfLines={1}
                    style={{
                      color: ALTSTREAM_COLORS.text.secondary,
                      fontSize: 12 * appearance.scale,
                    }}>
                    {action.subtitle}
                  </Text>
                </View>
              </TVFocusable>
            ))}
          </ScrollView>
        </TVFocusGuide>
      </View>
    </Modal>
  );
}
