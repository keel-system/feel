// DSL 0.2, navegación y documento (D5): título, migas, redirecciones, error, drawers, modales con dirección y pestañas routed.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { loadApp } from '../src/lib/app.js';
import { validateApp } from '../src/lib/validate-app.js';
import { acceptanceLabels, acceptancePlan, breadcrumbOf, breadcrumbTrail, buildAppModel, childRoutes, pageRecord, templateParts } from '../src/gen/index.js';
import { appDir, editYaml, pageFile, workspace, writeYamlFile } from './helpers.js';

const run = (ws) => validateApp(loadApp(appDir(ws)), { root: ws });
const messages = (items, id) => items.filter((i) => i.id === id).map((i) => i.message);

const CONTRACT = `openapi: 3.1.0
info: { title: catalog, version: 1.0.0 }
paths:
  /products:
    get: { operationId: listProducts, responses: { "200": { description: ok, content: { application/json: { schema: { type: array, items: { $ref: "#/components/schemas/Product" } }, example: [{ id: p-1, name: Desk lamp }] } } } } }
  /products/{id}:
    parameters: [{ name: id, in: path, required: true, schema: { type: string } }]
    get: { operationId: getProduct, responses: { "200": { description: ok, content: { application/json: { schema: { $ref: "#/components/schemas/Product" }, example: { id: p-1, name: Desk lamp } } } } } }
components:
  schemas:
    Product: { type: object, properties: { id: { type: string }, name: { type: string } } }
`;

const LIST = {
  page: 'product-list',
  title: 'Productos',
  status: 'ready',
  route: '/',
  sections: [{ id: 'products', type: 'table', operation: 'catalog.listProducts', columns: [{ field: 'name', label: 'Nombre' }], empty: 'Nada' }]
};

const DETAIL = {
  page: 'product-detail',
  title: 'Producto',
  document: { title: 'Producto {item.name}' },
  breadcrumb: { label: 'Producto', from: 'item.name' },
  status: 'ready',
  route: '/:id',
  params: [{ name: 'id' }],
  sections: [{ id: 'product', type: 'detail', operation: 'catalog.getProduct', fields: [{ name: 'name', label: 'Nombre', widget: 'text' }] }]
};

function navWorkspace({ list = LIST, detail = DETAIL, app = (a) => a } = {}) {
  const ws = workspace();
  fs.writeFileSync(path.join(ws, 'contracts', 'catalog', 'openapi.yaml'), CONTRACT);
  writeYamlFile(pageFile(ws, 'catalog', 'product-list'), list);
  writeYamlFile(pageFile(ws, 'catalog', 'product-detail'), detail);
  writeYamlFile(path.join(appDir(ws), 'layouts', 'crumbs.layout.feel.yaml'), {
    layout: 'crumbs',
    status: 'ready',
    regions: [{ id: 'breadcrumbs', type: 'breadcrumbs' }, { id: 'content', type: 'outlet' }]
  });
  editYaml(path.join(appDir(ws), 'app.feel.yaml'), (data) => {
    data.routing = { ...data.routing, layout: 'crumbs', home: 'catalog/product-list', redirects: [{ from: '/products', to: 'catalog/product-list' }] };
    data.document = { title: '{page} · Tienda' };
    app(data);
  });
  return ws;
}

test('plantillas, miga, registro y rastro de una página', () => {
  assert.deepEqual(templateParts('{page} · Tienda'), [{ page: true }, { text: ' · Tienda' }]);
  assert.deepEqual(templateParts('Pedido {item.number}')[1].parsed, { source: 'item', name: 'number', path: ['number'] });
  assert.deepEqual(breadcrumbOf({ title: 'Productos' }), { label: 'Productos', from: null });
  assert.deepEqual(breadcrumbOf({ breadcrumb: 'Inicio' }), { label: 'Inicio', from: null });
  assert.equal(pageRecord(DETAIL).read.operation, 'catalog.getProduct');
  assert.equal(pageRecord(LIST), null);
  const ws = navWorkspace();
  const model = buildAppModel({ root: ws, appDir: appDir(ws) });
  assert.deepEqual(breadcrumbTrail(model, model.page('catalog/product-detail')).map((c) => c.label), ['Productos', 'Producto']);
});

test('documento, migas y redirecciones validan', () => {
  const report = run(navWorkspace());
  assert.deepEqual(report.errors, []);
  assert.deepEqual(messages(report.warnings, 'CHK-DETAIL-FIELD'), []);
});

test('REF-EXPR en document.title y breadcrumb.from, REF-PAGE y CHK-ROUTE-DUP en routing', () => {
  const detail = structuredClone(DETAIL);
  detail.document.title = '{item.stock} {route.slug} {session.name}';
  const list = structuredClone(LIST);
  list.document = { title: 'Lista {item.name}' };
  const ws = navWorkspace({
    list,
    detail,
    app: (data) => {
      data.routing.error = 'catalog/missing';
      data.routing.redirects.push({ from: '/catalog', to: 'catalog/missing' }, { from: '/products', to: 'catalog/product-list' });
      data.document.title = '{page} {route.id}';
    }
  });
  const report = run(ws);
  const errors = report.errors.map((e) => `${e.id} ${e.message}`);
  for (const pattern of [
    /^REF-EXPR document\.title: «route\.slug» no está en la ruta/,
    /^REF-EXPR document\.title: «session\.name» aquí solo valen route\.\*, query\.\* e item\.\*/,
    /^REF-EXPR document\.title: «item\.name» lee el registro de la página y no carga ninguno/,
    /^REF-EXPR document\.title: «route\.id» la plantilla de la app solo admite \{page\}/,
    /^REF-PAGE routing\.error: la página «catalog\/missing» no existe/,
    /^REF-PAGE routing\.redirects\.1\.to/,
    /^CHK-ROUTE-DUP routing\.redirects\.1\.from: la ruta \/catalog ya la usa/,
    /^CHK-ROUTE-DUP routing\.redirects\.2\.from: \/products ya se redirige/
  ]) {
    assert.ok(errors.some((m) => pattern.test(m)), `${pattern}\n${errors.join('\n')}`);
  }
  assert.ok(messages(report.warnings, 'CHK-DETAIL-FIELD').some((m) => /document\.title: «stock» no está en la respuesta/.test(m)));
});

test('aceptación: título del documento, migas y redirección', () => {
  const ws = navWorkspace();
  const model = buildAppModel({ root: ws, appDir: appDir(ws) });
  const plans = acceptancePlan(model);
  const detail = plans.find((p) => p.page === 'catalog/product-detail');
  const load = detail.cases.find((c) => c.title === 'muestra sus secciones con los datos').steps;
  assert.deepEqual(load.at(-1), { title: 'Producto Desk lamp · Tienda' });
  assert.deepEqual(detail.cases.find((c) => c.title === 'las migas llevan a «Productos»').steps.slice(1), [
    { crumb: 'Productos' },
    { crumb: 'Desk lamp' },
    { openCrumb: 'Productos' },
    { path: '/catalog' }
  ]);
  const list = plans.find((p) => p.page === 'catalog/product-list');
  assert.deepEqual(list.cases.find((c) => c.title === 'muestra sus secciones con los datos').steps.at(-1), { title: 'Productos · Tienda' });
  assert.deepEqual(list.cases.find((c) => c.title === '/products lleva aquí').steps, [{ goto: '/products' }, { path: '/catalog' }]);
  assert.ok(acceptanceLabels(model).includes('breadcrumbs'));
});

// Overlays con dirección (D5b): modales con route, drawer/sheet y pestañas routed.
function overlayWorkspace({ list = {}, detail = {} } = {}) {
  const listPage = {
    ...structuredClone(LIST),
    modals: [
      { id: 'preview', title: 'Vista rápida', kind: 'drawer', route: 'preview/:id', sections: [{ id: 'preview-detail', type: 'detail', operation: 'catalog.getProduct', params: { id: 'route.id' }, fields: [{ name: 'name', widget: 'text' }] }] }
    ],
    ...list
  };
  listPage.sections[0].rowActions = [{ label: 'Vista rápida', kind: 'open', to: 'preview', params: { id: 'item.id' } }];
  const detailPage = {
    ...structuredClone(DETAIL),
    sections: [
      {
        id: 'details',
        type: 'tabs',
        routed: true,
        tabs: [
          { id: 'general', label: 'General', sections: [DETAIL.sections[0]] },
          { id: 'notes', label: 'Notas', sections: [{ id: 'about', type: 'content', content: 'Notas del producto' }] }
        ]
      }
    ],
    ...detail
  };
  return navWorkspace({ list: listPage, detail: detailPage });
}

test('childRoutes: modales con route y pestañas routed', () => {
  const ws = overlayWorkspace();
  const model = buildAppModel({ root: ws, appDir: appDir(ws) });
  assert.deepEqual(childRoutes(model.page('catalog/product-list')).map((c) => [c.kind, c.path, c.params]), [['modal', '/catalog/preview/:id', ['id']]]);
  assert.deepEqual(childRoutes(model.page('catalog/product-detail')).map((c) => [c.kind, c.path]), [['tab', '/catalog/:id/notes']]);
  assert.deepEqual(run(ws).errors, []);
});

test('CHK-MODAL-ROUTE: una subruta que choca, un modal sin sus parámetros y routed fuera de sitio', () => {
  const list = structuredClone(LIST);
  list.modals = [
    { id: 'clash', route: 'x', sections: [{ id: 'c', type: 'content', content: 'x' }] },
    { id: 'edit', route: 'edit/:code', sections: [{ id: 'e', type: 'content', content: 'x' }] }
  ];
  list.sections[0].actions = [{ label: 'Editar', kind: 'open', to: 'edit' }];
  // La subruta /catalog/x es la ruta del detalle.
  const ws = navWorkspace({ list, detail: { ...structuredClone(DETAIL), route: '/x', params: [] } });
  const report = run(ws);
  assert.ok(report.errors.some((e) => e.id === 'CHK-MODAL-ROUTE' && /modals\.clash\.route: \/catalog\/x choca con catalog\/product-detail/.test(e.message)), report.errors.map((e) => e.message).join('\n'));
  assert.ok(messages(report.warnings, 'CHK-MODAL-ROUTE').some((m) => /actions\.Editar\.params\.code: el modal «edit» lo pide en su ruta/.test(m)));
  const ws2 = overlayWorkspace({ detail: { modals: [{ id: 'm', sections: [{ id: 'inner', type: 'tabs', routed: true, tabs: [{ id: 'a', label: 'A', sections: [{ id: 'a1', type: 'content', content: 'a' }] }] }] }] } });
  assert.ok(messages(run(ws2).warnings, 'CHK-MODAL-ROUTE').some((m) => /routed: solo una sección tabs de primer nivel/.test(m)));
});

test('aceptación: el modal con dirección se abre por URL y atrás lo cierra; la pestaña routed tiene la suya', () => {
  const ws = overlayWorkspace();
  const plans = acceptancePlan(buildAppModel({ root: ws, appDir: appDir(ws) }));
  const list = plans.find((p) => p.page === 'catalog/product-list');
  const find = (plan, title) => plan.cases.find((c) => c.title === title);
  assert.deepEqual(find(list, '«Vista rápida» abre el modal').steps.slice(1), [{ press: 'Vista rápida', scope: 'page', row: true }, { dialog: 'Vista rápida' }, { path: '/catalog/preview/p-1' }]);
  assert.deepEqual(find(list, 'atrás cierra el modal «Vista rápida»').steps.slice(-3), [{ back: true }, { dialogClosed: true }, { path: '/catalog' }]);
  assert.deepEqual(find(list, 'el modal «Vista rápida» se abre desde su dirección').steps, [{ goto: '/catalog/preview/p-1' }, { dialog: 'Vista rápida' }]);
  const detail = plans.find((p) => p.page === 'catalog/product-detail');
  assert.deepEqual(find(detail, 'la pestaña «Notas» muestra lo suyo').steps.slice(1, 3), [{ selectTab: 'Notas' }, { path: '/catalog/1/notes' }]);
  assert.deepEqual(find(detail, 'la pestaña «Notas» se abre desde su dirección').steps.slice(0, 2), [{ goto: '/catalog/1/notes' }, { tabSelected: 'Notas' }]);
});
