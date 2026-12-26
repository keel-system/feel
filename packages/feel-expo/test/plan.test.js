// `feel-expo plan`: el visor enseña cómo quedará el proyecto móvil antes de generarlo, con el mismo contrato que el
// plan de feel-react y feel-angular (V6 de PLAN-VISOR.md). Sale de los archivos que escribe `build`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { buildAppModel } from '@feel-system/feel-core/gen';
import { workUnits } from '@feel-system/feel-core/gen/code';
import { fixtureWorkspace } from '../../feel-react/test/helpers.js';
import { projectPlan } from '../src/commands/plan.js';
import { scaffoldApp } from '../src/scaffold/index.js';

const ws = fixtureWorkspace();
const model = buildAppModel({ root: ws, appDir: path.join(ws, 'specs', 'store') });
const stack = { appId: 'com.example.store' };
const files = await scaffoldApp(model, { stack });
const plan = projectPlan(model, files, { workspace: ws, stack });

test('el plan lleva los mismos archivos que se escriben, con su dueño, y cada página con su sitio', () => {
  assert.equal(plan.generator, 'feel-expo');
  assert.equal(plan.project, 'apps/store-expo');
  assert.deepEqual(plan.files.map((f) => f.path), files.map((f) => f.path).sort((a, b) => a.localeCompare(b)));
  const paths = new Set(files.map((f) => f.path));
  for (const page of model.pages) {
    const place = plan.pages[page.id];
    assert.ok(paths.has(place.view), `${page.id}: su pantalla ${place.view} no se escribe`);
    if (place.logic) assert.ok(paths.has(place.logic), `${page.id}: su lógica ${place.logic} no se escribe`);
  }
  const list = plan.pages['catalog/product-list'];
  assert.equal(list.view, 'src/modules/catalog/pages/product-list/product-list-screen.tsx');
  assert.equal(list.sections['sections.products'].hook, 'useProductsSection');
});

test('módulos, layouts, rutas y estado: cada uno con un archivo o carpeta que se escribe', () => {
  const paths = new Set(files.map((f) => f.path));
  assert.deepEqual(plan.modules, Object.fromEntries(model.modules.map((m) => [m.name, `src/modules/${m.name}`])));
  assert.deepEqual(plan.layouts, { 'app/main': 'src/app/(main)/_layout.tsx', 'admin/admin-shell': 'src/app/(admin-admin-shell)/_layout.tsx' });
  assert.deepEqual(plan.state, { 'app/cart': 'src/common/stores/cart.store.ts' });
  for (const file of [...Object.values(plan.layouts), ...Object.values(plan.state), ...model.pages.map((p) => plan.pages[p.id].route)]) assert.ok(paths.has(file), `${file} no se escribe`);
  // Las unidades, las que reparte la skill de generación y en su orden.
  assert.deepEqual(plan.units.map((u) => u.id), workUnits(model).map((u) => u.id));
});

test('las unidades del agente cubren todas las páginas y lo que se comprobará son sus casos de aceptación', () => {
  assert.equal(plan.units[0].id, 'shell');
  assert.deepEqual(plan.units.flatMap((u) => u.pages).sort(), model.pages.map((p) => p.id).sort());
  // Una app móvil no tiene puerta de fidelidad contra el frame.
  assert.equal(plan.checks.fidelity, null);
  for (const page of model.pages) assert.ok(plan.checks.acceptance[page.id]?.length > 0, `${page.id}: sin casos de aceptación`);
});
