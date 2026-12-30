import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import YAML from 'yaml';
import { feelAngular, projectDir, read, readyWorkspace } from './helpers.js';
import { component } from '../src/scaffold/render.js';

const ws = readyWorkspace();
const first = feelAngular(ws, 'build', 'shop', '--defaults');
const app = projectDir(ws);
const exists = (relative) => fs.existsSync(path.join(app, relative));
after(() => fs.rmSync(ws, { recursive: true, force: true }));

const LIST = 'src/modules/catalog/pages/product-list';
const editPage = (relative, fn) => {
  const file = path.join(ws, 'specs/shop/modules', relative);
  const data = YAML.parse(fs.readFileSync(file, 'utf8'));
  fn(data);
  fs.writeFileSync(file, YAML.stringify(data));
};

test('build genera el proyecto y su manifiesto', () => {
  assert.equal(first.status, 0, first.out);
  const manifest = JSON.parse(read(ws, 'feel-generated.json'));
  assert.equal(manifest.generator, 'feel-angular');
  assert.equal(manifest.files['src/app/app.routes.gen.ts'].owner, 'generator');
  assert.equal(manifest.files[`${LIST}/product-list.logic.gen.ts`].owner, 'generator');
  for (const view of ['product-list-page.ts', 'product-list-page.html', 'sections/products.ts']) assert.equal(manifest.files[`${LIST}/${view}`].owner, 'agent', view);
});

test('rutas: guardas por acceso y rol, páginas perezosas y precarga con las opciones de la sección', () => {
  const routes = read(ws, 'src/app/app.routes.gen.ts');
  assert.match(routes, /path: 'admin\/products\/new',\s+canActivate: \[requireAccess\(\{ authenticated: true, roles: \['admin'\], permissions: \[\] \}\)\]/);
  assert.match(routes, /loadComponent: \(\) => import\('\.\.\/modules\/catalog\/pages\/product-list\/product-list-page'\)\.then\(\(m\) => m\.ProductListPage\)/);
  const options = 'catalogQueries.listProducts({ query: { q: search.q } })';
  assert.ok(routes.includes(`prefetchQuery(${options})`), 'la ruta precarga');
  assert.ok(read(ws, `${LIST}/product-list.logic.gen.ts`).includes(options), 'la sección lee lo mismo');
});

test('un segundo build sin --refresh se niega; check no escribe', () => {
  const again = feelAngular(ws, 'build', 'shop', '--defaults');
  assert.equal(again.status, 1);
  assert.match(again.out, /--refresh/);
  const before = read(ws, 'feel-generated.json');
  assert.equal(feelAngular(ws, 'check', 'shop').status, 0);
  assert.equal(read(ws, 'feel-generated.json'), before);
});

test('--refresh sin cambios no escribe EVOLUTION.md; con ellos sigue al diseño y respeta lo del agente', () => {
  const quiet = feelAngular(ws, 'build', 'shop', '--refresh', '--defaults');
  assert.equal(quiet.status, 0, quiet.out);
  assert.equal(exists('EVOLUTION.md'), false);

  const agentView = 'src/modules/admin/pages/product-new/product-new-page.html';
  fs.writeFileSync(path.join(app, agentView), '<p>mine</p>\n');
  fs.appendFileSync(path.join(app, 'src/app/guards.ts'), '// hand edit\n');
  editPage('catalog/pages/product-list.page.feel.yaml', (p) => {
    p.sections[0].rowActions = p.sections[0].rowActions.filter((a) => a.to !== 'catalog/product-detail');
    p.sections.push({ id: 'intro', type: 'content', content: 'Todo el catálogo.' });
  });
  editPage('admin/pages/product-new.page.feel.yaml', (p) => {
    p.title = 'Alta de producto';
    p.sections.push({ id: 'help', type: 'content', content: 'Ayuda.' });
  });
  fs.rmSync(path.join(ws, 'specs/shop/modules/catalog/pages/product-detail.page.feel.yaml'));

  const refreshed = feelAngular(ws, 'build', 'shop', '--refresh', '--prune', '--defaults');
  assert.equal(refreshed.status, 0, refreshed.out);
  assert.match(refreshed.out, /Conflictos[\s\S]*src\/app\/guards\.ts/);
  assert.match(read(ws, `${LIST}/product-list-page.html`), /data-feel-section="intro"/, 'la vista que nadie tocó sigue a su semilla');
  assert.equal(read(ws, agentView), '<p>mine</p>\n');
  assert.equal(exists('src/modules/catalog/pages/product-detail'), false, 'la página borrada desaparece entera');
  const evolution = read(ws, 'EVOLUTION.md');
  assert.match(evolution, /— feel-angular /);
  assert.match(evolution, /New section `intro` \(content, `sections\.intro`\): compose it with `injectIntroSection`/);
  assert.match(evolution, /### Agent files whose seed changed\n\n[\s\S]*product-new-page\.html/);
});

test('F110: la prosa del diseño con acentos graves no rompe la plantilla', () => {
  const code = component({ selector: 'app-x', name: 'X', template: '    <!-- TODO(feel): custom action: se llama como `texts.resume` y ${algo}. -->\n    <p>hola</p>' });
  assert.match(code, /se llama como 'texts\.resume' y \$ \{algo\}/);
  assert.throws(() => component({ selector: 'app-x', name: 'X', template: '<p>`</p>' }), /no admite acentos graves/);
});
