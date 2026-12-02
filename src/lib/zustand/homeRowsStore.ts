import {create} from 'zustand';
import {mainStorage} from '../storage/StorageService';
import {SettingsKeys} from '../storage/settingsKeys';

export interface HomeRowRule {
  order: number;
  hidden?: boolean;
  pinned?: boolean;
}

export type HomeRowsConfigMap = Record<string, HomeRowRule>;

const readStoredConfig = (): HomeRowsConfigMap => {
  try {
    const raw = mainStorage.getString(SettingsKeys.HOME_ROWS_CONFIG);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as HomeRowsConfigMap;
    }
  } catch {}
  return {};
};

const writeStoredConfig = (config: HomeRowsConfigMap) => {
  try {
    mainStorage.setString(SettingsKeys.HOME_ROWS_CONFIG, JSON.stringify(config));
  } catch {}
};

interface HomeRowsState {
  config: HomeRowsConfigMap;
  togglePinned: (rowId: string, allRowIds: string[]) => void;
  toggleHidden: (rowId: string, allRowIds: string[]) => void;
  moveRow: (rowId: string, direction: 'up' | 'down', allRowIds: string[]) => void;
  resetAll: () => void;
  syncFromStorage: () => void;
}

function ensureOrderedConfig(
  current: HomeRowsConfigMap,
  allRowIds: string[],
): HomeRowsConfigMap {
  const next: HomeRowsConfigMap = {...current};
  const sorted = [...allRowIds].sort((a, b) => {
    const ruleA = next[a];
    const ruleB = next[b];
    const orderA = ruleA?.order ?? allRowIds.indexOf(a);
    const orderB = ruleB?.order ?? allRowIds.indexOf(b);
    return orderA - orderB;
  });
  sorted.forEach((id, index) => {
    next[id] = {
      ...next[id],
      order: index,
    };
  });
  return next;
}

const useHomeRowsStore = create<HomeRowsState>()((set, get) => ({
  config: readStoredConfig(),

  togglePinned: (rowId, allRowIds) => {
    const base = ensureOrderedConfig(get().config, allRowIds);
    const prev: HomeRowRule = base[rowId] || {order: allRowIds.indexOf(rowId)};
    const next: HomeRowsConfigMap = {
      ...base,
      [rowId]: {
        ...prev,
        pinned: !prev.pinned,
        // Pinning a hidden row makes it visible again cleanly.
        hidden: !prev.pinned ? false : prev.hidden,
      },
    };
    writeStoredConfig(next);
    set({config: next});
  },

  toggleHidden: (rowId, allRowIds) => {
    const base = ensureOrderedConfig(get().config, allRowIds);
    const prev: HomeRowRule = base[rowId] || {order: allRowIds.indexOf(rowId)};
    const nextHidden = !prev.hidden;
    const next: HomeRowsConfigMap = {
      ...base,
      [rowId]: {
        ...prev,
        hidden: nextHidden,
        pinned: nextHidden ? false : prev.pinned,
      },
    };
    writeStoredConfig(next);
    set({config: next});
  },

  moveRow: (rowId, direction, allRowIds) => {
    const base = ensureOrderedConfig(get().config, allRowIds);
    const sorted = [...allRowIds].sort((a, b) => {
      const pA = base[a]?.pinned ? 0 : 1;
      const pB = base[b]?.pinned ? 0 : 1;
      if (pA !== pB) return pA - pB;
      return (base[a]?.order ?? 0) - (base[b]?.order ?? 0);
    });
    const idx = sorted.indexOf(rowId);
    if (idx < 0) return;
    const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
    if (swapIdx < 0 || swapIdx >= sorted.length) return;
    const copy = [...sorted];
    const [moved] = copy.splice(idx, 1);
    copy.splice(swapIdx, 0, moved);
    const next: HomeRowsConfigMap = {...base};
    copy.forEach((id, order) => {
      next[id] = {...next[id], order};
    });
    writeStoredConfig(next);
    set({config: next});
  },

  resetAll: () => {
    writeStoredConfig({});
    set({config: {}});
  },

  syncFromStorage: () => {
    set({config: readStoredConfig()});
  },
}));

export function applyHomeRowCustomization<
  T extends {filter: string; title: string},
>(rows: T[], config: HomeRowsConfigMap): {visible: T[]; orderedAll: T[]} {
  const orderedAll = [...rows].sort((a, b) => {
    const keyA = a.filter || a.title;
    const keyB = b.filter || b.title;
    const ruleA = config[keyA];
    const ruleB = config[keyB];
    const pinnedA = ruleA?.pinned ? 0 : 1;
    const pinnedB = ruleB?.pinned ? 0 : 1;
    if (pinnedA !== pinnedB) return pinnedA - pinnedB;
    const orderA = ruleA?.order ?? rows.indexOf(a);
    const orderB = ruleB?.order ?? rows.indexOf(b);
    return orderA - orderB;
  });
  const visible = orderedAll.filter(r => !config[r.filter || r.title]?.hidden);
  return {visible, orderedAll};
}

export default useHomeRowsStore;
