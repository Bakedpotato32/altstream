import {create} from 'zustand';
import {extensionManager} from './services';
import {
  extensionStorage,
  type ProviderExtension,
  type ProviderSource,
} from './storage/extensionStorage';
import {settingsStorage} from './storage/SettingsStorage';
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

interface BootstrapStatusState {
  isBootstrapping: boolean;
  done: number;
  total: number;
}

export const useBootstrapStatusStore = create<BootstrapStatusState>(() => ({
  isBootstrapping: false,
  done: 0,
  total: 0,
}));

let inFlightBootstrap: Promise<BootstrapDefaultSourcesResult> | null = null;

function orderForFastFirstPaint(
  providers: ProviderExtension[],
): ProviderExtension[] {
  const scoreFor = (p: ProviderExtension): number => {
    let score = 0;
    if (p.adult) score -= 100;
    if (p.type === 'global') score += 40;
    else if (p.type === 'english') score += 35;
    else if (p.type === 'anime') score += 25;
    else if (p.type === 'india') score += 20;
    const name = `${p.value} ${p.display_name}`.toLowerCase();
    if (/hdhub|vega|flix|movie|stream|multi|anim|hianime|cine/.test(name)) {
      score += 15;
    }
    return score;
  };
  return [...providers].sort((a, b) => scoreFor(b) - scoreFor(a));
}

async function runWithConcurrency<T>(
  items: T[],
  limit: number,
  worker: (item: T) => Promise<void>,
): Promise<void> {
  if (items.length === 0) return;
  let cursor = 0;
  const runners = Array.from(
    {length: Math.min(limit, items.length)},
    async () => {
      while (cursor < items.length) {
        const index = cursor++;
        await worker(items[index]);
      }
    },
  );
  await Promise.all(runners);
}

/**
 * On fresh app install (or when `force: true` is passed), registers the
 * `"vega-org"` repository, fetches its manifest, and installs all enabled
 * providers from vega-org automatically.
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
      const existingInstalled = extensionStorage.getInstalledProviders();

      if (!force) {
        if (existingInstalled.length > 0) {
          if (!settingsStorage.isDefaultProvidersBootstrapped()) {
            settingsStorage.setDefaultProvidersBootstrapped(true);
          }
          return {
            status: 'already_ready',
            source: existingDefault,
            installedCount: existingInstalled.length,
            availableCount: existingDefault
              ? extensionStorage.getAvailableProviders(existingDefault.author).length
              : undefined,
          };
        }

        if (settingsStorage.isDefaultProvidersBootstrapped() && existingDefault) {
          return {
            status: 'already_ready',
            source: existingDefault,
            installedCount: 0,
            availableCount: extensionStorage.getAvailableProviders(
              existingDefault.author,
            ).length,
          };
        }
      }

      if (!quiet) {
        showPrismToast({
          title: 'Installing vega-org providers...',
          variant: 'sky',
          icon: 'puzzle-outline',
        });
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
        true,
      );
      const availableCatalog = orderForFastFirstPaint(
        manifestProviders.filter(p => p && !p.disabled),
      );

      const currentActiveSource = extensionStorage.getProviderSource();
      if (
        !currentActiveSource ||
        currentActiveSource.author.toLowerCase() === DEFAULT_SOURCE_SHORTCODE
      ) {
        useContentStore.getState().setAvailableProviders(availableCatalog);
      }

      useBootstrapStatusStore.setState({
        isBootstrapping: true,
        done: 0,
        total: availableCatalog.length,
      });

      let doneCount = 0;
      let installedCount = 0;
      let activatedFirst = Boolean(useContentStore.getState().provider?.value);

      await runWithConcurrency(availableCatalog, 5, async provider => {
        const alreadyInstalled = extensionStorage.isProviderInstalled(
          provider.value,
          provider.source.author,
        );
        if (alreadyInstalled && !force) {
          installedCount += 1;
        } else {
          try {
            await extensionManager.installProvider(provider);
            installedCount += 1;

            if (!activatedFirst && !provider.adult) {
              activatedFirst = true;
              const current = extensionStorage.getInstalledProviders();
              useContentStore.getState().setInstalledProviders(current);
              useContentStore.getState().setProvider(provider);
            }
          } catch (err) {
            console.warn(
              `[Bootstrap] Skipped provider ${provider.value}:`,
              err instanceof Error ? err.message : err,
            );
          }
        }
        doneCount += 1;
        useBootstrapStatusStore.setState({
          isBootstrapping: true,
          done: doneCount,
          total: availableCatalog.length,
        });
      });

      const finalInstalled = extensionStorage.getInstalledProviders();
      useContentStore.getState().setInstalledProviders(finalInstalled);

      const currentActive = useContentStore.getState().provider;
      const activeStillInstalled =
        currentActive?.value &&
        finalInstalled.some(
          p =>
            p.value === currentActive.value &&
            p.source?.author === currentActive.source?.author,
        );
      if (!activeStillInstalled && finalInstalled.length > 0) {
        const firstActive =
          finalInstalled.find(p => !p.disabled && !p.adult) ??
          finalInstalled.find(p => !p.disabled) ??
          finalInstalled[0];
        useContentStore.getState().setProvider(firstActive);
      }

      if (finalInstalled.length > 0 || installedCount > 0) {
        settingsStorage.setDefaultProvidersBootstrapped(true);
        if (!quiet || !force) {
          showPrismToast({
            title: 'vega-org providers installed ✨',
            message: `${finalInstalled.length} streaming providers ready`,
            variant: 'emerald',
            icon: 'checkmark-circle',
          });
        }
        return {
          status: 'installed',
          source: defaultSource,
          installedCount: finalInstalled.length,
          availableCount: availableCatalog.length,
        };
      }

      return {
        status: 'failed',
        source: defaultSource,
        installedCount: 0,
        availableCount: availableCatalog.length,
        error: 'No providers could be downloaded yet.',
      };
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : 'Failed to install default vega-org providers';
      console.warn('[Bootstrap] Default provider install deferred:', message);
      if (options?.force && !quiet) {
        showPrismToast({
          title: 'Could not install vega-org providers',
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
      useBootstrapStatusStore.setState({
        isBootstrapping: false,
        done: 0,
        total: 0,
      });
      inFlightBootstrap = null;
    }
  };

  inFlightBootstrap = run();
  return inFlightBootstrap;
}
