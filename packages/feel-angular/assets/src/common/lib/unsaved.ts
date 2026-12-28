import { DestroyRef, Injectable, type Signal, inject } from '@angular/core';
import { type CanDeactivateFn, Router } from '@angular/router';

interface Guarded {
  dirty: Signal<boolean>;
  ask: () => Promise<boolean>;
}

/** The forms on screen with changes that were not sent (unsaved: confirm). */
@Injectable({ providedIn: 'root' })
export class UnsavedChanges {
  readonly #forms = new Set<Guarded>();

  add(form: Guarded): () => void {
    this.#forms.add(form);
    return () => this.#forms.delete(form);
  }

  /** The question of the first form with changes; null when nothing would be lost. */
  pending(): Guarded | null {
    return [...this.#forms].find((form) => form.dirty()) ?? null;
  }
}

/** While the form shows: leaving its page with changes asks first, and the browser warns before closing the tab. */
export function guardUnsaved(dirty: Signal<boolean>, ask: () => Promise<boolean>): void {
  const remove = inject(UnsavedChanges).add({ dirty, ask });
  const warn = (event: BeforeUnloadEvent) => {
    if (dirty()) event.preventDefault();
  };
  window.addEventListener('beforeunload', warn);
  inject(DestroyRef).onDestroy(() => {
    remove();
    window.removeEventListener('beforeunload', warn);
  });
}

const pathOf = (url: string) => url.split(/[?#]/)[0];

/** Route guard (canDeactivate) of the pages with such a form. A step or a filter stays on the page and does not ask. */
export const confirmLeave: CanDeactivateFn<unknown> = (_page, _route, from, to) => {
  if (pathOf(from.url) === pathOf(to.url)) return true;
  // The session ended (sessionExpired in errors.gen.ts): there is nothing to stay for.
  if (inject(Router).currentNavigation()?.extras.info === 'session-expired') return true;
  return inject(UnsavedChanges).pending()?.ask() ?? true;
};
