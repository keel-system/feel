/*
 * Design system of Store: the ONLY place where colors and radii are defined.
 * Seeded from the "feel-light" and "feel-dark" themes of @feel-system/ui. Update the values from the
 * Figma variables; never hard-code a color or radius in a component: use the semantic classes (bg-primary,
 * text-base-content, rounded-box…). Colors are RGB channels ("R G B"), so opacity modifiers work (bg-primary/50).
 * Radii are numbers in px: a phone needs a number (a string such as '0.5rem' crashes a TextInput on Android).
 * Keep the same keys in both modes: tailwind.config.js exposes each one as a class.
 */
export const tokens = {
  light: {
    '--color-base-100': '250 252 254',
    '--color-base-200': '242 246 249',
    '--color-base-300': '223 229 237',
    '--color-base-content': '28 36 51',
    '--color-primary': '45 105 222',
    '--color-primary-content': '245 249 255',
    '--color-secondary': '151 105 220',
    '--color-secondary-content': '249 247 254',
    '--color-accent': '0 196 189',
    '--color-accent-content': '0 48 48',
    '--color-neutral': '38 46 61',
    '--color-neutral-content': '240 242 246',
    '--color-info': '36 171 232',
    '--color-info-content': '0 39 62',
    '--color-success': '53 193 119',
    '--color-success-content': '4 50 30',
    '--color-warning': '250 183 42',
    '--color-warning-content': '107 47 1',
    '--color-error': '241 68 69',
    '--color-error-content': '255 246 245',
    '--radius-selector': 8,
    '--radius-field': 8,
    '--radius-box': 12,
  },
  dark: {
    '--color-base-100': '22 27 36',
    '--color-base-200': '15 20 29',
    '--color-base-300': '9 13 22',
    '--color-base-content': '228 232 239',
    '--color-primary': '96 149 250',
    '--color-primary-content': '8 17 35',
    '--color-secondary': '173 135 237',
    '--color-secondary-content': '20 13 32',
    '--color-accent': '33 209 202',
    '--color-accent-content': '0 32 32',
    '--color-neutral': '42 51 66',
    '--color-neutral-content': '225 229 235',
    '--color-info': '71 183 241',
    '--color-info-content': '0 29 47',
    '--color-success': '78 201 131',
    '--color-success-content': '0 33 18',
    '--color-warning': '250 187 65',
    '--color-warning-content': '76 31 0',
    '--color-error': '250 104 99',
    '--color-error-content': '41 11 10',
    '--radius-selector': 8,
    '--radius-field': 8,
    '--radius-box': 12,
  },
} as const;

export type ColorScheme = keyof typeof tokens;
