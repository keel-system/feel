// Documento y migas (D5): el título de la pestaña y las migas de los layouts con una región `breadcrumbs`. La función de
// cabecera de cada página (inject<Página>Head, en su <page>.logic.gen.ts) pone el título y el texto de la miga actual.

import { breadcrumbTrail } from '@feel-system/feel-core/gen';
import { localizedLiteral } from './i18n.js';
import { asset, generated, HEADER } from './render.js';
import { crumbLabel, localizedImport, needsHead, usesBreadcrumbs } from '@feel-system/feel-core/gen/code';
export { needsHead, usesBreadcrumbs } from '@feel-system/feel-core/gen/code';

const HEAD_STORE = 'src/common/stores/head.store.ts';
export const DOCUMENT_FILE = 'src/common/lib/document.ts';
export const BREADCRUMBS_FILE = 'src/common/breadcrumbs.gen.ts';

function documentFile(model) {
  return generated(
    DOCUMENT_FILE,
    `${HEADER(model.name)}import { DestroyRef, effect, inject } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { patchState } from '@ngrx/signals';${localizedImport(model, DOCUMENT_FILE)}
import { HeadStore } from '../stores/head.store';

/** The title template of the app (document.title): {page} is the title of the page. */
export const DOCUMENT_TITLE = ${localizedLiteral(model, (texts) => texts.app.document ?? '{page}')};

/** A template of the spec with its values: fillTemplate('Order {item.number}', { 'item.number': '42' }). */
export function fillTemplate(template: string, values: Readonly<Record<string, string>>): string {
  return template.replace(/\\{([^{}]+)\\}/g, (_, key: string) => values[key.trim()] ?? '');
}

/** While the page is shown: the document title (in the template of the app) and the text of its breadcrumb. */
export function syncPageHead(head: () => { title: string; crumb?: string | null }): void {
  const title = inject(Title);
  const store = inject(HeadStore);
  effect(() => {
    const { title: page, crumb = null } = head();
    title.setTitle(fillTemplate(DOCUMENT_TITLE, { page }));
    patchState(store, { crumb });
  });
  inject(DestroyRef).onDestroy(() => patchState(store, { crumb: null }));
}
`
  );
}

function breadcrumbsFile(model) {
  const trails = (texts) => {
    const out = {};
    for (const page of model.pages) {
      const trail = breadcrumbTrail(model, page);
      if (trail.length) out[page.id] = trail.map((crumb) => ({ label: crumbLabel(crumb.page, texts), to: crumb.page.path }));
    }
    return out;
  };
  return generated(
    BREADCRUMBS_FILE,
    `${HEADER(model.name)}import { type Signal, computed, inject } from '@angular/core';
import { type ActivatedRouteSnapshot, Router, type UrlTree } from '@angular/router';${localizedImport(model, BREADCRUMBS_FILE)}
import { CurrentUrl, injectLink } from './lib/navigation';
import type { AppPath } from './paths.gen';
import { HeadStore } from './stores/head.store';

interface Crumb {
  label: string;
  to: AppPath;
}

export interface BreadcrumbItem {
  label: string;
  /** Where it leads, with the params of the current route: an ancestor takes the ones it needs. */
  link: UrlTree;
  /** The page shown: a text, not a link. */
  current: boolean;
}

/** The pages above each page (the ones whose route is a prefix of its own), by page id. */
const TRAILS: Record<string, readonly Crumb[]> = ${localizedLiteral(model, trails)};

const pageOf = (route: ActivatedRouteSnapshot): ActivatedRouteSnapshot | null =>
  route.routeConfig?.data?.['page'] ? route : route.firstChild ? pageOf(route.firstChild) : null;

/** The breadcrumbs of the route shown; the last one, with the text the page gives it (breadcrumb.from). */
export function injectBreadcrumbs(): Signal<BreadcrumbItem[]> {
  const router = inject(Router);
  const url = inject(CurrentUrl);
  const head = inject(HeadStore);
  const link = injectLink();
  return computed(() => {
    url.value();
    const page = pageOf(router.routerState.snapshot.root);
    const trail = page ? (TRAILS[page.data['page'] as string] ?? []) : [];
    return trail.map((item, index) => {
      const current = index === trail.length - 1;
      return { link: link({ to: item.to, params: page?.params ?? {} }), current, label: (current && head.crumb()) || item.label };
    });
  });
}
`
  );
}

export function headFiles(model) {
  const document = model.pages.some((page) => needsHead(model, page));
  const crumbs = usesBreadcrumbs(model);
  return [
    ...(document || crumbs ? [asset(model, HEAD_STORE)] : []),
    ...(document ? [documentFile(model)] : []),
    ...(crumbs ? [breadcrumbsFile(model)] : [])
  ];
}
