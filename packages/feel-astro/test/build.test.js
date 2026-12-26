// El ciclo de la CLI: build, check y --refresh sobre un workspace real (la app `shop`, un diseño 0.1 sin auth).
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import YAML from 'yaml';
import { feelAstro, projectDir, read, readyWorkspace } from './helpers.js';

const ws = readyWorkspace();
const first = feelAstro(ws, 'build', 'shop', '--defaults');
const app = projectDir(ws);
const exists = (relative) => fs.existsSync(path.join(app, relative));
after(() => fs.rmSync(ws, { recursive: true, force: true }));

const LIST = 'src/modules/catalog/pages/product-list/product-list-page.astro';

test('build genera el proyecto y su manifiesto, con las vistas y los layouts del agente', () => {
  assert.equal(first.status, 0, first.out);
  const manifest = JSON.parse(read(ws, 'feel-generated.json'));
  assert.equal(manifest.generator, 'feel-astro');
  for (const file of ['src/middleware.ts', 'src/pages/catalog/index.astro', 'src/common/pages.gen.ts', 'src/common/layouts/document.astro']) assert.equal(manifest.files[file].owner, 'generator', file);
  for (const file of [LIST, 'src/common/layouts/main-layout.astro', 'src/app/theme/theme.css']) assert.equal(manifest.files[file].owner, 'agent', file);
});

test('un segundo build sin --refresh se niega; check no escribe', () => {
  const again = feelAstro(ws, 'build', 'shop', '--defaults');
  assert.equal(again.status, 1);
  assert.match(again.out, /--refresh/);
  const before = read(ws, 'feel-generated.json');
  assert.equal(feelAstro(ws, 'check', 'shop').status, 0);
  assert.equal(read(ws, 'feel-generated.json'), before);
});

test('--refresh sigue al diseño y respeta lo del agente', () => {
  const quiet = feelAstro(ws, 'build', 'shop', '--refresh', '--defaults');
  assert.equal(quiet.status, 0, quiet.out);
  assert.equal(exists('EVOLUTION.md'), false);

  fs.writeFileSync(path.join(app, LIST), '<p>mine</p>\n');
  const file = path.join(ws, 'specs/shop/modules/admin/pages/product-new.page.feel.yaml');
  const page = YAML.parse(fs.readFileSync(file, 'utf8'));
  page.route = '/products/create';
  fs.writeFileSync(file, YAML.stringify(page));
  const refreshed = feelAstro(ws, 'build', 'shop', '--refresh', '--defaults');
  assert.equal(refreshed.status, 0, refreshed.out);
  assert.equal(read(ws, LIST), '<p>mine</p>\n');
  assert.ok(exists('src/pages/admin/products/create/index.astro'));
  assert.equal(exists('src/pages/admin/products/new/index.astro'), false, 'la ruta vieja se va');
  assert.ok(exists('EVOLUTION.md'));
});
