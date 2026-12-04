// Las rutas de Expo Router: un archivo por página en el grupo de su layout (src/app/(main)/catalog/[id]/index.tsx),
// el `_layout.tsx` de cada grupo, el inicio (routing.home) y las redirecciones del diseño (routing.redirects). Son del
// generador y no tienen lógica: guarda de acceso, título de la cabecera y la pantalla del módulo.

import { humanize } from '@feel-system/feel-core/gen';
import {
  HEADER,
  ROUTES_DIR,
  generated,
  hrefPattern,
  layoutGroup,
  plainRouteFile,
  relativeImport,
  routeFile,
  screenComponent,
  screenFile,
  str
} from './render.js';
import { GUARD_FILE } from './app.js';

export const pageTitle = (page) => page.title ?? humanize(page.name);

const isPublic = (page) => page.access === 'public' && page.roles.length === 0 && page.permissions.length === 0;

function routeFileOf(model, page) {
  const file = routeFile(page);
  const screen = screenComponent(page);
  const guarded = !isPublic(page);
  const access = `{ authenticated: ${page.access !== 'public'}, roles: [${page.roles.map(str).join(', ')}], permissions: [${page.permissions.map(str).join(', ')}] }`;
  const body = guarded
    ? `    <Guard access={ACCESS}>
      <Stack.Screen options={{ title: ${str(pageTitle(page))} }} />
      <${screen} />
    </Guard>`
    : `    <>
      <Stack.Screen options={{ title: ${str(pageTitle(page))} }} />
      <${screen} />
    </>`;
  return generated(
    file,
    `${HEADER(model.name)}import { Stack } from 'expo-router';
${guarded ? `import { Guard, type PageAccess } from ${str(relativeImport(file, GUARD_FILE))};\n` : ''}import { ${screen} } from ${str(relativeImport(file, screenFile(page)))};
${guarded ? `\nconst ACCESS: PageAccess = ${access};\n` : ''}
/** ${page.id}: ${page.path} */
export default function ${screen.replace(/Screen$/, 'Route')}() {
  return (
${body}
  );
}
`
  );
}

function groupLayouts(model) {
  const groups = [...new Set(model.pages.map((page) => layoutGroup(page.layout)))].sort();
  return groups.map((group) =>
    generated(
      `${ROUTES_DIR}/(${group})/_layout.tsx`,
      `${HEADER(model.name)}import { Stack } from 'expo-router';

/** Pages of the "${group}" layout of the design, stacked with a native header. */
export default function ${group.replace(/(^|-)([a-z0-9])/g, (_, __, c) => c.toUpperCase())}Layout() {
  return <Stack />;
}
`
    )
  );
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
  const files = [...model.pages.map((page) => routeFileOf(model, page)), ...groupLayouts(model)];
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
