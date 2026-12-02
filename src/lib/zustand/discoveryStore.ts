import {create} from 'zustand';
import {settingsStorage, type DiscoveryMode} from '../storage/SettingsStorage';

export type HomeSourceMode = 'discovery' | 'providers';

interface DiscoveryState {
  mode: DiscoveryMode;
  homeSourceMode: HomeSourceMode;
  tmdbApiKey: string;
  aioManifestUrl: string;
  priorityProviderKeys: string[];
  setMode: (mode: DiscoveryMode) => void;
  setHomeSourceMode: (sourceMode: HomeSourceMode) => void;
  setTmdbApiKey: (key: string) => void;
  setAioManifestUrl: (url: string) => void;
  setPriorityProviderKeys: (keys: string[]) => void;
  togglePriorityProvider: (providerKey: string) => void;
  movePriorityProvider: (providerKey: string, direction: 'up' | 'down') => void;
  syncFromStorage: () => void;
}

const initialMode = settingsStorage.getDiscoveryMode();

export const useDiscoveryStore = create<DiscoveryState>((set, get) => ({
  mode: initialMode,
  homeSourceMode: initialMode === 'off' ? 'providers' : 'discovery',
  tmdbApiKey: settingsStorage.getTmdbApiKey(),
  aioManifestUrl: settingsStorage.getAioMetadataManifestUrl(),
  priorityProviderKeys: settingsStorage.getDiscoveryPriorityProviders(),

  setMode: mode => {
    settingsStorage.setDiscoveryMode(mode);
    set({
      mode,
      homeSourceMode: mode === 'off' ? 'providers' : 'discovery',
    });
  },

  setHomeSourceMode: homeSourceMode => {
    if (get().mode === 'off') {
      set({homeSourceMode: 'providers'});
      return;
    }
    set({homeSourceMode});
  },

  setTmdbApiKey: key => {
    const normalized = key.trim();
    settingsStorage.setTmdbApiKey(normalized);
    set({tmdbApiKey: normalized});
  },

  setAioManifestUrl: url => {
    const normalized = url.trim();
    settingsStorage.setAioMetadataManifestUrl(normalized);
    set({aioManifestUrl: normalized});
  },

  setPriorityProviderKeys: keys => {
    settingsStorage.setDiscoveryPriorityProviders(keys);
    set({priorityProviderKeys: keys});
  },

  togglePriorityProvider: providerKey => {
    const current = get().priorityProviderKeys;
    const exists = current.includes(providerKey);
    const next = exists
      ? current.filter(key => key !== providerKey)
      : [...current, providerKey];
    settingsStorage.setDiscoveryPriorityProviders(next);
    set({priorityProviderKeys: next});
  },

  movePriorityProvider: (providerKey, direction) => {
    const current = [...get().priorityProviderKeys];
    const index = current.indexOf(providerKey);
    if (index === -1) return;
    const targetIndex = direction === 'up' ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= current.length) return;
    const [moved] = current.splice(index, 1);
    current.splice(targetIndex, 0, moved);
    settingsStorage.setDiscoveryPriorityProviders(current);
    set({priorityProviderKeys: current});
  },

  syncFromStorage: () => {
    const mode = settingsStorage.getDiscoveryMode();
    set({
      mode,
      homeSourceMode: mode === 'off' ? 'providers' : get().homeSourceMode,
      tmdbApiKey: settingsStorage.getTmdbApiKey(),
      aioManifestUrl: settingsStorage.getAioMetadataManifestUrl(),
      priorityProviderKeys: settingsStorage.getDiscoveryPriorityProviders(),
    });
  },
}));

export default useDiscoveryStore;
