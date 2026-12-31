import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CLIENT_CASE, acceptanceGap, ariaDiff } from '../scripts/lib/parity.js';
import { freePort, movePorts } from '../scripts/lib/shards.js';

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

test('acceptanceGap: a una app servida solo le puede faltar el caso de la carga; cualquier otra diferencia cuenta', () => {
  const all = ['a.ts › abre', `a.ts › ${CLIENT_CASE}`, 'b.ts › guarda'];
  const cases = { react: all, other: [all[0], all[2]] };
  const run = (passed, ...failed) => ({ passed, failed });
  assert.equal(acceptanceGap({ cases, results: { react: run(3), other: run(2) }, served: true }), null);
  assert.equal(acceptanceGap({ cases, results: { react: run(2, `a › ${CLIENT_CASE}`), other: run(2) }, served: true }), null, 'conocido en React');
  assert.match(acceptanceGap({ cases, results: { react: run(3), other: run(2) } }), /solo están en una: a\.ts › mientras/, 'en una SPA no falta');
  assert.match(acceptanceGap({ cases: { react: all, other: [all[0]] }, results: { react: run(3), other: run(1) }, served: true }), /solo están en una: b\.ts › guarda/);
  assert.match(acceptanceGap({ cases, results: { react: run(3), other: run(1, 'guarda') }, served: true }), /no da lo mismo/);
  const tabs = [...all, 'c.ts › las flechas recorren las pestañas de «ficha»'];
  assert.equal(acceptanceGap({ cases: { react: tabs, other: cases.other }, results: { react: run(4), other: run(2) }, served: true }), null, 'pestañas con ruta');
  assert.match(acceptanceGap({ cases: { react: tabs, other: all }, results: { react: run(4), other: run(3) } }), /solo están en una: c\.ts/);
  assert.equal(acceptanceGap({ cases: { react: all, other: all }, results: { react: run(3), other: run(3) } }), null);
});

test('F100: los puertos de una parte se cambian de una pasada, aunque uno empiece por 4317', () => {
  const text = "'http://localhost:4318/x' 'http://localhost:4317' 'http://localhost:43170'";
  assert.equal(movePorts(text, { app: 33803, mocks: 43177 }), "'http://localhost:43177/x' 'http://localhost:33803' 'http://localhost:43170'");
});
