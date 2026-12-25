// Lo que EVOLUTION.md nombra del proyecto React (feel-core, gen/code/evolution.js): vistas, hooks, layouts y tema.

import { customFile, hookName, pageHookFile } from '../scaffold/pages.js';
import { layoutFile, pageFile } from '../scaffold/render.js';

export const REACT_TARGET = {
  generator: 'feel-react',
  page: pageFile,
  logic: pageHookFile,
  hook: hookName,
  custom: customFile,
  layout: layoutFile,
  layoutSeeded: true,
  theme: 'src/app/theme/theme.css',
  navigation: 'src/common/navigation.gen.ts'
};
