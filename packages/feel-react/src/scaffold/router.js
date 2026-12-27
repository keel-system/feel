// src/app/router.gen.tsx: el árbol de rutas entero en un archivo, con solo la parte crítica de cada
// ruta (path, search, guarda). Cada página entra con lazyRouteComponent: su código, el de su módulo
// y sus textos viajan en chunks propios. Los layouts de la app van en el shell (se importan
// estáticamente); los de un módulo, perezosos como sus páginas.

import { childRoutes, motionOf, parseExpression, pascalCase, trackOf } from '@feel-system/feel-core/gen';
import { MOTION_LIB } from '@feel-system/feel-core/gen/code';
import { featureCode, trackCall } from './features.js';
import { Imports, pageLoader, pageSearch } from './pages.js';
import { HEADER } from './render.js';
import {
  layoutComponent,
  layoutFile,
  layoutRouteId,
  layoutRouteVar,
  literal,
  pageComponent,
  pageFile,
  relativeImport,
  rootRouteId,
  rootWithChildren,
  routeVar,
  routerPath,
  str
} from './render.js';

const FILE = 'src/app/router.gen.tsx';
const importFrom = (target) => relativeImport(FILE, target);

const lazy = (file, name) => `lazyRouteComponent(() => import(${str(importFrom(file))}), ${str(name)})`;

export function routerFiles(model) {
  const layoutsUsed = new Map(); // `${scope}/${name}` → layout
  for (const page of model.pages) {
    if (page.layout) layoutsUsed.set(`${page.layout.scope}/${page.layout.name}`, page.layout);
  }
  const layouts = [...layoutsUsed.values()].sort((a, b) => `${a.scope}/${a.name}`.localeCompare(`${b.scope}/${b.name}`));
  const appLayouts = layouts.filter((l) => l.scope === 'app');

  // D10: una página con su flag apagada no existe (notFound); la que registra un evento lo hace al entrar (onEnter).
  const gatesPages = model.pages.some((p) => featureCode(p.spec));
  const tracksPages = model.pages.some((p) => trackOf(p.spec));
  const motion = Boolean(motionOf(model)?.outlets.length);
  const imports = [
    `import { createRootRouteWithContext, createRoute, createRouter, lazyRouteComponent${gatesPages ? ', notFound' : ''}${model.pages.some((p) => p.path === '/') && !model.routing.redirects.length ? '' : ', redirect'} } from '@tanstack/react-router';`,
    `import { z } from 'zod';`,
    `import { ${[model.routing.error ? null : 'ErrorView', model.routing.notFound ? null : 'NotFoundView', 'PendingView'].filter(Boolean).join(', ')} } from '../common/components/route-fallbacks';`,
    `import { useSessionStore } from '../common/stores/session.store';`,
    ...appLayouts.map((l) => `import { ${layoutComponent(l)} } from ${str(importFrom(layoutFile(l)))};`),
    model.errors ? `import { routeErrorsWith } from '../common/lib/errors.gen';` : null,
    tracksPages ? `import { track } from '../common/lib/analytics.gen';` : null,
    gatesPages ? `import { isOn } from '../common/lib/features.gen';` : null,
    motion ? `import { MOVES_PAGES, pageMotion } from ${str(importFrom(MOTION_LIB))};` : null,
    `import { requireAccess } from './guards';`,
    `import { queryClient } from './query-client';`,
    `import { RootLayout } from './root-layout';`,
    `import type { RouterContext } from './router-context';`
  ].filter(Boolean);

  const notFoundPage = model.routing.notFound ? model.page(model.routing.notFound) : null;
  // routing.error (D5): la página que se ve cuando una ruta falla y ninguna sección recoge el error.
  const errorPage = model.routing.error ? model.page(model.routing.error) : null;
  const blocks = [];
  blocks.push(`const rootRoute = createRootRouteWithContext<RouterContext>()({
  component: RootLayout,
  notFoundComponent: ${notFoundPage ? lazy(pageFile(notFoundPage), pageComponent(notFoundPage)) : 'NotFoundView'},
});`);

  for (const layout of layouts) {
    const component = layout.scope === 'app' ? layoutComponent(layout) : lazy(layoutFile(layout), layoutComponent(layout));
    blocks.push(`const ${layoutRouteVar(layout)} = createRoute({
  getParentRoute: () => rootRoute,
  id: ${str(layoutRouteId(layout))},
  component: ${component},
});`);
  }

  const homePage = model.routing.home ? model.page(model.routing.home) : null;
  const rootChildren = [];
  if (!model.pages.some((p) => p.path === '/')) {
    const target = homePage?.path ?? model.pages[0]?.path ?? null;
    if (target && !target.includes(':')) {
      blocks.push(`// '/' has no page of its own: it is routing.home.
const indexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/',
  beforeLoad: () => {
    throw redirect({ href: ${str(target)} });
  },
});`);
      rootChildren.push('indexRoute');
    }
  }

  const byLayout = new Map(layouts.map((l) => [layoutRouteVar(l), []]));
  const apiImports = new Imports(FILE);
  for (const page of model.pages) {
    const parent = page.layout ? layoutRouteVar(page.layout) : 'rootRoute';
    const entries = pageSearch(page);
    const search = entries.length
      ? `\n  validateSearch: z.object({\n${entries.map(([key, schema]) => `    ${key}: ${schema},`).join('\n')}\n  }),`
      : '';
    const access = `{ authenticated: ${page.access === 'authenticated'}, roles: [${page.roles.map(str).join(', ')}], permissions: [${page.permissions.map(str).join(', ')}] }`;
    const loader = pageLoader(model, page, apiImports);
    const load = loader ? `\n  ${[loader.deps, loader.loader].filter(Boolean).join('\n  ')}` : '';
    const flag = featureCode(page.spec);
    const guard = flag
      ? `beforeLoad: ({ context, location }) => {\n    // Its feature flag is off: the page does not exist.\n    if (${flag.startsWith('!') ? flag.slice(1) : `!${flag}`}) throw notFound();\n    requireAccess(context, location, ${access});\n  },`
      : `beforeLoad: ({ context, location }) => requireAccess(context, location, ${access}),`;
    const searchKeys = new Set(entries.map(([key]) => key));
    const call = trackCall(page.spec, (raw) => {
      const expr = parseExpression(raw);
      if (expr.source === 'literal') return literal(expr.value);
      if (expr.source === 'route' && page.routeParams.includes(expr.name)) return `match.params.${expr.name}`;
      if (expr.source === 'query' && searchKeys.has(expr.name)) return `match.search.${expr.name}`;
      if (expr.source === 'session' && expr.path.length === 1) return `useSessionStore.getState().user?.${expr.name}`;
      return null;
    });
    const enter = call ? `\n  onEnter: (${call.includes('match.') ? 'match' : ''}) => track(${call}),` : '';
    blocks.push(`const ${routeVar(page)} = createRoute({
  getParentRoute: () => ${parent},
  ${rootWithChildren(page) ? `id: ${str(rootRouteId(page))}` : `path: ${str(routerPath(page.path))}`},${search}
  ${guard}${load}${enter}
  component: ${lazy(pageFile(page), pageComponent(page))},
});`);
    // Subrutas (D5): un modal con route o una pestaña routed. Sin componente: la página ve si coinciden y pinta el
    // modal o la pestaña; heredan su guarda y sus search params.
    // En `/`, la dirección de la propia página es otra hija (rootWithChildren).
    const own = rootWithChildren(page) ? [{ id: 'own', kind: 'address', segment: '/' }] : [];
    const children = [...own, ...childRoutes(page)].map((child) => {
      const name = `${routeVar(page)}${pascalCase(`${child.id}-${child.kind}`)}`;
      blocks.push(`const ${name} = createRoute({
  getParentRoute: () => ${routeVar(page)},
  path: ${str(routerPath(child.segment))},
});`);
      return name;
    });
    const entry = children.length ? `${routeVar(page)}.addChildren([${children.join(', ')}])` : routeVar(page);
    if (page.layout) byLayout.get(parent).push(entry);
    else rootChildren.push(entry);
  }

  // routing.redirects (D5): una dirección antigua lleva a su página.
  model.routing.redirects.forEach((r, i) => {
    const target = model.page(r.to);
    if (!target || target.routeParams.length) return;
    blocks.push(`// ${r.from} is an old address: routing.redirects.
const redirect${i + 1}Route = createRoute({
  getParentRoute: () => rootRoute,
  path: ${str(r.from)},
  beforeLoad: () => {
    throw redirect({ to: ${str(routerPath(target.path))}, replace: true });
  },
});`);
    rootChildren.push(`redirect${i + 1}Route`);
  });

  for (const [layoutVar, children] of byLayout) rootChildren.push(`${layoutVar}.addChildren([${children.join(', ')}])`);

  const searchUsed = model.pages.some((p) => pageSearch(p).length);
  const allImports = imports.filter((line) => searchUsed || !line.startsWith("import { z }"));
  const apiLines = apiImports.render();
  if (apiLines) allImports.splice(allImports.findIndex((l) => l.includes("'../common/")), 0, ...apiLines.split('\n'));

  const content = `${HEADER(model.name)}${allImports.join('\n')}

${blocks.join('\n\n')}

/** Exported for tests, which mount it on a memory history. */
export const routeTree = rootRoute.addChildren([
${rootChildren.map((c) => `  ${c},`).join('\n')}
]);

export const router = createRouter({
  routeTree,
  context: { queryClient, session: () => useSessionStore.getState() },
  // Hover or focus on a link downloads the page chunk and runs its loader; Query owns the cache.
  defaultPreload: 'intent',
  defaultPreloadStaleTime: 0,
  defaultPendingComponent: PendingView,
  defaultErrorComponent: ${errorPage ? lazy(pageFile(errorPage), pageComponent(errorPage)) : 'ErrorView'},
  scrollRestoration: true,${
    motion
      ? `
  // The page changes inside a view transition when the design says how it comes in (motion).
  defaultViewTransition: MOVES_PAGES && {
    types: ({ fromLocation, toLocation }) => {
      const motion = pageMotion(fromLocation?.pathname, toLocation.pathname);
      return motion ? [\`feel-\${motion}\`] : false;
    },
  },`
      : ''
  }
});

${model.errors ? `// The error policy (errors) leaves for its pages and runs the guards again with this router.
routeErrorsWith({
  navigate: (href) => router.navigate({ href, replace: true }),
  invalidate: () => router.invalidate(),
});

` : ''}declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router;
  }
}
`;
  return [{ path: FILE, content, owner: 'generator' }];
}
