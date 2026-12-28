// `@feel-system/feel-react/shared`: los renderizadores de feel-react cuyo código emitido no depende del navegador ni
// del router, para otros generadores React (feel-expo). Escriben en las mismas rutas (`src/api/<servicio>/`,
// `src/common/lib/`, `src/common/stores/`, `src/modules/<m>/`), así que el otro proyecto sigue esa forma. Lo vigila
// test/shared.test.js.
//
// Uso: llamar con `{ platform }` donde se acepte (almacenamiento de los stores persistidos, router de los hooks de
// página, archivo elegido en un campo file) y pasar el resultado por `rebrand(files, model.name, '<generador>')`
// para que la cabecera @generated nombre al generador que los emite.
//
// Los hooks de página (`pageHook`) importan de la plataforma `getRouteApi`, `useNavigate`, `useMatch` y
// `useBlocker` con la API de TanStack Router: el otro generador los implementa sobre su router. Importan además
// archivos que cada plataforma emite con la misma API (`pageNeeds`): document.ts (usePageHead), use-sign-out.ts,
// ui.store.ts (columnas), download.ts, upload.ts y realtime.ts.
//
// No se comparten: env.ts, i18n.ts, analytics.ts (del agente), use-online.ts, lo del router (navegación, migas,
// cabecera de documento, use-sign-out) y los componentes y vistas. De common sí se comparten la infraestructura sin
// DOM (`commonInfrastructure`: formato, tipos de las secciones, stores de toasts y confirmaciones) y sus textos
// (`commonMessagesContent`).

export { TANSTACK_ROUTER, WEB } from './scaffold/platform.js';
export { HEADER, apiFile, generated, literal, messagesFile, provisionalNote, rebrand, relativeImport, seed, str } from './scaffold/render.js';
export { apiFiles, keysVar, mutationName, probeQuery, queryName } from './scaffold/api.js';
export { mediaFiles } from './scaffold/mocks.js';
export { SESSION_STORE_FILE, sessionStoreFile } from './scaffold/app.js';
export { CLIENT_STATE_FILE, stateFiles, stateHookName, stateStoreFile } from './scaffold/state.js';
export { CONDITIONS_FILE, conditionsFile } from './scaffold/conditions.js';
export { PAGING_FILE, infiniteQueryName, pagingLibFile } from './scaffold/paging.js';
export { OPTIMISTIC_FILE, optimisticLibFile } from './scaffold/live.js';
export { RECORD_FILE, commonInfrastructure, onceLibFile, recordLibFile } from './scaffold/common.js';
export { commonMessagesContent, commonTexts } from './scaffold/i18n.js';
export { AUTH_FILE, SIGN_OUT_FILE, authLibFile, authOf, signedOutPath } from './scaffold/auth.js';
export { ERRORS_FILE, errorsLib, reportsErrors } from './scaffold/errors.js';
export { ANALYTICS_FILE, ANALYTICS_GEN_FILE, FEATURES_FILE, analyticsLib, featureCode, featuresLib, trackCall, usesFeatures, usesTracking } from './scaffold/features.js';
export { DOCUMENT_FILE, needsHead } from './scaffold/head.js';
export {
  Imports,
  customFile,
  customSectionFiles,
  headHookName,
  hookName,
  modalHookName,
  pageHook,
  pageHookFile,
  pageNeeds,
  pageSearch,
  pageSupportFiles,
  pageView
} from './scaffold/pages.js';
export { DEPENDENCIES as REACT_DEPENDENCIES } from './lib/stack-catalog.js';
// Las unidades de trabajo de la orquestación (/feel-generate-<generador>): el shell y cada módulo, en el orden en que se
// componen. El orden y el reparto en tandas son del diseño, no de la plataforma.
export { MAX_PAGES_PER_UNIT, workUnits } from './scaffold/agent.js';
// El payload del agente con el kit de cada generador, y los textos de feel-react de los que parte el de feel-astro.
export { DOCS_DIR, agentPayload, assetText } from './scaffold/agent.js';
export { multiLocale } from './scaffold/i18n.js';
// Las reglas de `feel:check`: feel-astro las adapta a sus archivos .astro.
export { feelCheckSource } from './scaffold/agent.js';
// EVOLUTION.md tras un --refresh: el otro generador pasa su `target` (rutas de sus vistas y su nombre).
export { EVOLUTION_FILE, evolutionEntry, evolutionHeader } from '@feel-system/feel-core/gen/code';
