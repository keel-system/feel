// Las rutas de Expo Router: un archivo por página en el grupo de su layout y el
// subgrupo de su módulo (src/app/(main)/(catalog)/catalog/[id]/index.tsx),
// el `_layout.tsx` de cada grupo, el inicio (routing.home) y las redirecciones del diseño (routing.redirects). Son del
// generador y no tienen lógica: guarda de acceso, título de la cabecera y la pantalla del módulo. El `_layout` del
// grupo es el navegador del layout en el móvil (D11: pila, pestañas o drawer) y, con pestañas o drawer, cada módulo
// lleva su propia pila en su subgrupo.

import { childRoutes, humanize, modalPresentation, motionOf, parseExpression } from '@feel-system/feel-core/gen';
import { ANALYTICS_GEN_FILE, FEATURES_FILE, featureCode, trackCall } from '@feel-system/feel-react/shared';
import {
  HEADER,
  ROUTES_DIR,
  generated,
  hrefPattern,
  layoutGroup,
  literal,
  moduleGroupDir,
  plainRouteFile,
  relativeImport,
  routeFile,
  routeName,
  screenComponent,
  screenFile,
  str
} from './render.js';
import { GUARD_FILE, NOT_FOUND_FILE } from './app.js';
import { modalScreenComponent } from './view.js';
import { DRAWER_BUTTON_FILE, NAVIGATION_FILE, NAVIGATION_MENU_FILE } from './navigation.js';

export const pageTitle = (page) => page.title ?? humanize(page.name);

const isPublic = (page) => page.access === 'public' && page.roles.length === 0 && page.permissions.length === 0;

/** Cómo presenta Expo Router la pantalla de un modal con route (D11: modals[].mobile.presentation). */
const PRESENTATION = { modal: 'modal', sheet: 'formSheet', fullscreen: 'fullScreenModal' };

/**
 * El evento que la página registra al entrar (D10: track de la página; en feel-react, `onEnter` de su ruta), con sus
 * props leídas de la dirección o de la sesión; null si no registra ninguno.
 */
function enterTrack(page) {
  return trackCall(page.spec, (raw) => {
    const expr = parseExpression(raw);
    if (expr.source === 'literal') return literal(expr.value);
    if (expr.source === 'route' || expr.source === 'query') return `params[${str(expr.name)}]`;
    if (expr.source === 'session' && expr.path.length === 1) return `useSessionStore.getState().user?.${expr.name}`;
    return null;
  });
}

/**
 * La ruta de una página o de una de sus subrutas (D5): una pestaña routed pinta la misma pantalla que su página (la
 * pestaña activa sale de la dirección); un modal con route pinta su pantalla, presentada sobre la página.
 */
function routeFileOf(model, page, child = null) {
  const file = child ? routeFile({ ...page, path: child.path }) : routeFile(page);
  const modal = child?.kind === 'modal' ? child.modal : null;
  const screen = modal ? modalScreenComponent(modal) : screenComponent(page);
  const title = modal ? (modal.title ?? humanize(modal.id)) : pageTitle(page);
  const options = modal ? `{ title: ${str(title)}, presentation: '${PRESENTATION[modalPresentation(modal)]}' }` : `{ title: ${str(title)} }`;
  const guarded = !isPublic(page);
  const access = `{ authenticated: ${page.access !== 'public'}, roles: [${page.roles.map(str).join(', ')}], permissions: [${page.permissions.map(str).join(', ')}] }`;
  // D10: una página con su flag apagada no existe; la que registra un evento lo hace al verse (dentro de la guarda).
  const flag = child ? null : featureCode(page.spec);
  const enter = child ? null : enterTrack(page);
  const params = enter?.includes('params[') ?? false;
  // Un modal con route es una pantalla aparte: ella es el diálogo, con su título como nombre.
  const shown = modal ? [`<View role="dialog" aria-label=${JSON.stringify(title)} className="flex-1">`, `  <${screen} />`, '</View>'] : [`<${screen} />`];
  const content = [`<Stack.Screen options={${options}} />`, ...(enter ? ['<Entered />'] : []), ...shown];
  const lines = (indent) => content.map((line) => `${indent}${line}`).join('\n');
  const gated = (indent) =>
    flag ? `${indent}{${flag} ? (\n${indent}  <>\n${lines(`${indent}    `)}\n${indent}  </>\n${indent}) : (\n${indent}  <NotFound />\n${indent})}` : lines(indent);
  const body = guarded ? `    <Guard access={ACCESS}>\n${gated('      ')}\n    </Guard>` : `    <>\n${gated('      ')}\n    </>`;
  const imports = [
    `import { Stack${params ? ', useLocalSearchParams' : ''} } from 'expo-router';`,
    ...(modal ? ["import { View } from 'react-native';"] : []),
    ...(enter ? [`import { useTrackOnce } from ${str(relativeImport(file, ANALYTICS_GEN_FILE))};`] : []),
    ...(flag ? [`import { isOn } from ${str(relativeImport(file, FEATURES_FILE))};`] : []),
    ...(flag ? [`import { NotFound } from ${str(relativeImport(file, NOT_FOUND_FILE))};`] : []),
    ...(guarded ? [`import { Guard, type PageAccess } from ${str(relativeImport(file, GUARD_FILE))};`] : []),
    ...(enter?.includes('useSessionStore') ? [`import { useSessionStore } from ${str(relativeImport(file, 'src/common/stores/session.store.ts'))};`] : []),
    `import { ${screen} } from ${str(relativeImport(file, screenFile(page)))};`
  ];
  const entered = enter
    ? `
/** The event of the page (track in the spec), once it shows. */
function Entered() {
${params ? '  const params = useLocalSearchParams();\n' : ''}  useTrackOnce(${enter});
  return null;
}
`
    : '';
  return generated(
    file,
    `${HEADER(model.name)}${imports.join('\n')}
${guarded ? `\nconst ACCESS: PageAccess = ${access};\n` : ''}${entered}
/** ${page.id}: ${child ? `${child.kind} "${child.id}" of the page, ${child.path}` : page.path} */
export default function ${screen.replace(/Screen$/, 'Route')}() {
  return (
${body}
  );
}
`
  );
}

const pascal = (text) => text.replace(/[()]/g, '').replace(/(^|-)([a-z0-9])/g, (_, __, c) => c.toUpperCase());

/** `ENTRIES.catalog` o `ENTRIES['my-module']`: la entrada de un módulo en navigation.gen.ts. */
const entryRef = (module) => (/^[a-z][a-z0-9]*$/.test(module) ? `ENTRIES.${module}` : `ENTRIES[${str(module)}]`);

/** El layout del modelo (con su navegación móvil) de una página; null si no lleva. */
const layoutOf = (model, ref) => (ref ? model.layouts.find((l) => l.scope === ref.scope && l.name === ref.name) ?? null : null);

/**
 * Los grupos de rutas: uno por layout usado, con sus módulos (los que tienen páginas en él) y su navegación móvil.
 * Los módulos que son pestañas o entradas del drawer van primero, en el orden de la navegación; `initial` es la
 * página a la que lleva su entrada (con la que empieza su pila).
 */
export function routeGroups(model) {
  const groups = new Map();
  for (const page of model.pages) {
    const group = layoutGroup(page.layout);
    if (!groups.has(group)) {
      const layout = layoutOf(model, page.layout);
      groups.set(group, { group, layout: page.layout, navigation: layout?.mobile ?? { kind: 'stack', source: 'heuristic', tabs: [], outside: [] }, modules: new Map() });
    }
    const modules = groups.get(group).modules;
    if (!modules.has(page.module)) modules.set(page.module, []);
    modules.get(page.module).push(page);
  }
  return [...groups.values()]
    .sort((a, b) => a.group.localeCompare(b.group))
    .map((g) => {
      const order = g.navigation.tabs.map((e) => e.module);
      const rank = (m) => (order.includes(m) ? order.indexOf(m) : order.length);
      const modules = [...g.modules.entries()]
        .sort(([a], [b]) => rank(a) - rank(b) || a.localeCompare(b))
        .map(([module, pages]) => {
          const entry = g.navigation.tabs.find((e) => e.module === module) ?? null;
          // Con drawer, toda pila empieza en una página que abre el menú: la de su entrada o, sin ella, la de ruta más corta.
          const first = g.navigation.kind === 'drawer' ? [...pages].sort((x, y) => x.path.length - y.path.length || x.path.localeCompare(y.path))[0] : null;
          return { module, pages, entry, initial: entry ? (pages.find((p) => p.id === entry.page) ?? null) : first };
        });
      return { ...g, modules };
    });
}

/**
 * El movimiento (D19) en una pila: pasar de pantalla ya tiene la transición de cada plataforma, unida al gesto de
 * volver, así que `navigation` no la cambia salvo para quitarla (`none`). Una página que entra distinto lo dice en su
 * pantalla. `pages`: `[{ page, name, initial }]`; devuelve el JSX de la pila.
 */
function stackMarkup(model, pages) {
  const motion = motionOf(model);
  const still = motion && !motion.navigation;
  const animationOf = (page) => {
    const own = motion?.pages.find((p) => p.id === page.id);
    if (own?.source !== 'page') return null;
    return { fade: 'fade', slide: still ? 'default' : null }[own.enter] ?? (own.enter || still ? null : 'none');
  };
  const screens = pages.flatMap(({ page, name, initial }) => {
    const animation = animationOf(page);
    const options = [initial ? 'headerLeft: ({ tintColor }) => <DrawerButton tintColor={tintColor} />' : null, animation ? `animation: '${animation}'` : null].filter(Boolean);
    return options.length ? [`      <Stack.Screen name=${JSON.stringify(name)} options={{ ${options.join(', ')} }} />`] : [];
  });
  const open = `<Stack${still ? " screenOptions={{ animation: 'none' }}" : ''}`;
  return screens.length ? `${open}>\n${screens.join('\n')}\n    </Stack>` : `${open} />`;
}

function stackLayout(model, { group, modules }) {
  const pages = modules.flatMap(({ module, pages: own }) => own.map((page) => ({ page, name: `(${module})/${routeName(page)}` })));
  const stack = stackMarkup(model, pages);
  return generated(
    `${ROUTES_DIR}/(${group})/_layout.tsx`,
    `${HEADER(model.name)}import { Stack } from 'expo-router';

/** Pages of the "${group}" layout of the design, stacked with a native header (mobile.navigation: stack). */
export default function ${pascal(group)}Layout() {
  return ${stack.includes('\n') ? `(\n    ${stack}\n  )` : stack};
}
`
  );
}

function tabsLayout(model, { group, modules }) {
  const file = `${ROUTES_DIR}/(${group})/_layout.tsx`;
  const tabbed = modules.some((m) => m.entry);
  const screens = modules.map(({ module, entry }) =>
    entry
      ? `      <Tabs.Screen
        name="(${module})"
        options={{
          title: ${entryRef(module)}.label,
          tabBarItemStyle: visible.has(${str(module)}) ? undefined : HIDDEN,
          tabBarIcon: ({ color, size }) => <SymbolView name={${entryRef(module)}.icon} tintColor={color} size={size} />,
        }}
      />`
      : `      <Tabs.Screen name="(${module})" options={{ tabBarItemStyle: HIDDEN, tabBarStyle: HIDDEN }} />`
  );
  return generated(
    file,
    `${HEADER(model.name)}import { Tabs } from 'expo-router';
${tabbed ? `import { SymbolView } from 'expo-symbols';\nimport { ENTRIES, useNavigationEntries } from ${str(relativeImport(file, NAVIGATION_FILE))};\n` : ''}
/**
 * Not a tab: its button is not drawn (and its pages hide the bar). Never \`href: null\`: in SDK 58 it also takes the
 * route out of the links and its addresses stop opening.
 */
const HIDDEN = { display: 'none' } as const;

/**
 * Pages of the "${group}" layout of the design (mobile.navigation: tabs): one tab per navigation entry, each with
 * its own stack. The tab of an entry the user may not open is hidden (its guard still decides); a module without
 * an entry is not a tab.
 */
export default function ${pascal(group)}Layout() {
${tabbed ? '  const visible = new Set(useNavigationEntries().map((entry) => entry.module));\n' : ''}  return (
    <Tabs screenOptions={{ headerShown: false }}>
${screens.join('\n')}
    </Tabs>
  );
}
`
  );
}

function drawerLayout(model, { group, modules }) {
  const file = `${ROUTES_DIR}/(${group})/_layout.tsx`;
  const screens = modules.map(({ module, entry }) =>
    entry
      ? `      <Drawer.Screen name="(${module})" options={{ title: ${entryRef(module)}.label }} />`
      : `      <Drawer.Screen name="(${module})" options={{ swipeEnabled: false }} />`
  );
  const usesEntries = modules.some((m) => m.entry);
  return generated(
    file,
    `${HEADER(model.name)}import { Drawer } from 'expo-router/drawer';
import { NavigationMenu } from ${str(relativeImport(file, NAVIGATION_MENU_FILE))};
${usesEntries ? `import { ENTRIES } from ${str(relativeImport(file, NAVIGATION_FILE))};\n` : ''}
/**
 * Pages of the "${group}" layout of the design (mobile.navigation: drawer): a side menu with every navigation entry
 * (also those of other layouts); each module keeps its own stack, whose first screen opens the menu.
 */
export default function ${pascal(group)}Layout() {
  return (
    <Drawer
      screenOptions={{ headerShown: false }}
      drawerContent={(props) => <NavigationMenu onNavigate={() => props.navigation.closeDrawer()} />}>
${screens.join('\n')}
    </Drawer>
  );
}
`
  );
}

/** La pila de un módulo dentro de pestañas o drawer: empieza en su página de la navegación (también al abrir un enlace a otra). */
function moduleStack(model, { layout, navigation }, { module, pages, initial }) {
  const file = `${moduleGroupDir(layout, module)}/_layout.tsx`;
  const drawer = navigation.kind === 'drawer' && initial;
  const settings = initial ? `\nexport const unstable_settings = { initialRouteName: ${str(routeName(initial))} };\n` : '';
  const body = `    ${stackMarkup(model, pages.map((page) => ({ page, name: routeName(page), initial: drawer && page === initial })))}`;
  return generated(
    file,
    `${HEADER(model.name)}import { Stack } from 'expo-router';
${drawer ? `import { DrawerButton } from ${str(relativeImport(file, DRAWER_BUTTON_FILE))};\n` : ''}${settings}
/** The pages of the module "${module}" in the "${layoutGroup(layout)}" layout, stacked with a native header. */
export default function ${pascal(module)}Stack() {
  return (
${body}
  );
}
`
  );
}

function groupLayouts(model) {
  return routeGroups(model).flatMap((g) => {
    if (g.navigation.kind === 'tabs') return [tabsLayout(model, g), ...g.modules.map((m) => moduleStack(model, g, m))];
    if (g.navigation.kind === 'drawer') return [drawerLayout(model, g), ...g.modules.map((m) => moduleStack(model, g, m))];
    return [stackLayout(model, g)];
  });
}

function redirectFile(model, path, href, what) {
  return generated(
    plainRouteFile(path),
    `${HEADER(model.name)}import { Redirect } from 'expo-router';

/** ${what} */
export default function RedirectRoute() {
  return <Redirect href=${`{${str(href)}}`} />;
}
`
  );
}

export function routeFiles(model) {
  const files = [
    ...model.pages.flatMap((page) => [routeFileOf(model, page), ...childRoutes(page).map((child) => routeFileOf(model, page, child))]),
    ...groupLayouts(model)
  ];
  const taken = new Set(model.pages.map((page) => hrefPattern(page.path)));
  const home = model.routing.home ? model.page(model.routing.home) : null;
  if (home && !taken.has('/')) {
    files.push(redirectFile(model, '/', hrefPattern(home.path), `The start of the app: routing.home (${home.id}).`));
    taken.add('/');
  }
  for (const { from, to } of model.routing.redirects) {
    const target = model.page(to);
    if (!target || taken.has(hrefPattern(from))) continue;
    files.push(redirectFile(model, from, hrefPattern(target.path), `routing.redirects: ${from} → ${to}.`));
    taken.add(hrefPattern(from));
  }
  return files;
}
