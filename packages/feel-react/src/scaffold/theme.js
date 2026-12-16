// El design system de la app vive en UN archivo: src/app/theme/theme.css. Desactiva los temas de
// @feel-system/ui y declara los temas de marca propios (<app>-light y, si el diseño tiene modo oscuro,
// <app>-dark) sembrados con los tokens de los temas base de app.feel.yaml (theme.default / theme.dark).
// Sin theme.dark hay un solo tema, que no cambia con el modo del sistema. El agente los ajusta a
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
  const base = model.theme.dark;
  const dark = base ? (themes?.[base] ? `${model.name}-dark` : base) : null;
  const seeded = base ? `the "${model.theme.default}" and "${base}" themes` : `the "${model.theme.default}" theme`;
  const single = base
    ? ''
    : `
 * The design has no dark mode (app.feel.yaml declares no theme.dark): this is the only theme, also when the
 * system prefers dark. Do not add one the design does not have.`;
  const css = `/*
 * Design system of ${model.app.title}: the ONLY place where colors, radii, sizes and depth are defined.
 * Seeded from ${seeded} of @feel-system/ui.${single}
 * Update the tokens from the Figma variables; never hard-code a color or radius in a component.
 */
@import "tailwindcss";

@plugin "@feel-system/ui" {
  themes: false;
}

${themeBlock({ name: light, base: model.theme.default, tokens: themes?.[model.theme.default], isDefault: true, prefersDark: false, scheme: 'light' })}
${dark ? `
${themeBlock({ name: dark, base, tokens: themes?.[base], isDefault: false, prefersDark: true, scheme: 'dark' })}
` : ''}`;

  const names = `${header}export const THEMES = {
  light: '${light}',${dark ? `
  dark: '${dark}',` : ''}
} as const;

export type ThemeMode = keyof typeof THEMES | 'system';
`;

  return [seed('src/app/theme/theme.css', css), generated('src/common/lib/themes.gen.ts', names)];
}
