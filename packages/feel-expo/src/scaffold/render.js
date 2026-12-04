// El único mapa de rutas y nombres del proyecto Expo generado. Todo renderizador pide aquí dónde va un archivo y
// cómo se llama su componente. Los helpers de texto y de dueños (generated/seed) son los de feel-react.

import { pascalCase } from '@feel-system/feel-core/gen';
import { HEADER as REACT_HEADER, generated, literal, relativeImport, seed, str } from '@feel-system/feel-react/shared';

export { generated, literal, relativeImport, seed, str };

export const HEADER = (app) => REACT_HEADER(app, 'feel-expo');

/** Carpeta de rutas de Expo Router (la de la plantilla del SDK 58): todo archivo dentro es una ruta. */
export const ROUTES_DIR = 'src/app';

export const screenComponent = (page) => `${pascalCase(page.name)}Screen`;
export const pageDir = (page) => `src/modules/${page.module}/pages/${page.name}`;
export const screenFile = (page) => `${pageDir(page)}/${page.name}-screen.tsx`;

/**
 * Grupo de Expo Router de un layout del diseño: `(main)` para uno de la app, `(admin-admin-shell)` para uno de un
 * módulo. Los grupos no cambian la URL; reúnen las rutas que comparten navegador (stack, pestañas, drawer).
 */
export const layoutGroup = (layout) => (layout ? (layout.scope === 'app' ? layout.name : `${layout.scope}-${layout.name}`) : 'root');

/** Segmentos de Expo Router de una ruta del DSL: /catalog/:id → ['catalog', '[id]']; / → []. */
export const routeSegments = (dslPath) =>
  dslPath
    .split('/')
    .filter(Boolean)
    .map((segment) => segment.replace(/^:([A-Za-z_][A-Za-z0-9_]*)$/, '[$1]'));

/**
 * Carpeta de las rutas de un módulo en un layout: src/app/(main)/(catalog). Con pestañas o drawer, el subgrupo del
 * módulo es una pestaña (o una entrada del menú) con su propia pila; con stack no tiene `_layout` y no cambia nada.
 * Ir siempre en él hace que cambiar `mobile.navigation` solo reescriba los `_layout`, sin mover ninguna ruta.
 */
export const moduleGroupDir = (layout, module) => `${ROUTES_DIR}/(${layoutGroup(layout)})/(${module})`;

/** Archivo de la ruta de una página: src/app/(main)/(catalog)/catalog/[id]/index.tsx. */
export function routeFile(page) {
  return `${moduleGroupDir(page.layout, page.module)}/${[...routeSegments(page.path), 'index'].join('/')}.tsx`;
}

/** Nombre de la ruta de una página para el navegador de su módulo (relativo al subgrupo): catalog/[id]/index. */
export const routeName = (page) => [...routeSegments(page.path), 'index'].join('/');

/** Archivo de una ruta fuera de los grupos (redirecciones del diseño). */
export const plainRouteFile = (dslPath) => `${ROUTES_DIR}/${[...routeSegments(dslPath), 'index'].join('/')}.tsx`;

/** Expo Router (Href) de una ruta del DSL sin parámetros, o con ellos como plantilla: /catalog/[id]. */
export const hrefPattern = (dslPath) => `/${routeSegments(dslPath).join('/')}`;
