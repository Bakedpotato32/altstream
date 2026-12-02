import {create} from 'zustand';
import type {PrismToastVariant} from '../../theme/prismTheme';

export interface PrismToastOptions {
  message?: string;
  title?: string;
  variant?: PrismToastVariant;
  durationMs?: number;
  icon?: string;
  actionLabel?: string;
  onAction?: () => void;
}

export interface PrismToastEntry extends Required<Pick<PrismToastOptions, 'message' | 'variant' | 'durationMs'>> {
  id: number;
  title?: string;
  icon?: string;
  actionLabel?: string;
  onAction?: () => void;
}

interface PrismToastState {
  toast: PrismToastEntry | null;
  showToast: (options: PrismToastOptions) => void;
  dismissToast: (id?: number) => void;
}

let nextToastId = 1;

const usePrismToastStore = create<PrismToastState>(set => ({
  toast: null,
  showToast: options =>
    set({
      toast: {
        id: nextToastId++,
        message: options.message ?? options.title ?? '',
        title: options.title,
        variant: options.variant ?? 'sky',
        durationMs: options.durationMs ?? 2600,
        icon: options.icon,
        actionLabel: options.actionLabel,
        onAction: options.onAction,
      },
    }),
  dismissToast: id =>
    set(state => {
      if (!state.toast) return state;
      if (id !== undefined && state.toast.id !== id) return state;
      return {toast: null};
    }),
}));

export const showPrismToast = (options: PrismToastOptions): void => {
  usePrismToastStore.getState().showToast(options);
};

export const dismissPrismToast = (id?: number): void => {
  usePrismToastStore.getState().dismissToast(id);
};

export default usePrismToastStore;
