import {mainStorage} from '../storage/StorageService';
import {SettingsKeys} from '../storage/settingsKeys';
import {type ProviderExtension} from '../storage/extensionStorage';

export type ProviderHealthStatus = 'fast' | 'slow' | 'offline' | 'unknown';

export interface ProviderHealthEntry {
  providerKey: string;
  status: ProviderHealthStatus;
  latencyMs: number | null;
  checkedAt: number;
}

const HEALTH_CACHE = new Map<string, ProviderHealthEntry>();
const HEALTH_TTL_MS = 90_000;

export const getProviderHealthKey = (
  provider: Pick<ProviderExtension, 'value' | 'source'>,
): string => `${provider.source?.author || 'local'}:${provider.value}`;

export function getCachedProviderHealth(
  provider: Pick<ProviderExtension, 'value' | 'source'>,
): ProviderHealthEntry | undefined {
  return HEALTH_CACHE.get(getProviderHealthKey(provider));
}

export function isSkipOfflineProvidersEnabled(): boolean {
  return Boolean(mainStorage.getBool(SettingsKeys.SKIP_OFFLINE_PROVIDERS));
}

export function setSkipOfflineProvidersEnabled(enabled: boolean): void {
  mainStorage.setBool(SettingsKeys.SKIP_OFFLINE_PROVIDERS, enabled);
}

/**
 * Lightweight non-blocking health ping against a provider's source manifest
 * or origin endpoint. Times out quickly at 3.5s so UI stays snappy.
 */
export async function pingProviderHealth(
  provider: ProviderExtension,
  options?: {force?: boolean; timeoutMs?: number},
): Promise<ProviderHealthEntry> {
  const key = getProviderHealthKey(provider);
  const existing = HEALTH_CACHE.get(key);
  if (
    !options?.force &&
    existing &&
    Date.now() - existing.checkedAt < HEALTH_TTL_MS
  ) {
    return existing;
  }

  const targetUrl = provider.source?.url?.trim();
  if (!targetUrl || !/^https?:\/\//i.test(targetUrl)) {
    const localEntry: ProviderHealthEntry = {
      providerKey: key,
      status: provider.disabled ? 'offline' : 'fast',
      latencyMs: provider.disabled ? null : 24,
      checkedAt: Date.now(),
    };
    HEALTH_CACHE.set(key, localEntry);
    return localEntry;
  }

  const timeoutMs = options?.timeoutMs ?? 3500;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const startedAt = Date.now();

  try {
    const res = await fetch(targetUrl, {
      method: 'HEAD',
      signal: controller.signal,
    }).catch(() =>
      fetch(targetUrl, {
        method: 'GET',
        signal: controller.signal,
      }),
    );
    const latencyMs = Math.max(12, Date.now() - startedAt);
    const ok = res && (res.ok || res.status < 500);
    const status: ProviderHealthStatus = !ok
      ? 'offline'
      : latencyMs <= 650
        ? 'fast'
        : 'slow';
    const entry: ProviderHealthEntry = {
      providerKey: key,
      status,
      latencyMs: ok ? latencyMs : null,
      checkedAt: Date.now(),
    };
    HEALTH_CACHE.set(key, entry);
    return entry;
  } catch {
    const entry: ProviderHealthEntry = {
      providerKey: key,
      status: 'offline',
      latencyMs: null,
      checkedAt: Date.now(),
    };
    HEALTH_CACHE.set(key, entry);
    return entry;
  } finally {
    clearTimeout(timer);
  }
}

export async function pingAllProvidersHealth(
  providers: ProviderExtension[],
  onUpdate?: (map: Record<string, ProviderHealthEntry>) => void,
  force = false,
): Promise<Record<string, ProviderHealthEntry>> {
  const results: Record<string, ProviderHealthEntry> = {};
  const queue = [...providers];
  const workerCount = Math.min(4, Math.max(1, queue.length));

  const workers = Array.from({length: workerCount}, async () => {
    while (queue.length > 0) {
      const next = queue.shift();
      if (!next) break;
      const entry = await pingProviderHealth(next, {force});
      results[entry.providerKey] = entry;
      onUpdate?.({...results});
    }
  });

  await Promise.allSettled(workers);
  return results;
}
