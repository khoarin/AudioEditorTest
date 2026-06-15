/** Tiny toast store for warnings/errors (memory limits, decode failures, etc.). */
import { create } from 'zustand';
import { createId } from '@lib/id';

export type ToastKind = 'info' | 'warn' | 'error';

export interface Toast {
  id: string;
  kind: ToastKind;
  message: string;
}

interface ToastState {
  toasts: Toast[];
  push(kind: ToastKind, message: string, ttlMs?: number): void;
  dismiss(id: string): void;
}

export const useToasts = create<ToastState>((set) => ({
  toasts: [],
  push(kind, message, ttlMs = 6000) {
    const id = createId('toast');
    set((s) => ({ toasts: [...s.toasts, { id, kind, message }] }));
    if (ttlMs > 0) {
      setTimeout(() => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })), ttlMs);
    }
  },
  dismiss(id) {
    set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
  },
}));

export const toast = {
  info: (m: string) => useToasts.getState().push('info', m),
  warn: (m: string) => useToasts.getState().push('warn', m),
  error: (m: string) => useToasts.getState().push('error', m),
};
