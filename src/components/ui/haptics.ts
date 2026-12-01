import ReactNativeHapticFeedback, {
  type HapticFeedbackTypes,
} from 'react-native-haptic-feedback';
import {settingsStorage} from '../../lib/storage';

export type HapticPreset = 'lightTap' | 'softSelect' | 'bouncySuccess';

const HAPTIC_OPTIONS = {
  enableVibrateFallback: true,
  ignoreAndroidSystemSettings: false,
} as const;

const PRESET_TO_TYPE: Record<HapticPreset, HapticFeedbackTypes> = {
  lightTap: 'impactLight',
  softSelect: 'selection',
  bouncySuccess: 'notificationSuccess',
};

const isHapticEnabled = (): boolean => {
  try {
    return settingsStorage.isHapticFeedbackEnabled();
  } catch {
    return true;
  }
};

export const triggerHaptic = (preset: HapticPreset): void => {
  try {
    if (!isHapticEnabled()) {
      return;
    }
    ReactNativeHapticFeedback.trigger(PRESET_TO_TYPE[preset], HAPTIC_OPTIONS);
  } catch {
    // Ignore on devices/emulators/TVs without haptic hardware support.
  }
};

export const lightTap = (): void => triggerHaptic('lightTap');
export const softSelect = (): void => triggerHaptic('softSelect');
export const bouncySuccess = (): void => triggerHaptic('bouncySuccess');

export const haptics = {
  lightTap,
  softSelect,
  bouncySuccess,
  trigger: triggerHaptic,
} as const;
