import {Clipboard, Linking, Platform, ToastAndroid} from 'react-native';
import {openExternalApp} from '../externalApps';

export interface ExternalHandoffOptions {
  url: string;
  headers?: Record<string, string>;
  title?: string;
  mimeType?: string | null;
}

/**
 * Hands off a stream URL (4K/HDR/Dolby Vision/etc.) to an external Android
 * media player (VLC, mpvKt, MX Player, etc.) via Intent chooser or Linking fallback.
 */
export async function openStreamInExternalPlayer({
  url,
  headers,
  title,
  mimeType = 'video/*',
}: ExternalHandoffOptions): Promise<void> {
  const cleanUrl = url?.trim();
  if (!cleanUrl) {
    throw new Error('No playable stream URL available');
  }
  try {
    await openExternalApp('player', cleanUrl, mimeType, headers, title);
  } catch (error) {
    const canOpen = await Linking.canOpenURL(cleanUrl).catch(() => false);
    if (canOpen) {
      await Linking.openURL(cleanUrl);
      return;
    }
    throw error;
  }
}

/**
 * Copies the direct stream URL to the system clipboard and notifies on Android.
 */
export function copyStreamUrlToClipboard(
  url: string,
  showAndroidToast = true,
): boolean {
  const cleanUrl = url?.trim();
  if (!cleanUrl) {
    return false;
  }
  Clipboard.setString(cleanUrl);
  if (showAndroidToast && Platform.OS === 'android') {
    ToastAndroid.show('Stream URL copied', ToastAndroid.SHORT);
  }
  return true;
}
