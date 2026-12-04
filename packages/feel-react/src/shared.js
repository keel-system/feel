// `@feel-system/feel-react/shared`: los renderizadores de feel-react cuyo código emitido no depende del navegador ni
// del router, para otros generadores React (feel-expo). Escriben en las mismas rutas (`src/api/<servicio>/`,
// `src/common/lib/`, `src/common/stores/`), así que el otro proyecto sigue esa forma. Lo vigila test/shared.test.js.
//
// Uso: llamar con `{ platform }` donde se acepte (almacenamiento de los stores persistidos) y pasar el resultado por
// `rebrand(files, model.name, '<generador>')` para que la cabecera @generated nombre al generador que los emite.
//
// No se comparten (cada generador emite los suyos con la misma API): env.ts, i18n.ts, features.gen.ts,
// analytics.ts, realtime.ts, upload.ts, download.ts, use-online.ts, lo del router (navegación, migas, cabecera de
// documento, use-sign-out, hooks de página) y los componentes. De common sí se comparten la infraestructura sin DOM
// (`commonInfrastructure`: formato, tipos de las secciones, stores de toasts y confirmaciones) y sus textos
// (`commonMessagesContent`).

export { WEB } from './scaffold/platform.js';
export { HEADER, apiFile, generated, literal, rebrand, relativeImport, seed, str } from './scaffold/render.js';
export { apiFiles, keysVar, mutationName, probeQuery, queryName } from './scaffold/api.js';
export { SESSION_STORE_FILE, sessionStoreFile } from './scaffold/app.js';
export { CLIENT_STATE_FILE, stateFiles, stateHookName, stateStoreFile } from './scaffold/state.js';
export { CONDITIONS_FILE, conditionsFile } from './scaffold/conditions.js';
export { PAGING_FILE, infiniteQueryName, pagingLibFile } from './scaffold/paging.js';
export { OPTIMISTIC_FILE, optimisticLibFile } from './scaffold/live.js';
export { RECORD_FILE, commonInfrastructure, recordLibFile } from './scaffold/common.js';
export { commonMessagesContent } from './scaffold/i18n.js';
export { DEPENDENCIES as REACT_DEPENDENCIES } from './lib/stack-catalog.js';
