// El design system de la app (feel-core, gen/code/theme.js), con los tokens de la librería que acompaña a feel-react.
import { themeFiles as emitTheme } from '@feel-system/feel-core/gen/code';

async function baseThemes() {
  try {
    return (await import('@feel-system/ui/theme/object')).default;
  } catch {
    return null; // @feel-system/ui sin compilar: se hereda el tema base por nombre
  }
}

export const themeFiles = async (model, { header }) => emitTheme(model, { header, themes: await baseThemes() });
