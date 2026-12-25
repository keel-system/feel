// De dónde sale @feel-system/ui (feel-core, gen/code/ui-source.js), visto desde esta instalación de feel-angular.
import { locateUi as locate } from '@feel-system/feel-core/gen/code';
export { UI_MODES, UI_PACKAGE, VENDOR_DIR, assertCompiled, uiDependency, vendorUi } from '@feel-system/feel-core/gen/code';

export const locateUi = () => locate(import.meta.url);
