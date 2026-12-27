// Lo que EVOLUTION.md nombra del proyecto Astro (feel-core, gen/code/evolution.js): vistas, hooks, layouts y tema.
import { customFile, hookName, pageHookFile } from '@feel-system/feel-react/shared';
import { blocksFile } from '../scaffold/blocks.js';
import { layoutFile, pageFile } from '../scaffold/render.js';

export const ASTRO_TARGET = {
  generator: 'feel-astro',
  page: pageFile,
  sections: blocksFile,
  logic: pageHookFile,
  hook: hookName,
  custom: customFile,
  layout: layoutFile,
  layoutSeeded: true,
  theme: 'src/app/theme/theme.css',
  navigation: 'src/common/navigation.gen.ts'
};
