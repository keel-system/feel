import { type Signal, effect, signal } from '@angular/core';

/** The value of a signal once it has not changed for "ms" (what is typed in a search, before it reaches the API). */
export function debounced<T>(source: Signal<T>, ms = 250): Signal<T> {
  const settled = signal(source());
  effect((onCleanup) => {
    const value = source();
    const timer = setTimeout(() => settled.set(value), ms);
    onCleanup(() => clearTimeout(timer));
  });
  return settled.asReadonly();
}
