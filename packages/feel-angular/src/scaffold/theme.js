// El design system de la app (feel-core, gen/code/theme.js), con los tokens de la librería que acompaña a feel-angular.
import { themeFiles as emitTheme } from '@feel-system/feel-core/gen/code';

async function baseThemes() {
  try {
    return (await import('@feel-system/ui/theme/object')).default;
  } catch {
    return null; // @feel-system/ui sin compilar: se hereda el tema base por nombre
  }
}

/** Tailwind busca sus clases solo en src/: los tests de aceptación y los scripts también tienen textos que parecen clases. */
const onlySources = (css) => css.replace('@import "tailwindcss";', '@import "tailwindcss" source("../..");');

export async function themeFiles(model, { header }) {
  const files = emitTheme(model, { header, themes: await baseThemes() });
  return files.map((file) => (file.path.endsWith('theme.css') ? { ...file, content: onlySources(file.content) } : file));
}
