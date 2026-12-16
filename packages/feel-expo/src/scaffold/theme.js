// El design system de la app móvil vive en UN archivo: src/theme/tokens.ts (del agente). Se siembra con los
// tokens de los temas base de app.feel.yaml (theme.default / theme.dark) leídos de @feel-system/ui y convertidos a
// lo que entiende NativeWind (colores en canales RGB, radios). tailwind.config.js expone cada token como clase
// semántica (bg-primary, text-base-content, rounded-box) y ThemeProvider los aplica según el modo del sistema.
// Sin theme.dark (el diseño no tiene modo oscuro) hay un solo modo: la app no cambia con el del teléfono.

import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { nativeTokens } from '../lib/color.js';
import { HEADER, generated, seed } from './render.js';

const require = createRequire(import.meta.url);

/** Tokens de un tema de feel-ui: del paquete compilado o, si no lo está, de su CSS fuente. */
async function themeTokens(name) {
  try {
    const themes = (await import('@feel-system/ui/theme/object')).default;
    if (themes[name]) return themes[name];
  } catch {
    // sin compilar: se lee el CSS fuente
  }
  const dir = path.dirname(require.resolve('@feel-system/ui/package.json'));
  const file = path.join(dir, 'src', 'themes', `${name}.css`);
  if (!fs.existsSync(file)) throw new Error(`El tema "${name}" no existe en @feel-system/ui (theme de app.feel.yaml).`);
  return Object.fromEntries(
    fs
      .readFileSync(file, 'utf8')
      .split('\n')
      .map((line) => /^(--[\w-]+):\s*(.+);$/.exec(line.trim()))
      .filter(Boolean)
      .map(([, key, value]) => [key, value])
  );
}

const tokensLiteral = (tokens) =>
  `{\n${Object.entries(tokens)
    .map(([key, value]) => `    '${key}': ${typeof value === 'number' ? value : `'${value}'`},`)
    .join('\n')}\n  }`;

/**
 * Los tokens de los temas de la app en lo que entiende NativeWind: colores en canales RGB, radios. `dark` es null si
 * el diseño no tiene modo oscuro.
 */
export async function themeColors(model) {
  return {
    light: nativeTokens(await themeTokens(model.theme.default)),
    dark: model.theme.dark ? nativeTokens(await themeTokens(model.theme.dark)) : null
  };
}

export async function themeFiles(model) {
  const { light, dark } = await themeColors(model);
  const colors = Object.keys(light).filter((k) => k.startsWith('--color-')).map((k) => k.slice('--color-'.length)).sort();
  const radii = Object.keys(light).filter((k) => k.startsWith('--radius-')).map((k) => k.slice('--radius-'.length)).sort();

  const tokens = `/*
 * Design system of ${model.app.title}: the ONLY place where colors and radii are defined.
 * Seeded from ${dark ? `the "${model.theme.default}" and "${model.theme.dark}" themes` : `the "${model.theme.default}" theme`} of @feel-system/ui. Update the values from the
 * Figma variables; never hard-code a color or radius in a component: use the semantic classes (bg-primary,
 * text-base-content, rounded-box…). Colors are RGB channels ("R G B"), so opacity modifiers work (bg-primary/50).
 * Radii are numbers in px: a phone needs a number (a string such as '0.5rem' crashes a TextInput on Android).
${dark
    ? ' * Keep the same keys in both modes: tailwind.config.js exposes each one as a class.'
    : ` * The design has no dark mode (app.feel.yaml declares no theme.dark): one mode, also when the phone is in dark
 * mode. Do not add one the design does not have. tailwind.config.js exposes each key as a class.`}
 */
export const tokens = {
  light: ${tokensLiteral(light)},${dark ? `
  dark: ${tokensLiteral(dark)},` : ''}
} as const;

export type ColorScheme = keyof typeof tokens;
`;

  const provider = `${HEADER(model.name)}import type { ReactNode } from 'react';
import { Platform, ${dark ? 'useColorScheme, ' : ''}View } from 'react-native';
import { vars } from 'nativewind';
import { tokens } from './tokens';

/** A phone takes the numbers as they are; CSS needs a unit (a bare 8 is not a radius). */
const forPlatform = (values: Record<string, string | number>) =>
  Platform.OS === 'web'
    ? Object.fromEntries(Object.entries(values).map(([key, value]) => [key, typeof value === 'number' ? \`\${value}px\` : value]))
    : values;

${dark
    ? `const themes = { light: vars(forPlatform(tokens.light)), dark: vars(forPlatform(tokens.dark)) } as const;`
    : `// The design has one mode: the phone's dark mode does not change it.
const themes = { light: vars(forPlatform(tokens.light)) } as const;
const useScheme = (): keyof typeof themes => 'light';`}

/** Applies the design tokens of the current system mode (light or dark) to everything below. */
export function ThemeProvider({ children }: { children: ReactNode }) {
  const scheme = ${dark ? `useColorScheme() === 'dark' ? 'dark' : 'light'` : 'useScheme()'};
  return (
    <View style={themes[scheme]} className="flex-1 bg-base-100">
      {children}
    </View>
  );
}

/**
 * The tokens again, for what is drawn outside the root view: on the web a <Modal> is mounted in a portal, out of
 * reach of the variables of ThemeProvider. Wrap the content of anything portaled with it.
 */
export function ThemeScope({ children, className }: { children: ReactNode; className?: string }) {
  const scheme = ${dark ? `useColorScheme() === 'dark' ? 'dark' : 'light'` : 'useScheme()'};
  return (
    <View style={themes[scheme]} className={className ?? 'flex-1'}>
      {children}
    </View>
  );
}
`;

  const tailwind = `${HEADER(model.name)}// Every class comes from a token of src/theme/tokens.ts: add a token there, then run \`feel-expo build --refresh\`.
/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./src/**/*.{ts,tsx}'],
  presets: [require('nativewind/preset')],
  theme: {
    extend: {
      colors: {
${colors.map((c) => `        '${c}': 'rgb(var(--color-${c}) / <alpha-value>)',`).join('\n')}
      },
      borderRadius: {
${radii.map((r) => `        '${r}': 'var(--radius-${r})',`).join('\n')}
      },
    },
  },
};
`;

  const css = `/* ${HEADER(model.name).slice(3).trim()} */
/* NativeWind input: Tailwind's layers. Design tokens live in src/theme/tokens.ts, not here. */
@tailwind base;
@tailwind components;
@tailwind utilities;
`;

  return [
    seed('src/theme/tokens.ts', tokens),
    generated('src/theme/theme-provider.tsx', provider),
    generated('tailwind.config.js', tailwind),
    generated('src/global.css', css)
  ];
}
