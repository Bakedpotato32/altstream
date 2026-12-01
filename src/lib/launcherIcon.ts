import {NativeModules, Platform} from 'react-native';

export type LauncherIcon = 'white' | 'tomato' | 'gray' | 'blue';

export const LAUNCHER_ICON_METADATA: Record<
  LauncherIcon,
  {label: string; accent: string; background: string}
> = {
  white: {label: 'Aurora', accent: '#0EA5E9', background: '#F0F9FF'},
  blue: {label: 'Sky Blue', accent: '#0284C7', background: '#E0F2FE'},
  gray: {label: 'Emerald', accent: '#10B981', background: '#ECFDF5'},
  tomato: {label: 'Coral', accent: '#F43F5E', background: '#FFE4E6'},
};

type LauncherIconModule = {
  setIcon: (icon: LauncherIcon) => Promise<LauncherIcon>;
};

const nativeModule = NativeModules.LauncherIconModule as
  | LauncherIconModule
  | undefined;

export const setLauncherIcon = async (icon: LauncherIcon): Promise<void> => {
  if (Platform.OS !== 'android') return;
  if (!nativeModule) {
    throw new Error('Launcher icon module is unavailable. Rebuild the Android app.');
  }
  await nativeModule.setIcon(icon);
};
