import { DestroyRef, Injectable, type Signal, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, type ActivatedRouteSnapshot, NavigationEnd, type Params, Router, type UrlTree } from '@angular/router';
import { filter } from 'rxjs';
import type { ZodType } from 'zod';
import type { AppPath } from '../paths.gen';

/** The search params of a target: an undefined one is left out. */
export type SearchParams = Readonly<Record<string, unknown>>;

/** A typed destination. `search` replaces the search params; `true` keeps the current ones. */
export interface LinkTarget {
  to: AppPath;
  params?: Readonly<Record<string, string>>;
  search?: SearchParams | true;
}

/** The address shown, as a signal: what depends on it is computed again after every navigation. */
@Injectable({ providedIn: 'root' })
export class CurrentUrl {
  readonly #router = inject(Router);
  readonly #url = signal(this.#router.url);
  readonly value = this.#url.asReadonly();

  constructor() {
    this.#router.events
      .pipe(
        filter((event) => event instanceof NavigationEnd),
        takeUntilDestroyed(),
      )
      .subscribe(() => this.#url.set(this.#router.url));
  }
}

const queryOf = (search: SearchParams): Params =>
  Object.fromEntries(Object.entries(search).filter(([, value]) => value !== undefined && value !== null && value !== ''));

function treeOf(router: Router, { to, params = {}, search = {} }: LinkTarget): UrlTree {
  const segments = to
    .split('/')
    .filter(Boolean)
    .map((segment) => (segment.startsWith(':') ? (params[segment.slice(1)] ?? '') : segment));
  const queryParams = search === true ? router.parseUrl(router.url).queryParams : queryOf(search);
  return router.createUrlTree(['/', ...segments], { queryParams });
}

export type LinkFn = (target: LinkTarget) => UrlTree;

/** `link({ to: '/orders/:id', params: { id } })`: the UrlTree of a typed destination, for `[routerLink]`. */
export function injectLink(): LinkFn {
  const router = inject(Router);
  const url = inject(CurrentUrl);
  return (target) => {
    // A link that keeps the search params follows them as they change.
    if (target.search === true) url.value();
    return treeOf(router, target);
  };
}

export type NavigateFn = (target: LinkTarget | { href: string }) => Promise<void>;

/** `await navigate({ to: '/orders' })`, or `{ href }` for an address of this app that is already built. */
export function injectNavigate(): NavigateFn {
  const router = inject(Router);
  return async (target) => {
    await router.navigateByUrl('href' in target ? target.href : treeOf(router, target));
  };
}

export interface SearchChange<S> {
  /** The new search params, from the current ones. */
  search: (previous: S) => SearchParams;
  /** Replaces the entry of the history instead of adding one. */
  replace?: boolean;
}

export interface PageRoute<P, S> {
  /** The path params of the page and of the subroute shown. */
  params: Signal<P>;
  /** The search params, validated with the schema of the page. */
  search: Signal<S>;
  /** The subroute shown (a modal or a tab with its own address), by its id; null without one. */
  child: Signal<string | null>;
  /** Changes the search params and stays on the page. */
  navigateSearch: (change: SearchChange<S>) => Promise<void>;
}

const NO_SEARCH = {};

/** The search params of a snapshot, validated with the schema of its page; of a repeated one, the last value. */
export function searchOf<S extends object>(query: Params, schema?: ZodType<S>): S {
  const single = Object.entries(query).map(([key, value]) => [key, Array.isArray(value) ? value.at(-1) : value]);
  return (schema ? schema.parse(Object.fromEntries(single)) : NO_SEARCH) as S;
}

/** What a page reads from the address: call it in an injection context of the page or of one of its sections. */
export function injectPageRoute<P extends object = object, S extends object = object>(schema?: ZodType<S>): PageRoute<P, S> {
  const router = inject(Router);
  const route = inject(ActivatedRoute);
  const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

  const leafOf = (snapshot: ActivatedRouteSnapshot): ActivatedRouteSnapshot => (snapshot.firstChild ? leafOf(snapshot.firstChild) : snapshot);
  const readParams = () => leafOf(route.snapshot).pathFromRoot.reduce<Params>((all, { params }) => ({ ...all, ...params }), {}) as P;
  const readSearch = () => searchOf(route.snapshot.queryParams, schema);
  const readChild = () => (leafOf(route.snapshot).data['child'] as string | undefined) ?? null;

  const params = signal(readParams(), { equal: same });
  const search = signal(readSearch(), { equal: same });
  const child = signal(readChild());
  router.events
    .pipe(
      filter((event) => event instanceof NavigationEnd),
      takeUntilDestroyed(inject(DestroyRef)),
    )
    .subscribe(() => {
      params.set(readParams());
      search.set(readSearch());
      child.set(readChild());
    });

  return {
    params: params.asReadonly(),
    search: search.asReadonly(),
    child: child.asReadonly(),
    navigateSearch: async ({ search: change, replace = false }) => {
      // From the address, not the signal: two changes in a row must not undo each other.
      const tree = router.parseUrl(router.url);
      const current = searchOf(tree.queryParams, schema);
      tree.queryParams = queryOf(change(current));
      await router.navigateByUrl(tree, { replaceUrl: replace, scroll: 'manual' });
    },
  };
}
