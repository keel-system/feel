// Núcleo neutral de los generadores: `@feel-system/feel-core/gen`.
export { EXPRESSION_ROOTS, SESSION_FIELDS, buildAppModel, collectionOf, fieldRules, parseExpression, parseParam, pathParams, recordKey, valueKind } from './model.js';
export { words, pascalCase, camelCase, kebabCase, constantCase, safeIdentifier } from './naming.js';
export { gateDesign } from './gate.js';
export { GENERATED_MANIFEST, sha256, readGeneratedManifest, planMaterialize, applyMaterialize } from './materialize.js';
export { STACK_FILE, readStackConfig, stackFileContent, resolveStack } from './stack.js';
export { sampleFromSchema, successResponse } from './samples.js';
export { designSnapshot, diffDesign } from './evolution.js';
export { isProvisional } from '../lib/provisional.js';
export { ACCEPT_DIR, MOCKS_PORT, SCREENS_DIR, acceptanceFiles, acceptancePlan, mockData, screensPlan } from './acceptance.js';
export { createMockState, mockRespond } from './mock-server.js';
export { CONDITION_OPERATORS, alwaysTrue, conditionComparisons, conditionExpressions, evaluateCondition, parseCondition } from './conditions.js';
