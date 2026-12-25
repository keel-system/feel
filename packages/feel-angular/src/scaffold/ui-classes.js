// `docs/feel/ui-classes.md` (feel-core, gen/code/ui-classes.js), de la librería que acompaña a feel-angular.
import { uiClassesDoc as classesDoc, uiComponents as componentsOf } from '@feel-system/feel-core/gen/code';
import { GENERATOR } from '../lib/assets.js';
import { locateUi } from '../lib/ui-source.js';

export const uiComponents = (uiDir = locateUi().dir) => componentsOf(uiDir);
export const uiClassesDoc = (uiDir = locateUi().dir) => classesDoc(uiDir, { generator: GENERATOR });
