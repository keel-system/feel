// Lo que cambia entre plataformas React en el código que comparten feel-react y feel-expo (E1 y E5 de
// PLAN-FEEL-EXPO.md). Los renderizadores compartidos (`@feel-system/feel-react/shared`) reciben una plataforma;
// sin ella usan la web, que es exactamente lo que feel-react emitió siempre.
//
// Una plataforma solo decide lo que el código compartido no puede saber: dónde se guarda un store persistido, de
// dónde salen las piezas de router que usan los hooks de página y qué es un archivo elegido para subir. Lo que es
// entero de una plataforma (env, i18n, red, subidas, descargas, tiempo real, vistas) no se comparte: cada
// generador emite su archivo con la misma API.

import { REACT_LOGIC } from './logic.js';
import { layoutRouteId, rootRouteId, rootWithChildren, routerPath } from './render.js';

const WEB_STORAGE = {
  local: { expression: 'localStorage', from: null, kept: 'kept in localStorage between visits' },
  session: { expression: 'sessionStorage', from: null, kept: 'kept in sessionStorage until the tab closes' }
};

/**
 * El router de los hooks de página: el módulo del que se importan `getRouteApi`, `useNavigate`, `useMatch` y
 * `useBlocker` (con la API de TanStack Router), cómo se escribe una ruta del DSL en un `to` y el id de la ruta de
 * una página y de una de sus subrutas (D5: modal con route, pestaña routed).
 */
const pageRouteId = (page) => `${page.layout ? `/${layoutRouteId(page.layout)}` : ''}${rootWithChildren(page) ? `/${rootRouteId(page)}` : routerPath(page.path)}`;

export const TANSTACK_ROUTER = {
  module: '@tanstack/react-router',
  path: routerPath,
  routeId: pageRouteId,
  childRouteId: (page, child) => `${pageRouteId(page)}/${routerPath(child.segment)}`
};

/**
 * El archivo que se elige en un campo `file`: su tipo en TypeScript y su schema Zod (`message`: expresión del
 * error si falta; null, sin mensaje; `imports`: los del hook, para lo que use el schema). `from`: el archivo del
 * proyecto que declara el tipo, o null si es global.
 */
const WEB_FILE = {
  type: 'File',
  from: null,
  schema: (message) => `z.instanceof(File${message ? `, { error: ${message} }` : ''})`
};

export const WEB = {
  name: 'web',
  /**
   * Almacenamiento de un store de Zustand persistido, para `createJSONStorage(() => <expression>)`.
   * `kind`: 'local' (entre visitas) o 'session' (hasta cerrar la pestaña); `purpose`: 'state' (estado declarado)
   * o 'session' (la sesión del usuario: su token). Devuelve la expresión, el archivo del proyecto del que se
   * importa (null si es global) y cómo lo cuenta el comentario del store.
   */
  storage: (kind) => WEB_STORAGE[kind === 'local' ? 'local' : 'session'],
  router: TANSTACK_ROUTER,
  file: WEB_FILE,
  // Perezoso: logic.js importa de los renderizadores que importan este archivo.
  get logic() {
    return REACT_LOGIC;
  }
};

/** La línea `import` del almacenamiento de un store, relativa al archivo del store; '' si es global. */
export function storageImport(storage, relativeImport, file) {
  return storage.from ? `\nimport { ${storage.expression} } from '${relativeImport(file, storage.from)}';` : '';
}
