// Documento y migas (D5): el título de la pestaña (`document.title` de la app y de cada página) y las migas de
// los layouts con una región `breadcrumbs`. El hook de cabecera de cada página (`use<Página>Head`, en su
// use-<page>.gen.ts) pone el título y el texto de la miga actual; las migas salen de las rutas
// (`breadcrumbTrail`) y se pintan en el layout con `useBreadcrumbs()`.

import { breadcrumbOf, breadcrumbTrail } from '@feel-system/feel-core/gen';
import { I18N_FILE, localizedLiteral, multiLocale } from './i18n.js';
import { HEADER, generated, relativeImport, routerPath, str } from './render.js';

export const HEAD_STORE = 'src/common/stores/head.store.ts';
export const DOCUMENT_FILE = 'src/common/lib/document.ts';
export const BREADCRUMBS_FILE = 'src/common/breadcrumbs.gen.ts';

/** `import { localized } …` si la app ofrece varios idiomas (los textos de abajo son `localized({ … })`). */
const localizedImport = (model, file) => (multiLocale(model) ? `\nimport { localized } from ${str(relativeImport(file, I18N_FILE))};` : '');

/** El texto de la miga de una página en un idioma: su breadcrumb, si no su título (como breadcrumbOf). */
function crumbLabel(page, texts) {
  const own = texts.modules[page.module].pages[page.name];
  const raw = page.spec.breadcrumb;
  if (typeof raw === 'string' || raw?.label) return own.breadcrumb;
  return page.spec.title ? own.title : breadcrumbOf(page.spec).label;
}

/** ¿Lleva la página un hook de cabecera? Si la app tiene plantilla de título, o la página título propio o miga con valor. */
export const needsHead = (model, page) => Boolean(model.document || page.spec.document?.title || breadcrumbOf(page.spec).from);

/** ¿Pinta migas el layout de alguna página? */
export function usesBreadcrumbs(model) {
  return model.layouts.some((layout) => layout.regions.some((r) => r.type === 'breadcrumbs'));
}

function headStoreFile(model) {
  return generated(
    HEAD_STORE,
    `${HEADER(model.name)}import { create } from 'zustand';

export interface HeadState {
  /** The text of the current breadcrumb, when the page names it after its record (breadcrumb.from). */
  crumb: string | null;
}

/** What the page shown says about itself to the layout. Set by the page head hooks (usePageHead). */
export const useHeadStore = create<HeadState>()(() => ({ crumb: null }));
`
  );
}

function documentFile(model) {
  return generated(
    DOCUMENT_FILE,
    `${HEADER(model.name)}import { useEffect } from 'react';${localizedImport(model, DOCUMENT_FILE)}
import { useHeadStore } from '../stores/head.store';

/** The title template of the app (document.title): {page} is the title of the page. */
export const DOCUMENT_TITLE = ${localizedLiteral(model, (texts) => texts.app.document ?? '{page}')};

/** A template of the spec with its values: fillTemplate('Order {item.number}', { 'item.number': '42' }). */
export function fillTemplate(template: string, values: Readonly<Record<string, string>>): string {
  return template.replace(/\\{([^{}]+)\\}/g, (_, key: string) => values[key.trim()] ?? '');
}

/** While the page is shown: the document title (in the template of the app) and the text of its breadcrumb. */
export function usePageHead(title: string, crumb: string | null = null): void {
  useEffect(() => {
    document.title = fillTemplate(DOCUMENT_TITLE, { page: title });
  }, [title]);
  useEffect(() => {
    useHeadStore.setState({ crumb });
    return () => useHeadStore.setState({ crumb: null });
  }, [crumb]);
}
`
  );
}

function breadcrumbsFile(model, routeIdOf) {
  const trails = (texts) => {
    const out = {};
    for (const page of model.pages) {
      const trail = breadcrumbTrail(model, page);
      if (trail.length) out[routeIdOf(page)] = trail.map((crumb) => ({ label: crumbLabel(crumb.page, texts), to: routerPath(crumb.page.path) }));
    }
    return out;
  };
  return generated(
    BREADCRUMBS_FILE,
    `${HEADER(model.name)}import { type LinkProps, useMatches } from '@tanstack/react-router';${localizedImport(model, BREADCRUMBS_FILE)}
import { useHeadStore } from './stores/head.store';

interface Crumb {
  label: string;
  to: NonNullable<LinkProps['to']>;
}

export interface BreadcrumbItem extends Crumb {
  /** The params of the current route: an ancestor takes the ones it needs. */
  params: Record<string, string>;
  /** The page shown: a text, not a link. */
  current: boolean;
}

/** The pages above each page (the ones whose route is a prefix of its own), by route id. */
const TRAILS: Record<string, readonly Crumb[]> = ${localizedLiteral(model, trails)};

/** The breadcrumbs of the route shown; the last one, with the text the page gives it (breadcrumb.from). */
export function useBreadcrumbs(): BreadcrumbItem[] {
  const matches = useMatches();
  const crumb = useHeadStore((state) => state.crumb);
  const last = matches.at(-1);
  const trail = last ? (TRAILS[last.routeId] ?? []) : [];
  return trail.map((item, index) => {
    const current = index === trail.length - 1;
    return { ...item, params: (last?.params ?? {}) as Record<string, string>, current, label: current && crumb ? crumb : item.label };
  });
}
`
  );
}

export function headFiles(model, routeIdOf) {
  const files = [];
  if (model.pages.some((page) => needsHead(model, page))) files.push(headStoreFile(model), documentFile(model));
  if (usesBreadcrumbs(model)) {
    if (!files.length) files.push(headStoreFile(model));
    files.push(breadcrumbsFile(model, routeIdOf));
  }
  return files;
}
