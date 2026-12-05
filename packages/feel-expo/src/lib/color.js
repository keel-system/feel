// Los temas de @feel-system/ui declaran los colores en oklch(), que React Native no entiende. NativeWind
// lee cada color como canales RGB en una variable CSS (`rgb(var(--color-primary) / <alpha-value>)`), así
// que el generador convierte cada token a "R G B" (sRGB 0–255), con la gama ajustada en oklch.

import { clampChroma, converter, parse } from 'culori';

const toRgb = converter('rgb');
const channel = (x) => Math.round(Math.min(1, Math.max(0, x)) * 255);

/** Un color CSS (oklch, hex, rgb, hsl…) a "R G B"; null si no es un color. */
export function rgbChannels(value) {
  const color = parse(String(value).trim());
  if (!color) return null;
  const rgb = toRgb(color.mode === 'oklch' ? clampChroma(color, 'oklch') : color);
  return [rgb.r, rgb.g, rgb.b].map(channel).join(' ');
}

/** Una longitud CSS (rem a 16 px, px o un número) a px; null si no se entiende. */
export function pixels(value) {
  const match = /^(-?\d*\.?\d+)(rem|px)?$/.exec(String(value).trim());
  if (!match) return null;
  return Number(match[1]) * (match[2] === 'rem' ? 16 : 1);
}

/**
 * Tokens de un tema de feel-ui (`{ '--color-primary': 'oklch(…)', '--radius-box': '0.75rem', … }`) a los
 * que entiende NativeWind: colores en canales RGB; radios en px, como número. El resto (depth, noise…) no aplica.
 *
 * Los radios, número: NativeWind da a `borderRadius` el valor de la variable tal cual, y Android cierra la app si
 * un TextInput lo recibe como texto ('0.5rem'). En la web ThemeProvider les vuelve a poner la unidad.
 */
export function nativeTokens(tokens) {
  const out = {};
  for (const [key, value] of Object.entries(tokens)) {
    if (key.startsWith('--color-')) {
      const rgb = rgbChannels(value);
      if (rgb) out[key] = rgb;
    } else if (key.startsWith('--radius-')) {
      const px = pixels(value);
      if (px !== null) out[key] = px;
    }
  }
  return out;
}
