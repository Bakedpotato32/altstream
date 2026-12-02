import {providerOrderKey} from './providerOrder';
import {extensionManager} from './services';
import {
  extensionStorage,
  type ProviderExtension,
  type ProviderSource,
} from './storage/extensionStorage';
import {settingsStorage} from './storage/SettingsStorage';
import {createProviderSource} from './utils/helpers';
import useContentStore from './zustand/contentStore';
import useDiscoveryStore from './zustand/discoveryStore';
import {showPrismToast} from './zustand/prismToastStore';

export const DEFAULT_SOURCE_SHORTCODE = 'vega-org';

export interface BootstrapDefaultSourcesResult {
  status: 'already_ready' | 'installed' | 'failed';
  source?: ProviderSource;
  installedCount: number;
  error?: string;
}

let inFlightBootstrap: Promise<BootstrapDefaultSourcesResult> | null = null;

function buildDefaultPriorityKeys(providers: ProviderExtension[]): string[] {
  // Put popular multi-region / English / anime providers near the front while keeping all enabled ones.
  const scoreFor = (p: ProviderExtension): number => {
    let score = 0;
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

  return [...providers]
    .filter(p => p && !p.disabled)
    .sort((a, b) => scoreFor(b) - scoreFor(a))
    .map(p => providerOrderKey(p));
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
 * Ensures the default `"vega-org"` provider source and its enabled providers
 * are registered, cached, and prioritized on first launch. Safe to call repeatedly.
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
      const hasDefaultSource = existingSources.some(
        s => s.author.toLowerCase() === DEFAULT_SOURCE_SHORTCODE,
      );
      const existingInstalled = extensionStorage.getInstalledProviders();
      const installedFromDefault = existingInstalled.filter(
        p => p.source?.author?.toLowerCase() === DEFAULT_SOURCE_SHORTCODE,
      );

      if (!force && hasDefaultSource && installedFromDefault.length > 0) {
        // Ensure priority providers is populated if somehow still empty.
        const currentPriority = settingsStorage.getDiscoveryPriorityProviders();
        if (currentPriority.length === 0) {
          const priorityKeys = buildDefaultPriorityKeys(existingInstalled);
          useDiscoveryStore.getState().setPriorityProviderKeys(priorityKeys);
        }
        return {
          status: 'already_ready',
          source: existingSources.find(
            s => s.author.toLowerCase() === DEFAULT_SOURCE_SHORTCODE,
          ),
          installedCount: installedFromDefault.length,
        };
      }

      if (!quiet) {
        showPrismToast({
          title: 'Setting up streaming sources...',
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
      const candidates = manifestProviders.filter(
        p => p && !p.disabled && !p.adult,
      );

      let newlyInstalledOrVerified = 0;
      await runWithConcurrency(candidates, 4, async provider => {
        const alreadyInstalled = extensionStorage.isProviderInstalled(
          provider.value,
          provider.source.author,
        );
        if (alreadyInstalled && !force) {
          newlyInstalledOrVerified++;
          return;
        }
        try {
          await extensionManager.installProvider(provider);
          newlyInstalledOrVerified++;
        } catch (err) {
          console.warn(
            `[Bootstrap] Skipped provider ${provider.value}:`,
            err instanceof Error ? err.message : err,
          );
        }
      });

      const finalInstalled = extensionStorage.getInstalledProviders();
      useContentStore.getState().setInstalledProviders(finalInstalled);

      const currentActive = useContentStore.getState().provider;
      if (!currentActive?.value && finalInstalled.length > 0) {
        const firstActive =
          finalInstalled.find(p => !p.disabled) ?? finalInstalled[0];
        useContentStore.getState().setProvider(firstActive);
      }

      const existingPriority = settingsStorage.getDiscoveryPriorityProviders();
      if (force || existingPriority.length === 0) {
        const defaultPriority = buildDefaultPriorityKeys(finalInstalled);
        if (defaultPriority.length > 0) {
          useDiscoveryStore.getState().setPriorityProviderKeys(defaultPriority);
        }
      }

      if (newlyInstalledOrVerified > 0 || finalInstalled.length > 0) {
        if (!quiet) {
          showPrismToast({
            title: 'Streaming sources ready ✨',
            variant: 'emerald',
            icon: 'check-circle-outline',
          });
        }
        return {
          status: 'installed',
          source: defaultSource,
          installedCount: finalInstalled.length,
        };
      }

      return {
        status: 'failed',
        source: defaultSource,
        installedCount: 0,
        error: 'No providers could be downloaded yet.',
      };
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : 'Failed to set up default streaming sources';
      console.warn('[Bootstrap] Default source setup deferred:', message);
      if (options?.force && !quiet) {
        showPrismToast({
          title: 'Could not restore default sources',
          message: 'Check internet connection and try again.',
          variant: 'coral',
          icon: 'alert-circle-outline',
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
