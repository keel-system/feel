// Una pantalla por página, del agente (se siembra una vez): src/modules/<módulo>/pages/<página>/<página>-screen.tsx.
// En E2 es el armazón (título y la lista de secciones del diseño como TODO); los renderizadores de sección y los
// hooks de datos llegan en E4 y E5.

import { screenComponent, screenFile, seed, str } from './render.js';
import { pageTitle } from './routes.js';

const describe = (section) => `${section.type}${section.id ? ` "${section.id}"` : ''}`;

export function screenFiles(model) {
  return model.pages.map((page) => {
    const sections = (page.spec.sections ?? []).map(describe);
    const todo = sections.length
      ? `\n * TODO(feel): compose the sections of the design with src/common: ${sections.join(', ')}.`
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

