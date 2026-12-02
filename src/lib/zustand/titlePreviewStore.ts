import {create} from 'zustand';
import type {DiscoveryItem} from '../discovery';
import type {ResolvedPostPreview} from '../providers/postPreview';

export interface TitlePeekPayload {
  title: string;
  poster?: string;
  backdrop?: string;
  year?: string;
  rating?: string;
  mediaType?: 'movie' | 'series' | string;
  overview?: string;
  link: string;
  provider?: string;
  discoveryItem?: DiscoveryItem;
}

export interface ActiveTitlePreview {
  sessionId: number;
  preview?: ResolvedPostPreview;
  peek?: TitlePeekPayload;
  dismissOnRelease: boolean;
  onOpenDetails?: () => void;
  onPlayNow?: () => void;
  onWatchTrailer?: () => void;
}

export type ShowTitlePreviewPayload = Omit<ActiveTitlePreview, 'sessionId'>;

interface TitlePreviewState {
  activePreview?: ActiveTitlePreview;
  showPreview: (payload: ShowTitlePreviewPayload) => number;
  dismissPreview: (sessionId?: number) => void;
}

let nextSessionId = 1;

const useTitlePreviewStore = create<TitlePreviewState>()((set, get) => ({
  activePreview: undefined,

  showPreview: payload => {
    const sessionId = nextSessionId++;
    set({
      activePreview: {
        ...payload,
        sessionId,
      },
    });
    return sessionId;
  },

  dismissPreview: sessionId => {
    const current = get().activePreview;
    if (!current) {
      return;
    }
    if (sessionId !== undefined && current.sessionId !== sessionId) {
      return;
    }
    set({activePreview: undefined});
  },
}));

export default useTitlePreviewStore;
