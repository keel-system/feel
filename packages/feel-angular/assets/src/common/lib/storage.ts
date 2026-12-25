import { patchState, signalStoreFeature, type, watchState, withHooks } from '@ngrx/signals';

/**
 * Keeps the state of a store in the browser under `name`: `storage` is localStorage (between visits) or
 * sessionStorage (until the tab closes) and `pick`, the part worth keeping. Blocked or unreadable storage keeps nothing.
 */
export function withStorage<S extends object>(name: string, storage: () => Storage, pick: (state: S) => Partial<S> = (state) => state) {
  const read = (): Partial<S> | null => {
    try {
      const stored: unknown = JSON.parse(storage().getItem(name) ?? 'null');
      return stored !== null && typeof stored === 'object' && 'state' in stored ? (stored.state as Partial<S>) : null;
    } catch {
      return null;
    }
  };
  const write = (state: S): void => {
    try {
      storage().setItem(name, JSON.stringify({ state: pick(state), version: 0 }));
    } catch {
      // A full or blocked storage loses the copy, not the state.
    }
  };
  return signalStoreFeature(
    { state: type<S>() },
    withHooks({
      onInit(store) {
        const kept = read();
        if (kept) patchState(store, kept);
        watchState(store, write);
      },
    }),
  );
}
