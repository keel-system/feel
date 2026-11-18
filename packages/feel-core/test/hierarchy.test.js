import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { effectiveLayout, loadApp } from '../src/lib/app.js';
import { validateApp } from '../src/lib/validate-app.js';
import { appDir, editYaml, feel, pageFile, workspace } from './helpers.js';

const ids = (items) => items.map((i) => i.id);
const run = (ws) => validateApp(loadApp(appDir(ws)), { root: ws });

test('effectiveLayout: página, luego módulo, luego app; none se respeta', () => {
  const app = { routing: { layout: 'main' } };
  assert.deepEqual(effectiveLayout({}, {}, app), { name: 'main', source: 'app' });
  assert.deepEqual(effectiveLayout({}, { layout: 'auth' }, app), { name: 'auth', source: 'module' });
  assert.deepEqual(effectiveLayout({ layout: 'none' }, { layout: 'auth' }, app), { name: 'none', source: 'page' });
  assert.deepEqual(effectiveLayout({}, {}, {}), { name: null, source: null });
});

test('CHK-LAYOUT-UNUSED: un layout que no usa ninguna página', () => {
  const ws = workspace();
  assert.equal(feel(ws, 'add', 'layout', 'wizard').status, 0);
  const report = run(ws);
  const unused = report.warnings.filter((w) => w.id === 'CHK-LAYOUT-UNUSED');
  assert.equal(unused.length, 1);
  assert.match(unused[0].file, /wizard\.layout\.feel\.yaml$/);

  // Una página que lo usa lo saca del aviso; y main sigue usado por el resto.
  editYaml(pageFile(ws, 'catalog', 'product-list'), (p) => {
    p.layout = 'wizard';
  });
  assert.ok(ids(run(ws).warnings).includes('CHK-LAYOUT-UNUSED')); // ahora main no lo usa nadie
});

test('sin páginas, un layout sin uso no avisa', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'feel-'));
  feel(dir, 'init');
  feel(dir, 'new', 'shop');
  const report = validateApp(loadApp(path.join(dir, 'specs', 'shop')), { root: dir });
  assert.ok(!ids(report.warnings).includes('CHK-LAYOUT-UNUSED'));
});

test('el layout del módulo tapa al de la app con el mismo nombre', () => {
  const ws = workspace();
  assert.equal(feel(ws, 'add', 'layout', 'main', '--module', 'catalog').status, 0);
  const report = run(ws);
  // La página usa el main del módulo: el main de la app queda sin uso, el del módulo no.
  const unused = report.warnings.filter((w) => w.id === 'CHK-LAYOUT-UNUSED').map((w) => w.file);
  assert.deepEqual(unused, ['specs/shop/layouts/main.layout.feel.yaml']);
});

test('design.excluded: válido con URL de frame; un prototipo es SCHEMA', () => {
  const ws = workspace();
  const manifest = path.join(appDir(ws), 'app.feel.yaml');
  editYaml(manifest, (app) => {
    app.design = { excluded: [{ figma: 'https://www.figma.com/design/x/T?node-id=9-9', reason: 'Login v1' }] };
  });
  assert.equal(run(ws).errors.length, 0);

  editYaml(manifest, (app) => {
    app.design.excluded[0].figma = 'https://www.figma.com/proto/x/T?node-id=9-9';
  });
  assert.ok(ids(run(ws).errors).includes('SCHEMA'));
});

test('feel describe muestra el árbol, el layout efectivo y la cobertura', () => {
  const ws = workspace();
  feel(ws, 'add', 'layout', 'wizard');
  const { status, out } = feel(ws, 'describe');
  assert.equal(status, 0, out);
  assert.match(out, /└─ catalog/);
  assert.match(out, /product-list .* main ← app/);
  assert.match(out, /Cobertura de layouts/);
  assert.match(out, /main\s+app\s+catalog \(1\)/);
  assert.match(out, /wizard\s+app\s+sin uso/);
});

test('init siembra el catálogo de criterios del mapa en los dos harnesses', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'feel-'));
  feel(dir, 'init');
  for (const harness of ['.claude', '.opencode']) {
    assert.ok(fs.existsSync(path.join(dir, harness, 'skills', 'feel-design', 'references', 'app-map.md')));
  }
  assert.equal(feel(dir, 'init', '--check').status, 0);
});
