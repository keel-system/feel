import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import YAML from 'yaml';
import { feelReact, projectDir, read, readyWorkspace } from './helpers.js';

const ws = readyWorkspace();
const first = feelReact(ws, 'build', 'shop', '--defaults');
const app = projectDir(ws);
const exists = (relative) => fs.existsSync(path.join(app, relative));
const pages = path.join(ws, 'specs/shop/modules');
const editPage = (relative, fn) => {
  const file = path.join(pages, relative);
  const data = YAML.parse(fs.readFileSync(file, 'utf8'));
  fn(data);
  fs.writeFileSync(file, YAML.stringify(data));
};

test('el manifiesto guarda la foto del diseño; un refresh sin cambios no escribe EVOLUTION.md', () => {
  assert.equal(first.status, 0, first.out);
  const manifest = JSON.parse(read(ws, 'feel-generated.json'));
  assert.ok(manifest.snapshot.pages['catalog/product-list'].sections['sections.products']);
  const view = manifest.files['src/modules/catalog/pages/product-list/product-list-page.tsx'];
  assert.equal(view.seed, view.sha256, 'una semilla recién escrita es su propia semilla');

  const again = feelReact(ws, 'build', 'shop', '--refresh', '--defaults');
  assert.equal(again.status, 0, again.out);
  assert.equal(exists('EVOLUTION.md'), false);
});

test('--refresh --prune sigue al diseño: semillas intactas, vistas del agente, páginas borradas', () => {
  const agentView = 'src/modules/admin/pages/product-new/product-new-page.tsx';
  fs.writeFileSync(path.join(app, agentView), 'export function ProductNewPage() { return null; }\n');

  editPage('catalog/pages/product-list.page.feel.yaml', (p) => {
    p.sections[0].rowActions = p.sections[0].rowActions.filter((a) => a.to !== 'catalog/product-detail');
    p.sections.push({ id: 'intro', type: 'content', content: 'Todo el catálogo.' });
  });
  editPage('admin/pages/product-new.page.feel.yaml', (p) => {
    p.route = '/products/create';
    p.sections[0].fields.push({ name: 'stock', label: 'Stock', widget: 'input', type: 'number' });
  });
  fs.rmSync(path.join(pages, 'catalog/pages/product-detail.page.feel.yaml'));

  const check = feelReact(ws, 'check', 'shop');
  assert.equal(check.status, 0, check.out);
  assert.match(check.out, /Entrada que se añadiría a EVOLUTION\.md/);
  assert.equal(exists('EVOLUTION.md'), false, 'check no escribe');

  const refreshed = feelReact(ws, 'build', 'shop', '--refresh', '--prune', '--defaults');
  assert.equal(refreshed.status, 0, refreshed.out);
  assert.match(refreshed.out, /semilla cambió[\s\S]*product-new-page\.tsx/);

  // La vista que nadie tocó sigue a su semilla: ya compone la sección nueva.
  assert.match(read(ws, 'src/modules/catalog/pages/product-list/product-list-page.tsx'), /Intro/);
  // La del agente no se pisa.
  assert.equal(read(ws, agentView), 'export function ProductNewPage() { return null; }\n');
  // La página borrada desaparece entera: su hook (generado) y su vista (semilla intacta).
  assert.equal(exists('src/modules/catalog/pages/product-detail/use-product-detail.gen.ts'), false);
  assert.equal(exists('src/modules/catalog/pages/product-detail/product-detail-page.tsx'), false);

  const evolution = read(ws, 'EVOLUTION.md');
  assert.match(evolution, /^# Evolution of shop/);
  assert.match(evolution, /## Refresh \d{4}-\d{2}-\d{2} — feel-react /);
  assert.match(evolution, /New section `intro` \(content, `sections\.intro`\): compose it with `useIntroSection`/);
  assert.match(evolution, /Changed section `product-form`/);
  assert.match(evolution, /Route `\/admin\/products\/new` → `\/admin\/products\/create`/);
  assert.match(evolution, /### Removed pages\n\n- `catalog\/product-detail`/);
  assert.match(evolution, /### Agent files whose seed changed\n\n- `src\/modules\/admin\/pages\/product-new\/product-new-page\.tsx`/);
});

test('EVOLUTION.md acumula entradas y una semilla nueva se avisa una sola vez', () => {
  const quiet = feelReact(ws, 'build', 'shop', '--refresh', '--defaults');
  assert.equal(quiet.status, 0, quiet.out);
  assert.equal(read(ws, 'EVOLUTION.md').match(/## Refresh/g).length, 1, 'sin cambios no hay entrada nueva');

  editPage('catalog/pages/product-list.page.feel.yaml', (p) => {
    p.title = 'Catálogo completo';
  });
  const next = feelReact(ws, 'build', 'shop', '--refresh', '--defaults');
  assert.equal(next.status, 0, next.out);
  const evolution = read(ws, 'EVOLUTION.md');
  assert.equal(evolution.match(/## Refresh/g).length, 2);
  assert.match(evolution.split('## Refresh').at(-1), /The page spec changed/);
});
