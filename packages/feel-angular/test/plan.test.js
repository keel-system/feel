// El visor como plano: lo que enseña `feel-angular plan` es lo que escribe `feel-angular build`.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { appDir, feelAngularAsync, fixtureWorkspace } from './helpers.js';

const APPS = ['store', 'forms-edge', 'contract-edge', 'shell-edge', 'live-edge'];
let ws;
const planFile = (app) => path.join(ws, 'specs', app, '.preview', 'plan', 'feel-angular.json');
const readPlan = (app) => JSON.parse(fs.readFileSync(planFile(app), 'utf8'));
const each = async (...args) => {
  const results = await Promise.all(APPS.map((app) => feelAngularAsync(ws, args[0], app, ...args.slice(1))));
  results.forEach(({ status, out }, i) => assert.equal(status, 0, `${APPS[i]}: ${out}`));
};
before(() => {
  ws = fixtureWorkspace();
});
after(() => fs.rmSync(ws, { recursive: true, force: true }));

test('lo previsto es lo generado: los mismos archivos, con el mismo dueño, y ninguna página sin sitio', async () => {
  await each('plan');
  const plans = Object.fromEntries(APPS.map((app) => [app, readPlan(app)]));
  for (const app of APPS) assert.equal(fs.existsSync(appDir(ws, app)), false, `${app}: plan no escribe en apps/`);
  await each('build', '--defaults');
  for (const app of APPS) {
    const plan = plans[app];
    const { files } = JSON.parse(fs.readFileSync(path.join(appDir(ws, app), 'feel-generated.json'), 'utf8'));
    const owners = (entries) => Object.fromEntries(entries.sort(([a], [b]) => (a < b ? -1 : 1)));
    assert.deepEqual(owners(plan.files.map((f) => [f.path, f.owner])), owners(Object.entries(files).map(([file, e]) => [file, e.owner])), app);
    const cited = [
      ...Object.values(plan.pages).flatMap((p) => [p.view, p.logic, ...Object.values(p.sections).map((s) => s.file)]),
      ...Object.values(plan.layouts),
      ...Object.values(plan.state),
      ...plan.todos.map((t) => t.file)
    ].filter(Boolean);
    // El componente de cada sección: todos los que se siembran, y ninguno más.
    const components = Object.values(plan.pages).flatMap((p) => Object.values(p.sections).map((s) => s.component)).filter(Boolean);
    assert.deepEqual([...new Set(components)].sort(), Object.keys(files).filter((f) => /^src\/modules\/[^/]+\/pages\/[^/]+\/sections\//.test(f)).sort(), app);
    for (const file of cited) assert.ok(files[file], `${app}: el plan cita ${file} y no se genera`);
    assert.deepEqual(readPlan(app), plan, `${app}: build deja el mismo plan`);
    const html = fs.readFileSync(path.join(ws, 'specs', app, '.preview', 'index.html'), 'utf8');
    for (const file of Object.keys(files)) assert.ok(html.includes(`data-file="${file}"`), `${app}: ${file} no sale en el visor`);
  }
});
