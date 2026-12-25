import { patchState, signalStore, withMethods, withState } from '@ngrx/signals';

export type ToastTone = 'info' | 'success' | 'warning' | 'error';

export interface Toast {
  id: number;
  message: string;
  tone: ToastTone;
}

export interface ToastState {
  toasts: Toast[];
}

/** How long a toast stays on screen. */
export const TOAST_MS = 4_000;
let nextId = 1;

const initial: ToastState = { toasts: [] };

/** Transient messages (on.success.toast): `inject(ToastStore).show('Saved')`. */
export const ToastStore = signalStore(
  { providedIn: 'root' },
  withState(initial),
  withMethods((store) => ({
    dismiss: (id: number) => patchState(store, ({ toasts }) => ({ toasts: toasts.filter((toast) => toast.id !== id) })),
  })),
  withMethods((store) => ({
    show: (message: string, tone: ToastTone = 'success') => {
      const id = nextId++;
      patchState(store, ({ toasts }) => ({ toasts: [...toasts, { id, message, tone }] }));
      setTimeout(() => store.dismiss(id), TOAST_MS);
    },
  })),
);
