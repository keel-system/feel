import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import YAML from 'yaml';
import { loadApp } from '../src/lib/app.js';
import { validateApp } from '../src/lib/validate-app.js';
import { appDir, editYaml, feel, pageFile, readYamlFile, workspace } from './helpers.js';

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
