// El único mapa de rutas y nombres del proyecto generado. Todo renderizador pide aquí dónde va un
// archivo y cómo se llama su componente: así una ruta no se escribe dos veces de dos maneras.
//
// Dueños (gen/materialize.js de feel-core):
//   - generated(): del generador. Llevan la cabecera @generated y se reescriben con --refresh.
//   - seed():      del agente. Se escriben una vez y no se vuelven a tocar.

import { camelCase, childRoutes, pascalCase } from '@feel-system/feel-core/gen';
import { HEADER as sharedHeader, pageDir } from '@feel-system/feel-core/gen/code';
export { apiFile, generated, literal, messagesFile, pageDir, rebrand, relativeImport, seed, str } from '@feel-system/feel-core/gen/code';

export const HEADER = (app, generator = 'feel-react') => sharedHeader(app, generator);

/** Ruta del DSL (/catalog/:id) a ruta de TanStack Router (/catalog/$id). */
export const routerPath = (path) => path.replace(/:([A-Za-z_][A-Za-z0-9_]*)/g, '$$$1');

/**
 * La página de `/` con subrutas (un modal o una pestaña con dirección): TanStack Router no encuentra las hijas de una ruta
 * `path: '/'`, así que la suya va sin dirección (`id`) y `/` es una hija más.
 */
export const rootWithChildren = (page) => page.path === '/' && childRoutes(page).length > 0;
export const rootRouteId = (page) => `page-${page.module}-${page.name}`;

export const pageComponent = (page) => `${pascalCase(page.name)}Page`;
export const pageFile = (page) => `${pageDir(page)}/${page.name}-page.tsx`;
export const routeVar = (page) => `${camelCase(`${page.module}-${page.name}`)}Route`;

export const layoutComponent = (layout) => `${pascalCase(layout.name)}Layout`;
export const layoutFile = (layout) =>
  layout.scope === 'app'
    ? `src/common/layouts/${layout.name}-layout.tsx`
    : `src/modules/${layout.scope}/layouts/${layout.name}-layout.tsx`;
export const layoutRouteVar = (layout) => `${camelCase(`layout-${layout.scope}-${layout.name}`)}Route`;
export const layoutRouteId = (layout) => `layout-${layout.scope}-${layout.name}`;

/** Aviso de contratos provisionales (feel contract fake) para el README y el contexto del agente; '' si no hay. */
export function provisionalNote(model, generator = 'feel-react') {
  if (!model.provisionalServices?.length) return '';
  const list = model.provisionalServices.map((s) => `\`${s}\``).join(', ');
  return `
> **Provisional contract${model.provisionalServices.length > 1 ? 's' : ''}: ${list}.** Derived from the design with \`feel contract fake\`: the
> API layer, the mocks and the acceptance follow a proposal, not the backend. When the real contract arrives,
> \`/feel-sync-contract\` replaces it in the design workspace and \`${generator} build --refresh\` lists what to update.
`;
}
