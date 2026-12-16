// Núcleo neutral de los generadores: `@feel-system/feel-core/gen`.
export { EXPRESSION_ROOTS, MEDIA_URL, SESSION_FIELDS, allFields, buildAppModel, byteSize, breadcrumbOf, breadcrumbTrail, childRoutes, collectionKeys, collectionOf, collectionQuery, decodeSort, downloadName, durationMs, encodeSort, fieldRules, formFields, liveDataOf, optimisticOf, paginationOf, pageRecord, parseExpression, parseParam, parseSort, pathParams, recordKey, remoteParam, rowLinkOf, templateParts, valueKind } from './model.js';
export { words, pascalCase, camelCase, kebabCase, constantCase, safeIdentifier } from './naming.js';
export { gateDesign } from './gate.js';
export { GENERATED_MANIFEST, sha256, readGeneratedManifest, planMaterialize, applyMaterialize } from './materialize.js';
export { STACK_FILE, readStackConfig, stackFileContent, resolveStack } from './stack.js';
export { placeholderImage, sampleFromSchema, successResponse } from './samples.js';
export { designSnapshot, diffDesign } from './evolution.js';
export { isProvisional } from '../lib/provisional.js';
export { ACCEPT_DIR, MOCKS_PORT, SCREENS_DIR, acceptanceFiles, acceptanceLabels, acceptancePlan, mockData, screensPlan } from './acceptance.js';
export { createMockState, mockRespond } from './mock-server.js';
export { FIDELITY_EXCEPTIONS, FIDELITY_LEVELS, FIDELITY_PLAN, FIDELITY_TEST, FRAMES_DIR, fidelityAnchors, fidelityFiles, fidelityThresholds, frameImageOf } from './fidelity.js';
export { MAESTRO_DIR, maestroFlows } from './maestro.js';
export { actionTextKeys, appTexts, humanize, localizeTexts, mergeTranslation, pageTexts, placeholders, sectionTexts, translationGaps } from './texts.js';
export { STATE_ACTIONS, declaredStates, emptyValue, readState, stateChange, stateReferences, stateType, stateValue, statesIn, valueType } from './state.js';
export { TRACK_EVENT, declaredFeatures, defaultFeatures, featureOf, featureShows, featuresStorageKey, trackOf, withFeatures } from './features.js';
export { MAX_TABS, MOBILE_NAVIGATIONS, MODAL_PRESENTATIONS, PUSH_ASKS, layoutKey, mobileNavigation, modalPresentation, pushOf, showsNavigation } from './mobile.js';
export { ERROR_KEYS, confirmOf, confirmTexts, errorPolicy, errorTexts, failurePolicy } from './errors.js';
export { CONDITION_OPERATORS, alwaysTrue, conditionComparisons, conditionExpressions, evaluateCondition, parseCondition } from './conditions.js';
