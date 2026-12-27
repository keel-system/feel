// La sesión con la que entra una prueba de la aceptación: la de su página o, si un enlace lleva a una privada, la de su destino.
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { acceptanceFiles, buildAppModel } from '@feel-system/feel-core/gen';
import { readyWorkspace } from './helpers.js';

const ws = readyWorkspace();
after(() => fs.rmSync(ws, { recursive: true, force: true }));

test('un enlace de una página pública a una privada se prueba con sesión; los demás casos, sin ella', () => {
  const model = buildAppModel({ root: ws, appDir: path.join(ws, 'specs', 'shop') });
  const list = acceptanceFiles(model, { header: '' }).find((f) => f.path.endsWith('catalog/product-list.accept.gen.ts')).content;
  const caseOf = (title) => list.split(/\n {2}test\(/).find((c) => c.startsWith(`"${title}"`));
  assert.match(caseOf('«Nuevo producto» navega'), /await signIn\(page, /);
  assert.doesNotMatch(caseOf('«Ver» navega'), /signIn/);
});
