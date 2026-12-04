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

/**
 * Tokens de un tema de feel-ui (`{ '--color-primary': 'oklch(…)', '--radius-box': '0.75rem', … }`) a los
 * que entiende NativeWind: colores en canales RGB; radios tal cual. El resto (depth, noise…) no aplica.
 */
export function nativeTokens(tokens) {
  const out = {};
  for (const [key, value] of Object.entries(tokens)) {
    if (key.startsWith('--color-')) {
      const rgb = rgbChannels(value);
      if (rgb) out[key] = rgb;
    } else if (key.startsWith('--radius-')) {
      out[key] = String(value);
    }
  }
  return out;
}
