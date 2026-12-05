import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { nativeTokens, pixels, rgbChannels } from '../src/lib/color.js';

const themes = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../feel-ui/src/themes');

/** Tokens de un tema fuente de feel-ui (`--clave: valor;` por línea). */
const readTheme = (name) =>
  Object.fromEntries(
    fs
      .readFileSync(path.join(themes, `${name}.css`), 'utf8')
      .split('\n')
      .map((line) => /^(--[\w-]+):\s*(.+);$/.exec(line.trim()))
      .filter(Boolean)
      .map(([, key, value]) => [key, value])
  );

test('rgbChannels convierte oklch a canales sRGB', () => {
  assert.equal(rgbChannels('oklch(55% 0.19 262)'), '45 105 222');
  assert.equal(rgbChannels('oklch(82% 0.16 80)'), '250 183 42');
});

test('rgbChannels ajusta la gama de un oklch fuera de sRGB en lugar de recortar canal a canal', () => {
  assert.equal(rgbChannels('oklch(74% 0.14 190)'), '0 196 189');
});

test('rgbChannels acepta otros formatos CSS y rechaza lo que no es color', () => {
  assert.equal(rgbChannels('#ff0000'), '255 0 0');
  assert.equal(rgbChannels('rgb(1, 2, 3)'), '1 2 3');
  assert.equal(rgbChannels('0.75rem'), null);
});

test('pixels: rem a 16 px, px y números; lo demás, null', () => {
  assert.equal(pixels('0.5rem'), 8);
  assert.equal(pixels('6px'), 6);
  assert.equal(pixels('4'), 4);
  assert.equal(pixels('calc(1rem + 2px)'), null);
});

test('nativeTokens deja colores en RGB y radios en px, y descarta lo que no aplica en nativo', () => {
  assert.deepEqual(
    nativeTokens({ '--color-primary': 'oklch(55% 0.19 262)', '--radius-box': '0.75rem', '--depth': '1', '--noise': '0' }),
    { '--color-primary': '45 105 222', '--radius-box': 12 }
  );
});

test('los temas base de feel-ui se convierten enteros', { skip: !fs.existsSync(themes) && 'feel-ui no está' }, () => {
  for (const name of ['feel-light', 'feel-dark']) {
    const source = readTheme(name);
    const tokens = nativeTokens(source);
    const colors = Object.keys(source).filter((key) => key.startsWith('--color-'));
    assert.ok(colors.length >= 20, `${name}: tokens de color`);
    for (const key of colors) assert.match(tokens[key], /^\d{1,3} \d{1,3} \d{1,3}$/, `${name} ${key}`);
    assert.equal(tokens['--radius-box'], pixels(source['--radius-box']));
    assert.equal(typeof tokens['--radius-box'], 'number');
  }
});
