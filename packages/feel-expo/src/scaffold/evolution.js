// Lo que EVOLUTION.md nombra del proyecto Expo (lib/evolution.js de feel-react, compartido): la pantalla de cada
// página, el navegador de cada layout (generado: lo del agente es el shell), el tema y las entradas de la navegación.

import { NAVIGATION_FILE } from './navigation.js';
import { ROUTES_DIR, layoutGroup, screenFile } from './render.js';

export const EVOLUTION_TARGET = {
  generator: 'feel-expo',
  page: screenFile,
  layout: (layout) => `${ROUTES_DIR}/(${layoutGroup(layout)})/_layout.tsx`,
  layoutSeeded: false,
  theme: 'src/theme/tokens.ts',
  navigation: NAVIGATION_FILE
};
