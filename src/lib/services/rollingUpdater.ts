import * as Application from 'expo-application';
import Constants from 'expo-constants';
import * as RNFS from '@dr.pogodin/react-native-fs';
import {create} from 'zustand';
import {mainStorage} from '../storage/StorageService';
import {SettingsKeys} from '../storage/settingsKeys';
import {notificationService} from './Notification';
import {showPrismToast} from '../zustand/prismToastStore';

const ROLLING_RELEASE_URL =
  'https://api.github.com/repos/Bakedpotato32/altstream/releases/tags/latest-build';

export interface RollingBuildInfo {
  signature: string;
  tagName: string;
  title: string;
  notes: string;
  publishedAt: string;
  htmlUrl: string;
  assetName: string;
  assetSizeBytes: number;
  downloadUrl: string;
}

interface RollingUpdaterState {
  checking: boolean;
  downloading: boolean;
  downloadProgress: number;
  availableBuild: RollingBuildInfo | null;
  dismissed: boolean;
  lastCheckedAt: number | null;
  checkRollingRelease: (manual?: boolean) => Promise<RollingBuildInfo | null>;
  dismissBanner: () => void;
  downloadAndInstall: () => Promise<void>;
}

async function getInstalledTimeMs(): Promise<number> {
  try {
    const fn = (Application as any).getInstallationTimeAsync;
    if (typeof fn === 'function') {
      const value = await fn();
      if (value instanceof Date) return value.getTime();
      if (typeof value === 'number') return value;
    }
  } catch {}
  return 0;
}

function pickApkAsset(assets: any[]): any | undefined {
  if (!Array.isArray(assets)) return undefined;
  const apks = assets.filter(
    a =>
      typeof a?.name === 'string' &&
      a.name.toLowerCase().endsWith('.apk') &&
      typeof a?.browser_download_url === 'string',
  );
  return (
    apks.find(a => a.name.toLowerCase().includes('arm64')) ??
    apks.find(a => a.name.toLowerCase().includes('release')) ??
    apks[0]
  );
}

const useRollingUpdaterStore = create<RollingUpdaterState>()((set, get) => ({
  checking: false,
  downloading: false,
  downloadProgress: 0,
  availableBuild: null,
  dismissed: false,
  lastCheckedAt: null,

  checkRollingRelease: async (manual = false) => {
    const isPlayStore = Boolean(Constants.expoConfig?.extra?.isPlayStore);
    if (isPlayStore && !manual) {
      return null;
    }
    if (get().checking) {
      return get().availableBuild;
    }

    set({checking: true});
    try {
      const res = await fetch(ROLLING_RELEASE_URL, {
        headers: {
          Accept: 'application/vnd.github+json',
        },
      });
      if (res.status === 404) {
        if (manual) {
          showPrismToast({
            title: 'No rolling build published yet',
            variant: 'sky',
            icon: 'cloud-outline',
          });
        }
        set({checking: false, lastCheckedAt: Date.now()});
        return null;
      }
      if (!res.ok) {
        throw new Error(`GitHub HTTP ${res.status}`);
      }

      const data = await res.json();
      const asset = pickApkAsset(data?.assets);
      if (!asset) {
        if (manual) {
          showPrismToast({
            title: 'App is up to date',
            variant: 'emerald',
            icon: 'check-circle-outline',
          });
        }
        set({checking: false, lastCheckedAt: Date.now()});
        return null;
      }

      const publishedAt = String(
        asset.updated_at || data.published_at || data.created_at || '',
      );
      const signature = `${asset.id || publishedAt}:${data.name || ''}`;
      const info: RollingBuildInfo = {
        signature,
        tagName: String(data.tag_name || 'latest-build'),
        title: String(data.name || 'New AltStream Build'),
        notes: String(data.body || ''),
        publishedAt,
        htmlUrl: String(data.html_url || ''),
        assetName: String(asset.name),
        assetSizeBytes: Number(asset.size) || 0,
        downloadUrl: String(asset.browser_download_url),
      };

      const ackKey = mainStorage.getString(SettingsKeys.ROLLING_RELEASE_ACK_KEY);
      const installMs = await getInstalledTimeMs();
      const releaseMs = publishedAt ? Date.parse(publishedAt) : 0;
      const alreadyInstalled =
        !manual &&
        ((Boolean(ackKey) && ackKey === signature) ||
          (installMs > 0 && releaseMs > 0 && releaseMs <= installMs));

      if (alreadyInstalled) {
        set({checking: false, availableBuild: null, lastCheckedAt: Date.now()});
        return null;
      }

      set({
        checking: false,
        availableBuild: info,
        dismissed: false,
        lastCheckedAt: Date.now(),
      });

      if (manual) {
        showPrismToast({
          title: 'New AltStream Build Ready',
          message: info.title,
          variant: 'sky',
          icon: 'download-circle-outline',
        });
      }
      return info;
    } catch (err) {
      set({checking: false, lastCheckedAt: Date.now()});
      if (manual) {
        showPrismToast({
          title: 'Update check failed',
          message: err instanceof Error ? err.message : 'Unable to reach GitHub.',
          variant: 'coral',
          icon: 'alert-circle-outline',
        });
      }
      return null;
    }
  },

  dismissBanner: () => {
    const current = get().availableBuild;
    if (current) {
      mainStorage.setString(
        SettingsKeys.ROLLING_RELEASE_ACK_KEY,
        current.signature,
      );
    }
    set({dismissed: true});
  },

  downloadAndInstall: async () => {
    const build = get().availableBuild;
    if (!build || get().downloading) return;

    const safeName = build.assetName.replace(/[^a-zA-Z0-9._-]/g, '_');
    const destPath = `${RNFS.CachesDirectoryPath}/rolling-${safeName}`;
    set({downloading: true, downloadProgress: 0});

    try {
      if (await RNFS.exists(destPath)) {
        await RNFS.unlink(destPath).catch(() => {});
      }

      const {promise} = RNFS.downloadFile({
        fromUrl: build.downloadUrl,
        toFile: destPath,
        progressInterval: 200,
        progress: res => {
          if (res.contentLength > 0) {
            set({
              downloadProgress: Math.min(1, res.bytesWritten / res.contentLength),
            });
          }
        },
      });

      const result = await promise;
      if (result.statusCode !== 200 || result.bytesWritten <= 0) {
        throw new Error(`Download failed (HTTP ${result.statusCode})`);
      }

      set({downloading: false, downloadProgress: 1});
      mainStorage.setString(
        SettingsKeys.ROLLING_RELEASE_ACK_KEY,
        build.signature,
      );

      const hasPerm = await notificationService
        .hasUnknownAppSourcesPermission()
        .catch(() => false);
      if (!hasPerm) {
        showPrismToast({
          title: 'Allow Unknown App Installs',
          message: 'Enable install permission, then tap Install again.',
          variant: 'orange',
          icon: 'shield-alert-outline',
        });
        await notificationService.requestUnknownAppSourcesPermission().catch(() => {});
        return;
      }

      await notificationService.launchApkInstaller(destPath);
    } catch (err) {
      set({downloading: false, downloadProgress: 0});
      showPrismToast({
        title: 'APK download failed',
        message: err instanceof Error ? err.message : 'Check network and retry.',
        variant: 'coral',
        icon: 'alert-circle-outline',
      });
    }
  },
}));

export default useRollingUpdaterStore;
