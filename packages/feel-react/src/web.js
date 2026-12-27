// `@feel-system/feel-react/web`: las vistas de React que valen en cualquier generador web con componentes de React, además de
// lo de `shared.js` (hooks, datos y estado, que no dependen de la plataforma). Un generador que las usa pasa su
// plataforma (`{ ...WEB, router }`) a `pageHook` y `pageView`: el router es suyo, con la API de TanStack Router.
//
// No están aquí el arranque, las rutas, las guardas ni los layouts: los escribe cada generador. Lo vigila
// test/shared.test.js.

export { catalog, commonFiles } from './scaffold/common.js';
export { sectionFiles } from './scaffold/sections.js';
export { OFFLINE_BANNER_FILE, ONLINE_FILE, errorsFiles } from './scaffold/errors.js';
export { LOCALE_SELECT_FILE } from './scaffold/i18n.js';
export { pageComponent, pageFile } from './scaffold/render.js';
// La vista de una página por piezas (componentes de sección, uso y modales), y las librerías de los hooks que hablan con el
// navegador: descargas, subidas y tiempo real.
export { downloadLibFile, uploadLibFile, viewParts } from './scaffold/pages.js';
export { realtimeLibFile } from './scaffold/live.js';
// Las acciones de las regiones de un layout: sus hooks y el componente de cada región. El layout es de cada generador.
export { layoutActionFiles, regionActions } from './scaffold/layout-actions.js';
