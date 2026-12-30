import { DestroyRef, Injectable, type Signal, inject } from '@angular/core';
import { type ActivatedRouteSnapshot, type CanDeactivateFn, Router } from '@angular/router';

interface Guarded {
  dirty: Signal<boolean>;
  ask: () => Promise<boolean>;
  /** It shows in a modal: closing the modal leaves it, even if the page stays. */
  inModal: boolean;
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
  pending({ inModal = false } = {}): Guarded | null {
    return [...this.#forms].find((form) => form.dirty() && (form.inModal || !inModal)) ?? null;
  }
}

/** While the form shows: leaving its page with changes asks first, and the browser warns before closing the tab. */
export function guardUnsaved(dirty: Signal<boolean>, ask: () => Promise<boolean>, { inModal = false } = {}): void {
  const remove = inject(UnsavedChanges).add({ dirty, ask, inModal });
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

/** Whether the page of `route`, with the same record, is still in this tree: one of its modals or tabs opened or closed. */
const keepsPage = (node: ActivatedRouteSnapshot, route: ActivatedRouteSnapshot): boolean =>
  node.routeConfig === route.routeConfig ? JSON.stringify(node.params) === JSON.stringify(route.params) : node.children.some((child) => keepsPage(child, route));

/** Route guard (canDeactivate) of the pages with such a form. A step or a filter stays on the page and does not ask. */
export const confirmLeave: CanDeactivateFn<unknown> = (_page, route, from, to) => {
  if (pathOf(from.url) === pathOf(to.url)) return true;
  // The session ended (sessionExpired in errors.gen.ts): there is nothing to stay for.
  if (inject(Router).currentNavigation()?.extras.info === 'session-expired') return true;
  return inject(UnsavedChanges).pending({ inModal: keepsPage(to.root, route) })?.ask() ?? true;
};
