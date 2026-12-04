// Lo que cambia entre plataformas React en el código que comparten feel-react y feel-expo (E1 de
// PLAN-FEEL-EXPO.md). Los renderizadores compartidos (`@feel-system/feel-react/shared`) reciben una plataforma;
// sin ella usan la web, que es exactamente lo que feel-react emitió siempre.
//
// Una plataforma solo decide lo que el código compartido no puede saber: dónde se guarda un store persistido.
// Lo que es entero de una plataforma (env, i18n, red, subidas, descargas, tiempo real, router) no se comparte:
// cada generador emite su archivo con la misma API.

const WEB_STORAGE = {
  local: { expression: 'localStorage', from: null, kept: 'kept in localStorage between visits' },
  session: { expression: 'sessionStorage', from: null, kept: 'kept in sessionStorage until the tab closes' }
};

export const WEB = {
  name: 'web',
  /**
   * Almacenamiento de un store de Zustand persistido, para `createJSONStorage(() => <expression>)`.
   * `kind`: 'local' (entre visitas) o 'session' (hasta cerrar la pestaña); `purpose`: 'state' (estado declarado)
   * o 'session' (la sesión del usuario: su token). Devuelve la expresión, el archivo del proyecto del que se
   * importa (null si es global) y cómo lo cuenta el comentario del store.
   */
  storage: (kind) => WEB_STORAGE[kind === 'local' ? 'local' : 'session']
};

/** La línea `import` del almacenamiento de un store, relativa al archivo del store; '' si es global. */
export function storageImport(storage, relativeImport, file) {
  return storage.from ? `\nimport { ${storage.expression} } from '${relativeImport(file, storage.from)}';` : '';
}
