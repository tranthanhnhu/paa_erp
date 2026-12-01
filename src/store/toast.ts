import { create } from 'zustand';
import { haptic } from '@/lib/utils';

export interface Toast {
  id: number;
  text: string;
  kind: 'success' | 'error' | 'info' | 'warning';
  undo?: () => void;
  action?: { label: string; run: () => void };
}

interface ToastState {
  toasts: Toast[];
  push: (t: Omit<Toast, 'id'>, ms?: number) => void;
  dismiss: (id: number) => void;
}

let seq = 0;
export const useToast = create<ToastState>((set, get) => ({
  toasts: [],
  push: (t, ms = 5000) => {
    const id = ++seq;
    if (t.kind === 'success') haptic(15);
    set({ toasts: [...get().toasts.slice(-2), { ...t, id }] });
    window.setTimeout(() => get().dismiss(id), ms);
  },
  dismiss: (id) => set({ toasts: get().toasts.filter((x) => x.id !== id) }),
}));

export const toast = {
  success: (text: string, opts: Partial<Toast> = {}) => useToast.getState().push({ text, kind: 'success', ...opts }),
  error: (text: string, opts: Partial<Toast> = {}) => useToast.getState().push({ text, kind: 'error', ...opts }),
  info: (text: string, opts: Partial<Toast> = {}) => useToast.getState().push({ text, kind: 'info', ...opts }),
  warning: (text: string, opts: Partial<Toast> = {}) => useToast.getState().push({ text, kind: 'warning', ...opts }),
};
