// DSL 0.2, colecciones avanzadas (D4): orden, búsqueda y enlace de cada elemento (rowLink).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { loadApp } from '../src/lib/app.js';
import { validateApp } from '../src/lib/validate-app.js';
import { acceptanceLabels, acceptancePlan, buildAppModel, collectionKeys, collectionQuery, createMockState, decodeSort, encodeSort, mockData, mockRespond, parseSort } from '../src/gen/index.js';
import { appDir, pageFile, workspace, writeYamlFile } from './helpers.js';

const run = (ws) => validateApp(loadApp(appDir(ws)), { root: ws });
const messages = (items, id) => items.filter((i) => i.id === id).map((i) => i.message);

// Una lista de productos que busca con q y ordena con sort, y su detalle.
const CONTRACT = `openapi: 3.1.0
info: { title: catalog, version: 1.0.0 }
paths:
  /products:
    get:
      operationId: listProducts
      parameters:
        - { name: q, in: query, schema: { type: string } }
        - { name: sort, in: query, schema: { type: string } }
      responses: { "200": { description: ok, content: { application/json: { schema: { type: array, items: { $ref: "#/components/schemas/Product" } }, example: [{ id: p-1, name: Desk lamp, price: 39.9 }, { id: p-2, name: Notebook, price: 4.5 }, { id: p-3, name: Pen, price: 2 }] } } } }
  /plain:
    get: { operationId: listPlain, responses: { "200": { description: ok, content: { application/json: { schema: { type: array, items: { $ref: "#/components/schemas/Product" } }, example: [{ id: p-1, name: Desk lamp }] } } } } }
  /products/{id}:
    parameters: [{ name: id, in: path, required: true, schema: { type: string } }]
    get: { operationId: getProduct, responses: { "200": { description: ok, content: { application/json: { schema: { $ref: "#/components/schemas/Product" } } } } } }
components:
  schemas:
    Product: { type: object, properties: { id: { type: string }, name: { type: string }, price: { type: number } } }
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
      sort: { default: 'name' },
      search: { live: true },
      rowLink: 'catalog/product-detail',
      columns: [
        { field: 'name', label: 'Nombre', sortable: true },
        { field: 'price', label: 'Precio', format: 'currency', sortable: true }
      ],
      empty: 'Sin productos'
    }
  ]
};

const DETAIL = {
  page: 'product-detail',
  title: 'Producto',
  status: 'ready',
  route: '/:id',
  params: [{ name: 'id' }],
  sections: [{ id: 'product', type: 'detail', operation: 'catalog.getProduct', fields: [{ name: 'name', label: 'Nombre', widget: 'text' }] }]
};

function collectionsWorkspace(list = LIST) {
  const ws = workspace();
  fs.writeFileSync(path.join(ws, 'contracts', 'catalog', 'openapi.yaml'), CONTRACT);
  writeYamlFile(pageFile(ws, 'catalog', 'product-list'), list);
  writeYamlFile(pageFile(ws, 'catalog', 'product-detail'), DETAIL);
  return ws;
}

test('orden: de la URL al contrato y vuelta', () => {
  assert.deepEqual(parseSort('-price'), { field: 'price', direction: 'desc' });
  assert.deepEqual(parseSort('name'), { field: 'name', direction: 'asc' });
  assert.equal(parseSort(''), null);
  assert.equal(encodeSort('-price'), '-price');
  assert.equal(encodeSort('-price', 'colon'), 'price:desc');
  assert.equal(encodeSort('name', 'comma'), 'name,asc');
  assert.deepEqual(decodeSort('price:desc', 'colon'), { field: 'price', direction: 'desc' });
  assert.deepEqual(collectionKeys({ id: 'latest-orders' }), { page: 'latestOrdersPage', sort: 'latestOrdersSort' });
});

test('collectionQuery: el parámetro del orden sale del contrato; la búsqueda, por defecto q', () => {
  const op = { queryParams: [{ name: 'q' }, { name: 'orderBy' }] };
  const { sort, search } = collectionQuery({ columns: [{ field: 'name', sortable: true }], search: {} }, op);
  assert.deepEqual(sort, { param: 'orderBy', declared: null, default: null, format: 'signed', fields: ['name'] });
  assert.deepEqual(search, { param: 'q', found: true, live: false });
  assert.equal(collectionQuery({ sort: { param: 'sort' } }, op).sort.param, null, 'el declarado no existe');
  assert.deepEqual(collectionQuery({ columns: [{ field: 'name' }] }, op), { sort: null, search: null });
});

test('una colección que ordena, busca y enlaza valida', () => {
  const report = run(collectionsWorkspace());
  assert.deepEqual(report.errors, []);
  const ids = new Set(report.warnings.map((w) => w.id));
  for (const id of ['CHK-SORT-PARAM', 'CHK-SEARCH-PARAM']) assert.ok(!ids.has(id), `${id}: ${messages(report.warnings, id).join('\n')}`);
});

test('CHK-SORT-PARAM, CHK-SEARCH-PARAM, REF-PAGE y REF-EXPR en rowLink; sort fuera de una colección es SCHEMA', () => {
  const list = structuredClone(LIST);
  const [table] = list.sections;
  table.operation = 'catalog.listPlain';
  table.sort = { default: 'stock' };
  table.filters = [{ name: 'q', label: 'Buscar', widget: 'input' }];
  table.rowLink = { to: 'catalog/missing', params: { id: 'form.id' } };
  list.sections.push({ id: 'cards', type: 'cards', operation: 'catalog.listProducts', item: { title: 'name' }, sort: {}, empty: 'Nada' });
  const report = run(collectionsWorkspace(list));
  const sorts = messages(report.warnings, 'CHK-SORT-PARAM');
  assert.ok(sorts.some((m) => /products\.sort: catalog\.listPlain no tiene un parámetro de query para el orden/.test(m)), sorts.join('\n'));
  assert.ok(sorts.some((m) => /sort\.default: «stock» no está en las filas/.test(m)), sorts.join('\n'));
  assert.ok(sorts.some((m) => /cards\.sort: sin default ni columnas sortable/.test(m)), sorts.join('\n'));
  const searches = messages(report.warnings, 'CHK-SEARCH-PARAM');
  assert.ok(searches.some((m) => /no tiene el parámetro de query «q»/.test(m)), searches.join('\n'));
  assert.ok(searches.some((m) => /«q» ya es un filtro/.test(m)), searches.join('\n'));
  const errors = report.errors.map((e) => `${e.id} ${e.message}`);
  assert.ok(errors.some((m) => /^REF-PAGE .*rowLink: la página «catalog\/missing» no existe/.test(m)), errors.join('\n'));
  assert.ok(errors.some((m) => /^REF-EXPR .*rowLink\.params\.id: «form\.id»/.test(m)), errors.join('\n'));

  const detail = structuredClone(LIST);
  detail.sections.push({ id: 'summary', type: 'detail', operation: 'catalog.getProduct', params: { id: 'p-1' }, search: {}, fields: [{ name: 'name', widget: 'text' }] });
  assert.ok(run(collectionsWorkspace(detail)).errors.some((e) => e.id === 'SCHEMA'), 'search en un detail');
});

test('el servidor de mocks busca y ordena con los parámetros de la colección', () => {
  const ws = collectionsWorkspace();
  const data = mockData(buildAppModel({ root: ws, appDir: appDir(ws) }));
  const list = data.operations.find((op) => op.path === '/products' && op.method === 'GET');
  assert.deepEqual(list.query, { sort: { param: 'sort', format: 'signed' }, search: ['q'] });
  const state = createMockState(data);
  const names = (query) => mockRespond(state, { method: 'GET', pathname: '/products', query }).body.map((row) => row.name);
  assert.deepEqual(names({ sort: '-price' }), ['Desk lamp', 'Notebook', 'Pen']);
  assert.deepEqual(names({ sort: 'price' }), ['Pen', 'Notebook', 'Desk lamp']);
  assert.deepEqual(names({ q: 'note' }), ['Notebook']);
  assert.deepEqual(names({}), ['Desk lamp', 'Notebook', 'Pen'], 'sin query, en el orden del ejemplo');
});

test('aceptación: ordenar, buscar y entrar en un elemento', () => {
  const ws = collectionsWorkspace();
  const model = buildAppModel({ root: ws, appDir: appDir(ws) });
  const plan = acceptancePlan(model).find((p) => p.page === 'catalog/product-list');
  const find = (title) => plan.cases.find((c) => c.title === title);

  // Por nombre ya ordena (default): pulsar «Nombre» lo invierte y Pen sube arriba.
  const sort = find('ordenar por «Nombre» va a la URL y ordena las filas');
  assert.ok(sort, plan.cases.map((c) => c.title).join('\n'));
  assert.deepEqual(sort.steps.slice(1), [
    { sortBy: 'Nombre' },
    { sorted: 'Nombre', direction: 'desc' },
    { query: 'productsSort' },
    { firstRow: 'Pen' }
  ]);

  // Se busca el texto de la segunda fila: la primera desaparece. Sin label, la caja es labels.search.
  const search = find('buscar «Notebook» va a la URL y filtra');
  assert.deepEqual(search.steps.slice(1), [
    { search: 'Notebook', label: null, submit: false },
    { query: 'q' },
    { text: 'Notebook', scope: 'page' },
    { gone: 'Desk lamp' }
  ]);
  assert.ok(acceptanceLabels(model).includes('search'));

  // rowLink sin params: el :id del destino sale del campo de la fila que se llama igual.
  const open = find('un clic en «Desk lamp» lleva a su página');
  assert.deepEqual(open.steps.slice(1), [{ openRow: 'Desk lamp' }, { path: '/catalog/p-1' }]);
  // El destino toma su :id de la fila (routeValues).
  assert.equal(acceptancePlan(model).find((p) => p.page === 'catalog/product-detail').url, '/catalog/p-1');
});
