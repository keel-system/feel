// DSL 0.2, colecciones avanzadas (D4): orden, búsqueda, rowLink, paginación, selección, acciones masivas y descarga.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { loadApp } from '../src/lib/app.js';
import { validateApp } from '../src/lib/validate-app.js';
import { collectionOf, acceptanceFiles, acceptanceLabels, acceptancePlan, buildAppModel, collectionKeys, collectionQuery, createMockState, decodeSort, downloadName, encodeSort, mockData, mockRespond, paginationOf, parseSort } from '../src/gen/index.js';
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

// Paginación (D4b): por páginas y por cursor, con el tamaño de la página.
const PAGED = `openapi: 3.1.0
info: { title: catalog, version: 1.0.0 }
paths:
  /products:
    get:
      operationId: listProducts
      parameters:
        - { name: page, in: query, schema: { type: integer } }
        - { name: size, in: query, schema: { type: integer } }
      responses: { "200": { description: ok, content: { application/json: { schema: { $ref: "#/components/schemas/ProductPage" }, example: { items: [{ id: p-1, name: Desk lamp }, { id: p-2, name: Notebook }, { id: p-3, name: Pen }], totalPages: 1 } } } } }
  /reviews:
    get:
      operationId: listReviews
      parameters:
        - { name: after, in: query, schema: { type: string } }
      responses: { "200": { description: ok, content: { application/json: { schema: { $ref: "#/components/schemas/ReviewPage" }, example: { items: [{ id: r-1, author: Ada }, { id: r-2, author: Grace }], next: null } } } } }
components:
  schemas:
    ProductPage: { type: object, properties: { items: { type: array, items: { type: object, properties: { id: { type: string }, name: { type: string } } } }, totalPages: { type: integer } } }
    ReviewPage: { type: object, properties: { items: { type: array, items: { type: object, properties: { id: { type: string }, author: { type: string } } } }, next: { type: [string, "null"] } } }
`;

const PAGED_LIST = {
  page: 'product-list',
  title: 'Productos',
  status: 'ready',
  route: '/',
  sections: [
    { id: 'products', type: 'table', operation: 'catalog.listProducts', pagination: { mode: 'pages', pageSize: 2 }, columns: [{ field: 'name', label: 'Nombre' }], empty: 'Nada' },
    { id: 'reviews', type: 'list', operation: 'catalog.listReviews', item: { title: 'author' }, pagination: { mode: 'infinite', pageSize: 1, cursor: { param: 'after', next: 'next' } }, empty: 'Nada' }
  ]
};

function pagedWorkspace(list = PAGED_LIST) {
  const ws = workspace();
  fs.writeFileSync(path.join(ws, 'contracts', 'catalog', 'openapi.yaml'), PAGED);
  writeYamlFile(pageFile(ws, 'catalog', 'product-list'), list);
  return ws;
}

test('paginationOf: el parámetro de la página y del tamaño salen del contrato', () => {
  const op = { queryParams: [{ name: 'page' }, { name: 'limit' }], success: { body: { items: [], totalPages: 3 } } };
  assert.deepEqual(paginationOf({ pagination: 'pages' }, op), { mode: 'pages', pageSize: null, declared: null, param: 'page', sizeParam: 'limit', cursor: null, total: 'totalPages', items: 'items' });
  assert.equal(paginationOf({ pagination: 'none' }, op), null);
  const cursor = paginationOf({ pagination: { mode: 'infinite', cursor: { next: 'meta.next' } } }, op);
  assert.deepEqual([cursor.param, cursor.declared, cursor.cursor], [null, 'cursor', { param: 'cursor', next: 'meta.next' }]);
});

test('CHK-PAGINATION: sin parámetro de página, cursor por páginas o fuera de la respuesta', () => {
  assert.deepEqual(messages(run(pagedWorkspace()).warnings, 'CHK-PAGINATION'), []);
  const list = structuredClone(PAGED_LIST);
  list.sections[0].pagination = { mode: 'pages', param: 'p', sizeParam: 'perPage', cursor: { next: 'nope' } };
  list.sections[1].pagination = { mode: 'infinite', cursor: { next: 'missing' } };
  const found = messages(run(pagedWorkspace(list)).warnings, 'CHK-PAGINATION');
  for (const pattern of [/products\.pagination\.cursor: solo vale con mode: infinite/, /products\.pagination: .*«cursor»/, /sizeParam: .*«perPage»/, /reviews\.pagination: .*«cursor»/, /reviews\.pagination\.cursor\.next: «missing»/]) {
    assert.ok(found.some((m) => pattern.test(m)), `${pattern}\n${found.join('\n')}`);
  }
});

test('el servidor de mocks pagina por número y por cursor', () => {
  const ws = pagedWorkspace();
  const state = createMockState(mockData(buildAppModel({ root: ws, appDir: appDir(ws) })));
  const get = (pathname, query) => mockRespond(state, { method: 'GET', pathname, query }).body;
  assert.deepEqual(get('/products', {}), { items: [{ id: 'p-1', name: 'Desk lamp' }, { id: 'p-2', name: 'Notebook' }], totalPages: 2 });
  assert.deepEqual(get('/products', { page: '2' }).items.map((r) => r.name), ['Pen']);
  assert.deepEqual(get('/products', { page: '1', size: '3' }).items.length, 3, 'el tamaño de la petición manda');
  assert.deepEqual(get('/reviews', {}), { items: [{ id: 'r-1', author: 'Ada' }], next: '1' });
  assert.deepEqual(get('/reviews', { after: '1' }), { items: [{ id: 'r-2', author: 'Grace' }], next: null });
});

test('aceptación: página siguiente y cargar más', () => {
  const ws = pagedWorkspace();
  const model = buildAppModel({ root: ws, appDir: appDir(ws) });
  const plan = acceptancePlan(model).find((p) => p.page === 'catalog/product-list');
  const find = (title) => plan.cases.find((c) => c.title === title);
  assert.deepEqual(find('«products» pasa a la página siguiente').steps.slice(1), [
    { nextPage: true },
    { query: 'productsPage' },
    { text: 'Pen', scope: 'page' },
    { gone: 'Desk lamp' }
  ]);
  assert.deepEqual(find('«reviews» carga más al llegar al final').steps.slice(1), [
    { scrollEnd: true },
    { text: 'Grace', scope: 'page' },
    { text: 'Ada', scope: 'page' }
  ]);
  assert.ok(acceptanceLabels(model).includes('next'));
});

// Selección, acciones masivas, descarga y columnas que se muestran u ocultan (D4c).
const BULK = `openapi: 3.1.0
info: { title: catalog, version: 1.0.0 }
paths:
  /products:
    get: { operationId: listProducts, responses: { "200": { description: ok, content: { application/json: { schema: { type: array, items: { $ref: "#/components/schemas/Product" } }, example: [{ id: p-1, name: Desk lamp, notes: x }] } } } } }
    delete:
      operationId: deleteProducts
      requestBody: { content: { application/json: { schema: { type: object, properties: { ids: { type: array, items: { type: string } } } } } } }
      responses: { "204": { description: deleted } }
  /products/archive:
    post:
      operationId: archiveProducts
      requestBody: { content: { application/json: { schema: { type: object, properties: { ids: { type: array, items: { type: string } } } } } } }
      responses: { "200": { description: ok, content: { application/json: { schema: { type: object }, example: { archived: 1 } } } } }
  /products/export:
    get: { operationId: exportProducts, responses: { "200": { description: csv, content: { text/csv: { schema: { type: string } } } } } }
components:
  schemas:
    Product: { type: object, properties: { id: { type: string }, name: { type: string }, notes: { type: string } } }
`;

const BULK_LIST = {
  page: 'product-list',
  title: 'Productos',
  status: 'ready',
  route: '/',
  sections: [
    {
      id: 'products',
      type: 'table',
      operation: 'catalog.listProducts',
      selection: 'multiple',
      columns: [
        { field: 'name', label: 'Nombre' },
        { field: 'notes', label: 'Notas', hidden: true, toggleable: true }
      ],
      bulkActions: [
        { label: 'Archivar', kind: 'operation', operation: 'catalog.archiveProducts', params: { ids: 'selection.ids' }, on: { success: { toast: 'Archivados' } } }
      ],
      actions: [{ label: 'Exportar', kind: 'download', operation: 'catalog.exportProducts' }],
      empty: 'Nada'
    }
  ]
};

function bulkWorkspace(list = BULK_LIST) {
  const ws = workspace();
  fs.writeFileSync(path.join(ws, 'contracts', 'catalog', 'openapi.yaml'), BULK);
  writeYamlFile(pageFile(ws, 'catalog', 'product-list'), list);
  return ws;
}

test('una tabla con selección, acciones masivas y descarga valida', () => {
  const report = run(bulkWorkspace());
  assert.deepEqual(report.errors, []);
  for (const id of ['CHK-SELECTION', 'CHK-DOWNLOAD', 'OBL-ACTION-OUTCOME']) assert.deepEqual(messages([...report.warnings, ...report.pending], id), [], id);
});

test('OBL-BULK-CONFIRM, CHK-SELECTION, CHK-DOWNLOAD y selection.ids fuera de su sitio', () => {
  const list = structuredClone(BULK_LIST);
  const [table] = list.sections;
  table.bulkActions.push({ label: 'Borrar', kind: 'operation', operation: 'catalog.deleteProducts', params: { ids: 'selection.ids' }, on: { success: { toast: 'Borrados' } } });
  table.bulkActions.push({ label: 'Ver', kind: 'navigate', to: 'catalog/product-list' });
  table.actions.push({ label: 'Mal', kind: 'download', operation: 'catalog.archiveProducts', params: { ids: 'selection.ids' } });
  const report = run(bulkWorkspace(list));
  assert.ok(messages(report.pending, 'OBL-BULK-CONFIRM').some((m) => /bulkActions\.Borrar: borra las filas seleccionadas/.test(m)));
  assert.ok(messages(report.warnings, 'CHK-SELECTION').some((m) => /una acción masiva es operation, download o custom \(es navigate\)/.test(m)));
  assert.ok(messages(report.warnings, 'CHK-DOWNLOAD').some((m) => /actions\.Mal: catalog\.archiveProducts no es una lectura \(POST\)/.test(m)));
  assert.ok(report.errors.some((e) => e.id === 'REF-EXPR' && /actions\.Mal\.params\.ids: «selection\.ids» solo vale en bulkActions/.test(e.message)));

  delete table.selection;
  table.bulkActions = [BULK_LIST.sections[0].bulkActions[0]];
  table.actions = [];
  assert.ok(messages(run(bulkWorkspace(list)).warnings, 'CHK-SELECTION').some((m) => /no declara selection/.test(m)));
  const card = structuredClone(BULK_LIST);
  card.sections[0] = { id: 'products', type: 'cards', operation: 'catalog.listProducts', item: { title: 'name' }, selection: 'single', empty: 'Nada' };
  assert.ok(run(bulkWorkspace(card)).errors.some((e) => e.id === 'SCHEMA'), 'selection fuera de una tabla');
});

test('aceptación: acción masiva, descarga y columnas que se muestran', () => {
  const ws = bulkWorkspace();
  const model = buildAppModel({ root: ws, appDir: appDir(ws) });
  const plan = acceptancePlan(model).find((p) => p.page === 'catalog/product-list');
  const find = (title) => plan.cases.find((c) => c.title === title);
  assert.ok(!find('muestra sus secciones con los datos').steps.some((s) => s.columnheader === 'Notas'), 'empieza oculta');
  assert.deepEqual(find('«Archivar» se ejecuta sobre lo seleccionado').steps.slice(1), [{ selectRow: 'Desk lamp' }, { press: 'Archivar', scope: 'page' }, { toast: 'Archivados' }]);
  assert.ok(find('«Archivar» sobre lo seleccionado con error del servidor lo avisa'));
  assert.deepEqual(find('«Exportar» descarga el archivo').steps.slice(1), [{ download: 'Exportar', row: false, file: 'products.csv' }]);
  assert.deepEqual(find('la columna «Notas» se puede mostrar').steps.slice(1), [{ noColumnheader: 'Notas' }, { columnsMenu: true }, { toggleColumn: 'Notas' }, { columnheader: 'Notas' }]);
  assert.ok(acceptanceLabels(model).includes('columns'));
  assert.equal(downloadName({ filename: 'catalogo', format: 'xlsx' }, { id: 'products' }), 'catalogo.xlsx');
});

test('el total de registros: el del ejemplo, hasta que algo cambia cuántos hay', () => {
  const ws = pagedWorkspace();
  const data = structuredClone(mockData(buildAppModel({ root: ws, appDir: appDir(ws) })));
  data.operations.find((op) => op.path === '/products' && op.method === 'GET').success.body.total = 35;
  const state = createMockState(data);
  const total = () => mockRespond(state, { method: 'GET', pathname: '/products', query: {} }).body.total;
  assert.equal(total(), 35);
  // Y tantas páginas como registros dice tener, con filas en todas (tienda, 2026-12-26: 35 registros y una página).
  const page = (query) => mockRespond(state, { method: 'GET', pathname: '/products', query }).body;
  const size = page({}).items.length;
  assert.equal(page({}).totalPages, Math.ceil(35 / size));
  assert.equal(page({ page: String(Math.ceil(35 / size)) }).items.length, 35 % size || size);
  state.scenarios.set('GET /products', { empty: true });
  assert.equal(total(), 0);
  assert.equal(collectionOf({ items: [], totalElements: 35, totalPages: 3 }).count, 'totalElements');
  assert.equal(collectionOf({ items: [], totalPages: 3 }).count, null);
});

test('F43: el valor de partida de un filtro es el que se ve elegido y el que se pide', async () => {
  const { defaultOf, valueOf } = await import('../src/gen/code/expressions.js');
  const page = { spec: { sections: [{ id: 'products', type: 'cards', filters: [{ name: 'sort', default: 'popularity' }, { name: 'size', default: 12 }, { name: 'q' }] }] } };
  const ctx = { page, uses: {} };
  assert.equal(valueOf('query.sort', { type: 'string' }, {}, ctx), "(search.sort ?? 'popularity')");
  assert.equal(valueOf('query.sort', { type: 'string', enum: ['popularity', 'newest'] }, {}, ctx), "(['popularity', 'newest'] as const).find((value) => value === (search.sort ?? 'popularity'))");
  assert.equal(valueOf('query.size', { type: 'integer' }, {}, ctx), "Number((search.size ?? '12'))");
  assert.equal(valueOf('query.q', { type: 'string' }, {}, ctx), 'search.q');
  assert.equal(defaultOf({ default: ['a'] }), null);
});

test('F139: dos secciones con un filtro que se llama igual no comparten su valor, salvo que el diseño use ese nombre', () => {
  const filters = [{ name: 'category', label: 'Categoría', widget: 'select', options: [{ value: 'home', label: 'Hogar' }] }];
  const list = structuredClone(LIST);
  list.sections[0].filters = structuredClone(filters);
  list.sections.push({ id: 'best-sellers', type: 'cards', operation: 'catalog.listProducts', item: { title: 'name' }, filters: [{ ...structuredClone(filters)[0], widget: 'radio' }], empty: 'Nada' });
  const keysOf = (change = () => {}) => {
    const spec = structuredClone(list);
    change(spec);
    const ws = collectionsWorkspace(spec);
    const model = buildAppModel({ root: ws, appDir: appDir(ws) });
    return { model, page: model.page('catalog/product-list') };
  };
  const { model, page } = keysOf();
  assert.deepEqual(page.filterKeys, { 'products/category': 'productsCategory', 'best-sellers/category': 'bestSellersCategory' });
  const code = acceptanceFiles(model).map((f) => f.content).join('\n');
  assert.match(code, /pickFilter\(page, "Categoría", "Hogar", "bestSellersCategory", labels\.search, page\.locator\("\[data-feel-section=\\"best-sellers\\"\]"\)\)/);
  assert.match(code, /searchParams\.has\("productsCategory"\), 'the filter of another section'\)\.toBe\(false\)/);
  assert.deepEqual(keysOf((spec) => (spec.params = [{ name: 'category', in: 'query' }])).page.filterKeys, {}, 'un param de la página');
  assert.deepEqual(keysOf((spec) => (spec.sections[1].params = { category: 'query.category' })).page.filterKeys, {}, 'un query.<nombre>');
  assert.deepEqual(keysOf((spec) => (spec.sections[0].actions = [{ id: 'home', label: 'Hogar', kind: 'navigate', to: 'catalog/product-list', params: { category: 'home' } }])).page.filterKeys, {}, 'un enlace');
  assert.deepEqual(keysOf((spec) => delete spec.sections[1].filters).page.filterKeys, {}, 'uno solo');
});
