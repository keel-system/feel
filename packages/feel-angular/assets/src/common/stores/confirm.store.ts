import { inject } from '@angular/core';
import { patchState, signalStore, withMethods, withState } from '@ngrx/signals';

export type ConfirmTone = 'default' | 'warning' | 'error';

/** What action.confirm asks: the message alone or with its own title and button texts. */
export interface ConfirmQuestion {
  message: string;
  title?: string;
  confirmLabel?: string;
  cancelLabel?: string;
}

export interface ConfirmRequest extends ConfirmQuestion {
  tone: ConfirmTone;
}

export interface ConfirmState {
  request: ConfirmRequest | null;
}

const initial: ConfirmState = { request: null };

/** The question before an action (action.confirm), answered in ConfirmDialog. */
export const ConfirmStore = signalStore(
  { providedIn: 'root' },
  withState(initial),
  withMethods((store) => {
    let resolve: ((accepted: boolean) => void) | null = null;
    return {
      ask: (question: string | ConfirmQuestion, tone: ConfirmTone = 'default') =>
        new Promise<boolean>((settle) => {
          resolve?.(false);
          resolve = settle;
          patchState(store, { request: { ...(typeof question === 'string' ? { message: question } : question), tone } });
        }),
      answer: (accepted: boolean) => {
        resolve?.(accepted);
        resolve = null;
        patchState(store, { request: null });
      },
    };
  }),
);

export type ConfirmFn = (question: string | ConfirmQuestion, tone?: ConfirmTone) => Promise<boolean>;

/** `const confirm = injectConfirm()`, then `if (await confirm('Delete the product?', 'error')) …`. */
export const injectConfirm = (): ConfirmFn => inject(ConfirmStore).ask;
