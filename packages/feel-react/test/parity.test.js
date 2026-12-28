import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ariaDiff } from '../scripts/lib/parity.js';
import { freePort } from '../scripts/lib/shards.js';

test('ariaDiff: dónde está un diálogo abierto en el documento no cuenta; lo que dice y el orden de lo demás, sí', () => {
  const page = ['- heading "Ficha"', '- main:', '  - tablist:', '    - tab "Equipo"'];
  const dialog = ['- dialog "Responder":', '  - textbox "Mensaje"', '  - button "Enviar"'];
  const nested = [...page.slice(0, 2), ...dialog.map((l) => `  ${l}`), ...page.slice(2)];
  assert.deepEqual(ariaDiff([...page, ...dialog.map((l) => `  ${l}`)].join('\n'), nested.join('\n'), 'Astro'), []);
  assert.deepEqual(ariaDiff(nested.join('\n'), nested.join('\n').replace('Enviar', 'Mandar'), 'Astro'), ['solo en React: - button "Enviar"', 'solo en Astro: - button "Mandar"']);
  const swapped = ['  - textbox "Mensaje"', '  - button "Enviar"'];
  assert.deepEqual(ariaDiff([dialog[0], ...swapped].join('\n'), [dialog[0], ...swapped.reverse()].join('\n'), 'Astro'), ['los mismos elementos, en otro orden']);
});

test('freePort: dos partes de la aceptación nunca reciben el mismo puerto, aunque la primera aún no lo ocupe', async () => {
  const ports = await Promise.all(Array.from({ length: 300 }, () => freePort()));
  assert.equal(new Set(ports).size, ports.length);
});
