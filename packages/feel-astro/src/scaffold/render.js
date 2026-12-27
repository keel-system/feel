// El único mapa de rutas y nombres del proyecto Astro generado. Todo renderizador pide aquí dónde va un archivo y
// cómo se llama su componente.

import { childRoutes, pascalCase } from '@feel-system/feel-core/gen';
import { HEADER as sharedHeader, pageDir } from '@feel-system/feel-core/gen/code';
export { generated, literal, messagesFile, pageDir, rebrand, relativeImport, seed, str } from '@feel-system/feel-core/gen/code';

export const HEADER = (app) => sharedHeader(app, 'feel-astro');

export const ROUTES_DIR = 'src/pages';
export const DOCUMENT_ASTRO = 'src/common/layouts/document.astro';
export const PAGES_FILE = 'src/common/pages.gen.ts';
export const NAV_FILE = 'src/common/navigation.gen.ts';
export const CRUMBS_FILE = 'src/common/breadcrumbs.gen.ts';
export const CONTEXT_FILE = 'src/common/lib/request-context.ts';
export const PAGE_DATA_FILE = 'src/common/lib/page-data.ts';
export const ROUTER_FILE = 'src/common/navigation/router.tsx';
export const ROUTES_FILE = 'src/common/navigation/routes.gen.ts';
export const ISLAND_FILE = 'src/common/navigation/island.tsx';
export const SHELL_ISLANDS_FILE = 'src/common/islands/shell-islands.tsx';

export const pageComponent = (page) => `${pascalCase(page.name)}Page`;
export const pageFile = (page) => `${pageDir(page)}/${page.name}-page.astro`;

export const layoutComponent = (layout) => `${pascalCase(layout.name)}Layout`;
export const layoutFile = (layout) =>
  layout.scope === 'app' ? `src/common/layouts/${layout.name}-layout.astro` : `src/modules/${layout.scope}/layouts/${layout.name}-layout.astro`;

const segmentsOf = (dslPath) =>
  dslPath
    .split('/')
    .filter(Boolean)
    .map((segment) => segment.replace(/^:([A-Za-z_][A-Za-z0-9_]*)$/, '[$1]'));

/** Una ruta del DSL como la nombra Astro (`Astro.routePattern`): /catalog/:id → /catalog/[id]. */
export const routePattern = (dslPath) => `/${segmentsOf(dslPath).join('/')}`;

/** El archivo de una ruta: /catalog/:id → src/pages/catalog/[id]/index.astro. */
export const routeFile = (dslPath) => [ROUTES_DIR, ...segmentsOf(dslPath), 'index.astro'].join('/');

/** Las direcciones de una página: la suya y las de sus modales y pestañas con ruta. */
export const addresses = (page) => [page.path, ...childRoutes(page).map((child) => child.path)];

/** Compara dos rutas segmento a segmento: negativo si `a` es más específica (un literal gana a un parámetro). */
export function bySpecificity(a, b) {
  const [x, y] = [a, b].map((route) => route.split('/').filter(Boolean).map((s) => (/^[:[]/.test(s) ? `1${s}` : `0${s}`)));
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    if (x[i] === y[i]) continue;
    if (x[i] === undefined || y[i] === undefined) return x[i] === undefined ? -1 : 1;
    return x[i] < y[i] ? -1 : 1;
  }
  return 0;
}

/**
 * Cambia un trozo de lo que emite un renderizador compartido. Falla si el trozo ya no está: así un cambio en feel-react
 * no deja al proyecto Astro, en silencio, con el código del navegador.
 */
export function patch(content, changes, what) {
  return changes.reduce((text, [from, to]) => {
    const next = text.replace(from, typeof to === 'string' ? () => to : to);
    if (next === text) throw new Error(`feel-astro: ${what} ya no contiene ${from}`);
    return next;
  }, content);
}
