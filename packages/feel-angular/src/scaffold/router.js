// src/app/app.routes.gen.ts: el árbol de rutas entero, con solo la parte crítica de cada una (path, guarda, precarga de
// sus lecturas). Cada página entra con loadComponent: su código y sus textos viajan en chunks propios. Los layouts de la app
// van en el shell; los de un módulo, perezosos como sus páginas. Y `paths.gen.ts` (las rutas, para enlaces tipados) y
// `search.gen.ts` (los schemas de los search params).
//
// Angular elige la primera ruta que casa, en el orden del array: aquí se ordenan (un segmento literal, antes que un
// parámetro) y, si dos páginas de layouts distintos se pisan, la más específica sale antes con su layout.

import { childRoutes, parseExpression, pascalCase, trackOf } from '@feel-system/feel-core/gen';
import { Imports, pageSearch } from '@feel-system/feel-core/gen/code';
import { featureCode, trackCall } from './features.js';
import { UNSAVED_FILE } from './logic.js';
import { asksBeforeLeaving, pagePrefetch } from './pages.js';
import { HEADER, PATHS_FILE, SEARCH_FILE, generated, layoutComponent, layoutFile, literal, pageComponent, pageFile, relativeImport, searchVar, str } from './render.js';

const FILE = 'src/app/app.routes.gen.ts';
export const NOT_FOUND_URL = '/__not-found';
const importFrom = (target) => relativeImport(FILE, target);
const lazy = (file, name) => `() => import(${str(importFrom(file))}).then((m) => m.${name})`;
const relative = (path) => path.replace(/^\//, '');
const isParam = (segment) => segment.startsWith(':');

/** Compara dos rutas segmento a segmento: negativo si `a` es más específica. */
function bySpecificity(a, b) {
  const [sa, sb] = [a, b].map((path) => path.split('/').filter(Boolean));
  for (let i = 0; i < Math.min(sa.length, sb.length); i++) if (isParam(sa[i]) !== isParam(sb[i])) return isParam(sa[i]) ? 1 : -1;
  return 0;
}

/** ¿Hay una dirección que casa con las dos rutas? */
function overlaps(a, b) {
  const [sa, sb] = [a, b].map((path) => path.split('/').filter(Boolean));
  return sa.length === sb.length && sa.every((segment, i) => isParam(segment) || isParam(sb[i]) || segment === sb[i]);
}

const addresses = (page) => [page.path, ...childRoutes(page).map((child) => child.path)];

function pathsFile(model) {
  const paths = [...new Set(['/', ...model.pages.flatMap(addresses)])].sort();
  return generated(
    PATHS_FILE,
    `${HEADER(model.name)}/** Every address of the app, with its params as :name. A link to a page that is not here does not compile. */
export type AppPath =
${paths.map((path) => `  | ${str(path)}`).join('\n')};
`
  );
}

function searchFile(model) {
  const pages = model.pages.filter((page) => pageSearch(page).length);
  if (!pages.length) return [];
  // En la dirección todo es texto: los números se convierten.
  const schema = (code) => code.replaceAll('z.number()', 'z.coerce.number()');
  return [
    generated(
      SEARCH_FILE,
      `${HEADER(model.name)}import { z } from 'zod';

// The search params of each page: what its filters, its sort, its page and its tabs keep in the address.

${pages
  .map((page) => `/** ${page.id} (${page.path}). */\nexport const ${searchVar(page)} = z.object({\n${pageSearch(page).map(([key, code]) => `  ${key}: ${schema(code)},`).join('\n')}\n});\nexport type ${pascalCase(searchVar(page))} = z.output<typeof ${searchVar(page)}>;`)
  .join('\n\n')}
`
    )
  ];
}

export function routerFiles(model) {
  const imports = new Imports(FILE);
  imports.add('@angular/router', 'Routes', { type: true });
  imports.add('src/app/guards.ts', 'requireAccess');
  const indent = (text, pad) => text.split('\n').map((line) => (line ? pad + line : line)).join('\n');

  const route = (page) => {
    const access = `{ authenticated: ${page.access === 'authenticated'}, roles: [${page.roles.map(str).join(', ')}], permissions: [${page.permissions.map(str).join(', ')}] }`;
    const children = childRoutes(page);
    const lines = [`path: ${str(relative(page.path))},`];
    if (page.path === '/' && !children.length) lines.push("pathMatch: 'full',");
    const flag = featureCode(page.spec);
    if (flag) {
      imports.add('src/common/lib/features.gen.ts', 'isOn');
      lines.push('// Its feature flag is off: the page does not exist.', `canMatch: [() => ${flag}],`);
    }
    lines.push(`canActivate: [requireAccess(${access})],`);
    if (asksBeforeLeaving(page)) lines.push(`canDeactivate: [${imports.add(UNSAVED_FILE, 'confirmLeave')}],`);
    const prefetch = pagePrefetch(model, page, imports);
    // Las guardas y la precarga se repiten al cambiar los search params y cuando caduca la sesión.
    if (page.access === 'authenticated' || prefetch?.search) lines.push("runGuardsAndResolvers: 'always',");
    if (prefetch) lines.push(`resolve: {\n${indent(prefetch.code, '  ')}\n},`);
    const searchKeys = new Set(pageSearch(page).map(([key]) => key));
    const call = trackOf(page.spec)
      ? trackCall(page.spec, (raw) => {
          const expr = parseExpression(raw);
          if (expr.source === 'literal') return literal(expr.value);
          if (expr.source === 'route' && page.routeParams.includes(expr.name)) return `match.params[${str(expr.name)}]`;
          if (expr.source === 'query' && searchKeys.has(expr.name)) return `match.search[${str(expr.name)}]`;
          if (expr.source === 'session' && expr.path.length === 1) {
            imports.add('@angular/core', 'inject');
            imports.add('src/common/stores/session.store.ts', 'SessionStore');
            return `inject(SessionStore).user()?.${expr.name}`;
          }
          return null;
        })
      : null;
    if (call) {
      imports.add('src/common/lib/analytics.gen.ts', 'track');
      if (call.includes('match.')) imports.add('src/app/page-events.ts', 'PageMatch', { type: true });
    }
    lines.push(`data: { page: ${str(page.id)}${call ? `, enter: (${call.includes('match.') ? 'match: PageMatch' : ''}) => track(${call})` : ''} },`);
    lines.push(`loadComponent: ${lazy(pageFile(page), pageComponent(page))},`);
    if (children.length) {
      // Subrutas (D5): un modal con route o una pestaña routed. Sin componente: la página ve cuál es (data.child).
      const list = [...children].sort((a, b) => bySpecificity(a.segment, b.segment));
      lines.push(`children: [\n${list.map((child) => `  { path: ${str(child.segment)}, data: { child: ${str(`${child.kind}:${child.id}`)} }, children: [] },`).join('\n')}\n],`);
    }
    return `{\n${indent(lines.join('\n'), '  ')}\n},`;
  };

  const layoutKey = (page) => (page.layout ? `${page.layout.scope}/${page.layout.name}` : '');
  const group = (pages) => {
    const layout = pages[0].layout;
    const routes = [...pages].sort((a, b) => bySpecificity(a.path, b.path)).map(route).join('\n');
    if (!layout) return routes;
    let load;
    if (layout.scope === 'app') load = `component: ${imports.add(layoutFile(layout), layoutComponent(layout))},`;
    else load = `loadComponent: ${lazy(layoutFile(layout), layoutComponent(layout))},`;
    return `{\n  path: '',\n  ${load}\n  children: [\n${indent(routes, '    ')}\n  ],\n},`;
  };
  const groups = new Map();
  for (const page of model.pages) groups.set(layoutKey(page), [...(groups.get(layoutKey(page)) ?? []), page]);
  // Una ruta sin path casa con '/' aunque ninguna de sus hijas lo haga: el grupo que tiene esa página va el primero.
  const hasRoot = (key) => groups.get(key).some((page) => page.path === '/');
  const ordered = [...groups.keys()].sort((a, b) => hasRoot(b) - hasRoot(a) || (a < b ? -1 : 1));
  // Una página que otra menos específica de un grupo anterior taparía: sale antes, con su layout.
  const hoisted = new Map();
  ordered.forEach((key, i) => {
    for (const page of groups.get(key)) {
      const shadowed = ordered.slice(0, i).some((other) =>
        groups.get(other).some((p) => addresses(p).some((a) => addresses(page).some((b) => overlaps(a, b) && bySpecificity(b, a) < 0)))
      );
      if (shadowed) hoisted.set(key, [...(hoisted.get(key) ?? []), page]);
    }
  });
  const rest = ordered.map((key) => groups.get(key).filter((page) => !hoisted.get(key)?.includes(page))).filter((pages) => pages.length);
  const blocks = [...[...hoisted.values()].map(group), ...rest.map(group)];

  const extra = [];
  if (!model.pages.some((p) => p.path === '/')) {
    const target = (model.routing.home ? model.page(model.routing.home) : null)?.path ?? model.pages[0]?.path ?? null;
    if (target && !target.includes(':')) extra.push(`// '/' has no page of its own: it is routing.home.\n{ path: '', pathMatch: 'full', redirectTo: ${str(target)} },`);
  }
  for (const { from, to } of model.routing.redirects) {
    const target = model.page(to);
    if (target && !target.routeParams.length) extra.push(`// An old address: routing.redirects.\n{ path: ${str(relative(from))}, redirectTo: ${str(target.path)} },`);
  }
  const fallback = (ref, view) => {
    const page = ref ? model.page(ref) : null;
    if (page) return `loadComponent: ${lazy(pageFile(page), pageComponent(page))}`;
    return `component: ${imports.add('src/common/components/route-fallbacks.ts', view)}`;
  };
  const errorPage = model.routing.error ? model.page(model.routing.error) : null;
  const tail = [
    ...(errorPage && !errorPage.path.includes(':') ? [] : [`{ path: '__error', ${fallback(null, 'ErrorView')} },`]),
    `{ path: '**', ${fallback(model.routing.notFound, 'NotFoundView')} },`
  ];

  const body = [...extra, ...blocks, ...tail].map((block) => indent(block, '  ')).join('\n');
  return [
    generated(
      FILE,
      `${HEADER(model.name)}${imports.render()}

/** Every page, in the order the router tries them. Each one loads on demand; its reads start with its code. */
export const routes: Routes = [
${body}
];
`
    ),
    pathsFile(model),
    ...searchFile(model)
  ];
}
