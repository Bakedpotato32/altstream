import type {ProviderExtension} from '../src/lib/storage/extensionStorage';

const mockSources: any[] = [];
let mockInstalled: ProviderExtension[] = [];
let mockBootstrapped = false;
let mockActiveProvider: ProviderExtension = {
  value: '',
  display_name: '',
  source: {author: '', url: ''},
  type: 'global',
  version: '',
  icon: '',
  disabled: false,
  installed: false,
};

const mockManifestProviders: ProviderExtension[] = [
  {
    value: 'vega_movies',
    display_name: 'VegaMovies',
    source: {author: 'vega-org', url: 'https://example.com/vega-org'},
    version: '1.0.0',
    icon: '',
    type: 'global',
    disabled: false,
    installed: false,
  },
  {
    value: 'anime_hub',
    display_name: 'AnimeHub',
    source: {author: 'vega-org', url: 'https://example.com/vega-org'},
    version: '1.0.0',
    icon: '',
    type: 'anime',
    disabled: false,
    installed: false,
  },
  {
    value: 'disabled_prov',
    display_name: 'DisabledProv',
    source: {author: 'vega-org', url: 'https://example.com/vega-org'},
    version: '1.0.0',
    icon: '',
    type: 'english',
    disabled: true,
    installed: false,
  },
];

jest.mock('../src/lib/services', () => ({
  extensionManager: {
    fetchManifest: jest.fn(async () => mockManifestProviders),
    installProvider: jest.fn(async (provider: ProviderExtension) => {
      mockInstalled = [...mockInstalled, {...provider, installed: true}];
    }),
  },
}));

jest.mock('../src/lib/storage/extensionStorage', () => ({
  extensionStorage: {
    getProviderSources: jest.fn(() => mockSources),
    getProviderSource: jest.fn(() => mockSources[0]),
    addProviderSources: jest.fn((author: string, url: string, manifestUrl?: string) => {
      if (!mockSources.some(s => s.author === author)) {
        mockSources.push({author, url, manifestUrl, isDefault: mockSources.length === 0});
      }
    }),
    setDefaultProviderSource: jest.fn((author: string) => {
      mockSources.forEach(s => {
        s.isDefault = s.author === author;
      });
    }),
    getAvailableProviders: jest.fn(() => mockManifestProviders),
    getInstalledProviders: jest.fn(() => mockInstalled),
    isProviderInstalled: jest.fn((value: string, author?: string) =>
      mockInstalled.some(p => p.value === value && p.source?.author === author),
    ),
  },
}));

jest.mock('../src/lib/storage/SettingsStorage', () => ({
  settingsStorage: {
    isDefaultProvidersBootstrapped: jest.fn(() => mockBootstrapped),
    setDefaultProvidersBootstrapped: jest.fn((v: boolean) => {
      mockBootstrapped = v;
    }),
  },
}));

jest.mock('../src/lib/zustand/contentStore', () => ({
  __esModule: true,
  default: {
    getState: () => ({
      provider: mockActiveProvider,
      setProvider: (p: ProviderExtension) => {
        mockActiveProvider = p;
      },
      setAvailableProviders: jest.fn(),
      setInstalledProviders: (list: ProviderExtension[]) => {
        mockInstalled = list;
      },
    }),
  },
}));

jest.mock('../src/lib/zustand/prismToastStore', () => ({
  showPrismToast: jest.fn(),
}));

import {ensureDefaultSourcesInstalled} from '../src/lib/bootstrapDefaultSources';
import {extensionManager} from '../src/lib/services';

describe('bootstrapDefaultSources', () => {
  beforeEach(() => {
    mockSources.length = 0;
    mockInstalled = [];
    mockBootstrapped = false;
    mockActiveProvider = {
      value: '',
      display_name: '',
      source: {author: '', url: ''},
      type: 'global',
      version: '',
      icon: '',
      disabled: false,
      installed: false,
    };
    jest.clearAllMocks();
  });

  it('installs all enabled vega-org providers on fresh app install', async () => {
    const result = await ensureDefaultSourcesInstalled({quiet: true});

    expect(result.status).toBe('installed');
    expect(result.installedCount).toBe(2);
    expect(mockInstalled.map(p => p.value).sort()).toEqual([
      'anime_hub',
      'vega_movies',
    ]);
    expect(mockActiveProvider.value).toBe('vega_movies');
    expect(mockBootstrapped).toBe(true);
  });

  it('does not re-install providers after user manually uninstalls them post-bootstrap', async () => {
    await ensureDefaultSourcesInstalled({quiet: true});
    mockInstalled = [];
    (extensionManager.installProvider as jest.Mock).mockClear();

    const second = await ensureDefaultSourcesInstalled({quiet: true});

    expect(second.status).toBe('already_ready');
    expect(extensionManager.installProvider).not.toHaveBeenCalled();
  });

  it('re-installs all enabled vega-org providers when force=true', async () => {
    await ensureDefaultSourcesInstalled({quiet: true});
    mockInstalled = [];
    (extensionManager.installProvider as jest.Mock).mockClear();

    const forced = await ensureDefaultSourcesInstalled({force: true, quiet: true});

    expect(forced.status).toBe('installed');
    expect(forced.installedCount).toBe(2);
    expect(extensionManager.installProvider).toHaveBeenCalledTimes(2);
  });
});
