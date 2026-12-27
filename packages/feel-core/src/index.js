// API pública de feel-core: lo que consumen los generadores (feel-react, feel-angular, feel-astro, feel-expo).
export {
  APP_FILE,
  MODULE_FILE,
  LAYOUT_SUFFIX,
  PAGE_SUFFIX,
  FRAGMENT_SUFFIX,
  KNOWN_GENERATORS,
  packageVersion,
  supportedDsl,
  isFeelWorkspace
} from './lib/assets.js';
export { loadApp, resolveAppDir, fullRoute, effectiveLayout, walkSections, sectionActions, sourceOf } from './lib/app.js';
export { loadContract, indexOperations, deref, schemaShape, requestBodyShape } from './lib/contracts.js';
export { validateApp } from './lib/validate-app.js';
export { PLAN_VERSION, designFingerprint, moduleDirs, readPlans, writePlan } from './lib/plans.js';
export { preview } from './commands/preview.js';
export { collectNeeds, groupByService } from './lib/needs.js';
export { parseFigmaUrl, isDesignUrl } from './lib/figma.js';
export { exportFigma, findFigmaToken } from './commands/figma.js';
export { frameTargets, loadDesignFrames } from './lib/design-frames.js';
export { HARNESSES, applyTokens, emitHarnessFiles } from './lib/harness.js';
