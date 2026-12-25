// Lo que EVOLUTION.md nombra del proyecto Angular (feel-core, gen/code/evolution.js): vistas, hooks, layouts y tema.

import { customFile, logicName } from '../scaffold/pages.js';
import { layoutFile, pageFile, pageLogicFile } from '../scaffold/render.js';

export const ANGULAR_TARGET = {
  generator: 'feel-angular',
  page: pageFile,
  logic: pageLogicFile,
  hook: logicName,
  custom: customFile,
  layout: layoutFile,
  layoutSeeded: true,
  theme: 'src/app/theme/theme.css',
  navigation: 'src/common/navigation.gen.ts'
};
