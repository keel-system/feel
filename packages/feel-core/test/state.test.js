// DSL 0.2, estado de cliente declarado (D8): state, acciones set/add/remove, badge y colecciones con source.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { loadApp } from '../src/lib/app.js';
import { validateApp } from '../src/lib/validate-app.js';
import { acceptanceFiles, acceptancePlan, buildAppModel, designSnapshot, diffDesign, emptyValue, readState, stateChange, stateType } from '../src/gen/index.js';
import { appDir, editYaml, feel, pageFile, workspace, writeYamlFile } from './helpers.js';

const run = (ws) => validateApp(loadApp(appDir(ws)), { root: ws });
const messages = (items, id) => items.filter((i) => i.id === id).map((i) => i.message);
const manifest = (ws) => path.join(appDir(ws), 'app.feel.yaml');
const moduleFile = (ws, module) => path.join(appDir(ws), 'modules', module, 'module.feel.yaml');

const CONTRACT = `openapi: 3.1.0
info: { title: catalog, version: 1.0.0 }
paths:
  /products:
    get: { operationId: listProducts, responses: { "200": { description: ok, content: { application/json: { schema: { type: array, items: { $ref: "#/components/schemas/Product" } }, example: [{ id: p-1, name: Desk lamp, price: 30 }, { id: p-2, name: Notebook, price: 4 }] } } } } }
  /orders:
    post: { operationId: createOrder, requestBody: { content: { application/json: { schema: { type: object, properties: { lines: { type: array } } } } } }, responses: { "201": { description: ok } } }
components:
  schemas:
    Product: { type: object, properties: { id: { type: string }, name: { type: string }, price: { type: number } } }
`;

const CART = { id: 'cart', persist: 'local', shape: { items: [{ productId: 'string', name: 'string', price: 'number', quantity: 'number' }], note: 'string' } };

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
      empty: 'Sin productos',
      actions: [{ label: 'Carrito', kind: 'navigate', to: 'shop/cart', badge: 'state.cart.items.length' }],
      rowActions: [
        {
          label: 'Añadir',
          kind: 'add',
          to: 'state.cart.items',
          key: 'productId',
          value: { productId: 'item.id', name: 'item.name', price: 'item.price', quantity: 1 }
        }
      ]
    }
  ]
};

const CART_PAGE = {
  page: 'cart',
  title: 'Carrito',
  status: 'ready',
  route: '/cart',
  sections: [
    {
      id: 'lines',
      type: 'table',
      source: 'state.cart.items',
      columns: [{ field: 'name', label: 'Producto' }, { field: 'quantity', label: 'Cantidad' }],
      empty: 'Tu carrito está vacío',
      actions: [
        { label: 'Vaciar', kind: 'set', to: 'state.cart.items', visible: { when: 'state.cart.items', empty: false } },
        { label: 'Pedir', kind: 'operation', operation: 'catalog.createOrder', params: { lines: 'state.cart.items' }, on: { success: { toast: 'Pedido hecho' } } }
      ],
      rowActions: [{ label: 'Quitar', kind: 'remove', to: 'state.cart.items', key: 'productId', value: 'item.productId' }]
    }
  ]
};

function stateWorkspace({ list = LIST, cart = CART_PAGE, state = [CART] } = {}) {
  const ws = workspace();
  fs.writeFileSync(path.join(ws, 'contracts', 'catalog', 'openapi.yaml'), CONTRACT);
  for (const args of [['add', 'module', 'shop'], ['add', 'page', 'shop/cart', '--route', '/cart']]) {
    const { status, out } = feel(ws, ...args);
    assert.equal(status, 0, out);
  }
  editYaml(manifest(ws), (data) => {
    data.feel = '0.2';
    if (state) data.state = state;
  });
  writeYamlFile(pageFile(ws, 'catalog', 'product-list'), list);
  writeYamlFile(pageFile(ws, 'shop', 'cart'), cart);
  return ws;
}

test('la forma del estado: tipos, valores vacíos, lecturas y cambios', () => {
  const states = [{ id: 'cart', scope: 'app', module: null, persist: 'none', shape: stateType(CART.shape) }];
  assert.deepEqual(emptyValue(states[0].shape), { items: [], note: '' });
  assert.deepEqual(readState(states, 'catalog', 'state.cart.items.length').type, { type: 'number' });
  assert.equal(readState(states, 'catalog', 'state.cart.items.length').length, true);
  assert.match(readState(states, 'catalog', 'state.cart.lines').error, /«lines» no es un campo de state\.cart/);
  assert.match(readState(states, 'catalog', 'state.wishlist.items').error, /state\.wishlist no está declarado/);
  const own = [{ ...states[0], scope: 'module', module: 'shop' }];
  assert.match(readState(own, 'catalog', 'state.cart.items').error, /es del módulo «shop»/);
  assert.equal(readState(own, 'shop', 'state.cart.items').error, undefined);
  assert.equal(stateChange(states, null, { kind: 'add', to: 'state.cart.items', key: 'productId', value: 'x' }).element.type, 'object');
  assert.match(stateChange(states, null, { kind: 'add', to: 'state.cart.note', value: 'x' }).error, /no es una lista/);
  assert.match(stateChange(states, null, { kind: 'remove', to: 'state.cart.items', value: 'x' }).error, /necesita key/);
  assert.match(stateChange(states, null, { kind: 'add', to: 'state.cart.items', key: 'sku', value: 'x' }).error, /«sku» no es un campo/);
  assert.equal(stateChange(states, null, { kind: 'navigate', to: 'a/b' }), null);
});

test('un carrito declarado valida; el modelo lo lleva con las páginas que lo usan', () => {
  const ws = stateWorkspace();
  const report = run(ws);
  assert.deepEqual(report.errors, []);
  for (const id of ['CHK-STATE', 'CHK-STATE-SERVER', 'CHK-COLUMN-FIELD']) assert.deepEqual(messages(report.warnings, id), []);
  const model = buildAppModel({ root: ws, appDir: appDir(ws) });
  assert.deepEqual(model.state.map((s) => [s.id, s.scope, s.persist]), [['cart', 'app', 'local']]);
  assert.deepEqual(model.page('catalog/product-list').states, ['cart']);
  assert.deepEqual(model.page('shop/cart').states, ['cart']);
});

test('REF-STATE, CHK-STATE y CHK-STATE-SERVER; source con operation es SCHEMA', () => {
  const list = structuredClone(LIST);
  const section = list.sections[0];
  section.actions.push(
    { label: 'Contar', kind: 'navigate', to: 'shop/cart', badge: 'state.cart.items' },
    { label: 'Nota', kind: 'set', to: 'state.cart.note', value: 3 },
    { label: 'Otra', kind: 'add', to: 'state.wishlist.items', value: 'x' }
  );
  section.rowActions.push({ label: 'Sin clave', kind: 'add', to: 'state.cart.items', value: { sku: 'item.id' } });
  section.visible = { when: 'state.cart.missing', empty: true };
  section.params = { q: 'state.cart.note' };
  const cart = structuredClone(CART_PAGE);
  cart.sections[0].columns.push({ field: 'color', label: 'Color' });
  cart.sections.push({ id: 'note', type: 'list', source: 'state.cart.note', item: { title: 'x' }, empty: 'Nada' });
  const report = run(stateWorkspace({ list, cart, state: [CART, { id: 'seen', shape: { products: [{ id: 'string', name: 'string', price: 'number' }] } }] }));
  const refs = messages(report.errors, 'REF-STATE');
  for (const pattern of [
    /actions\.Otra\.to: state\.wishlist no está declarado/,
    /rowActions\.Sin clave\.value\.sku: no es un campo de los elementos de state\.cart\.items/,
    /products\.visible: «state\.cart\.missing» «missing» no es un campo de state\.cart/,
    /note\.source: state\.cart\.note es un string, no una lista/
  ]) {
    assert.ok(refs.some((m) => pattern.test(m)), `${pattern}\n${refs.join('\n')}`);
  }
  const exprs = messages(report.errors, 'REF-EXPR');
  assert.ok(exprs.some((m) => /products\.params\.q: «state\.cart\.note» una lectura no depende del estado de cliente/.test(m)), exprs.join('\n'));
  const checks = messages(report.warnings, 'CHK-STATE');
  for (const pattern of [/actions\.Contar\.badge: state\.cart\.items es una lista: un badge muestra un número/, /actions\.Nota\.value: «3» no es un string/]) {
    assert.ok(checks.some((m) => pattern.test(m)), `${pattern}\n${checks.join('\n')}`);
  }
  assert.deepEqual(messages(report.warnings, 'CHK-COLUMN-FIELD'), ['sections.lines.columns.color: «color» no está en los elementos de state.cart.items']);
  assert.deepEqual(messages(report.warnings, 'CHK-STATE-SERVER'), [
    'state.seen.products[]: sus campos (id, name, price) son los de la respuesta de catalog.listProducts: lo que da el servidor es de su lectura (la caché), no del estado de cliente'
  ]);

  const mixed = structuredClone(CART_PAGE);
  mixed.sections[0].operation = 'catalog.listProducts';
  assert.ok(run(stateWorkspace({ cart: mixed })).errors.some((e) => e.id === 'SCHEMA'));
  const form = structuredClone(CART_PAGE);
  form.sections.push({ id: 'f', type: 'form', source: 'state.cart.items', fields: [{ name: 'x' }] });
  assert.ok(run(stateWorkspace({ cart: form })).errors.some((e) => e.id === 'SCHEMA'));
});

test('el estado de un módulo solo vale en él; un id repetido es CHK-STATE', () => {
  const ws = stateWorkspace({ state: null });
  editYaml(moduleFile(ws, 'shop'), (data) => {
    data.state = [CART];
  });
  const refs = messages(run(ws).errors, 'REF-STATE');
  assert.ok(refs.length && refs.every((m) => /state\.cart es del módulo «shop»/.test(m)), refs.join('\n'));
  assert.ok(refs.some((m) => m.startsWith('sections.products.rowActions.Añadir.to')), refs.join('\n'));
  editYaml(manifest(ws), (data) => {
    data.state = [CART];
  });
  assert.deepEqual(messages(run(ws).errors, 'CHK-STATE'), ['state.cart: ya lo declara la app']);
});

test('evolución: cambiar un estado cambia las páginas que lo usan', () => {
  const ws = stateWorkspace();
  const before = designSnapshot(buildAppModel({ root: ws, appDir: appDir(ws) }));
  editYaml(manifest(ws), (data) => {
    data.state[0].persist = 'session';
  });
  const diff = diffDesign(before, designSnapshot(buildAppModel({ root: ws, appDir: appDir(ws) })));
  assert.equal(diff.app, true);
  assert.deepEqual(diff.pages.changed.map((p) => p.id).sort(), ['catalog/product-list', 'shop/cart']);
  assert.ok(diff.pages.changed.every((p) => p.other));
});

test('aceptación: añadir cuenta en el badge y se recuerda; lo añadido se ve, se quita y se vacía', () => {
  const ws = stateWorkspace();
  const model = buildAppModel({ root: ws, appDir: appDir(ws) });
  const plans = acceptancePlan(model);
  const list = plans.find((p) => p.page === 'catalog/product-list');
  const count = list.cases.find((c) => c.title === '«Añadir» suma uno en «Carrito» y lo recuerda al recargar');
  assert.ok(count, list.cases.map((c) => c.title).join('\n'));
  assert.deepEqual(count.steps.slice(1), [
    { press: 'Añadir', scope: 'page', row: true },
    { badge: 'Carrito', count: 1 },
    { reload: true },
    { badge: 'Carrito', count: 1 }
  ]);

  const cart = plans.find((p) => p.page === 'shop/cart');
  const titles = cart.cases.map((c) => c.title);
  // Vacío al cargar; «Vaciar» no se ve hasta que hay algo.
  assert.ok(cart.cases[0].steps.some((s) => s.text === 'Tu carrito está vacío'), JSON.stringify(cart.cases[0].steps));
  assert.ok(!cart.cases[0].steps.some((s) => s.action === 'Vaciar'));
  const shown = [{ goto: '/catalog' }, { press: 'Añadir', scope: 'page', row: true }, { press: 'Carrito', badged: true, scope: 'page' }, { path: '/shop/cart' }, { cell: 'Desk lamp' }];
  assert.deepEqual(cart.cases.find((c) => c.title === 'lo añadido en «catalog/product-list» se ve en «lines»')?.steps, shown, titles.join('\n'));
  assert.deepEqual(cart.cases.find((c) => c.title === '«Quitar» quita lo añadido')?.steps, [...shown, { press: 'Quitar', scope: 'page', row: true }, { text: 'Tu carrito está vacío', scope: 'page' }]);
  assert.deepEqual(cart.cases.find((c) => c.title === '«Vaciar» vacía «lines»')?.steps, [...shown, { press: 'Vaciar', scope: 'page', row: false }, { text: 'Tu carrito está vacío', scope: 'page' }]);

  const files = acceptanceFiles(model);
  const code = files.find((f) => f.path.endsWith('cart.accept.gen.ts')).content;
  assert.match(code, /import \{ action, badged, mocks, pageAsPlanned, toast \} from '\.\.\/feel\.gen';/);
  assert.match(code, /await badged\(page, "Carrito"\)\.click\(\);/);
  assert.match(files.find((f) => f.path.endsWith('product-list.accept.gen.ts')).content, /await expect\(badged\(page, "Carrito", 1\)\)\.toBeVisible\(\);/);
  const support = files.find((f) => f.path.endsWith('feel.gen.ts')).content;
  assert.match(support, /export const badged = \(scope: Page \| Locator, label: string, count\?: number\) => \{/);
  assert.ok(support.includes("new RegExp(`^${escaped(label)}${count === undefined ? '(\\\\s*\\\\d+)?' : `\\\\s*${count}`}$`)"), support);
});

test('un formulario que solo cambia el estado no necesita operación (OBL-FORM-OPERATION)', () => {
  const list = structuredClone(LIST);
  const form = {
    id: 'picker',
    type: 'form',
    fields: [{ name: 'name', label: 'Nombre', widget: 'input' }],
    actions: [{ label: 'Agregar', kind: 'add', to: 'state.cart.items', key: 'productId', value: { productId: 'form.name', name: 'form.name', price: 1, quantity: 1 } }]
  };
  list.sections.push(form);
  const report = run(stateWorkspace({ list }));
  assert.deepEqual(report.errors, []);
  assert.deepEqual(messages(report.pending, 'OBL-FORM-OPERATION'), []);
  form.actions = [{ label: 'Ayuda', kind: 'custom' }];
  assert.equal(messages(run(stateWorkspace({ list })).pending, 'OBL-FORM-OPERATION').length, 1);
});

test('F81: lo que añade un formulario se ve en el carrito, y una fila guardada se quita y se vacía', () => {
  const list = structuredClone(LIST);
  list.sections[0].rowActions = [];
  list.sections.push({
    id: 'picker',
    type: 'form',
    fields: [{ name: 'name', label: 'Nombre', widget: 'input', required: true }],
    actions: [{ label: 'Agregar', kind: 'add', to: 'state.cart.items', key: 'productId', value: { productId: 'form.name', name: 'form.name', price: 1, quantity: 1 } }]
  });
  const ws = stateWorkspace({ list });
  const plans = acceptancePlan(buildAppModel({ root: ws, appDir: appDir(ws) }));
  const casesOf = (id) => plans.find((p) => p.page === id).cases;
  const added = casesOf('catalog/product-list').find((c) => c.title === '«Agregar» añade lo elegido y se ve en «lines»');
  assert.ok(added, casesOf('catalog/product-list').map((c) => c.title).join('\n'));
  assert.deepEqual(added.steps.slice(-4), [{ press: 'Agregar', scope: 'page' }, { goto: '/shop/cart' }, { gone: 'Tu carrito está vacío' }, { text: 'Prueba name', scope: 'page' }]);
  const titles = casesOf('shop/cart').map((c) => c.title);
  for (const title of ['«Quitar» quita la fila guardada', '«Vaciar» vacía «lines»']) assert.ok(titles.includes(title), titles.join('\n'));
  assert.ok(casesOf('shop/cart').find((c) => c.title === '«Quitar» quita la fila guardada').steps.some((s) => s.store));
});

test('options.set (DSL 0.3): lo elegido rellena otros campos, y la aceptación lo busca en la lista a la que se añade (F113)', () => {
  const list = structuredClone(LIST);
  list.sections[0].rowActions = [];
  const field = { name: 'product', label: 'Producto', widget: 'radio', required: true, options: { operation: 'catalog.listProducts', value: 'id', label: 'name', set: { title: 'name' } } };
  list.sections.push({
    id: 'picker',
    type: 'form',
    fields: [field, { name: 'title', widget: 'hidden' }],
    actions: [{ label: 'Agregar', kind: 'add', to: 'state.cart.items', key: 'productId', value: { productId: 'form.product', name: 'form.title', price: 1, quantity: 1 } }]
  });
  const ws = stateWorkspace({ list });
  const report = run(ws);
  assert.deepEqual(report.errors, []);
  assert.deepEqual(messages(report.warnings, 'CHK-OPTIONS-SET'), []);
  assert.match(messages(report.warnings, 'CHK-DSL-VERSION').join('\n'), /fields\.product: usa options\.set, del DSL 0\.3/);
  const added = acceptancePlan(buildAppModel({ root: ws, appDir: appDir(ws) })).find((p) => p.page === 'catalog/product-list').cases.find((c) => c.title.startsWith('«Agregar» añade'));
  assert.deepEqual(added?.steps.slice(-2), [{ gone: 'Tu carrito está vacío' }, { text: 'Desk lamp', scope: 'page' }]);

  const failing = (change, level = 'errors') => {
    const bad = structuredClone(list);
    change(bad.sections[1].fields[0], bad.sections[1].fields);
    return messages(run(stateWorkspace({ list: bad }))[level], 'CHK-OPTIONS-SET').join('\n');
  };
  assert.match(failing((f) => { f.options.set = { size: 'name' }; }), /«size» no es otro campo del formulario/);
  assert.match(failing((f) => { f.options.set = { product: 'name' }; }), /«product» no es otro campo del formulario/);
  assert.match(failing((f) => { f.options.set = { title: 'size' }; }), /set\.title: «size» no está en las opciones que devuelve catalog\.listProducts/);
  assert.match(failing((_, fields) => { fields[1].widget = 'file'; }), /«title» es un file/);
  assert.match(failing((f) => { f.widget = 'multiselect'; }, 'warnings'), /un multiselect elige varias opciones/);
});

test('increment suma al elemento que ya está: validación, versión y aceptación', () => {
  const list = structuredClone(LIST);
  const add = list.sections[0].rowActions[0];
  add.increment = 'quantity';
  const ws = stateWorkspace({ list });
  assert.deepEqual(run(ws).errors, []);
  const cart = acceptancePlan(buildAppModel({ root: ws, appDir: appDir(ws) })).find((p) => p.page === 'shop/cart');
  const again = cart.cases.find((c) => c.title === 'añadirlo otra vez suma en «Cantidad»');
  assert.deepEqual(again?.steps.filter((s) => s.press === 'Añadir').length, 2, cart.cases.map((c) => c.title).join('\n'));
  assert.deepEqual(again.steps.at(-1), { cell: '2' });

  const failing = (change) => {
    const bad = structuredClone(list);
    change(bad.sections[0].rowActions[0]);
    return messages(run(stateWorkspace({ list: bad })).errors, 'REF-STATE').join('\n');
  };
  assert.match(failing((a) => { a.increment = 'name'; }), /increment: «name» no es un campo number/);
  assert.match(failing((a) => { delete a.key; }), /increment: solo vale en un add con key/);
  assert.match(failing((a) => { delete a.value.quantity; }), /increment: value no dice cuánto suma «quantity»/);

  editYaml(manifest(ws), (data) => {
    data.feel = '0.2';
  });
  assert.match(messages(run(ws).warnings, 'CHK-DSL-VERSION').join('\n'), /usa increment, del DSL 0\.3/);
});
