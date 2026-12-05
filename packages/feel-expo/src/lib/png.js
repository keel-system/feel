// PNG mínimo (RGBA de 8 bits, sin dependencias): los iconos y el splash de partida del proyecto generado. Son
// provisionales (un círculo con los colores del tema) hasta que lleguen los de Figma; lo que importa es que tengan el
// tamaño y la forma que piden las tiendas para que el primer build salga.

import zlib from 'node:zlib';

const SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

function chunk(type, data) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(zlib.crc32(body));
  return Buffer.concat([length, body, crc]);
}

/**
 * Codifica `pixels` (fila a fila) de `width` × `height`: RGBA con `channels` 4; RGB (opaco, sin canal alfa: el
 * icono de iOS no lo admite) con 3.
 */
export function encodePng(width, height, pixels, channels = 4) {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8; // bits por canal
  header[9] = channels === 4 ? 6 : 2; // RGBA o RGB
  const row = width * channels;
  const raw = Buffer.alloc((row + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (row + 1)] = 0; // sin filtro
    pixels.copy(raw, y * (row + 1) + 1, y * row, (y + 1) * row);
  }
  return Buffer.concat([SIGNATURE, chunk('IHDR', header), chunk('IDAT', zlib.deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

/** Canales de un token de tema ('45 105 222') o de un hex ('#2d69de'). */
export function rgbOf(color) {
  if (color.startsWith('#')) return [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16));
  return color.trim().split(/\s+/).map(Number);
}

export const hexOf = (color) => `#${rgbOf(color).map((c) => c.toString(16).padStart(2, '0')).join('')}`;

/**
 * Un cuadrado de `size` px con un fondo opaco (RGB) o transparente (`background: null`, RGBA) y un círculo centrado de diámetro
 * `diameter` (fracción del lado), con el borde suavizado.
 */
const drawn = new Map();

export function circleIcon({ size, background = null, mark, diameter }) {
  // Un proceso genera los mismos iconos una y otra vez (check y build, los tests): se dibujan una vez.
  const key = JSON.stringify([size, background, mark, diameter]);
  if (!drawn.has(key)) drawn.set(key, drawCircle({ size, background, mark, diameter }));
  return drawn.get(key);
}

function drawCircle({ size, background, mark, diameter }) {
  const channels = background ? 3 : 4;
  const pixels = Buffer.alloc(size * size * channels);
  const bg = background ? rgbOf(background) : null;
  const fg = rgbOf(mark);
  const radius = (size * diameter) / 2;
  const center = size / 2;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const distance = Math.hypot(x + 0.5 - center, y + 0.5 - center);
      const coverage = Math.min(1, Math.max(0, radius - distance + 0.5));
      const i = (y * size + x) * channels;
      if (bg) {
        for (let c = 0; c < 3; c++) pixels[i + c] = Math.round(bg[c] * (1 - coverage) + fg[c] * coverage);
      } else {
        for (let c = 0; c < 3; c++) pixels[i + c] = fg[c];
        pixels[i + 3] = Math.round(255 * coverage);
      }
    }
  }
  return encodePng(size, size, pixels, channels);
}
