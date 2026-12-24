// El plano (gen/blueprint.js) dice cada decisión con su motivo, y el visor lo pinta aunque no haya plan de proyecto.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { appBlueprint, buildAppModel } from '../src/gen/index.js';
import { designFingerprint, readPlans, writePlan } from '../src/lib/plans.js';
import { conditionText } from '../src/lib/preview-project.js';
import { appDir, editYaml, feel, pageFile, workspace } from './helpers.js';

const moduleFile = (ws) => path.join(appDir(ws), 'modules', 'catalog', 'module.feel.yaml');
const blueprint = (ws) => appBlueprint(buildAppModel({ root: ws, appDir: appDir(ws) }));
const html = (ws) => {
  const { status, out } = feel(ws, 'preview', 'shop');
  assert.equal(status, 0, out);
  return fs.readFileSync(path.join(appDir(ws), '.preview', 'index.html'), 'utf8');
};

test('cada acceso y layout dice quién lo declara y qué le pasa a quien no puede entrar', () => {
  const ws = workspace();
  editYaml(moduleFile(ws), (m) => Object.assign(m, { access: 'authenticated', roles: ['admin'] }));
  editYaml(pageFile(ws, 'catalog', 'product-list'), (p) => (p.permissions = ['catalog:read']));
  const bp = blueprint(ws);
  assert.deepEqual(JSON.parse(JSON.stringify(bp)), bp, 'es JSON puro');
  const [page] = bp.pages;
  assert.deepEqual([page.access.source, page.access.rolesSource, page.access.permissionsSource, page.layout.source], ['module', 'module', 'page', 'app']);
  // Sin routing.login ni routing.forbidden no hay a dónde ir: el visor lo avisa.
  editYaml(path.join(appDir(ws), 'app.feel.yaml'), (a) => {
    delete a.routing.login;
    delete a.routing.forbidden;
  });
  const [bare] = blueprint(ws).pages;
  assert.deepEqual([bare.access.anonymous, bare.access.denied], [{ to: null }, { to: null }]);
  assert.match(html(ws), /<dt>sin sesión<\/dt><dd><span class="fp-need">la app responde «no encontrado»/);
});

test('un campo obligatorio por el contrato lo dice, y una clave que nadie interpreta sale tal cual', () => {
  const ws = workspace();
  editYaml(pageFile(ws, 'catalog', 'product-list'), (p) => {
    p.sections = [{ id: 'new', type: 'form', operation: 'catalog.createProduct', inventada: { nivel: 'tres' }, fields: [{ name: 'name', label: 'Nombre', widget: 'input' }] }];
  });
  const out = html(ws);
  assert.match(out, /<b>obligatorio<\/b> <small class="fp-muted">lo exige el contrato<\/small>/);
  assert.match(out, /<dt>inventada<\/dt><dd>nivel: tres<\/dd>/);
  // Sin plan de ningún generador, dice cómo pedirlo.
  assert.match(out, /feel-react plan shop/);
});

test('una condición se lee como una frase, escapada', () => {
  assert.equal(
    conditionText({ all: [{ when: 'session.roles', has: 'admin' }, { any: [{ when: 'item.status', eq: '<b>' }, { not: { when: 'form.x', empty: true } }] }] }),
    '<code>session.roles</code> contiene admin y (<code>item.status</code> = &lt;b&gt; o no (<code>form.x</code> está vacío))'
  );
});

test('la huella del diseño cambia con el spec y con el contrato, no con lo derivado ni con el fin de línea', () => {
  const ws = workspace();
  const print = () => designFingerprint({ root: ws, appDir: appDir(ws), services: ['catalog'] });
  const first = print();
  writePlan(appDir(ws), { generator: 'feel-x', design: first });
  const file = moduleFile(ws);
  fs.writeFileSync(file, fs.readFileSync(file, 'utf8').replace(/\r?\n/g, '\r\n'));
  assert.equal(print(), first);
  assert.equal(readPlans(appDir(ws), print())[0].stale, false);
  fs.appendFileSync(path.join(ws, 'contracts', 'catalog', 'openapi.yaml'), '\n# otra versión\n');
  assert.notEqual(print(), first);
  assert.equal(readPlans(appDir(ws), print())[0].stale, true);
});
