import {extensionManager} from './services';
import {
  extensionStorage,
  type ProviderSource,
} from './storage/extensionStorage';
import {createProviderSource} from './utils/helpers';
import useContentStore from './zustand/contentStore';
import {showPrismToast} from './zustand/prismToastStore';

export const DEFAULT_SOURCE_SHORTCODE = 'vega-org';

export interface BootstrapDefaultSourcesResult {
  status: 'already_ready' | 'installed' | 'failed';
  source?: ProviderSource;
  installedCount: number;
  availableCount?: number;
  error?: string;
}

let inFlightBootstrap: Promise<BootstrapDefaultSourcesResult> | null = null;

/**
 * Pre-registers and syncs the default `"vega-org"` provider repository catalog
 * on first boot or restore WITHOUT auto-installing any providers.
 * Users explicitly choose which providers to install from the Available list.
 */
export function ensureDefaultSourcesInstalled(options?: {
  force?: boolean;
  quiet?: boolean;
}): Promise<BootstrapDefaultSourcesResult> {
  if (inFlightBootstrap && !options?.force) {
    return inFlightBootstrap;
  }

  const run = async (): Promise<BootstrapDefaultSourcesResult> => {
    const force = Boolean(options?.force);
    const quiet = Boolean(options?.quiet);

    try {
      const existingSources = extensionStorage.getProviderSources();
      const existingDefault = existingSources.find(
        s => s.author.toLowerCase() === DEFAULT_SOURCE_SHORTCODE,
      );
      const cachedManifest = existingDefault
        ? extensionStorage.getAvailableProviders(existingDefault.author)
        : [];
      const installedCount = extensionStorage.getInstalledProviders().length;

      if (!force && existingDefault && cachedManifest.length > 0) {
        return {
          status: 'already_ready',
          source: existingDefault,
          installedCount,
          availableCount: cachedManifest.length,
        };
      }

      const defaultSource = createProviderSource(DEFAULT_SOURCE_SHORTCODE);
      extensionStorage.addProviderSources(
        defaultSource.author,
        defaultSource.url,
        defaultSource.manifestUrl,
      );
      if (force || existingSources.length === 0) {
        extensionStorage.setDefaultProviderSource(defaultSource.author);
      }

      const manifestProviders = await extensionManager.fetchManifest(
        defaultSource,
        force,
      );
      const availableCatalog = manifestProviders.filter(
        p => p && !p.disabled,
      );

      const currentActiveSource = extensionStorage.getProviderSource();
      if (
        !currentActiveSource ||
        currentActiveSource.author.toLowerCase() === DEFAULT_SOURCE_SHORTCODE
      ) {
        useContentStore.getState().setAvailableProviders(availableCatalog);
      }

      if (force && !quiet) {
        showPrismToast({
          title: 'vega-org repo ready ✨',
          message: `${availableCatalog.length} providers synced — tap Install on the ones you want`,
          variant: 'emerald',
          icon: 'checkmark-circle',
        });
      }

      return {
        status: 'installed',
        source: defaultSource,
        installedCount: extensionStorage.getInstalledProviders().length,
        availableCount: availableCatalog.length,
      };
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : 'Failed to sync default vega-org repository';
      console.warn('[Bootstrap] Default repo sync deferred:', message);
      if (options?.force && !quiet) {
        showPrismToast({
          title: 'Could not sync vega-org repo',
          message: 'Check internet connection and try again.',
          variant: 'coral',
          icon: 'alert-circle',
        });
      }
      return {
        status: 'failed',
        installedCount: extensionStorage.getInstalledProviders().length,
        error: message,
      };
    } finally {
      inFlightBootstrap = null;
    }
  };

  inFlightBootstrap = run();
  return inFlightBootstrap;
}
