import ReactNativeHapticFeedback, {
  type HapticFeedbackTypes,
} from 'react-native-haptic-feedback';
import {settingsStorage} from '../../lib/storage';

export type HapticPreset =
  | 'lightTap'
  | 'softSelect'
  | 'bouncySuccess'
  | 'mediumImpact'
  | 'success';

const HAPTIC_OPTIONS = {
  enableVibrateFallback: true,
  ignoreAndroidSystemSettings: false,
} as const;

const PRESET_TO_TYPE: Record<HapticPreset, HapticFeedbackTypes> = {
  lightTap: 'impactLight' as HapticFeedbackTypes,
  softSelect: 'selection' as HapticFeedbackTypes,
  bouncySuccess: 'notificationSuccess' as HapticFeedbackTypes,
  mediumImpact: 'impactMedium' as HapticFeedbackTypes,
  success: 'notificationSuccess' as HapticFeedbackTypes,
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
export const mediumImpact = (): void => triggerHaptic('mediumImpact');
export const success = (): void => triggerHaptic('success');

export const haptics = {
  lightTap,
  softSelect,
  bouncySuccess,
  mediumImpact,
  success,
  trigger: triggerHaptic,
} as const;
