// DSL 0.2, formularios avanzados (D3): campos compuestos (group, repeater), combobox con búsqueda, multiselect,
// daterange y el prellenado de una edición (defaults).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { loadApp } from '../src/lib/app.js';
import { validateApp } from '../src/lib/validate-app.js';
import { acceptanceLabels, acceptancePlan, buildAppModel, byteSize, fieldRules, formFields, pageAddresses, remoteParam } from '../src/gen/index.js';
import { appDir, pageFile, workspace, writeYamlFile } from './helpers.js';

const run = (ws) => validateApp(loadApp(appDir(ws)), { root: ws });
const messages = (items, id) => items.filter((i) => i.id === id).map((i) => i.message);

// El contrato de catalog con un cuerpo anidado, una lectura de un producto y una búsqueda.
const CONTRACT = `openapi: 3.1.0
info: { title: catalog, version: 1.0.0 }
paths:
  /products:
    get: { operationId: listProducts, responses: { "200": { description: ok, content: { application/json: { schema: { type: array, items: { $ref: "#/components/schemas/Product" } }, example: [{ id: p-1, name: Lamp }] } } } } }
  /products/search:
    get:
      operationId: searchProducts
      parameters: [{ name: q, in: query, schema: { type: string } }]
      responses: { "200": { description: ok, content: { application/json: { schema: { type: array, items: { $ref: "#/components/schemas/Product" } }, example: [{ id: p-1, name: Lamp }] } } } }
  /categories:
    get: { operationId: listCategories, responses: { "200": { description: ok, content: { application/json: { schema: { type: array }, example: [{ id: c-1, name: Lighting }] } } } } }
  /products/{id}:
    parameters: [{ name: id, in: path, required: true, schema: { type: string } }]
    get: { operationId: getProduct, responses: { "200": { description: ok, content: { application/json: { schema: { $ref: "#/components/schemas/Product" } } } } } }
    put:
      operationId: updateProduct
      requestBody: { required: true, content: { application/json: { schema: { $ref: "#/components/schemas/ProductInput" } } } }
      responses: { "200": { description: ok } }
components:
  schemas:
    ProductInput:
      type: object
      required: [name]
      properties:
        name: { type: string }
        tags: { type: array, items: { type: string, enum: [new, sale] } }
        size: { type: object, properties: { width: { type: number }, height: { type: number } } }
        variants: { type: array, items: { type: object, properties: { sku: { type: string } } } }
        period: { type: object, properties: { from: { type: string }, to: { type: string } } }
        relatedId: { type: string }
    Product:
      allOf:
        - { $ref: "#/components/schemas/ProductInput" }
        - { type: object, properties: { id: { type: string } } }
`;

const EDIT = {
  page: 'product-edit',
  title: 'Editar producto',
  status: 'ready',
  route: '/:id/edit',
  params: [{ name: 'id' }],
  sections: [
    {
      id: 'product-form',
      type: 'form',
      operation: 'catalog.updateProduct',
      params: { id: 'route.id' },
      defaults: { operation: 'catalog.getProduct', params: { id: 'route.id' } },
      fields: [
        { name: 'name', label: 'Nombre', widget: 'input', required: true },
        { name: 'tags', label: 'Etiquetas', widget: 'multiselect', options: [{ value: 'new', label: 'Novedad' }, { value: 'sale', label: 'Oferta' }] },
        {
          name: 'size',
          label: 'Medidas',
          widget: 'group',
          visible: { when: 'form.name', empty: false },
          fields: [
            { name: 'width', label: 'Ancho', widget: 'input', type: 'number' },
            { name: 'height', label: 'Alto', widget: 'input', type: 'number', visible: { when: 'form.size.width', empty: false } }
          ]
        },
        { name: 'variants', label: 'Variantes', widget: 'repeater', validation: { min: 1, max: 5 }, fields: [{ name: 'sku', label: 'SKU', widget: 'input', required: true }] },
        { name: 'period', label: 'Periodo', widget: 'daterange', required: true },
        { name: 'relatedId', label: 'Relacionado', widget: 'combobox', required: true, options: { search: 'catalog.searchProducts', value: 'id', label: 'name' } }
      ],
      actions: [{ label: 'Guardar', kind: 'submit' }],
      on: { success: { toast: 'Guardado' }, error: { alert: 'No se pudo guardar' } }
    }
  ]
};

function formsWorkspace(page = EDIT) {
  const ws = workspace();
  fs.writeFileSync(path.join(ws, 'contracts', 'catalog', 'openapi.yaml'), CONTRACT);
  writeYamlFile(pageFile(ws, 'catalog', 'product-edit'), page);
  return ws;
}

test('formFields: un group pone su nombre delante y hereda su visible; un repeater es un campo', () => {
  const [, , width, height, variants] = formFields(EDIT.sections[0].fields);
  assert.equal(width.name, 'size.width');
  assert.deepEqual(width.visible, { when: 'form.name', empty: false });
  assert.deepEqual(height.visible, { all: [{ when: 'form.name', empty: false }, { when: 'form.size.width', empty: false }] });
  assert.equal(variants.name, 'variants');
  assert.equal(formFields(EDIT.sections[0].fields).length, 7, 'el grupo no cuenta');
});

test('fieldRules: listas, filas y rangos', () => {
  const [, tags, , , variants, period, related] = formFields(EDIT.sections[0].fields);
  assert.equal(fieldRules(tags).valueType, 'list');
  const rows = fieldRules(variants);
  assert.deepEqual([rows.valueType, rows.min, rows.max], ['rows', 1, 5]);
  assert.deepEqual(rows.rows.map((r) => [r.name, r.required]), [['sku', true]]);
  assert.equal(fieldRules(period).valueType, 'daterange');
  assert.equal(fieldRules(related).valueType, 'string');
});

test('un formulario con campos compuestos, búsqueda y defaults valida', () => {
  const ws = formsWorkspace();
  const report = run(ws);
  assert.deepEqual(report.errors, []);
  const ids = new Set(report.warnings.map((w) => w.id));
  for (const id of ['CHK-FORM-FIELD', 'CHK-FORM-DEFAULTS', 'CHK-OPTIONS-SEARCH', 'CHK-CONDITION']) assert.ok(!ids.has(id), `${id}: ${messages(report.warnings, id).join('\n')}`);
});

test('schema: group y repeater piden fields; las filas llevan campos simples; search o operation', () => {
  const page = structuredClone(EDIT);
  const fields = page.sections[0].fields;
  delete fields[2].fields;
  fields[3].fields.push({ name: 'when', widget: 'daterange' });
  fields[0].fields = [{ name: 'x' }];
  fields[5].options = { value: 'id', label: 'name' };
  const ws = formsWorkspace(page);
  const schema = messages(run(ws).errors, 'SCHEMA');
  assert.ok(schema.some((m) => /fields\.2: must have required property 'fields'/.test(m)), schema.join('\n'));
  assert.ok(schema.some((m) => /fields\.3\.fields\.1\.widget: must be equal to one of the allowed values/.test(m)), schema.join('\n'));
  assert.ok(schema.some((m) => /fields\.0/.test(m)), 'un input no lleva fields');
  assert.ok(schema.some((m) => /fields\.5\.options/.test(m)), 'options sin operation ni search');
});

test('CHK-FORM-FIELD en campos anidados, CHK-OPTIONS-SEARCH, CHK-FORM-DEFAULTS y condiciones en filas', () => {
  const page = structuredClone(EDIT);
  const [form] = page.sections;
  form.fields[2].fields.push({ name: 'depth', label: 'Fondo', widget: 'input' });
  form.fields[3].fields.push({ name: 'color', label: 'Color', widget: 'input', visible: { when: 'form.name', eq: 'x' } });
  form.fields[5].options.search = 'catalog.listCategories';
  form.fields.push({ name: 'shelf', label: 'Estante', widget: 'select', options: { search: 'catalog.searchProducts', value: 'id', label: 'name' } });
  form.defaults = { operation: 'catalog.updateProduct', params: { id: 'route.id' } };
  const ws = formsWorkspace(page);
  const report = run(ws);
  const fields = messages(report.warnings, 'CHK-FORM-FIELD');
  assert.ok(fields.some((m) => /fields\.size\.depth: no está en el cuerpo/.test(m)), fields.join('\n'));
  assert.ok(fields.some((m) => /fields\.variants\.color: no está en el cuerpo/.test(m)), fields.join('\n'));
  const search = messages(report.warnings, 'CHK-OPTIONS-SEARCH');
  assert.ok(search.some((m) => /relatedId\.options\.search: catalog\.listCategories no tiene el parámetro de query q/.test(m)), search.join('\n'));
  assert.ok(search.some((m) => /shelf\.options\.search: options\.search solo vale en un combobox \(es select\)/.test(m)), search.join('\n'));
  assert.ok(messages(report.warnings, 'CHK-FORM-DEFAULTS').some((m) => /catalog\.updateProduct no es una lectura \(PUT\)/.test(m)));
  assert.ok(messages(report.warnings, 'CHK-CONDITION').some((m) => /variants\.fields\.color\.visible: una condición no vale en la fila de un repeater/.test(m)));
});

test('CHK-FORM-DEFAULTS: un campo que la lectura no trae empieza vacío', () => {
  const page = structuredClone(EDIT);
  page.sections[0].fields.push({ name: 'notes', label: 'Notas', widget: 'textarea' });
  const ws = formsWorkspace(page);
  const defaults = messages(run(ws).warnings, 'CHK-FORM-DEFAULTS');
  assert.ok(defaults.some((m) => /«notes» no está en la respuesta de catalog\.getProduct: empieza vacío/.test(m)), defaults.join('\n'));
});

test('el modelo usa las operaciones de búsqueda y de prellenado', () => {
  const ws = formsWorkspace();
  const model = buildAppModel({ root: ws, appDir: appDir(ws) });
  assert.deepEqual(model.operations.get('catalog.searchProducts').usedBy, ['catalog/product-edit']);
  assert.deepEqual(model.operations.get('catalog.getProduct').usedBy, ['catalog/product-edit']);
  const rules = model.page('catalog/product-edit').sections[0].rules.map((r) => r.name);
  assert.deepEqual(rules, ['name', 'tags', 'size.width', 'size.height', 'variants', 'period', 'relatedId']);
});

test('aceptación: prellenado, grupos, filas, búsqueda y rango', () => {
  const ws = formsWorkspace();
  const plan = acceptancePlan(buildAppModel({ root: ws, appDir: appDir(ws) })).find((p) => p.page === 'catalog/product-edit');
  const find = (title) => plan.cases.find((c) => c.title === title);

  // El nombre llega prellenado, así que el grupo se ve; las variantes del ejemplo son filas ya puestas.
  const load = find('muestra sus secciones con los datos').steps;
  assert.ok(load.some((s) => s.group === 'Medidas'));
  assert.ok(load.some((s) => s.group === 'Variantes'));
  assert.deepEqual(load.filter((s) => s.field).map((s) => s.field), ['Nombre', 'Etiquetas', 'Ancho', 'Alto', 'Periodo', 'Relacionado']);

  const rows = find('«Variantes» añade y quita filas').steps.slice(1);
  assert.deepEqual(rows.map((s) => Object.keys(s)[0]), ['addRow', 'group', 'removeRow', 'noGroup']);
  assert.match(rows[1].group, /^Variantes \d$/);

  // Enviar: los obligatorios prellenados no se tocan salvo el texto; el combobox ya trae valor.
  const sent = find('«product-form» se envía').steps.filter((s) => s.fill || s.addRow);
  assert.deepEqual(sent.map((s) => s.fill ?? `+${s.addRow}`), ['Nombre', 'Ancho', 'Alto']);

  // Sin prellenar: el rango y la búsqueda se rellenan, y la fila obligatoria se añade y se rellena dentro de su grupo.
  const blank = structuredClone(EDIT);
  delete blank.sections[0].defaults;
  const ws2 = formsWorkspace(blank);
  const plan2 = acceptancePlan(buildAppModel({ root: ws2, appDir: appDir(ws2) })).find((p) => p.page === 'catalog/product-edit');
  const steps = plan2.cases.find((c) => c.title === '«product-form» se envía').steps;
  assert.deepEqual(steps.find((s) => s.fill === 'Periodo'), { fill: 'Periodo', kind: 'range', value: '2026-01-15', to: '2026-01-20', scope: 'page' });
  assert.equal(steps.find((s) => s.fill === 'Relacionado').kind, 'search');
  const add = steps.findIndex((s) => s.addRow === 'Variantes');
  assert.deepEqual(steps[add + 1], { fill: 'SKU', kind: 'text', value: 'Prueba sku', within: 'Variantes 1', scope: 'page' });

  // «No se envía sin Nombre»: prellenado, la prueba lo vacía antes.
  const invalid = find('«product-form» no se envía sin «Nombre»').steps.slice(1);
  assert.deepEqual(invalid.map((s) => Object.keys(s)[0]), ['clear', 'press', 'invalid', 'focusedField']);
});

// D3b: asistente por pasos y cambios sin guardar.
const WIZARD = {
  page: 'product-edit',
  title: 'Nuevo producto',
  status: 'ready',
  route: '/new',
  sections: [
    {
      id: 'new-product',
      type: 'form',
      operation: 'catalog.updateProduct',
      params: { id: 'p-1' },
      unsaved: 'confirm',
      steps: [
        { id: 'basics', title: 'Datos', fields: ['name', 'size'] },
        { id: 'more', title: 'Más', fields: ['period'] }
      ],
      fields: [
        { name: 'name', label: 'Nombre', widget: 'input', required: true },
        { name: 'size', label: 'Medidas', widget: 'group', fields: [{ name: 'width', label: 'Ancho', widget: 'input', type: 'number' }] },
        { name: 'period', label: 'Periodo', widget: 'daterange', required: true }
      ],
      actions: [
        { label: 'Crear', kind: 'submit' },
        { label: 'Cancelar', kind: 'navigate', to: 'catalog/product-list' }
      ],
      on: { success: { toast: 'Creado' }, error: { alert: 'No se pudo crear' } }
    }
  ]
};

test('CHK-FORM-STEP: cada campo en un paso, y solo en uno; steps y unsaved solo en un formulario', () => {
  const page = structuredClone(WIZARD);
  const [form] = page.sections;
  form.steps[1].fields.push('name', 'ghost');
  form.fields.push({ name: 'relatedId', label: 'Relacionado', widget: 'input' });
  const ws = formsWorkspace(page);
  const report = run(ws);
  const steps = messages(report.warnings, 'CHK-FORM-STEP');
  assert.ok(steps.some((m) => /steps\.more: «name» ya está en el paso «basics»/.test(m)), steps.join('\n'));
  assert.ok(steps.some((m) => /steps\.more: «ghost» no es un campo del formulario/.test(m)));
  assert.ok(steps.some((m) => /fields\.relatedId: no está en ningún paso/.test(m)));
  const list = structuredClone(WIZARD);
  list.sections.push({ id: 'list', type: 'list', operation: 'catalog.listProducts', unsaved: 'confirm', empty: 'Nada' });
  assert.ok(messages(run(formsWorkspace(list)).errors, 'SCHEMA').some((m) => /sections\.1/.test(m)), 'unsaved fuera de un formulario');
});

test('aceptación de un asistente: paso a paso, no avanza con errores, confirma al salir con cambios', () => {
  const ws = formsWorkspace(WIZARD);
  assert.deepEqual(run(ws).warnings.filter((w) => w.id === 'CHK-FORM-STEP'), []);
  const model = buildAppModel({ root: ws, appDir: appDir(ws) });
  const plan = acceptancePlan(model).find((p) => p.page === 'catalog/product-edit');
  const find = (title) => plan.cases.find((c) => c.title === title);

  const load = find('muestra sus secciones con los datos').steps;
  assert.deepEqual(load.filter((s) => s.field).map((s) => s.field), ['Nombre', 'Ancho'], 'solo el primer paso');

  const sent = find('«new-product» se envía').steps.slice(1).map((s) => (s.nextStep ? 'next' : (s.fill ?? s.press ?? Object.keys(s)[0])));
  assert.deepEqual(sent.slice(0, 5), ['Nombre', 'Ancho', 'next', 'Periodo', 'Crear']);

  assert.deepEqual(find('«new-product» no pasa de «Datos» sin «Nombre»').steps.slice(1).map((s) => Object.keys(s)[0]), ['nextStep', 'invalid', 'focusedField']);
  assert.equal(find('«new-product» no se envía sin «Nombre»'), undefined);

  const leave = find('«new-product» pide confirmación al salir con cambios').steps.slice(1);
  assert.deepEqual(leave.map((s) => Object.keys(s)[0]), ['fill', 'press', 'confirm', 'path']);
  assert.ok(acceptanceLabels(model).includes('next'));
});

// D3c: subidas y validación remota.
const UPLOADS = CONTRACT.replace(
  'components:',
  `  /media:
    post:
      operationId: uploadImage
      requestBody: { required: true, content: { multipart/form-data: { schema: { type: object, properties: { file: { type: string, format: binary } } } } } }
      responses: { "201": { description: ok, content: { application/json: { schema: { type: object, properties: { id: { type: string } } } } } } }
  /products/check:
    get:
      operationId: checkName
      parameters: [{ name: name, in: query, schema: { type: string } }]
      responses: { "200": { description: ok } }
components:`
);

const NEW = {
  page: 'product-edit',
  title: 'Nuevo',
  status: 'ready',
  route: '/new',
  sections: [
    {
      id: 'new-product',
      type: 'form',
      operation: 'catalog.updateProduct',
      params: { id: 'p-1' },
      fields: [
        { name: 'name', label: 'Nombre', widget: 'input', required: true, validation: { remote: { operation: 'catalog.checkName', message: 'Ya existe' } } },
        { name: 'relatedId', label: 'Imagen', widget: 'file', required: true, upload: { operation: 'catalog.uploadImage', accept: 'image/*', maxSize: '2MB' } }
      ],
      actions: [{ label: 'Crear', kind: 'submit' }],
      on: { success: { toast: 'Creado' }, error: { alert: 'No se pudo crear' } }
    }
  ]
};

function uploadsWorkspace(page = NEW) {
  const ws = formsWorkspace(page);
  fs.writeFileSync(path.join(ws, 'contracts', 'catalog', 'openapi.yaml'), UPLOADS);
  return ws;
}

test('reglas de un archivo y de una validación remota', () => {
  const [name, image] = NEW.sections[0].fields;
  assert.deepEqual(fieldRules(image).upload, { operation: 'catalog.uploadImage', value: 'id', accept: 'image/*', maxSize: 2 * 1024 * 1024, multiple: false });
  assert.deepEqual(fieldRules(name).remote, { operation: 'catalog.checkName', param: null, message: 'Ya existe' });
  assert.equal(byteSize('500KB'), 512000);
  assert.equal(remoteParam(name, { queryParams: [{ name: 'name' }] }), 'name');
  assert.equal(remoteParam(name, { queryParams: [{ name: 'q' }] }), 'q', 'el único que tenga');
  assert.equal(remoteParam(name, { queryParams: [{ name: 'q' }, { name: 'x' }] }), null);
});

test('un formulario con subida y validación remota valida; OBL-UPLOAD-LIMITS, CHK-UPLOAD, CHK-REMOTE-VALIDATION', () => {
  const ok = run(uploadsWorkspace());
  assert.deepEqual(ok.errors, []);
  for (const id of ['CHK-UPLOAD', 'CHK-REMOTE-VALIDATION']) assert.deepEqual(messages(ok.warnings, id), [], id);
  assert.deepEqual(messages(ok.pending, 'OBL-UPLOAD-LIMITS'), []);

  const page = structuredClone(NEW);
  const [name, image] = page.sections[0].fields;
  name.validation.remote.operation = 'catalog.uploadImage';
  image.upload = { operation: 'catalog.listProducts', value: 'missing' };
  page.sections[0].fields.push({ name: 'tags', label: 'Doc', widget: 'file' }, { name: 'size', label: 'Medidas', widget: 'input', upload: { accept: '.pdf' } });
  const report = run(uploadsWorkspace(page));
  const upload = messages(report.warnings, 'CHK-UPLOAD');
  assert.ok(upload.some((m) => /relatedId\.upload: catalog\.listProducts no recibe un archivo/.test(m)), upload.join('\n'));
  assert.ok(upload.some((m) => /relatedId\.upload\.value: «missing» no está en la respuesta/.test(m)), upload.join('\n'));
  assert.ok(upload.some((m) => /fields\.tags: sin upload\.operation el archivo viaja en el cuerpo del formulario/.test(m)), upload.join('\n'));
  assert.ok(upload.some((m) => /fields\.size\.upload: solo vale en un campo file/.test(m)), upload.join('\n'));
  const limits = messages(report.pending, 'OBL-UPLOAD-LIMITS');
  assert.ok(limits.some((m) => /relatedId/.test(m)) && limits.some((m) => /tags/.test(m)), limits.join('\n'));
  assert.ok(messages(report.warnings, 'CHK-REMOTE-VALIDATION').some((m) => /catalog\.uploadImage no es una lectura \(POST\)/.test(m)));
});

test('aceptación: sube un archivo y avisa del rechazo del servidor', () => {
  const ws = uploadsWorkspace();
  const model = buildAppModel({ root: ws, appDir: appDir(ws) });
  assert.deepEqual(model.operations.get('catalog.uploadImage').usedBy, ['catalog/product-edit']);
  const plan = acceptancePlan(model).find((p) => p.page === 'catalog/product-edit');
  const find = (title) => plan.cases.find((c) => c.title === title);
  const file = find('«new-product» se envía').steps.find((s) => s.fill === 'Imagen');
  assert.deepEqual(file, { fill: 'Imagen', kind: 'file', value: 'prueba.png', scope: 'page' });
  const rejected = find('«Nombre» rechazado por el servidor lo avisa');
  assert.deepEqual(rejected.mocks, [{ operation: 'GET /products/check', status: 409 }]);
  assert.deepEqual(rejected.steps.slice(1).map((s) => Object.keys(s)[0]), ['fill', 'press', 'invalid', 'text']);
});

test('CHK-EXAMPLE-PARAMS: dos lecturas con parámetros fijos distintos y un solo ejemplo; un ejemplo por caso lo resuelve', () => {
  const contract = (categories) => CONTRACT.replace(/  \/categories:\n.*\n/, `  /categories:\n    get:\n      operationId: listCategories\n      parameters: [{ name: kind, in: query, schema: { type: string } }]\n      responses: { "200": { description: ok, content: { application/json: { schema: { type: array }, ${categories} } } } }\n`);
  const page = structuredClone(EDIT);
  const options = (kind) => ({ operation: 'catalog.listCategories', params: { kind }, value: 'id', label: 'name' });
  page.sections[0].fields.push(
    { name: 'indoor', label: 'Interior', widget: 'select', options: options('indoor') },
    { name: 'outdoor', label: 'Exterior', widget: 'select', options: options('outdoor') }
  );
  const ws = formsWorkspace(page);
  const write = (categories) => fs.writeFileSync(path.join(ws, 'contracts', 'catalog', 'openapi.yaml'), contract(categories));

  write('example: [{ id: c-1, name: Lighting }]');
  const same = messages(run(ws).warnings, 'CHK-EXAMPLE-PARAMS');
  assert.equal(same.length, 1, same.join('\n'));
  assert.match(same[0], /catalog\.listCategories se lee con parámetros distintos \(kind=indoor · kind=outdoor\) y el contrato da un solo ejemplo/);

  // Un ejemplo por caso: nada que avisar. Uno que nombra un parámetro que la operación no tiene, sí.
  write('examples: { indoor: { x-feel-params: { kind: indoor }, value: [{ id: c-1, name: Lamps }] }, outdoor: { x-feel-params: { kind: outdoor }, value: [{ id: c-2, name: Garden }] } }');
  assert.deepEqual(messages(run(ws).warnings, 'CHK-EXAMPLE-PARAMS'), []);
  write('examples: { indoor: { x-feel-params: { kind: indoor }, value: [] }, outdoor: { x-feel-params: { kind: outdoor, shelf: 2 }, value: [] } }');
  const unknown = messages(run(ws).warnings, 'CHK-EXAMPLE-PARAMS');
  assert.ok(unknown.some((m) => /listCategories: un ejemplo responde a «shelf»/.test(m)), unknown.join('\n'));
});

test('options.default (DSL 0.3): la opción que marcan los datos da el valor inicial; avisos de versión y de dónde no vale', async () => {
  const { optionDefaultOf } = await import('../src/gen/model.js');
  const page = structuredClone(EDIT);
  const fields = page.sections[0].fields;
  const from = (more) => ({ operation: 'catalog.listCategories', value: 'id', label: 'name', default: 'main', ...more });
  fields.push(
    { name: 'category', label: 'Categoría', widget: 'select', options: from() },
    { name: 'sub', label: 'Subcategoría', widget: 'select', options: from({ params: { kind: 'form.category' } }) },
    { name: 'labels', label: 'Etiquetas extra', widget: 'multiselect', options: from() }
  );
  assert.equal(optionDefaultOf(fields.at(-3)), 'main');
  assert.equal(optionDefaultOf(fields.at(-2)), null, 'con parámetros que dependen de otro campo no hay valor inicial');
  assert.equal(optionDefaultOf({ options: [{ value: 'a', label: 'A' }] }), null);

  const ws = formsWorkspace(page);
  const report = run(ws);
  assert.deepEqual(messages(report.errors, 'SCHEMA'), []);
  const where = messages(report.warnings, 'CHK-OPTIONS-DEFAULT');
  assert.ok(where.some((m) => /fields\.sub\.options\.default: solo vale con opciones de una operación/.test(m)), where.join('\n'));
  assert.ok(where.some((m) => /fields\.labels\.options\.default: marca una sola opción/.test(m)), where.join('\n'));
  assert.ok(!where.some((m) => /fields\.category\./.test(m)));
  assert.deepEqual(messages(report.warnings, 'CHK-DSL-VERSION'), [], 'una app nueva ya es 0.3');

  const manifest = path.join(appDir(ws), 'app.feel.yaml');
  fs.writeFileSync(manifest, fs.readFileSync(manifest, 'utf8').replace('feel: "0.3"', 'feel: "0.2"'));
  const version = messages(run(ws).warnings, 'CHK-DSL-VERSION');
  assert.ok(version.some((m) => /fields\.category: usa options\.default, del DSL 0\.3, y la app declara feel 0\.2/.test(m)), version.join('\n'));
});

test('DSL 0.3: unsaved con su propia pregunta, texts de una sección y la segunda línea de una pestaña', async () => {
  const { sectionTexts } = await import('../src/gen/texts.js');
  const { unsavedOf } = await import('../src/gen/errors.js');
  const page = structuredClone(EDIT);
  const [form] = page.sections;
  form.unsaved = { title: '¿Salir?', message: 'Se pierde lo escrito.', confirmLabel: 'Salir', cancelLabel: 'Seguir', tone: 'warning' };
  form.texts = { legend: 'Los campos con asterisco son obligatorios.' };
  page.sections.push({
    id: 'more',
    type: 'tabs',
    tabs: [
      { id: 'main', label: 'General', detail: '3 cambios', sections: [{ id: 'note', type: 'content', content: 'Nota' }] },
      { id: 'extra', label: 'Extra', sections: [{ id: 'note-2', type: 'content', content: 'Otra' }] }
    ]
  });
  assert.deepEqual(unsavedOf({ unsaved: 'confirm' }), { own: false, message: null, title: null, tone: null, confirmLabel: null, cancelLabel: null });
  assert.equal(unsavedOf({}), null);
  assert.deepEqual(unsavedOf(form), { own: true, message: 'Se pierde lo escrito.', title: '¿Salir?', tone: 'warning', confirmLabel: 'Salir', cancelLabel: 'Seguir' });
  const texts = sectionTexts(form);
  assert.deepEqual(texts.unsaved, { title: '¿Salir?', message: 'Se pierde lo escrito.', confirmLabel: 'Salir', cancelLabel: 'Seguir' });
  assert.deepEqual(texts.texts, { legend: 'Los campos con asterisco son obligatorios.' });
  assert.equal(sectionTexts({ ...form, unsaved: 'confirm' }).unsaved, undefined, 'sin pregunta propia, el texto general de la app');
  const tabs = sectionTexts(page.sections[1]);
  assert.deepEqual([tabs.tabs, tabs.tabDetails], [{ main: 'General', extra: 'Extra' }, { main: '3 cambios' }]);

  const ws = formsWorkspace(page);
  const report = run(ws);
  assert.deepEqual(messages(report.errors, 'SCHEMA'), []);
  assert.deepEqual(messages(report.warnings, 'CHK-DSL-VERSION'), []);
  const manifest = path.join(appDir(ws), 'app.feel.yaml');
  fs.writeFileSync(manifest, fs.readFileSync(manifest, 'utf8').replace('feel: "0.3"', 'feel: "0.2"'));
  const version = messages(run(ws).warnings, 'CHK-DSL-VERSION');
  assert.ok(version.some((m) => /usa unsaved con su propia pregunta, texts, tabs\[\]\.detail, del DSL 0\.3/.test(m)), version.join('\n'));

  // El esquema: unsaved es confirm o un objeto con mensaje; un texto suelto lleva id en camelCase.
  const bad = structuredClone(page);
  bad.sections[0].unsaved = 'always';
  bad.sections[0].texts = { 'Con Espacios': 'x' };
  const schema = messages(run(formsWorkspace(bad)).errors, 'SCHEMA');
  assert.ok(schema.some((m) => /unsaved/.test(m)), schema.join('\n'));
  assert.ok(schema.some((m) => /texts/.test(m)), schema.join('\n'));
});

test('OBL-FIELD-OPTIONS (F117): un campo de elegir sin nada que elegir no está listo; uno bloqueado, sí', () => {
  const page = structuredClone(EDIT);
  page.sections[0].fields.push(
    { name: 'city', label: 'Ciudad', widget: 'select', required: true, options: [] },
    { name: 'gender', label: 'Género', widget: 'radio' },
    { name: 'locked', label: 'Fijo', widget: 'select', options: [], disabled: true },
    { name: 'plan', label: 'Plan', widget: 'select', options: [{ value: 'a', label: 'A' }] }
  );
  const pending = messages(run(formsWorkspace(page)).pending, 'OBL-FIELD-OPTIONS');
  assert.equal(pending.length, 1, pending.join('\n'));
  assert.match(pending[0], /sin opciones que elegir en city, gender: declara options/);
  assert.deepEqual(messages(run(formsWorkspace(EDIT)).pending, 'OBL-FIELD-OPTIONS'), []);
});

test('pageAddresses (F118): los modales y pestañas con ruta son de la página; otra página que cae en su patrón, no', () => {
  const page = { path: '/tickets/:id', spec: { modals: [{ id: 'guide', route: 'guide' }, { id: 'agent', route: 'agents/:agentId' }] } };
  const at = (pages, where, path) => new RegExp(pageAddresses({ pages }, where)).exec(path)?.[1];
  assert.equal(at([page], page, '/tickets/7'), '/tickets/7');
  assert.equal(at([page], page, '/tickets/7/agents/2'), '/tickets/7');
  assert.equal(at([page], page, '/tickets/7/history'), undefined);
  const list = { path: '/people', spec: { modals: [{ id: 'person', route: ':id' }] } };
  assert.equal(at([list, { path: '/people/new' }], list, '/people/new'), undefined);
  assert.equal(at([list, { path: '/people/new' }], list, '/people/9'), '/people');
  const home = { path: '/', spec: { modals: [{ id: 'cart', route: 'cart' }] } };
  assert.equal(at([home], home, '/'), at([home], home, '/cart'));
  assert.equal(pageAddresses({ pages: [] }, { path: '/a', spec: {} }), null);
});

test('on.success.reset (D24): solo en un formulario que se envía, y la aceptación espera el campo vacío', () => {
  const page = structuredClone(EDIT);
  const [form] = page.sections;
  delete form.defaults;
  form.fields = [{ name: 'name', label: 'Nombre', widget: 'input', required: true }];
  form.on.success.reset = true;
  const good = formsWorkspace(page);
  assert.deepEqual(messages(run(good).errors, 'CHK-FORM-RESET'), []);
  const plan = JSON.stringify(acceptancePlan(buildAppModel({ root: good, appDir: appDir(good) })));
  assert.match(plan, /\{"toast":"Guardado"\},\{"emptyField":"Nombre","scope":"page"\}/);

  const check = (change, level) => {
    const bad = structuredClone(page);
    change(bad.sections[0]);
    return messages(run(formsWorkspace(bad))[level], 'CHK-FORM-RESET').join('\n');
  };
  assert.match(check((s) => { s.on.error.reset = true; }, 'errors'), /on\.error\.reset: solo vale en el on\.success/);
  assert.match(check((s) => { s.on.success.navigate = 'catalog/product-list'; }, 'warnings'), /con navigate o close, reset no se ve/);
});
