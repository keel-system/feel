// DSL 0.2, datos vivos y caché (D6): refresh, cache, realtime y acciones optimistas.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { loadApp } from '../src/lib/app.js';
import { validateApp } from '../src/lib/validate-app.js';
import { acceptanceFiles, acceptancePlan, buildAppModel, createMockState, durationMs, liveDataOf, mockData, mockRespond, optimisticOf } from '../src/gen/index.js';
import { startMockServer } from '../src/gen/mock-server.js';
import { appDir, pageFile, workspace, writeYamlFile } from './helpers.js';

const run = (ws) => validateApp(loadApp(appDir(ws)), { root: ws });
const messages = (items, id) => items.filter((i) => i.id === id).map((i) => i.message);

const CONTRACT = `openapi: 3.1.0
info: { title: catalog, version: 1.0.0 }
paths:
  /products:
    get: { operationId: listProducts, responses: { "200": { description: ok, content: { application/json: { schema: { type: array, items: { $ref: "#/components/schemas/Product" } }, example: [{ id: p-1, name: Desk lamp, status: draft }, { id: p-2, name: Notebook, status: draft }] } } } } }
    post: { operationId: createProduct, requestBody: { content: { application/json: { schema: { $ref: "#/components/schemas/Product" } } } }, responses: { "201": { description: ok } } }
  /stats:
    get: { operationId: getStats, responses: { "200": { description: ok, content: { application/json: { schema: { type: object, properties: { total: { type: number } } }, example: { total: 2 } } } } } }
  /products/{id}:
    parameters: [{ name: id, in: path, required: true, schema: { type: string } }]
    delete: { operationId: deleteProduct, responses: { "204": { description: ok } } }
    patch: { operationId: updateProduct, requestBody: { content: { application/json: { schema: { $ref: "#/components/schemas/Product" } } } }, responses: { "200": { description: ok } } }
  /products/{id}/publish:
    parameters: [{ name: id, in: path, required: true, schema: { type: string } }]
    post: { operationId: publishProduct, responses: { "204": { description: ok } } }
components:
  schemas:
    Product: { type: object, properties: { id: { type: string }, name: { type: string }, status: { type: string } } }
`;

const LIST = {
  page: 'product-list',
  title: 'Productos',
  status: 'ready',
  route: '/',
  sections: [
    {
      id: 'stats',
      type: 'stats',
      operation: 'catalog.getStats',
      refresh: { every: '1m', onFocus: true },
      cache: { fresh: '30s' },
      fields: [{ name: 'total', label: 'Total', widget: 'text' }]
    },
    {
      id: 'products',
      type: 'table',
      operation: 'catalog.listProducts',
      realtime: { sse: '/events/products', invalidates: ['catalog.getStats'] },
      columns: [{ field: 'name', label: 'Nombre' }],
      empty: 'Sin productos',
      rowActions: [
        {
          label: 'Borrar',
          kind: 'operation',
          operation: 'catalog.deleteProduct',
          params: { id: 'item.id' },
          confirm: '¿Borrar?',
          optimistic: true,
          on: { success: { toast: 'Borrado' }, error: { toast: 'No se pudo borrar' } }
        },
        {
          label: 'Publicar',
          kind: 'operation',
          operation: 'catalog.publishProduct',
          params: { id: 'item.id' },
          optimistic: { set: { status: 'published' } },
          on: { success: { toast: 'Publicado' } }
        },
        {
          label: 'Renombrar',
          kind: 'operation',
          operation: 'catalog.updateProduct',
          params: { id: 'item.id', name: 'item.name' },
          optimistic: true,
          on: { success: { toast: 'Renombrado' } }
        }
      ]
    }
  ]
};

function liveWorkspace(list = LIST) {
  const ws = workspace();
  fs.writeFileSync(path.join(ws, 'contracts', 'catalog', 'openapi.yaml'), CONTRACT);
  writeYamlFile(pageFile(ws, 'catalog', 'product-list'), list);
  return ws;
}

test('durationMs y liveDataOf: la política de datos como datos', () => {
  assert.equal(durationMs('30s'), 30_000);
  assert.equal(durationMs('1m'), 60_000);
  assert.equal(durationMs('500ms'), 500);
  assert.equal(durationMs('2h'), 7_200_000);
  assert.equal(durationMs('ya'), null);
  assert.equal(liveDataOf({ id: 'x' }), null);
  assert.deepEqual(liveDataOf(LIST.sections[0]), { every: 60_000, onFocus: true, fresh: 30_000, realtime: null });
  assert.deepEqual(liveDataOf(LIST.sections[1]).realtime, { sse: '/events/products', event: 'message', invalidates: ['catalog.getStats'] });
});

test('optimisticOf: quita, pone lo declarado o el cuerpo que envía; si no, no se sabe', () => {
  const del = { method: 'DELETE', body: null };
  const patch = { method: 'PATCH', body: { properties: ['id', 'name', 'status'] } };
  const post = { method: 'POST', body: null };
  assert.equal(optimisticOf({}, del), null);
  assert.deepEqual(optimisticOf({ optimistic: true }, del), { remove: true, set: null, body: [] });
  assert.deepEqual(optimisticOf({ optimistic: true, params: { id: 'item.id', name: 'item.name' } }, patch), { remove: false, set: null, body: ['id', 'name'] });
  assert.deepEqual(optimisticOf({ optimistic: { set: { status: 'x' } } }, post).set, { status: 'x' });
  assert.equal(optimisticOf({ optimistic: { remove: true } }, post).remove, true);
  assert.equal(optimisticOf({ optimistic: true, params: { id: 'item.id' } }, post).undecided, true);
});

test('una sección viva con acciones optimistas valida', () => {
  const report = run(liveWorkspace());
  assert.deepEqual(report.errors, []);
  for (const id of ['CHK-LIVE-DATA', 'CHK-OPTIMISTIC']) assert.deepEqual(messages(report.warnings, id), []);
});

test('CHK-LIVE-DATA y CHK-OPTIMISTIC; refresh en un formulario es SCHEMA', () => {
  const list = structuredClone(LIST);
  list.sections[0].refresh = { onFocus: false };
  list.sections[1].realtime.invalidates = ['catalog.createProduct'];
  list.sections[1].rowActions[1].optimistic = true;
  list.sections[1].actions = [{ label: 'Nuevo', kind: 'operation', operation: 'catalog.createProduct', optimistic: true, on: { success: { toast: 'Ok' } } }];
  list.sections.push({ id: 'plain', type: 'detail', fields: [{ name: 'total', widget: 'text' }], refresh: { every: '5s' } });
  const report = run(liveWorkspace(list));
  const live = messages(report.warnings, 'CHK-LIVE-DATA');
  for (const pattern of [/stats\.refresh: sin every ni onFocus/, /realtime\.invalidates: catalog\.createProduct no es una lectura \(POST\)/, /plain: refresh, cache y realtime son de una sección que carga datos/]) {
    assert.ok(live.some((m) => pattern.test(m)), `${pattern}\n${live.join('\n')}`);
  }
  const optimistic = messages(report.warnings, 'CHK-OPTIMISTIC');
  for (const pattern of [/rowActions\.Publicar\.optimistic: catalog\.publishProduct ni borra ni envía campos/, /actions\.Nuevo\.optimistic: solo vale en las rowActions/]) {
    assert.ok(optimistic.some((m) => pattern.test(m)), `${pattern}\n${optimistic.join('\n')}`);
  }

  const form = structuredClone(LIST);
  form.sections.push({ id: 'new', type: 'form', operation: 'catalog.createProduct', fields: [{ name: 'name' }], refresh: { every: '1m' } });
  assert.ok(run(liveWorkspace(form)).errors.some((e) => e.id === 'SCHEMA'));
  const custom = structuredClone(LIST);
  custom.sections.push({ id: 'mine', type: 'custom', cache: { fresh: '1m' } });
  assert.ok(run(liveWorkspace(custom)).errors.some((e) => e.id === 'SCHEMA'));
});

test('las lecturas de realtime.invalidates son de la página', () => {
  const ws = liveWorkspace();
  const model = buildAppModel({ root: ws, appDir: appDir(ws) });
  assert.deepEqual(model.operations.get('catalog.getStats').usedBy, ['catalog/product-list']);
});

test('el servidor de mocks: eventos pendientes por flujo y error con retraso', async () => {
  const ws = liveWorkspace();
  const data = mockData(buildAppModel({ root: ws, appDir: appDir(ws) }));
  assert.deepEqual(data.events, ['/events/products']);
  const state = createMockState(data);
  assert.ok(state.events.has('/events/products'));
  state.scenarios.set('DELETE /products/{id}', { status: 500, delay: 800 });
  const answer = mockRespond(state, { method: 'DELETE', pathname: '/products/p-1' });
  assert.equal(answer.status, 500);
  assert.equal(answer.delay, 800);

  const server = await startMockServer(data, 0);
  const base = `http://localhost:${server.address().port}`;
  try {
    await fetch(`${base}/__feel/emit`, { method: 'POST', body: JSON.stringify({ path: '/events/products', event: 'changed' }) });
    const first = await (await fetch(`${base}/events/products`)).text();
    assert.match(first, /^retry: 1000\n\nevent: changed\ndata: \{\}\n\n$/);
    // Ya entregado: la siguiente conexión no lo repite.
    assert.equal(await (await fetch(`${base}/events/products`)).text(), 'retry: 1000\n\n');
  } finally {
    server.close();
  }
});

test('aceptación: sondeo con el reloj, evento del servidor y borrado optimista que vuelve', () => {
  const ws = liveWorkspace();
  const model = buildAppModel({ root: ws, appDir: appDir(ws) });
  const plan = acceptancePlan(model).find((p) => p.page === 'catalog/product-list');
  const find = (title) => plan.cases.find((c) => c.title === title);

  const poll = find('«stats» se vuelve a pedir cada 1m');
  assert.ok(poll, plan.cases.map((c) => c.title).join('\n'));
  assert.deepEqual(poll.steps, [{ clock: true }, { goto: '/catalog' }, { refetch: '/stats', tick: 60_000 }]);

  const event = find('un evento de /events/products vuelve a pedir «products»');
  assert.deepEqual(event.steps.slice(1), [{ refetch: '/products', emit: '/events/products', event: 'message' }]);

  const optimistic = find('«Borrar» quita la fila al momento y la devuelve si falla');
  assert.deepEqual(optimistic.mocks, [{ operation: 'DELETE /products/{id}', status: 500, delay: 1500 }]);
  assert.deepEqual(optimistic.steps.slice(1), [
    { press: 'Borrar', scope: 'page', row: true },
    { confirm: '¿Borrar?' },
    { gone: 'Desk lamp' },
    { toast: 'No se pudo borrar' },
    { text: 'Desk lamp', scope: 'page' }
  ]);
  // Solo quitar se prueba al momento: lo que pone set depende del formato con que se pinte.
  assert.equal(find('«Publicar» quita la fila al momento y la devuelve si falla'), undefined);

  const code = acceptanceFiles(model).find((f) => f.path.endsWith('product-list.accept.gen.ts')).content;
  // Una app servida pide a su propio servidor, bajo un prefijo.
  const served = acceptanceFiles(model, { served: { api: '/api', origin: 'http://localhost:4317' } }).find((f) => f.path.endsWith('product-list.accept.gen.ts')).content;
  assert.match(served, /new RegExp\("\^\/api\/products/);
  assert.match(code, /await page\.clock\.install\(\);/);
  assert.match(code, /await page\.clock\.fastForward\(60000\);/);
  assert.match(code, /await mocks\.emit\("\/events\/products", "message"\);/);
  assert.match(code, /new RegExp\("\^\/stats\$"\)/);
});
