import {MaterialCommunityIcons} from '@expo/vector-icons';
import React, {useEffect, useState} from 'react';
import {
  Keyboard,
  KeyboardAvoidingView,
  Linking,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import Text from '../../../components/ui/Text';
import {TVFocusable} from '../../../components/tv';
import {socialLinks} from '../../../lib/constants';
import {useM3Colors} from '../../../theme/M3PaletteContext';
import {useTVFocusBorderColor} from '../../../lib/tv/useTVFocusBorderColor';
import {isTV} from '../../../lib/tv';
import {
  ALTSTREAM_BORDERS,
  ALTSTREAM_COLORS,
  ALTSTREAM_GRADIENTS,
} from '../../../components/ui/altstreamTheme';
import {BouncyPressable} from '../../../components/ui/BouncyPressable';

interface AddSourceModalProps {
  visible: boolean;
  initialValue?: string;
  // GitHub token from the add source intent. Selects "Private" when set.
  initialToken?: string;
  onClose: () => void;
  // token is undefined for a public source.
  onAdd: (value: string, token?: string) => void;
}

export const AddSourceModal: React.FC<AddSourceModalProps> = ({
  visible,
  initialValue,
  initialToken,
  onClose,
  onAdd,
}) => {
  const colors = useM3Colors();
  const focusBorderColor = useTVFocusBorderColor();
  const [inputValue, setInputValue] = useState('');
  const [keyboardHeight, setKeyboardHeight] = useState(0);
  const [isInputFocused, setIsInputFocused] = useState(false);
  const [isPrivate, setIsPrivate] = useState(false);
  const [token, setToken] = useState('');
  const [showToken, setShowToken] = useState(false);
  const [isTokenFocused, setIsTokenFocused] = useState(false);

  useEffect(() => {
    if (visible && initialValue) {
      setInputValue(initialValue);
    }
  }, [visible, initialValue]);

  useEffect(() => {
    if (visible && initialToken) {
      setIsPrivate(true);
      setToken(initialToken);
    }
  }, [visible, initialToken]);

  const resetForm = () => {
    setInputValue('');
    setIsPrivate(false);
    setToken('');
    setShowToken(false);
  };

  useEffect(() => {
    const showSub = Keyboard.addListener(
      Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow',
      e => {
        setKeyboardHeight(e.endCoordinates.height);
      },
    );
    const hideSub = Keyboard.addListener(
      Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide',
      () => {
        setKeyboardHeight(0);
      },
    );

    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  const handleClose = () => {
    resetForm();
    onClose();
  };

  const handleConfirm = () => {
    const trimmed = inputValue.trim();
    if (trimmed) {
      onAdd(trimmed, isPrivate ? token : undefined);
      resetForm();
    }
  };

  const renderVisibilityOption = (
    value: boolean,
    label: string,
    icon: 'earth' | 'lock',
  ) => {
    const selected = isPrivate === value;
    const activeBg = value
      ? ALTSTREAM_COLORS.accents.amberSoft
      : ALTSTREAM_COLORS.accents.skySoft;
    const activeBorder = value
      ? ALTSTREAM_COLORS.accents.amber
      : ALTSTREAM_COLORS.accents.sky;
    const activeText = value
      ? ALTSTREAM_COLORS.accents.amberDeep
      : ALTSTREAM_COLORS.accents.skyDeep;

    return (
      <TVFocusable
        accessibilityRole="radio"
        accessibilityState={{selected}}
        accessibilityLabel={`${label} source`}
        onPress={() => setIsPrivate(value)}
        borderRadius={999}
        focusScale={1.05}
        style={{
          height: 44,
          flex: 1,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 6,
          backgroundColor: selected
            ? activeBg
            : 'rgba(255, 255, 255, 0.80)',
          borderColor: selected ? activeBorder : ALTSTREAM_BORDERS.subtleSlate,
          borderRadius: 999,
          borderWidth: 1,
        }}>
        <MaterialCommunityIcons
          name={icon}
          size={18}
          color={selected ? activeText : ALTSTREAM_COLORS.text.secondary}
        />
        <Text
          className="font-semibold"
          style={{
            color: selected ? activeText : ALTSTREAM_COLORS.text.secondary,
          }}>
          {label}
        </Text>
      </TVFocusable>
    );
  };

  return (
    <Modal
      visible={visible}
      animationType={isTV ? 'none' : 'fade'}
      transparent
      onRequestClose={handleClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        className="flex-1 justify-center items-center bg-slate-900/35 px-4"
        style={{
          paddingBottom: Platform.OS === 'android' ? keyboardHeight : 0,
        }}>
        <Pressable
          focusable={false}
          accessible={false}
          importantForAccessibility="no"
          style={{position: 'absolute', top: 0, bottom: 0, left: 0, right: 0}}
          onPress={() => {
            if (keyboardHeight > 0) {
              Keyboard.dismiss();
            } else {
              handleClose();
            }
          }}
        />
        <View
          style={{
            backgroundColor: 'rgba(255, 255, 255, 0.94)',
            borderColor: 'rgba(255, 255, 255, 0.98)',
            borderWidth: 1.5,
            borderRadius: 28,
            maxWidth: 420,
            overflow: 'hidden',
            padding: 22,
            width: 344,
            shadowColor: '#0EA5E9',
            shadowOffset: {width: 0, height: 14},
            shadowOpacity: 0.18,
            shadowRadius: 28,
            elevation: 12,
          }}>
          <LinearGradient
            pointerEvents="none"
            colors={[
              'rgba(224, 242, 254, 0.62)',
              'rgba(255, 255, 255, 0.94)',
              'rgba(236, 253, 245, 0.60)',
            ]}
            start={{x: 0, y: 0}}
            end={{x: 1, y: 1}}
            style={StyleSheet.absoluteFill}
          />
          <View className="flex-row items-center justify-between mb-3">
            <View className="flex-row items-center gap-2">
              <View
                style={{
                  width: 34,
                  height: 34,
                  borderRadius: 17,
                  backgroundColor: ALTSTREAM_COLORS.accents.skySoft,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}>
                <MaterialCommunityIcons
                  name="source-branch-plus"
                  size={18}
                  color={ALTSTREAM_COLORS.accents.skyDeep}
                />
              </View>
              <Text
                className="text-base font-extrabold"
                style={{color: ALTSTREAM_COLORS.text.primary}}
                numberOfLines={1}>
                Add Source
              </Text>
            </View>
            {isTV ? (
              <TVFocusable
                hasTVPreferredFocus={true}
                accessibilityRole="button"
                accessibilityLabel="Close add source dialog"
                onPress={handleClose}
                borderRadius={18}
                focusScale={1.1}
                style={{
                  height: 36,
                  width: 36,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: 'rgba(15, 23, 42, 0.06)',
                  borderRadius: 18,
                }}>
                <MaterialCommunityIcons
                  name="close"
                  size={20}
                  color={ALTSTREAM_COLORS.text.primary}
                />
              </TVFocusable>
            ) : (
              <BouncyPressable
                accessibilityRole="button"
                accessibilityLabel="Close add source dialog"
                onPress={handleClose}
                style={{
                  height: 36,
                  width: 36,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: 'rgba(255, 255, 255, 0.86)',
                  borderWidth: 1,
                  borderColor: ALTSTREAM_BORDERS.subtleSlate,
                  borderRadius: 18,
                }}>
                <MaterialCommunityIcons
                  name="close"
                  size={20}
                  color={ALTSTREAM_COLORS.text.primary}
                />
              </BouncyPressable>
            )}
          </View>

          <Text
            className="text-sm font-medium"
            style={{color: ALTSTREAM_COLORS.text.primary}}>
            Enter an author name, repo URL or manifest URL.
          </Text>
          <Text
            className="text-sm mt-[4px]"
            style={{color: ALTSTREAM_COLORS.text.secondary, lineHeight: 20}}>
            How to create provider{' '}
            <Text
              accessibilityRole="link"
              style={{
                color: ALTSTREAM_COLORS.accents.skyDeep,
                fontSize: 14,
                fontWeight: '700',
                lineHeight: 20,
              }}
              onPress={() => Linking.openURL(socialLinks.github)}>
              here
            </Text>
          </Text>

          <TextInput
            className="h-13 px-4 mt-4"
            focusable={true}
            onFocus={() => setIsInputFocused(true)}
            onBlur={() => setIsInputFocused(false)}
            style={{
              height: 52,
              backgroundColor: 'rgba(255, 255, 255, 0.92)',
              borderColor: isInputFocused
                ? isTV
                  ? focusBorderColor
                  : ALTSTREAM_COLORS.accents.sky
                : ALTSTREAM_BORDERS.subtleSlate,
              borderRadius: 18,
              borderWidth: isInputFocused ? 2 : 1,
              color: ALTSTREAM_COLORS.text.primary,
            }}
            placeholder="author, author@cb or repo URL"
            placeholderTextColor={ALTSTREAM_COLORS.text.muted}
            selectionColor={colors.primary}
            value={inputValue}
            onChangeText={setInputValue}
            onSubmitEditing={handleConfirm}
            autoCapitalize="none"
            autoCorrect={false}
          />

          <View className="flex-row gap-2 mt-3">
            {renderVisibilityOption(false, 'Public', 'earth')}
            {renderVisibilityOption(true, 'Private', 'lock')}
          </View>

          {isPrivate && (
            <>
              <View className="flex-row items-center gap-2 mt-3">
                <TextInput
                  className="h-13 px-4 flex-1"
                  focusable={true}
                  onFocus={() => setIsTokenFocused(true)}
                  onBlur={() => setIsTokenFocused(false)}
                  style={{
                    height: 52,
                    backgroundColor: 'rgba(255, 255, 255, 0.92)',
                    borderColor: isTokenFocused
                      ? isTV
                        ? focusBorderColor
                        : ALTSTREAM_COLORS.accents.sky
                      : ALTSTREAM_BORDERS.subtleSlate,
                    borderRadius: 18,
                    borderWidth: isTokenFocused ? 2 : 1,
                    color: ALTSTREAM_COLORS.text.primary,
                  }}
                  placeholder="Access token"
                  placeholderTextColor={ALTSTREAM_COLORS.text.muted}
                  selectionColor={colors.primary}
                  value={token}
                  onChangeText={setToken}
                  onSubmitEditing={handleConfirm}
                  secureTextEntry={!showToken}
                  autoCapitalize="none"
                  autoCorrect={false}
                />
                <TVFocusable
                  accessibilityRole="button"
                  accessibilityLabel={showToken ? 'Hide token' : 'Show token'}
                  onPress={() => setShowToken(current => !current)}
                  borderRadius={16}
                  focusScale={1.08}
                  style={{
                    height: 52,
                    width: 48,
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: 'rgba(255, 255, 255, 0.88)',
                    borderWidth: 1,
                    borderColor: ALTSTREAM_BORDERS.subtleSlate,
                    borderRadius: 16,
                  }}>
                  <MaterialCommunityIcons
                    name={showToken ? 'eye-off' : 'eye'}
                    size={22}
                    color={ALTSTREAM_COLORS.text.secondary}
                  />
                </TVFocusable>
              </View>
              <Text
                className="text-xs mt-2"
                style={{color: ALTSTREAM_COLORS.text.secondary, lineHeight: 16}}>
                GitHub only. Use a fine-grained token with read-only Contents
                access to this repo. The token is stored encrypted on this
                device.
              </Text>
            </>
          )}

          <View className="flex-row gap-2.5 mt-4">
            {isTV ? (
              <>
                <TVFocusable
                  accessibilityRole="button"
                  onPress={handleClose}
                  borderRadius={999}
                  focusScale={1.05}
                  style={{
                    height: 46,
                    flex: 1,
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: colors.surfaceContainerHighest,
                    borderRadius: 999,
                  }}>
                  <Text className="font-semibold" style={{color: colors.onSurface}}>
                    Cancel
                  </Text>
                </TVFocusable>

                <TVFocusable
                  accessibilityRole="button"
                  onPress={handleConfirm}
                  borderRadius={999}
                  focusScale={1.05}
                  style={{
                    height: 46,
                    flex: 1,
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: ALTSTREAM_COLORS.accents.sky,
                    borderRadius: 999,
                  }}>
                  <Text className="font-bold" style={{color: '#FFFFFF'}}>
                    Confirm
                  </Text>
                </TVFocusable>
              </>
            ) : (
              <>
                <BouncyPressable
                  accessibilityRole="button"
                  onPress={handleClose}
                  style={{
                    height: 46,
                    flex: 1,
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: 'rgba(241, 245, 249, 0.92)',
                    borderWidth: 1,
                    borderColor: ALTSTREAM_BORDERS.subtleSlate,
                    borderRadius: 999,
                  }}>
                  <Text
                    className="font-semibold"
                    style={{color: ALTSTREAM_COLORS.text.primary}}>
                    Cancel
                  </Text>
                </BouncyPressable>

                <BouncyPressable
                  accessibilityRole="button"
                  onPress={handleConfirm}
                  style={{
                    height: 46,
                    flex: 1,
                    borderRadius: 999,
                    overflow: 'hidden',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}>
                  <LinearGradient
                    colors={[...ALTSTREAM_GRADIENTS.ocean.colors]}
                    start={{x: 0, y: 0}}
                    end={{x: 1, y: 0}}
                    style={StyleSheet.absoluteFill}
                  />
                  <Text className="font-extrabold" style={{color: '#FFFFFF'}}>
                    Confirm
                  </Text>
                </BouncyPressable>
              </>
            )}
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
};
