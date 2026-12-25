import { EnvironmentInjector, inject, runInInjectionContext } from '@angular/core';
import { type ActivatedRouteSnapshot, NavigationEnd, type Params, Router } from '@angular/router';
import { filter } from 'rxjs';

export interface PageMatch {
  params: Params;
  search: Params;
}

/** What a route runs when its page is entered (`data.enter`): the page_view of the spec (track). */
export type PageEnter = (match: PageMatch) => void;

/** Runs `data.enter` when a page is entered, also with other path params; not when only its search or subroute changes. */
export function watchPageEvents(): void {
  const router = inject(Router);
  const injector = inject(EnvironmentInjector);
  let shown = '';
  const pageOf = (route: ActivatedRouteSnapshot): ActivatedRouteSnapshot | null =>
    route.routeConfig?.data?.['page'] ? route : route.firstChild ? pageOf(route.firstChild) : null;
  router.events.pipe(filter((event) => event instanceof NavigationEnd)).subscribe(() => {
    const page = pageOf(router.routerState.snapshot.root);
    const next = page ? `${page.data['page'] as string} ${JSON.stringify(page.params)}` : '';
    if (next === shown) return;
    shown = next;
    const enter = page?.data['enter'] as PageEnter | undefined;
    if (page && enter) runInInjectionContext(injector, () => enter({ params: page.params, search: page.queryParams }));
  });
}
