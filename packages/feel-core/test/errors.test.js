// DSL 0.2, política global de errores y feedback (D9): errors en la app, la región notifications y confirm como
// objeto.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { loadApp } from '../src/lib/app.js';
import { validateApp } from '../src/lib/validate-app.js';
import { acceptanceFiles, acceptanceLabels, acceptancePlan, appTexts, buildAppModel, confirmOf, designSnapshot, diffDesign, errorPolicy, failurePolicy } from '../src/gen/index.js';
import { appDir, editYaml, feel, pageFile, workspace, writeYamlFile } from './helpers.js';

const run = (ws) => validateApp(loadApp(appDir(ws)), { root: ws });
const messages = (items, id) => items.filter((i) => i.id === id).map((i) => i.message);
const manifest = (ws) => path.join(appDir(ws), 'app.feel.yaml');
const layoutFile = (ws) => path.join(appDir(ws), 'layouts', 'main.layout.feel.yaml');

const CONTRACT = `openapi: 3.1.0
info: { title: catalog, version: 1.0.0 }
paths:
  /products:
    get: { operationId: listProducts, responses: { "200": { description: ok, content: { application/json: { schema: { type: array, items: { $ref: "#/components/schemas/Product" } }, example: [{ id: p-1, name: Desk lamp }] } } } } }
  /products/{id}:
    delete: { operationId: deleteProduct, parameters: [{ name: id, in: path, required: true, schema: { type: string } }], responses: { "204": { description: deleted } } }
components:
  schemas:
    Product: { type: object, properties: { id: { type: string }, name: { type: string } } }
`;

const LIST = {
  page: 'product-list',
  title: 'Productos',
  status: 'ready',
  route: '/',
  sections: [
    {
      id: 'products',
      type: 'table',
      operation: 'catalog.listProducts',
      columns: [{ field: 'name', label: 'Nombre' }],
      rowActions: [
        {
          label: 'Borrar',
          kind: 'operation',
          operation: 'catalog.deleteProduct',
          params: { id: 'item.id' },
          confirm: { title: 'Borrar producto', message: 'No se puede deshacer', tone: 'error', confirmLabel: 'Borrar' },
          on: { success: { toast: 'Borrado', reload: true } }
        }
      ]
    }
  ]
};

const ERRORS = { 403: 'forbidden', '5xx': { toast: 'Algo falló, inténtalo de nuevo' }, offline: 'banner' };

function errorsWorkspace({ errors = ERRORS, notifications = true } = {}) {
  const ws = workspace();
  fs.writeFileSync(path.join(ws, 'contracts', 'catalog', 'openapi.yaml'), CONTRACT);
  for (const args of [['add', 'page', 'catalog/forbidden', '--route', '/forbidden'], ['add', 'page', 'catalog/oops', '--route', '/oops'], ['add', 'page', 'catalog/item', '--route', '/item/:id']]) {
    const { status, out } = feel(ws, ...args);
    assert.equal(status, 0, out);
  }
  editYaml(manifest(ws), (data) => {
    data.routing = { ...data.routing, home: 'catalog/product-list', forbidden: 'catalog/forbidden', error: 'catalog/oops' };
    if (errors) data.errors = errors;
  });
  if (notifications) {
    editYaml(layoutFile(ws), (data) => {
      data.regions.splice(1, 0, { id: 'notices', type: 'custom', source: 'notifications' });
    });
  }
  writeYamlFile(pageFile(ws, 'catalog', 'product-list'), LIST);
  return ws;
}

test('la política: atajos resueltos contra routing y el fallo que cubre cada estado', () => {
  const routing = { forbidden: 'auth/forbidden', error: 'shop/oops' };
  const policy = errorPolicy({ 401: 'signOut', 403: 'forbidden', '5xx': 'toast', offline: { banner: 'Sin red' } }, routing);
  assert.deepEqual(policy, { unauthorized: { toast: null }, forbidden: { navigate: 'auth/forbidden' }, server: { toast: null }, offline: { banner: 'Sin red' } });
  assert.deepEqual(errorPolicy({ '5xx': 'error', 403: { toast: 'No' } }, routing), { unauthorized: null, forbidden: { toast: 'No' }, server: { navigate: 'shop/oops' }, offline: null });
  assert.equal(errorPolicy(undefined), null);
  assert.deepEqual(failurePolicy(policy, 503), { key: 'server', outcome: { toast: null } });
  assert.equal(failurePolicy(policy, 404), null);
  assert.equal(failurePolicy(policy, null), null);
  assert.deepEqual(confirmOf({ confirm: '¿Seguro?' }), { message: '¿Seguro?', title: null, tone: null, confirmLabel: null, cancelLabel: null });
  assert.equal(confirmOf({ confirm: { message: 'x', tone: 'warning' } }).tone, 'warning');
});

test('errors y confirm como objeto validan; sus textos van al árbol', () => {
  const ws = errorsWorkspace();
  const report = run(ws);
  assert.deepEqual(report.errors, []);
  assert.deepEqual(messages(report.warnings, 'CHK-ERRORS'), []);
  const texts = appTexts(loadApp(appDir(ws)));
  assert.deepEqual(texts.app.errors, { server: { toast: 'Algo falló, inténtalo de nuevo' } });
  assert.deepEqual(texts.modules.catalog.pages['product-list'].sections.products.rowActions['delete-product'].confirm, {
    title: 'Borrar producto',
    message: 'No se puede deshacer',
    confirmLabel: 'Borrar'
  });
  const model = buildAppModel({ root: ws, appDir: appDir(ws) });
  assert.deepEqual(model.errors.forbidden, { navigate: 'catalog/forbidden' });
});

test('CHK-ERRORS: atajos sin su página, destinos con parámetros, 401 sin auth y la región notifications', () => {
  const ws = errorsWorkspace({ errors: { 401: 'signOut', 403: { navigate: 'catalog/item' }, '5xx': { navigate: 'catalog/nope' }, offline: 'toast' } });
  const report = run(ws);
  assert.deepEqual(messages(report.errors, 'CHK-ERRORS'), ['errors.403: «catalog/item» pide parámetros de ruta (id) y un fallo no los tiene']);
  assert.deepEqual(messages(report.errors, 'REF-PAGE'), ['errors.5xx.navigate: la página «catalog/nope» no existe']);
  const warnings = messages(report.warnings, 'CHK-ERRORS');
  assert.ok(warnings.includes('errors.401: la app no declara auth y no hay sesión que cerrar'), warnings.join('\n'));
  assert.ok(warnings.includes('regions.notices: la región notifications queda vacía sin errors.offline: banner'), warnings.join('\n'));

  editYaml(manifest(ws), (data) => {
    delete data.routing.forbidden;
    data.errors = { 403: 'forbidden' };
  });
  editYaml(layoutFile(ws), (data) => {
    data.regions.push({ id: 'more', type: 'custom', source: 'notifications' });
  });
  const again = messages(run(ws).errors, 'CHK-ERRORS');
  assert.ok(again.includes('errors.403: forbidden lleva a routing.forbidden y la app no lo declara'), again.join('\n'));
  assert.ok(again.includes('tiene más de una región notifications: el aviso sin conexión va en una'), again.join('\n'));
});

test('evolución: cambiar la política cambia la app', () => {
  const ws = errorsWorkspace();
  const before = designSnapshot(buildAppModel({ root: ws, appDir: appDir(ws) }));
  editYaml(manifest(ws), (data) => {
    data.errors.offline = 'toast';
  });
  assert.equal(diffDesign(before, designSnapshot(buildAppModel({ root: ws, appDir: appDir(ws) }))).app, true);
});

test('aceptación: confirmar con su título y su botón, fallos según la política y sin conexión', () => {
  const ws = errorsWorkspace();
  const model = buildAppModel({ root: ws, appDir: appDir(ws) });
  const list = acceptancePlan(model).find((p) => p.page === 'catalog/product-list');
  const byTitle = (title) => list.cases.find((c) => c.title === title);
  const confirm = { confirm: 'No se puede deshacer', dialogTitle: 'Borrar producto', button: 'Borrar' };
  assert.deepEqual(byTitle('«Borrar» con error del servidor lo avisa')?.steps.slice(1), [
    { press: 'Borrar', scope: 'page', row: true },
    confirm,
    { toast: 'Algo falló, inténtalo de nuevo' }
  ], list.cases.map((c) => c.title).join('\n'));
  const denied = byTitle('una lectura sin permiso (403) lleva a «catalog/forbidden»');
  assert.deepEqual(denied?.mocks, [{ operation: 'GET /products', status: 403 }]);
  assert.deepEqual(denied.steps, [{ goto: '/catalog' }, { path: '/catalog/forbidden' }]);
  assert.deepEqual(byTitle('sin conexión lo avisa hasta que vuelve')?.steps.slice(1), [
    { offline: true },
    { offlineNotice: null },
    { online: true },
    { offlineNotice: null, gone: true }
  ]);
  assert.ok(acceptanceLabels(model).includes('offline'));

  const code = acceptanceFiles(model).find((f) => f.path.endsWith('product-list.accept.gen.ts')).content;
  assert.ok(code.includes(`await page.getByRole('dialog', { name: "Borrar producto" }).getByRole('button', { name: "Borrar", exact: true }).click();`), code);
  assert.ok(code.includes('await page.context().setOffline(true);'), code);
  assert.ok(code.includes(`await expect(page.getByRole('alert').filter({ hasText: labels.offline })).toHaveCount(0);`), code);

  // Con 5xx: error, una lectura que falla lleva a routing.error.
  editYaml(manifest(ws), (data) => {
    data.errors['5xx'] = 'error';
  });
  const failing = acceptancePlan(buildAppModel({ root: ws, appDir: appDir(ws) })).find((p) => p.page === 'catalog/product-list');
  assert.deepEqual(failing.cases.find((c) => c.title === '«products» con error del servidor lo avisa')?.steps.slice(1), [{ path: '/catalog/oops' }]);
});

test('D20: menu, search y total se comprueban contra la región, la página y el estado', () => {
  const ws = errorsWorkspace({ notifications: false });
  const check = (actions, extra = () => {}) => {
    editYaml(manifest(ws), (data) => {
      data.feel = '0.3';
      data.state = [{ id: 'cart', shape: { items: [{ id: 'string', name: 'string', price: 'number' }] } }];
      extra(data);
    });
    editYaml(layoutFile(ws), (data) => {
      data.regions.find((r) => r.type === 'header').actions = actions;
    });
    return feel(ws, 'validate', 'shop').out;
  };
  const list = { label: 'Lista', kind: 'navigate', to: 'catalog/product-list' };
  assert.match(check([{ id: 'a', ...list, menu: ['nope'] }]), /CHK-LAYOUT-MENU/);
  assert.match(check([{ id: 'a', label: 'Buscar', kind: 'search', to: 'catalog/product-list', param: 'zzz' }]), /CHK-LAYOUT-SEARCH/);
  assert.match(check([{ id: 'a', label: 'Buscar', kind: 'search' }]), /SCHEMA/);
  assert.match(check([{ id: 'a', ...list, total: { list: 'state.cart.items', sum: ['name'] } }]), /REF-STATE/);
  const good = [{ id: 'a', ...list, menu: ['b'], total: { list: 'state.cart.items', sum: ['price'] } }, { id: 'b', ...list }];
  assert.doesNotMatch(check(good), /CHK-LAYOUT-|REF-STATE|SCHEMA|CHK-DSL-VERSION/);
  assert.match(check(good, (data) => (data.feel = '0.2')), /CHK-DSL-VERSION/);
  assert.match(check(good, () => {
    editYaml(pageFile(ws, 'catalog', 'product-list'), (page) => {
      page.sections[0].actions = [{ id: 'x', label: 'Buscar', kind: 'search', to: 'catalog/product-list' }];
    });
  }), /CHK-LAYOUT-ONLY/);
});
