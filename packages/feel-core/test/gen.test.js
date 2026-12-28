import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  customReadOf,
  EXPRESSION_ROOTS,
  GENERATED_MANIFEST,
  acceptanceFiles,
  maestroFlows,
  acceptancePlan,
  applyMaterialize,
  buildAppModel,
  camelCase,
  createMockState,
  designSnapshot,
  diffDesign,
  fieldRules,
  gateDesign,
  kebabCase,
  mockRespond,
  parseExpression,
  parseParam,
  pascalCase,
  planMaterialize,
  resolveStack,
  sampleFromSchema,
  screensPlan,
  successResponse
} from '../src/gen/index.js';
import { appDir, editYaml, pageFile, workspace, writeYamlFile } from './helpers.js';

const here = path.dirname(fileURLToPath(import.meta.url));

/** Workspace listo para generar: tabla con borrado y formulario de alta en otro módulo. */
function readyWorkspace() {
  const ws = workspace();
  editYaml(path.join(appDir(ws), 'app.feel.yaml'), (app) => {
    // Un diseño 0.1: el login es una página cualquiera, sin auth (D1), y no bloquea --ready.
    app.feel = '0.1';
    app.routing = { layout: 'main', home: 'catalog/product-list', login: 'catalog/product-list' };
  });
  editYaml(path.join(appDir(ws), 'layouts', 'main.layout.feel.yaml'), (l) => {
    l.status = 'ready';
  });
  editYaml(path.join(appDir(ws), 'modules', 'catalog', 'module.feel.yaml'), (m) => {
    m.navigation = { label: 'Catálogo', order: 20, page: 'product-list' };
  });
  editYaml(pageFile(ws, 'catalog', 'product-list'), (p) => {
    p.status = 'ready';
    p.sections = [
      {
        id: 'products',
        type: 'table',
        operation: 'catalog.listProducts',
        columns: [{ field: 'name' }, { field: 'price', format: 'currency' }],
        empty: 'Aún no hay productos',
        rowActions: [
          {
            label: 'Borrar',
            kind: 'operation',
            operation: 'catalog.deleteProduct',
            params: { id: 'item.id' },
            confirm: '¿Borrar el producto?',
            on: { success: { reload: true } }
          }
        ]
      }
    ];
  });
  writeYamlFile(path.join(appDir(ws), 'modules', 'admin', 'module.feel.yaml'), {
    module: 'admin',
    basePath: '/admin',
    access: 'authenticated',
    roles: ['admin'],
    navigation: { label: 'Admin', order: 10 }
  });
  writeYamlFile(pageFile(ws, 'admin', 'product-new'), {
    page: 'product-new',
    status: 'ready',
    route: '/products/new',
    reference: { figma: 'https://www.figma.com/design/x?node-id=3-4' },
    sections: [
      {
        id: 'product-form',
        type: 'form',
        operation: 'catalog.createProduct',
        fields: [
          { name: 'name', label: 'Nombre', widget: 'input', validation: { maxLength: 80 } },
          { name: 'price', label: 'Precio', widget: 'input', type: 'number', validation: { min: 0 } }
        ],
        actions: [{ label: 'Guardar', kind: 'submit', style: 'btn-primary' }],
        on: { success: { navigate: 'catalog/product-list', toast: 'Guardado' }, error: { alert: 'No se pudo guardar' } }
      },
      { id: 'recent', type: 'table', operation: 'catalog.listProducts', columns: [{ field: 'name' }], empty: 'Nada' }
    ]
  });
  return ws;
}

test('naming: kebab, camel y Pascal desde cualquier forma', () => {
  assert.equal(pascalCase('product-list'), 'ProductList');
  assert.equal(camelCase('product-list'), 'productList');
  assert.equal(kebabCase('listProducts'), 'list-products');
  assert.equal(pascalCase('getHTTPStatus'), 'GetHttpStatus');
});

test('parseExpression: las siete raíces, rutas con punto y literales', () => {
  assert.equal(parseParam, parseExpression, 'parseParam es el nombre de 0.1');
  assert.deepEqual(parseExpression('item.id'), { source: 'item', name: 'id', path: ['id'] });
  assert.deepEqual(parseExpression('route.id'), { source: 'route', name: 'id', path: ['id'] });
  assert.deepEqual(parseExpression('item.category.name'), { source: 'item', name: 'category.name', path: ['category', 'name'] });
  for (const root of ['query', 'form', 'session', 'state', 'env']) assert.equal(parseExpression(`${root}.x`).source, root);
  assert.deepEqual(EXPRESSION_ROOTS, ['route', 'query', 'item', 'form', 'session', 'selection', 'state', 'env']);
  assert.deepEqual(parseExpression('draft'), { source: 'literal', value: 'draft' });
  assert.deepEqual(parseExpression('other.id'), { source: 'literal', value: 'other.id' });
  assert.deepEqual(parseExpression('item.'), { source: 'literal', value: 'item.' });
  assert.deepEqual(parseExpression(3), { source: 'literal', value: 3 });
});

test('fieldRules: required del contrato y tipo del widget', () => {
  const body = { properties: ['name', 'price'], required: ['name'] };
  assert.equal(fieldRules({ name: 'name' }, body).required, true);
  assert.equal(fieldRules({ name: 'price', type: 'number', validation: { min: 0 } }, body).min, 0);
  assert.equal(fieldRules({ name: 'active', widget: 'toggle' }).valueType, 'boolean');
});

test('buildAppModel: rutas, guardas, navegación, operaciones y piezas compartidas', () => {
  const ws = readyWorkspace();
  const model = buildAppModel({ root: ws, appDir: appDir(ws) });

  assert.deepEqual(model.modules.map((m) => m.name), ['admin', 'catalog']);
  const form = model.page('admin/product-new');
  assert.equal(form.path, '/admin/products/new');
  assert.equal(form.access, 'authenticated');
  assert.deepEqual(form.roles, ['admin']);
  assert.deepEqual(form.layout, { name: 'main', scope: 'app' });
  const rules = form.sections.find((s) => s.id === 'product-form').rules;
  assert.deepEqual(
    rules.map((r) => [r.name, r.required, r.valueType]),
    [
      ['name', true, 'string'],
      ['price', true, 'number']
    ]
  );

  assert.deepEqual(model.navigation.map((n) => [n.module, n.path]), [
    ['admin', '/admin/products/new'],
    ['catalog', '/catalog']
  ]);

  const del = model.operations.get('catalog.deleteProduct');
  assert.equal(del.kind, 'mutation');
  assert.deepEqual(del.pathParams, ['id']);
  assert.equal(model.operations.get('catalog.listProducts').kind, 'query');
  assert.deepEqual(model.operations.get('catalog.listProducts').usedBy.sort(), ['admin/product-new', 'catalog/product-list']);

  assert.ok(model.shared.includes('section:table'), 'la tabla la usan dos módulos');
  assert.ok(!model.shared.includes('section:form'), 'el formulario solo admin');
  assert.ok(!model.shared.includes('confirm'));
});

test('gateDesign: listo, no listo y aceptado a sabiendas', () => {
  const ws = readyWorkspace();
  const generator = { name: 'feel-test', supportedDsl: ['0.1', '0.2'] };
  assert.equal(gateDesign({ inputPath: 'shop', workspace: ws, generator }).ok, true);

  editYaml(pageFile(ws, 'catalog', 'product-list'), (p) => {
    p.status = 'draft';
  });
  const blocked = gateDesign({ inputPath: 'shop', workspace: ws, generator });
  assert.equal(blocked.ok, false);
  assert.ok(blocked.problems.some((l) => l.includes('RDY-STATUS')));
  const accepted = gateDesign({ inputPath: 'shop', workspace: ws, generator, acceptUnready: true });
  assert.equal(accepted.ok, true);
  assert.equal(accepted.accepted, true);

  assert.equal(gateDesign({ inputPath: 'shop', workspace: ws, generator: { ...generator, supportedDsl: ['9.9'] } }).ok, false);
  assert.equal(gateDesign({ inputPath: 'shop', workspace: os.tmpdir(), generator }).ok, false);
});

test('materialize: crea, respeta lo del agente, detecta conflictos y poda', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'feel-gen-'));
  const v1 = [
    { path: 'src/a.gen.ts', content: 'a1', owner: 'generator' },
    { path: 'src/old.gen.ts', content: 'old', owner: 'generator' },
    { path: 'src/view.tsx', content: 'seed', owner: 'agent' }
  ];
  const first = planMaterialize(v1, dir);
  assert.deepEqual(first.create, ['src/a.gen.ts', 'src/old.gen.ts', 'src/view.tsx']);
  applyMaterialize(first, v1, dir, { stamp: { generator: 'feel-test' } });
  assert.equal(JSON.parse(fs.readFileSync(path.join(dir, GENERATED_MANIFEST), 'utf8')).generator, 'feel-test');

  fs.writeFileSync(path.join(dir, 'src/view.tsx'), 'agent work');
  const v2 = [
    { path: 'src/a.gen.ts', content: 'a2', owner: 'generator' },
    { path: 'src/view.tsx', content: 'seed v2', owner: 'agent' }
  ];
  const second = planMaterialize(v2, dir);
  assert.deepEqual(second.update, ['src/a.gen.ts']);
  assert.deepEqual(second.seeded, ['src/view.tsx']);
  assert.deepEqual(second.reseeded, ['src/view.tsx'], 'la semilla cambió bajo el trabajo del agente');
  assert.deepEqual(second.prune, ['src/old.gen.ts']);
  applyMaterialize(second, v2, dir, { prune: true });
  assert.equal(fs.readFileSync(path.join(dir, 'src/a.gen.ts'), 'utf8'), 'a2');
  assert.equal(fs.readFileSync(path.join(dir, 'src/view.tsx'), 'utf8'), 'agent work');
  assert.equal(fs.existsSync(path.join(dir, 'src/old.gen.ts')), false);

  fs.writeFileSync(path.join(dir, 'src/a.gen.ts'), 'hand edit');
  const v3 = [{ ...v2[0], content: 'a3' }, v2[1]];
  const third = planMaterialize(v3, dir);
  assert.deepEqual(third.conflicts, ['src/a.gen.ts']);
  assert.deepEqual(planMaterialize(v3, dir, { force: true }).update, ['src/a.gen.ts']);
});

test('materialize: sin --prune se borra el huérfano intacto del generador; la semilla intacta del agente espera a --prune', () => {
  // Segunda corrida de offering: el frame de una sección eliminada seguía en accept/design-frames/ tras el refresh.
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'feel-gen-'));
  const v1 = [
    { path: 'accept/frames/old.png', content: 'frame', owner: 'generator' },
    { path: 'src/old.gen.ts', content: 'old', owner: 'generator' },
    { path: 'src/touched.gen.ts', content: 'gen', owner: 'generator' },
    { path: 'src/seed.tsx', content: 'seed', owner: 'agent' },
    { path: 'src/keep.gen.ts', content: 'keep', owner: 'generator' }
  ];
  applyMaterialize(planMaterialize(v1, dir), v1, dir);
  fs.writeFileSync(path.join(dir, 'src/touched.gen.ts'), 'a mano');
  const v2 = [v1[4]];
  const plan = planMaterialize(v2, dir);
  const result = applyMaterialize(plan, v2, dir);
  assert.deepEqual(result.removed, ['accept/frames/old.png', 'src/old.gen.ts']);
  assert.equal(fs.existsSync(path.join(dir, 'accept/frames')), false, 'y la carpeta que queda vacía');
  assert.equal(fs.readFileSync(path.join(dir, 'src/seed.tsx'), 'utf8'), 'seed');
  assert.equal(fs.readFileSync(path.join(dir, 'src/touched.gen.ts'), 'utf8'), 'a mano');
  const manifest = JSON.parse(fs.readFileSync(path.join(dir, GENERATED_MANIFEST), 'utf8'));
  assert.deepEqual(Object.keys(manifest.files).sort(), ['src/keep.gen.ts', 'src/seed.tsx', 'src/touched.gen.ts']);
  // Con --prune se va también la semilla sin tocar.
  assert.deepEqual(applyMaterialize(planMaterialize(v2, dir), v2, dir, { prune: true }).removed, ['src/seed.tsx']);
});

test('materialize: una semilla intacta se actualiza; una huérfana intacta se poda, tocada se conserva', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'feel-gen-'));
  const v1 = [
    { path: 'src/a.tsx', content: 'seed a1', owner: 'agent' },
    { path: 'src/b.tsx', content: 'seed b1', owner: 'agent' },
    { path: 'src/c.tsx', content: 'seed c1', owner: 'agent' }
  ];
  applyMaterialize(planMaterialize(v1, dir), v1, dir);
  fs.writeFileSync(path.join(dir, 'src/b.tsx'), 'agent b');
  fs.writeFileSync(path.join(dir, 'src/c.tsx'), 'agent c');

  const v2 = [{ ...v1[0], content: 'seed a2' }, v1[1]];
  const plan = planMaterialize(v2, dir);
  assert.deepEqual(plan.update, ['src/a.tsx']);
  assert.deepEqual(plan.seeded, ['src/b.tsx']);
  assert.deepEqual(plan.reseeded, [], 'la semilla de b no cambió');
  assert.deepEqual(plan.modifiedOrphans, ['src/c.tsx']);
  applyMaterialize(plan, v2, dir, { prune: true });
  assert.equal(fs.readFileSync(path.join(dir, 'src/a.tsx'), 'utf8'), 'seed a2');
  assert.equal(fs.readFileSync(path.join(dir, 'src/c.tsx'), 'utf8'), 'agent c');
  const manifest = JSON.parse(fs.readFileSync(path.join(dir, GENERATED_MANIFEST), 'utf8'));
  assert.equal(manifest.files['src/c.tsx'].owner, 'agent', 'un huérfano tocado sigue en el manifiesto');

  const v3 = [v2[0], { ...v1[1], content: 'seed b2' }];
  const again = planMaterialize(v3, dir);
  assert.deepEqual(again.reseeded, ['src/b.tsx']);
  applyMaterialize(again, v3, dir);
  assert.deepEqual(planMaterialize(v3, dir).reseeded, [], 'una semilla nueva se avisa una vez');
});

test('materialize: un archivo binario (Buffer) se escribe, se reconoce intacto y se actualiza', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'feel-gen-'));
  const png = (byte) => Buffer.from([0x89, 0x50, 0x4e, 0x47, 0xff, 0xfe, byte]);
  const v1 = [{ path: 'assets/icon.png', content: png(1), owner: 'agent' }];
  applyMaterialize(planMaterialize(v1, dir), v1, dir);
  assert.deepEqual(fs.readFileSync(path.join(dir, 'assets/icon.png')), png(1));
  assert.deepEqual(planMaterialize(v1, dir).unchanged, ['assets/icon.png'], 'bytes que no son UTF-8 válido, iguales');
  const v2 = [{ ...v1[0], content: png(2) }];
  assert.deepEqual(planMaterialize(v2, dir).update, ['assets/icon.png'], 'una semilla binaria intacta se actualiza');
  fs.writeFileSync(path.join(dir, 'assets/icon.png'), png(9));
  assert.deepEqual(planMaterialize(v2, dir).seeded, ['assets/icon.png'], 'la cambiada a mano se respeta');
});

test('evolución: secciones, páginas y rutas que cambian entre dos generaciones', () => {
  const ws = readyWorkspace();
  const model = () => buildAppModel({ root: ws, appDir: appDir(ws) });
  const before = designSnapshot(model());
  assert.equal(diffDesign(null, before).known, false);
  assert.equal(diffDesign(before, designSnapshot(model())).empty, true);

  editYaml(pageFile(ws, 'admin', 'product-new'), (p) => {
    p.route = '/products/create';
    p.sections = p.sections.filter((s) => s.id !== 'recent');
    p.sections[0].fields.push({ name: 'stock', label: 'Stock', widget: 'input', type: 'number' });
    p.sections.push({ id: 'help', type: 'content', content: 'Ayuda' });
  });
  editYaml(pageFile(ws, 'catalog', 'product-list'), (p) => {
    p.title = 'Todos los productos';
  });
  writeYamlFile(pageFile(ws, 'admin', 'product-edit'), {
    page: 'product-edit',
    status: 'ready',
    route: '/products/:id/edit',
    sections: [{ id: 'about', type: 'content', content: 'Editar' }]
  });
  const diff = diffDesign(before, designSnapshot(model()));
  assert.equal(diff.empty, false);
  assert.deepEqual(diff.pages.added, ['admin/product-edit']);
  const changed = Object.fromEntries(diff.pages.changed.map((c) => [c.id, c]));
  const edited = changed['admin/product-new'];
  assert.deepEqual(edited.path, { from: '/admin/products/new', to: '/admin/products/create' });
  assert.deepEqual(edited.sections.added, [{ where: 'sections.help', id: 'help', type: 'content' }]);
  assert.deepEqual(edited.sections.removed, [{ where: 'sections.recent', id: 'recent', type: 'table' }]);
  assert.deepEqual(edited.sections.changed.map((s) => s.id), ['product-form']);
  assert.equal(changed['catalog/product-list'].facets.title, true, 'cambió el título: ni ruta ni secciones');
});

test('resolveStack: lo persistido manda y lo que falta toma su default sin terminal', async () => {
  const questions = [
    { key: 'router', label: 'Router', options: [{ value: 'a', label: 'A' }, { value: 'b', label: 'B' }], default: 'a' },
    { key: 'forms', label: 'Forms', options: [{ value: 'x', label: 'X' }], default: 'x' }
  ];
  const { stack, asked } = await resolveStack({ questions, existing: { router: 'b' }, defaults: true });
  assert.deepEqual(stack, { router: 'b', forms: 'x' });
  assert.deepEqual(asked, ['forms']);
});

test('samples: lo que declara el contrato y, si no, un valor determinista del schema', () => {
  const doc = {
    components: {
      schemas: {
        Product: {
          allOf: [
            { type: 'object', properties: { id: { type: 'string' } } },
            { type: 'object', properties: { name: { type: 'string' }, price: { type: 'number' }, status: { enum: ['draft', 'live'] } } }
          ]
        }
      }
    }
  };
  const list = { type: 'array', items: { $ref: '#/components/schemas/Product' } };
  assert.deepEqual(sampleFromSchema(doc, list)[1], { id: '2', name: 'Name 2', price: 20.5, status: 'live' });
  assert.deepEqual(sampleFromSchema(doc, list), sampleFromSchema(doc, list));
  // Un campo de imagen da una imagen que se pinta (no «Image Url 1»); su id sigue siendo un id.
  const card = { type: 'object', properties: { imageUrl: { type: 'string' }, photo: { type: 'string' }, imageId: { type: 'string' } } };
  const sample = sampleFromSchema(doc, card);
  assert.ok(sample.imageUrl.startsWith('data:image/svg+xml,'));
  assert.ok(sample.photo.startsWith('data:image/svg+xml,'));
  assert.equal(sample.imageId, '1');
  const ok = (content) => ({ responses: { 400: { description: 'bad' }, 201: { description: 'ok', content } } });
  assert.deepEqual(successResponse(doc, ok({ 'application/json': { example: { id: 'x' } } })), { status: 201, body: { id: 'x' }, required: null });
  assert.deepEqual(successResponse(doc, ok({ 'application/json': { examples: { one: { value: [1] } } } })), { status: 201, body: [1], required: null });
  // Lo que el esquema garantiza de primer nivel: un sobre con `data` opcional no siempre lo trae.
  const envelope = { type: 'object', properties: { data: { type: 'array', items: { type: 'string' } }, total: { type: 'integer' } }, required: ['total'] };
  assert.deepEqual(successResponse(doc, ok({ 'application/json': { schema: envelope, example: { data: ['a'], total: 1 } } })).required, ['total']);
  assert.deepEqual(successResponse(doc, { responses: { 204: { description: 'gone' } } }), { status: 204, body: null });
});

test('mocks con estado: alta, borrado, edición, detalle y escenarios forzados', () => {
  const state = createMockState({
    operations: [
      { method: 'GET', path: '/products', success: { status: 200, body: { items: [{ id: 'p-1', name: 'Lamp' }, { id: 'p-2', name: 'Pen' }], total: 2 } } },
      { method: 'GET', path: '/products/{id}', success: { status: 200, body: { id: 'x', name: 'Sample', price: 1 } } },
      { method: 'GET', path: '/products/search', success: { status: 200, body: [{ id: 's-1', name: 'Found' }] } },
      { method: 'POST', path: '/products', success: { status: 201, body: { id: 'x', name: 'Sample' } } },
      { method: 'PUT', path: '/products/{id}', success: { status: 200, body: { id: 'x', name: 'Sample' } } },
      { method: 'DELETE', path: '/products/{id}', success: { status: 204, body: null } }
    ]
  });
  const ask = (method, pathname, body) => mockRespond(state, { method, pathname, body });
  const names = () => ask('GET', '/products').body.items.map((p) => p.name);

  assert.deepEqual(ask('GET', '/products/search').body, [{ id: 's-1', name: 'Found' }], 'un literal gana a {id}');
  assert.deepEqual(ask('GET', '/products/p-1').body, { id: 'p-1', name: 'Lamp', price: 1 }, 'la fila sobre el ejemplo');
  const created = ask('POST', '/products', { name: 'Desk' });
  assert.equal(created.status, 201);
  assert.deepEqual(names(), ['Lamp', 'Pen', 'Desk']);
  ask('PUT', '/products/p-2', { name: 'Pencil' });
  ask('DELETE', '/products/p-1');
  assert.deepEqual(names(), ['Pencil', 'Desk']);
  assert.equal(ask('GET', '/products').body.total, 2, 'el sobre conserva el resto del ejemplo');

  state.scenarios.set('GET /products', { status: null, empty: true });
  assert.deepEqual(ask('GET', '/products').body.items, []);
  state.scenarios.set('DELETE /products/{id}', { status: 500, empty: false });
  assert.equal(ask('DELETE', '/products/p-2').status, 500);
  assert.equal(ask('GET', '/nope').status, 404);
});

test('aceptación: casos de cada página derivados del spec', () => {
  const ws = readyWorkspace();
  editYaml(path.join(ws, 'contracts', 'catalog', 'openapi.yaml'), (doc) => {
    doc.paths['/products'].get.responses['200'] = {
      description: 'ok',
      content: { 'application/json': { example: { items: [{ id: 'p-1', name: 'Lamp', price: 10 }] } } }
    };
  });
  const model = buildAppModel({ root: ws, appDir: appDir(ws) });
  const plans = acceptancePlan(model);
  const list = plans.find((p) => p.page === 'catalog/product-list');
  const form = plans.find((p) => p.page === 'admin/product-new');
  const titles = (plan) => plan.cases.map((c) => c.title);

  const firstName = 'Lamp';
  const load = list.cases[0].steps;
  assert.ok(load.some((s) => s.cell === firstName), 'la primera fila de la tabla');
  assert.ok(titles(list).includes('«products» vacía muestra su estado vacío'));
  assert.ok(titles(list).includes('«products» con error del servidor lo avisa'));

  const del = list.cases.find((c) => c.title === '«Borrar» se ejecuta');
  assert.deepEqual(del.steps.slice(1, 3), [{ press: 'Borrar', scope: 'page', row: true }, { confirm: '¿Borrar el producto?' }]);
  assert.ok(del.steps.some((s) => s.gone === firstName), 'recargar quita la fila borrada');
  const delError = list.cases.find((c) => c.title === '«Borrar» con error del servidor lo avisa');
  assert.deepEqual(delError.mocks, [{ operation: 'DELETE /products/{id}', status: 500 }]);

  assert.ok(titles(form).includes('un anónimo no entra'));
  assert.ok(form.cases.filter((c) => c.title !== 'un anónimo no entra').every((c) => c.signIn?.roles[0] === 'admin'));
  const submit = form.cases.find((c) => c.title === '«product-form» se envía');
  assert.ok(submit.steps.some((s) => s.fill === 'Precio' && s.value === '1'));
  assert.ok(submit.steps.some((s) => s.toast === 'Guardado'));
  assert.ok(submit.steps.some((s) => s.path === '/catalog'));
  const required = form.cases.find((c) => c.title.startsWith('«product-form» no se envía sin'));
  assert.ok(required.steps.some((s) => s.invalid === 'Nombre'), 'nombre es obligatorio por el contrato');

  const files = acceptanceFiles(model, { header: '// gen\n' }).map((f) => f.path);
  assert.ok(files.includes('accept/catalog/product-list.accept.gen.ts'));
  assert.ok(files.includes('accept/mock-server.mjs'));
  assert.ok(files.includes('accept/mocks.gen.json'));

  // Capturas para la verificación visual: una por página, con su frame de Figma, y el índice por unidad.
  const screens = screensPlan(model, plans);
  const shot = screens.find((s) => s.id === 'admin/product-new');
  assert.deepEqual(shot.signIn, { roles: ['admin'], permissions: [] });
  assert.equal(shot.figma, 'https://www.figma.com/design/x?node-id=3-4');
  assert.equal(shot.file, 'accept/design-screens/admin/product-new.png');
  const index = JSON.parse(acceptanceFiles(model).find((f) => f.path === 'accept/design-screens.gen.json').content);
  assert.ok(index.screens.some((s) => s.unit === 'layout app/main' && s.screen?.startsWith('accept/design-screens/')), 'un layout se verifica en una página que lo usa');
  assert.equal(index.screens.find((s) => s.unit === 'page admin/product-new').module, 'admin');
  assert.equal(index.screens.find((s) => s.unit === 'layout app/main').module, null, 'los layouts de la app son del shell');

  // Un dialecto (otra plataforma) escribe a su modo los pasos que quiera, omite los que no tienen equivalente, deja
  // fuera casos enteros, importa lo que exporta su adaptador y fija el ancho de las capturas.
  const dialect = {
    screenWidth: 400,
    adapter: ['seeField'],
    skipCase: (c) => c.title === 'un anónimo no entra',
    step: (step, scope) => (step.field ? `await seeField(${scope}, ${JSON.stringify(step.field)});` : step.columnheader ? null : undefined)
  };
  const own = acceptanceFiles(model, { dialect });
  const code = own.find((f) => f.path === 'accept/admin/product-new.accept.gen.ts').content;
  assert.match(code, /await seeField\(page, "Nombre"\);/);
  assert.match(code, /import \{ [^}]*seeField[^}]* \} from '\.\.\/adapter';/);
  assert.doesNotMatch(code, /columnheader|un anónimo no entra/);
  assert.match(code, /await page\.goto\("\/admin\/products\/new"\);/, 'lo demás, como en la web');
  assert.equal(JSON.parse(own.find((f) => f.path === 'accept/design-screens.gen.json').content).width.default, 400);
  assert.match(own.find((f) => f.path === 'accept/design-screens.gen.ts').content, /FEEL_SCREEN_WIDTH \?\? 400\)/);
});

test('evolución de contratos: provisional → real, operaciones cambiadas y páginas afectadas', () => {
  const snap = (provisional, operations) => ({ app: 'a', navigation: 'n', modules: {}, layouts: {}, pages: {}, contracts: { reviews: { provisional, operations } } });
  const before = snap(true, {
    listReview: { hash: 'h1', usedBy: ['catalog/product-list'] },
    createReview: { hash: 'h2', usedBy: ['catalog/product-list'] }
  });
  const after = snap(false, {
    listReview: { hash: 'h1b', usedBy: ['catalog/product-list'] },
    publishReview: { hash: 'h3', usedBy: ['catalog/product-list', 'admin/moderation'] }
  });
  const diff = diffDesign(before, after);
  assert.equal(diff.empty, false);
  assert.deepEqual(diff.contracts, [
    {
      service: 'reviews',
      status: { from: 'provisional', to: 'real' },
      operations: {
        added: [{ id: 'publishReview', pages: ['admin/moderation', 'catalog/product-list'] }],
        removed: [{ id: 'createReview', pages: ['catalog/product-list'] }],
        changed: [{ id: 'listReview', pages: ['catalog/product-list'] }]
      }
    }
  ]);
  assert.deepEqual(diffDesign(after, after).contracts, []);
  assert.equal(diffDesign({ ...after, contracts: undefined }, after).contracts.length, 0, 'una foto anterior sin contratos no compara');
});

test('customReadOf: qué lee un custom, sin saber quién lo pinta', () => {
  const op = (kind, body) => ({ kind, success: { body } });
  const operations = new Map([
    ['s.list', op('query', { items: [{ id: 1 }], total: 1 })],
    ['s.record', op('query', { id: 1, tags: ['a'] })],
    ['s.save', op('mutation', { id: 1 })]
  ]);
  const read = (extra) => customReadOf(operations, { id: 'x', type: 'custom', ...extra });
  assert.equal(read({ operation: 's.list' }).rows, true);
  assert.equal(read({ operation: 's.record' }).rows, false, 'un registro con una lista dentro es un registro');
  assert.equal(read({ operation: 's.record', empty: 'Sin etiquetas' }).rows, true, 'con estado vacío, su lista son las filas');
  assert.equal(read({ operation: 's.save' }), null, 'una escritura no es una lectura');
  assert.equal(read({}), null);
  assert.equal(customReadOf(operations, { type: 'table', operation: 's.list' }), null);
});

test('gen/ es neutral: no nombra frameworks ni librerías de interfaz', () => {
  const dir = path.join(here, '..', 'src', 'gen');
  const banned = /\b(react|angular|astro|vue|svelte|tailwind|zustand|tanstack|ngrx|jsx|tsx)\b/i;
  // Los estilos sí son de todos los generadores web: @feel-system/ui es CSS sobre Tailwind (gen/code los explica).
  const styles = /\btailwind\b/gi;
  for (const file of fs.readdirSync(dir, { recursive: true }).filter((f) => f.endsWith('.js'))) {
    const shared = file.split(path.sep)[0] === 'code';
    const text = fs.readFileSync(path.join(dir, file), 'utf8');
    const hit = text
      .split('\n')
      .find((line) => banned.test(shared ? line.replace(styles, '') : line) && !line.includes('Regla: nada de este directorio'));
    assert.equal(hit, undefined, `${file}: ${hit}`);
  }
});

test('servidor de mocks: un parámetro de ruta sin rellenar no encuentra su operación (F65)', () => {
  const state = createMockState({ operations: [{ method: 'POST', path: '/items/{id}/touch', success: { status: 204, body: null } }] });
  const touch = (id) => mockRespond(state, { method: 'POST', pathname: `/items/${id}/touch` }).status;
  assert.equal(touch('i1'), 204);
  for (const id of ['%7Bid%7D', '{id}', 'undefined']) assert.equal(touch(id), 404, id);
});

test('maestro: un flujo por caso traducible, con el servidor de mocks por script y sin nombrar plataforma', async () => {
  const { parseAllDocuments } = await import('yaml');
  const ws = readyWorkspace();
  const model = buildAppModel({ root: ws, appDir: appDir(ws) });
  const { files, skipped } = maestroFlows(model, { appId: 'com.example.shop', link: (p) => `shop://${p.slice(1)}`, labels: { next: 'Next', confirm: 'OK' }, header: '# gen\n' });
  const flows = files.filter((f) => /^\.maestro\/[^/]+\/[^/]+\/\d\d-.+\.yaml$/.test(f.path));
  const total = acceptancePlan(model).flatMap((p) => p.cases.filter((c) => !c.web)).length;
  assert.equal(flows.length + skipped.length, total, 'cada caso es un flujo o se dice por qué no');
  for (const flow of flows) {
    const docs = parseAllDocuments(flow.content);
    assert.equal(docs.length, 2, flow.path);
    assert.ok(docs.every((d) => d.errors.length === 0), flow.path);
    assert.equal(docs[0].toJSON().appId, 'com.example.shop');
    const commands = docs[1].toJSON();
    assert.deepEqual(commands[0], { launchApp: { clearState: true } });
    assert.equal(commands[1].runScript.env.ACTION, 'reset');
    assert.ok(commands.some((c) => c.openLink?.startsWith('shop://')), flow.path);
  }
  // Los selectores son regex: el texto va escapado.
  assert.ok(flows.every((f) => !/tapOn: "[^"]*[^\]\([^"]*"/.test(f.content)));
  assert.ok(skipped.every((s) => s.page && s.case && s.why));
  assert.ok(files.some((f) => f.path === '.maestro/scripts/mocks.js' && f.content.startsWith('// gen') && /http\.post\(base \+ paths\[ACTION\]/.test(f.content)));
  assert.match(files.find((f) => f.path === '.maestro/config.yaml').content, /flows:\n {2}- "\*\/\*\/\*"/);
});

test('materialize: la poda borra también las carpetas que deja vacías, sin tocar las que siguen en uso', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'feel-gen-'));
  const v1 = [
    { path: 'public/feel-media/catalog/a.jpg', content: 'a', owner: 'generator' },
    { path: 'public/robots.txt', content: 'r', owner: 'generator' }
  ];
  applyMaterialize(planMaterialize(v1, dir), v1, dir);
  const v2 = [{ path: 'public/robots.txt', content: 'r', owner: 'generator' }];
  applyMaterialize(planMaterialize(v2, dir), v2, dir, { prune: true });
  assert.equal(fs.existsSync(path.join(dir, 'public/feel-media')), false);
  assert.equal(fs.existsSync(path.join(dir, 'public/robots.txt')), true);
});

test('byMatchPrecedence deja lo literal antes que el parámetro aunque haya rutas de otra longitud por medio', async () => {
  const { byMatchPrecedence } = await import('../src/gen/code/api.js');
  const paths = ['/products/{id}', '/products', '/categories', '/products/{id}/reviews', '/products/search', '/media'];
  for (let turn = 0; turn < paths.length; turn++) {
    const sorted = [...paths.slice(turn), ...paths.slice(0, turn)].map((path) => ({ path })).sort(byMatchPrecedence).map((op) => op.path);
    assert.ok(sorted.indexOf('/products/search') < sorted.indexOf('/products/{id}'), sorted.join(' '));
  }
});

test('ejemplos por parámetros (x-feel-params): el contrato los declara, los mocks eligen el que casa y validate avisa', async () => {
  const { successResponse } = await import('../src/gen/samples.js');
  const { mocksFile } = await import('../src/gen/code/api.js');
  const examples = {
    general: { value: [{ code: 'g', label: 'General' }] },
    desk: { 'x-feel-params': { kind: 'desk' }, value: [{ code: 'd', label: 'Desk' }] },
    deskBig: { 'x-feel-params': { kind: 'desk', size: 2 }, value: [{ code: 'd2', label: 'Big desk' }] }
  };
  const operation = { responses: { 200: { content: { 'application/json': { examples } } } } };
  const success = successResponse({}, operation);
  assert.deepEqual(success.body, [{ code: 'g', label: 'General' }], 'el general es el que no nombra parámetros');
  // El más concreto primero, y los valores como texto (así llegan en la ruta y en la query).
  assert.deepEqual(success.variants.map((v) => v.params), [{ kind: 'desk', size: '2' }, { kind: 'desk' }]);
  assert.equal(successResponse({}, { responses: { 200: { content: { 'application/json': { example: [] } } } } }).variants, undefined);

  // El servidor de mocks: una colección y un detalle, por query y por ruta.
  const state = createMockState({
    operations: [
      { method: 'GET', path: '/options', success },
      { method: 'GET', path: '/things/{code}', success: { status: 200, body: { name: 'Any' }, variants: [{ params: { code: 'lamp' }, body: { name: 'Lamp' } }] } }
    ]
  });
  const ask = (pathname, query) => mockRespond(state, { method: 'GET', pathname, query }).body;
  assert.deepEqual(ask('/options', { kind: 'desk' }), [{ code: 'd', label: 'Desk' }]);
  assert.deepEqual(ask('/options', { kind: 'desk', size: '2' }), [{ code: 'd2', label: 'Big desk' }]);
  assert.deepEqual(ask('/options', { kind: 'floor' }), [{ code: 'g', label: 'General' }], 'sin ejemplo para él, el general');
  assert.deepEqual(ask('/options', {}), [{ code: 'g', label: 'General' }]);
  assert.deepEqual(ask('/things/lamp'), { name: 'Lamp' });
  assert.deepEqual(ask('/things/pen'), { name: 'Any' });

  // Los mocks del navegador: el handler lee los parámetros de la petición solo si hay ejemplos por parámetros.
  const op = (id, at, more) => ({ method: 'GET', path: at, operationId: id, success: more });
  const file = mocksFile({ name: 'shop' }, 'catalog', [op('listOptions', '/options', success), op('listPlain', '/plain', { status: 200, body: [] })]).content;
  assert.match(file, /const paramsOf = /);
  assert.ok(file.includes(`if (matches(at, { kind: 'desk', size: '2' })) return HttpResponse.json(`), file);
  assert.ok(file.indexOf(`size: '2'`) < file.indexOf(`if (matches(at, { kind: 'desk' }))`), 'el más concreto se prueba antes');
  assert.match(file, /apiUrl\('\/plain'\), \(\) =>/);
  assert.doesNotMatch(mocksFile({ name: 'shop' }, 'catalog', [op('listPlain', '/plain', { status: 200, body: [] })]).content, /paramsOf/);
});
