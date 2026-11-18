// El design system de la app vive en UN archivo: src/app/theme/theme.css. Desactiva los temas de
// @feel-system/ui y declara dos temas de marca propios (<app>-light, <app>-dark) sembrados con los
// tokens de los temas base de app.feel.yaml (theme.default / theme.dark). El agente los ajusta a
// las variables de Figma; los componentes solo usan tokens semánticos (bg-primary, rounded-box…).

import { generated, seed } from './render.js';

async function baseThemes() {
  try {
    return (await import('@feel-system/ui/theme/object')).default;
  } catch {
    return null; // @feel-system/ui sin compilar: se hereda el tema base por nombre
  }
}

function themeBlock({ name, base, tokens, isDefault, prefersDark, scheme }) {
  const lines = [
    `  name: "${name}";`,
    `  default: ${isDefault};`,
    `  prefersdark: ${prefersDark};`,
    `  color-scheme: ${scheme};`
  ];
  if (tokens) {
    for (const [key, value] of Object.entries(tokens)) if (key.startsWith('--')) lines.push(`  ${key}: ${value};`);
  } else {
    lines.push(`  /* tokens inherited from the built-in "${base}" theme: add overrides here */`);
  }
  return `@plugin "@feel-system/ui/theme" {\n${lines.join('\n')}\n}`;
}

export async function themeFiles(model, { header }) {
  const themes = await baseThemes();
  // Sin los tokens base (feel-ui sin compilar) el tema de marca toma el nombre del base para heredarlo.
  const light = themes?.[model.theme.default] ? `${model.name}-light` : model.theme.default;
  const dark = themes?.[model.theme.dark] ? `${model.name}-dark` : model.theme.dark;
  const css = `/*
 * Design system of ${model.app.title}: the ONLY place where colors, radii, sizes and depth are defined.
 * Seeded from the "${model.theme.default}" and "${model.theme.dark}" themes of @feel-system/ui.
 * Update the tokens from the Figma variables; never hard-code a color or radius in a component.
 */
@import "tailwindcss";

@plugin "@feel-system/ui" {
  themes: false;
}

${themeBlock({ name: light, base: model.theme.default, tokens: themes?.[model.theme.default], isDefault: true, prefersDark: false, scheme: 'light' })}

${themeBlock({ name: dark, base: model.theme.dark, tokens: themes?.[model.theme.dark], isDefault: false, prefersDark: true, scheme: 'dark' })}
`;

  const names = `${header}export const THEMES = {
  light: '${light}',
  dark: '${dark}',
} as const;

export type ThemeMode = keyof typeof THEMES | 'system';
`;

  return [seed('src/app/theme/theme.css', css), generated('src/common/lib/themes.gen.ts', names)];
}
