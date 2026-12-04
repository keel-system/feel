// Una pantalla por página, del agente (se siembra una vez): src/modules/<módulo>/pages/<página>/<página>-screen.tsx.
// Es el armazón: el título y las secciones del diseño como TODO, cada una con su renderizador de src/common/sections
// (E4). Los hooks de datos de cada página llegan en E5.

import { pascalCase } from '@feel-system/feel-core/gen';
import { SECTION_TYPES } from './common.js';
import { screenComponent, screenFile, seed, str } from './render.js';
import { pageTitle } from './routes.js';

const describe = (section) => `${section.type}${section.id ? ` "${section.id}"` : ''}`;

/** Con qué se pinta una sección: su renderizador de src/common/sections, o (custom) un componente del módulo. */
const rendererOf = (section, page) =>
  SECTION_TYPES.includes(section.type) ? `${pascalCase(section.type)}Section` : `yours, in src/modules/${page.module}/components`;

export function screenFiles(model) {
  return model.pages.map((page) => {
    const sections = (page.spec.sections ?? []).map((section) => `${describe(section)} → ${rendererOf(section, page)}`);
    const todo = sections.length
      ? `\n * TODO(feel): compose the sections of the design with src/common/sections: ${sections.join(', ')}.\n * Look at src/common/components/catalog.json before creating a component.`
      : '';
    return seed(
      screenFile(page),
      `import { ScrollView, Text } from 'react-native';

/**
 * ${page.id} (${page.path}) — yours: compose it faithful to its Figma frame with the components of src/common.${todo}
 */
export function ${screenComponent(page)}() {
  return (
    <ScrollView className="flex-1 bg-base-100" contentContainerClassName="gap-4 p-4">
      <Text accessibilityRole="header" className="text-2xl font-bold text-base-content">
        {${str(pageTitle(page))}}
      </Text>
    </ScrollView>
  );
}
`
    );
  });
}
