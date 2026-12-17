import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import YAML from 'yaml';
import { loadApp } from '../src/lib/app.js';
import { validateApp } from '../src/lib/validate-app.js';
import { appDir, editYaml, feel, pageFile, readYamlFile, workspace, writeYamlFile } from './helpers.js';

const ids = (items) => items.map((i) => i.id);
const contractOf = (ws, service) => YAML.parse(fs.readFileSync(path.join(ws, 'contracts', service, 'openapi.yaml'), 'utf8'));

/** Workspace con demandas de «reviews» (lista con borrado por fila y formulario) y una sin servicio. */
function withNeeds() {
  const ws = workspace();
  editYaml(pageFile(ws, 'catalog', 'product-list'), (p) => {
    p.sections = [
      {
        id: 'review-list',
        type: 'table',
        needs: { service: 'reviews', description: 'Reseñas de la tienda', output: ['createdAt'] },
        columns: [{ field: 'author', label: 'Autor' }, { field: 'rating', label: 'Nota', format: 'number' }],
        empty: 'Sin reseñas',
        rowActions: [
          { label: 'Borrar', kind: 'operation', confirm: '¿Borrar la reseña?', needs: { service: 'reviews', description: 'Borrar una reseña' }, on: { success: { reload: true } } }
        ]
      },
      {
        id: 'review-form',
        type: 'form',
        needs: { service: 'reviews', description: 'Publicar una reseña', input: ['productId'] },
        fields: [
          { name: 'author', label: 'Autor', widget: 'input', required: true },
          { name: 'rating', label: 'Nota', widget: 'input', type: 'number' }
        ],
        actions: [{ label: 'Publicar', kind: 'submit' }],
        on: { success: { toast: 'Gracias' }, error: { alert: 'No se pudo publicar' } }
      },
      { id: 'banner', type: 'stats', needs: { description: 'Ventas del día' }, fields: [{ name: 'total', label: 'Total', format: 'currency' }] }
    ];
  });
  // Después de editYaml (que reescribe el archivo): el comando debe conservarlo.
  fs.appendFileSync(pageFile(ws, 'catalog', 'product-list'), '# comentario del diseñador\n');
  return ws;
}

test('contract fake: deriva un contrato provisional de las demandas y el spec pasa a usar sus operaciones', () => {
  const ws = withNeeds();
  const result = feel(ws, 'contract', 'fake', 'reviews');
  assert.equal(result.status, 0, result.out);
  assert.match(result.out, /PROVISIONAL de reviews: 3 operación/);

  const doc = contractOf(ws, 'reviews');
  assert.equal(doc.info['x-feel-provisional'], true);
  assert.deepEqual(Object.keys(doc.paths).sort(), ['/review', '/review/{id}']);
  const list = doc.paths['/review'].get;
  assert.equal(list.operationId, 'listReview');
  assert.equal(list['x-feel-need'].description, 'Reseñas de la tienda');
  const row = list.responses['200'].content['application/json'].schema.properties.items.items.properties;
  assert.deepEqual(Object.keys(row), ['id', 'createdAt', 'author', 'rating']);
  assert.equal(row.rating.type, 'number', 'el formato de la columna tipa la propiedad');
  const create = doc.paths['/review'].post;
  assert.deepEqual(create.requestBody.content['application/json'].schema.required, ['author']);
  assert.equal(doc.paths['/review/{id}'].delete.operationId, 'deleteReview');

  const page = readYamlFile(pageFile(ws, 'catalog', 'product-list'));
  const [table, form, banner] = page.sections;
  assert.equal(table.operation, 'reviews.listReview');
  assert.equal(table.needs, undefined);
  assert.deepEqual(table.rowActions[0].params, { id: 'item.id' });
  assert.equal(table.rowActions[0].operation, 'reviews.deleteReview');
  assert.equal(form.operation, 'reviews.createReview');
  assert.ok(banner.needs, 'la demanda sin servicio sigue esperando');
  assert.match(fs.readFileSync(pageFile(ws, 'catalog', 'product-list'), 'utf8'), /# comentario del diseñador/);
  assert.ok(readYamlFile(path.join(appDir(ws), 'app.feel.yaml')).contracts.includes('reviews'));

  // La app valida: el provisional es un aviso; solo bloquea la demanda que sigue sin contrato.
  const report = validateApp(loadApp(appDir(ws)), { root: ws, ready: true });
  assert.ok(ids(report.warnings).includes('CHK-CONTRACT-PROVISIONAL'));
  assert.deepEqual(ids(report.errors).filter((id) => id.startsWith('REF')), []);
  assert.deepEqual([...new Set(ids(report.errors).filter((id) => id === 'OBL-DATA-NEED'))], ['OBL-DATA-NEED']);
});

test('contract fake: el cuerpo tiene la forma que envía el formulario (prefijo, group, repeater, listas, condiciones)', () => {
  const ws = workspace();
  writeYamlFile(path.join(appDir(ws), 'fragments', 'address.fragment.feel.yaml'), {
    fragment: 'address',
    description: 'Una dirección',
    fields: [
      { name: 'street', label: 'Calle', widget: 'input', required: true },
      { name: 'city', label: 'Ciudad', widget: 'input' }
    ]
  });
  editYaml(pageFile(ws, 'catalog', 'product-list'), (p) => {
    p.sections = [{
      id: 'order-form',
      type: 'form',
      needs: { service: 'orders', description: 'Crear un pedido' },
      fields: [
        { name: 'kind', label: 'Tipo', widget: 'radio', required: true, options: [{ value: 'person', label: 'Particular' }, { value: 'business', label: 'Empresa' }] },
        { name: 'vatId', label: 'CIF', widget: 'input', required: { when: 'form.kind', eq: 'business' } },
        { use: 'address', with: { prefix: 'shipping' } },
        { name: 'size', label: 'Medidas', widget: 'group', fields: [{ name: 'width', label: 'Ancho', widget: 'input', type: 'number', required: true }] },
        { name: 'lines', label: 'Líneas', widget: 'repeater', fields: [{ name: 'sku', label: 'SKU', widget: 'input', required: true }] },
        { name: 'tags', label: 'Etiquetas', widget: 'multiselect', options: [{ value: 'a', label: 'A' }] },
        { name: 'period', label: 'Periodo', widget: 'daterange' }
      ],
      actions: [{ label: 'Crear', kind: 'submit' }],
      on: { success: { toast: 'Creado' }, error: { alert: 'No se pudo crear' } }
    }];
  });
  const result = feel(ws, 'contract', 'fake', 'orders');
  assert.equal(result.status, 0, result.out);

  const body = contractOf(ws, 'orders').paths['/order'].post.requestBody.content['application/json'].schema;
  assert.deepEqual(body.required, ['kind'], 'un required condicional no es obligatorio en el contrato');
  assert.deepEqual(body.properties.shipping, {
    type: 'object',
    properties: { street: { type: 'string' }, city: { type: 'string' } },
    required: ['street']
  }, 'el prefijo de un fragmento es un objeto, como lo envía el formulario');
  assert.deepEqual(body.properties.size, { type: 'object', properties: { width: { type: 'number' } }, required: ['width'] });
  assert.deepEqual(body.properties.lines, { type: 'array', items: { type: 'object', properties: { sku: { type: 'string' } }, required: ['sku'] } });
  assert.deepEqual(body.properties.tags, { type: 'array', items: { type: 'string' } });
  assert.deepEqual(Object.keys(body.properties.period.properties), ['from', 'to']);

  // El formulario y su contrato provisional casan: ni un aviso de campos.
  const report = validateApp(loadApp(appDir(ws)), { root: ws, ready: true });
  assert.deepEqual(report.warnings.filter((w) => w.id === 'CHK-FORM-FIELD').map((w) => w.message), []);
});

test('validate avisa de un campo que el contrato exige y el formulario solo envía a veces', () => {
  const ws = workspace();
  editYaml(pageFile(ws, 'catalog', 'product-list'), (p) => {
    p.sections = [{
      id: 'profile-form',
      type: 'form',
      needs: { service: 'profiles', description: 'Crear un perfil', input: ['vatId'] },
      fields: [
        { name: 'kind', label: 'Tipo', widget: 'radio', required: true, options: [{ value: 'person', label: 'Particular' }, { value: 'business', label: 'Empresa' }] },
        { name: 'vatId', label: 'CIF', widget: 'input', visible: { when: 'form.kind', eq: 'business' } }
      ],
      actions: [{ label: 'Crear', kind: 'submit' }],
      on: { success: { toast: 'Creado' }, error: { alert: 'No se pudo crear' } }
    }];
  });
  assert.equal(feel(ws, 'contract', 'fake', 'profiles').status, 0);
  // El backend exige vatId: el formulario solo lo enseña (y envía) a las empresas.
  const file = path.join(ws, 'contracts', 'profiles', 'openapi.yaml');
  const doc = contractOf(ws, 'profiles');
  doc.paths['/profile'].post.requestBody.content['application/json'].schema.required = ['kind', 'vatId'];
  fs.writeFileSync(file, YAML.stringify(doc));
  const report = validateApp(loadApp(appDir(ws)), { root: ws, ready: true });
  const messages = report.warnings.filter((w) => w.id === 'CHK-FORM-FIELD').map((w) => w.message);
  assert.deepEqual(messages, ['sections.profile-form.fields.vatId: es obligatorio en el cuerpo de profiles.createProfile y el formulario solo lo envía a veces (required o visible con condición)']);
});

test('contract fake: añade demandas nuevas a un provisional y se niega ante un contrato real', () => {
  const ws = withNeeds();
  assert.equal(feel(ws, 'contract', 'fake', 'reviews').status, 0);
  editYaml(pageFile(ws, 'catalog', 'product-list'), (p) => {
    p.sections.push({ id: 'score', type: 'stats', needs: { service: 'reviews', description: 'Nota media' }, fields: [{ name: 'average', label: 'Media', format: 'number' }] });
  });
  const again = feel(ws, 'contract', 'fake', 'reviews');
  assert.equal(again.status, 0, again.out);
  const doc = contractOf(ws, 'reviews');
  assert.equal(doc.paths['/review'].get.operationId, 'listReview', 'lo que ya estaba se conserva');
  assert.equal(doc.paths['/score'].get.operationId, 'getScore');

  const real = feel(ws, 'contract', 'fake', 'catalog');
  assert.notEqual(real.status, 0);
  assert.match(real.out, /ya tiene el contrato real/);
  assert.match(feel(ws, 'contract', 'list').out, /reviews v0\.0\.0-provisional \(provisional\)/);
});

test('contract add sobre un provisional: guarda la copia, compara con el real y el spec queda con REF-OPERATION', () => {
  const ws = withNeeds();
  assert.equal(feel(ws, 'contract', 'fake', 'reviews').status, 0);
  const real = path.join(ws, 'real-reviews.yaml');
  const row = { type: 'object', properties: { id: { type: 'string' }, author: { type: 'string' } } };
  fs.writeFileSync(
    real,
    YAML.stringify({
      openapi: '3.1.0',
      info: { title: 'reviews', version: '1.0.0' },
      paths: {
        '/review': {
          get: { operationId: 'listReview', responses: { 200: { description: 'ok', content: { 'application/json': { schema: { type: 'object', properties: { items: { type: 'array', items: row } } } } } } } },
          post: { operationId: 'publishReview', responses: { 201: { description: 'ok' } } }
        },
        '/reviews/{reviewId}': { delete: { operationId: 'removeReview', responses: { 204: { description: 'ok' } } } }
      }
    })
  );
  const result = feel(ws, 'contract', 'add', 'reviews', '--from', real);
  assert.equal(result.status, 0, result.out);
  assert.match(result.out, /Sustituye a un contrato PROVISIONAL/);
  assert.match(result.out, /≈ reviews\.listReview GET \/review → mismo operationId; cambian parámetros, cuerpo o respuesta · usada en catalog\/product-list/);
  assert.match(result.out, /~ reviews\.createReview POST \/review → ahora es reviews\.publishReview · usada en catalog\/product-list/);
  assert.match(result.out, /✗ reviews\.deleteReview DELETE \/review\/\{id\} → el nuevo no tiene nada parecido/);
  assert.match(result.out, /\+ reviews\.removeReview DELETE \/reviews\/\{reviewId\} → nueva/);
  assert.match(result.out, /Afecta a 1 página\(s\) de 1 módulo\(s\): catalog \(catalog\/product-list\)/);
  assert.match(result.out, /remapéalas con \/feel-sync-contract reviews/);
  assert.ok(fs.existsSync(path.join(ws, 'contracts', 'reviews', 'provisional.openapi.yaml')), 'la copia para remapear');
  assert.equal(contractOf(ws, 'reviews').info['x-feel-provisional'], undefined);

  const report = validateApp(loadApp(appDir(ws)), { root: ws });
  assert.equal(report.errors.filter((e) => e.id === 'REF-OPERATION').length, 2, 'createReview y deleteReview ya no existen');
  assert.ok(!ids(report.warnings).includes('CHK-CONTRACT-PROVISIONAL'));
});

test('contract add con una versión nueva de un contrato real: compara y dice qué páginas afecta', () => {
  const ws = workspace();
  editYaml(pageFile(ws, 'catalog', 'product-list'), (p) => {
    p.sections = [
      {
        id: 'products',
        type: 'table',
        operation: 'catalog.listProducts',
        columns: [{ field: 'name' }],
        empty: 'Nada',
        rowActions: [{ label: 'Borrar', kind: 'operation', operation: 'catalog.deleteProduct', params: { id: 'item.id' }, confirm: '¿Borrar?' }]
      }
    ];
  });
  const current = YAML.parse(fs.readFileSync(path.join(ws, 'contracts', 'catalog', 'openapi.yaml'), 'utf8'));
  current.info.version = '2.0.0';
  delete current.paths['/products/{id}'].delete;
  current.paths['/products/{id}'].post = { operationId: 'archiveProduct', responses: { 204: { description: 'archived' } } };
  const next = path.join(ws, 'catalog-v2.yaml');
  fs.writeFileSync(next, YAML.stringify(current));

  const result = feel(ws, 'contract', 'add', 'catalog', '--from', next);
  assert.equal(result.status, 0, result.out);
  assert.match(result.out, /Actualiza el contrato de catalog \(.+ → 2\.0\.0\)/);
  assert.match(result.out, /= catalog\.listProducts GET \/products → igual · usada en catalog\/product-list/);
  assert.match(result.out, /✗ catalog\.deleteProduct DELETE \/products\/\{id\} → el nuevo no tiene nada parecido · usada en catalog\/product-list/);
  assert.match(result.out, /= catalog\.createProduct POST \/products → igual · sin uso en el diseño/);
  assert.match(result.out, /\+ catalog\.archiveProduct POST \/products\/\{id\} → nueva/);
  assert.match(result.out, /Afecta a 1 página\(s\) de 1 módulo\(s\): catalog/);
  assert.ok(!fs.existsSync(path.join(ws, 'contracts', 'catalog', 'provisional.openapi.yaml')), 'la copia solo se guarda de un provisional');
});

test('needs y describe muestran el contrato provisional como propuesta para el backend', () => {
  const ws = withNeeds();
  assert.equal(feel(ws, 'contract', 'fake', 'reviews').status, 0);
  const result = feel(ws, 'needs');
  assert.equal(result.status, 0, result.out);
  assert.match(result.out, /1 demanda\(s\) de datos en 1 servicio\(s\) y 1 contrato\(s\) provisional\(es\) por confirmar/);
  const md = fs.readFileSync(path.join(appDir(ws), 'API-NEEDS.md'), 'utf8');
  assert.match(md, /## Contratos provisionales \(propuesta\)/);
  assert.match(md, /### reviews — `contracts\/reviews\/openapi\.yaml`/);
  assert.match(md, /\| `listReview` \| `GET \/review` \| Reseñas de la tienda \| catalog\/product-list · review-list \|/);
  assert.match(feel(ws, 'describe').out, /contratos: catalog, reviews \(provisional\)/);
});
