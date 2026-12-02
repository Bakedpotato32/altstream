import {useEffect} from 'react';
import {DeviceEventEmitter, NativeModules, Platform} from 'react-native';

export type AltStreamRemoteKeyName =
  | 'DPAD_LEFT'
  | 'DPAD_RIGHT'
  | 'DPAD_UP'
  | 'DPAD_DOWN'
  | 'DPAD_CENTER'
  | 'MEDIA_PLAY_PAUSE'
  | 'MEDIA_REWIND'
  | 'MEDIA_FAST_FORWARD'
  | 'MENU'
  | 'BACK';

export interface AltStreamRemoteKeyEvent {
  key: AltStreamRemoteKeyName;
  keyCode: number;
  repeatCount: number;
  action: 'down';
  mediaAction?: 'play' | 'pause' | 'toggle';
}

interface NativeRemoteKeysModule {
  setPlayerActive?: (active: boolean, interceptNavigationKeys: boolean) => void;
  setInterceptNavigationKeys?: (interceptNavigationKeys: boolean) => void;
}

const nativeRemoteKeys: NativeRemoteKeysModule | undefined =
  Platform.OS === 'android'
    ? (NativeModules?.AltStreamRemoteKeys as NativeRemoteKeysModule | undefined)
    : undefined;

export const hasNativeRemoteKeyBridge = Boolean(
  nativeRemoteKeys && typeof nativeRemoteKeys.setPlayerActive === 'function',
);

export const setNativePlayerRemoteState = (
  active: boolean,
  interceptNavigationKeys: boolean,
) => {
  try {
    nativeRemoteKeys?.setPlayerActive?.(active, interceptNavigationKeys);
  } catch {
    // Ignore when native module is absent (e.g. older dev client)
  }
};

export const useNativeRemoteKeys = (
  handler: (event: AltStreamRemoteKeyEvent) => void,
  active: boolean,
  interceptNavigationKeys: boolean,
) => {
  useEffect(() => {
    setNativePlayerRemoteState(active, interceptNavigationKeys);
    return () => {
      setNativePlayerRemoteState(false, false);
    };
  }, [active, interceptNavigationKeys]);

  useEffect(() => {
    if (Platform.OS !== 'android' || !active) {
      return;
    }
    const sub = DeviceEventEmitter.addListener(
      'onAltStreamRemoteKey',
      (evt: AltStreamRemoteKeyEvent) => {
        if (evt?.key) {
          handler(evt);
        }
      },
    );
    return () => {
      sub.remove();
    };
  }, [active, handler]);
};
