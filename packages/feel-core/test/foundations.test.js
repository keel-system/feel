// DSL 0.2, cimientos (D0): fragmentos, gramática de expresiones, contraste con la respuesta y migrate.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import YAML from 'yaml';
import { loadApp, sourceOf } from '../src/lib/app.js';
import { validateApp } from '../src/lib/validate-app.js';
import { buildAppModel, designSnapshot, diffDesign } from '../src/gen/index.js';
import { appDir, editYaml, feel, pageFile, readYamlFile, workspace, writeYamlFile } from './helpers.js';

const ids = (items) => items.map((i) => i.id);
const run = (ws, options = {}) => validateApp(loadApp(appDir(ws)), { root: ws, ...options });
const fragmentFile = (ws, name) => path.join(appDir(ws), 'fragments', `${name}.fragment.feel.yaml`);
const messages = (items, id) => items.filter((i) => i.id === id).map((i) => i.message);

const ADDRESS = {
  fragment: 'address',
  description: 'Dirección postal',
  fields: [
    { name: 'street', label: 'Calle', widget: 'input', required: true },
    { name: 'city', label: 'Ciudad', widget: 'select', options: { operation: 'catalog.listProducts', params: { q: 'form.street' }, value: 'id', label: 'name' } },
    { name: 'streetAgain', label: 'Repite la calle', widget: 'input', validation: { match: 'street' } }
  ]
};
const PROMO = { fragment: 'promo', sections: [{ id: 'banner', type: 'hero', content: 'Rebajas' }] };

function productForm(fields) {
  return {
    page: 'product-new',
    status: 'ready',
    route: '/new',
    sections: [
      { use: 'promo', with: { prefix: 'top' } },
      {
        id: 'product-form',
        type: 'form',
        operation: 'catalog.createProduct',
        fields,
        actions: [{ label: 'Guardar', kind: 'submit' }],
        on: { success: { toast: 'Guardado' }, error: { alert: 'No se pudo guardar' } }
      }
    ]
  };
}

test('fragmentos: los campos (con prefix) y las secciones se expanden en el data de la página', () => {
  const ws = workspace();
  writeYamlFile(fragmentFile(ws, 'address'), ADDRESS);
  writeYamlFile(fragmentFile(ws, 'promo'), PROMO);
  writeYamlFile(pageFile(ws, 'catalog', 'product-new'), productForm([{ name: 'name', widget: 'input' }, { use: 'address', with: { prefix: 'shipping' } }]));

  const model = loadApp(appDir(ws));
  assert.deepEqual(model.fragments.map((f) => f.name), ['address', 'promo']);
  const page = model.modules[0].pages.find((p) => p.name === 'product-new');
  assert.deepEqual(page.raw.sections[0], { use: 'promo', with: { prefix: 'top' } }, 'raw es lo escrito');
  assert.deepEqual(page.fragmentsUsed, ['address', 'promo']);

  const [banner, form] = page.data.sections;
  assert.equal(banner.id, 'top-banner');
  assert.deepEqual(sourceOf(banner), { file: fragmentFile(ws, 'address').replace('address', 'promo'), path: ['sections', 0] });
  assert.deepEqual(sourceOf(form), { file: pageFile(ws, 'catalog', 'product-new'), path: ['sections', 1] });
  assert.deepEqual(form.fields.map((f) => f.name), ['name', 'shipping.street', 'shipping.city', 'shipping.streetAgain']);
  assert.equal(form.fields[2].options.params.q, 'form.shipping.street', 'form.* del fragmento sigue al prefix');
  assert.equal(form.fields[3].validation.match, 'shipping.street');

  // Las opciones que dependen del formulario (D2) valen, también con el prefix del fragmento.
  const report = run(ws);
  assert.deepEqual(report.errors, []);
  assert.ok(!ids(report.warnings).includes('CHK-DSL-VERSION'), 'feel new ya crea apps 0.2');
});

test('REF-FRAGMENT: inexistente, de otro tipo y circular; el fragmento tiene su schema y su CHK-NAME', () => {
  const ws = workspace();
  writeYamlFile(fragmentFile(ws, 'promo'), PROMO);
  writeYamlFile(fragmentFile(ws, 'loop'), { fragment: 'loop', fields: [{ use: 'loop' }] });
  writeYamlFile(fragmentFile(ws, 'wrong'), { fragment: 'other', fields: [{ name: 'x' }], sections: [{ id: 'y', type: 'content' }] });
  writeYamlFile(pageFile(ws, 'catalog', 'product-new'), productForm([{ use: 'promo' }, { use: 'loop' }, { use: 'missing' }]));

  const report = run(ws);
  const refs = messages(report.errors, 'REF-FRAGMENT');
  assert.equal(refs.length, 3, refs.join('\n'));
  assert.ok(refs.some((m) => /«promo» no es un fragmento de campos/.test(m)));
  assert.ok(refs.some((m) => /se usa a sí mismo \(loop → loop\)/.test(m)));
  assert.ok(refs.some((m) => /sections\.product-form\.fields\.use: missing: el fragmento «missing» no existe/.test(m)));
  const wrong = report.errors.filter((e) => e.file.endsWith('wrong.fragment.feel.yaml'));
  assert.ok(wrong.some((e) => e.id === 'SCHEMA'), 'fields y sections a la vez');

  writeYamlFile(fragmentFile(ws, 'wrong'), { fragment: 'other', fields: [{ name: 'x' }] });
  assert.ok(run(ws).errors.some((e) => e.id === 'CHK-NAME' && e.file.endsWith('wrong.fragment.feel.yaml')));
  // Con --wip, una referencia rota es aviso.
  assert.ok(!ids(run(ws, { wip: true }).errors).includes('REF-FRAGMENT'));
});

test('SCHEMA: un use mal escrito en la página; la página se valida tal como está escrita', () => {
  const ws = workspace();
  writeYamlFile(fragmentFile(ws, 'promo'), PROMO);
  editYaml(pageFile(ws, 'catalog', 'product-list'), (p) => {
    p.sections = [{ use: 'promo', with: { prefix: 'Top-Bar' } }, { use: 'promo', extra: true }];
  });
  const schema = messages(run(ws).errors, 'SCHEMA');
  assert.ok(schema.some((m) => /sections\.0\.with\.prefix/.test(m)), schema.join('\n'));
  assert.ok(schema.some((m) => /sections\.1.*\(extra\)/.test(m)), schema.join('\n'));
});

test('CHK-DSL-VERSION y feel migrate: fragmentos en una app 0.1; migrate la sube a la última sin tocar lo demás', () => {
  const ws = workspace();
  const manifest = path.join(appDir(ws), 'app.feel.yaml');
  const before = fs.readFileSync(manifest, 'utf8');
  assert.match(before, /^feel: "0\.3"$/m, 'feel new crea apps con la última versión');
  fs.writeFileSync(manifest, before.replace('feel: "0.3"', 'feel: "0.1"'));
  writeYamlFile(fragmentFile(ws, 'promo'), PROMO);
  editYaml(pageFile(ws, 'catalog', 'product-list'), (p) => {
    p.sections = [{ use: 'promo' }];
  });
  assert.ok(messages(run(ws).warnings, 'CHK-DSL-VERSION').some((m) => /usa fragmentos \(promo\).*feel migrate/.test(m)));

  const migrated = feel(ws, 'migrate');
  assert.equal(migrated.status, 0, migrated.out);
  assert.match(migrated.out, /DSL feel 0\.1 → 0\.3/);
  assert.equal(fs.readFileSync(manifest, 'utf8'), before, 'solo cambia la versión: comentarios y orden intactos');
  assert.ok(!ids(run(ws).warnings).includes('CHK-DSL-VERSION'));
  assert.match(feel(ws, 'migrate').out, /ya está en el DSL feel 0\.3/);

  fs.writeFileSync(manifest, before.replace('feel: "0.3"', 'feel: "0.9"'));
  assert.ok(run(ws).errors.some((e) => e.id === 'SCHEMA' && /feel/.test(e.message)));
});

test('REF-EXPR: cada raíz solo vale donde hay de dónde leerla', () => {
  const ws = workspace();
  writeYamlFile(pageFile(ws, 'catalog', 'product-edit'), {
    page: 'product-edit',
    route: '/:id/edit',
    params: [{ name: 'id' }],
    sections: [
      {
        id: 'product-form',
        type: 'form',
        operation: 'catalog.createProduct',
        params: { id: 'route.id', ref: 'route.slug', draft: 'query.draft' },
        fields: [{ name: 'name' }, { name: 'price' }],
        actions: [
          { label: 'Guardar', kind: 'submit' },
          { label: 'Ver', kind: 'navigate', to: 'catalog/product-list', params: { q: 'form.name', id: 'item.id' } }
        ],
        on: {
          success: { navigate: 'catalog/product-list', params: { q: 'form.name', user: 'session.userId' } },
          error: { alert: 'No', params: { q: 'form.title' } }
        }
      },
      {
        id: 'products',
        type: 'table',
        operation: 'catalog.listProducts',
        columns: [{ field: 'name' }],
        rowActions: [{ label: 'Abrir', kind: 'navigate', to: 'catalog/product-list', params: { q: 'item.name', theme: 'env.THEME', cart: 'state.cart' } }]
      }
    ]
  });
  const refs = messages(run(ws).errors, 'REF-EXPR');
  const expect = [
    /sections\.product-form\.params\.ref: «route\.slug» no está en la ruta \/catalog\/:id\/edit/,
    /actions\.Ver\.params\.q: «form\.name» solo vale en un formulario: al enviarlo/,
    /actions\.Ver\.params\.id: «item\.id» solo vale en rowActions/,
    /on\.success\.params\.user: «session\.userId» lee la sesión y la app no declara auth/,
    /on\.error\.params\.q: «form\.title» no es un campo del formulario/,
    /rowActions\.Abrir\.params\.theme: «env\.THEME» usa la raíz env\.\*/
  ];
  assert.equal(refs.length, expect.length, refs.join('\n'));
  for (const pattern of expect) assert.ok(refs.some((m) => pattern.test(m)), `falta ${pattern}\n${refs.join('\n')}`);
  // state.* (D8) lee un estado de cliente declarado: sin declararlo, REF-STATE.
  assert.deepEqual(messages(run(ws).errors, 'REF-STATE'), ['sections.products.rowActions.Abrir.params.cart: «state.cart» state.cart no está declarado (state en app.feel.yaml o en el módulo)']);
});

const RICH_CONTRACT = {
  openapi: '3.1.0',
  info: { title: 'catalog', version: '2.0.0' },
  paths: {
    '/products': {
      get: {
        operationId: 'listProducts',
        responses: {
          200: {
            description: 'ok',
            content: {
              'application/json': {
                schema: { type: 'object', properties: { items: { type: 'array', items: { $ref: '#/components/schemas/Product' } }, total: { type: 'integer' } } }
              }
            }
          }
        }
      },
      post: { operationId: 'createProduct', responses: { 201: { description: 'created' } } }
    },
    '/products/{id}': {
      get: {
        operationId: 'getProduct',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: { 200: { description: 'ok', content: { 'application/json': { schema: { $ref: '#/components/schemas/Product' } } } } }
      },
      delete: { operationId: 'deleteProduct', responses: { 204: { description: 'deleted' } } }
    },
    '/tags': {
      get: { operationId: 'listTags', responses: { 200: { description: 'ok', content: { 'application/json': { schema: { type: 'array', items: { type: 'object', additionalProperties: true } } } } } } }
    }
  },
  components: {
    schemas: {
      Product: {
        allOf: [
          { type: 'object', properties: { id: { type: 'string' } } },
          { type: 'object', properties: { name: { type: 'string' }, price: { type: 'number' }, category: { type: 'object', properties: { name: { type: 'string' } } } } }
        ]
      }
    }
  }
};

test('CHK-COLUMN-FIELD, CHK-ITEM-FIELD y CHK-DETAIL-FIELD: lo que se pinta frente a la respuesta', () => {
  const ws = workspace();
  writeYamlFile(path.join(ws, 'contracts', 'catalog', 'openapi.yaml'), RICH_CONTRACT);
  editYaml(pageFile(ws, 'catalog', 'product-list'), (p) => {
    p.sections = [
      { id: 'products', type: 'table', operation: 'catalog.listProducts', columns: [{ field: 'name' }, { field: 'category.name' }, { field: 'colour' }, { field: 'category.code' }] },
      { id: 'cards', type: 'cards', operation: 'catalog.listProducts', item: { title: 'name', badge: 'rating', meta: ['price', 'stock'] } },
      { id: 'tags', type: 'list', operation: 'catalog.listTags', item: { title: 'anything' } }
    ];
  });
  writeYamlFile(pageFile(ws, 'catalog', 'product-detail'), {
    page: 'product-detail',
    route: '/:id',
    params: [{ name: 'id' }],
    sections: [{ id: 'product', type: 'detail', operation: 'catalog.getProduct', fields: [{ name: 'name', widget: 'text' }, { name: 'weight', widget: 'text' }] }]
  });
  const { warnings } = run(ws);
  assert.deepEqual(messages(warnings, 'CHK-COLUMN-FIELD').map((m) => m.split(':')[0]), ['sections.products.columns.colour', 'sections.products.columns.category.code']);
  assert.deepEqual(messages(warnings, 'CHK-ITEM-FIELD').map((m) => m.split(':')[0]), ['sections.cards.item.badge', 'sections.cards.item.meta']);
  assert.ok(messages(warnings, 'CHK-ITEM-FIELD').some((m) => /«stock» no está en la respuesta de catalog\.listProducts/.test(m)));
  assert.deepEqual(messages(warnings, 'CHK-DETAIL-FIELD').map((m) => m.split(':')[0]), ['sections.product.fields.weight']);
  // Propiedades abiertas (additionalProperties) o sin schema: no se puede saber, no se avisa.
  assert.ok(!warnings.some((w) => /sections\.tags/.test(w.message)));
});

test('feel add fragment crea un fragmento de campos o de secciones que valida', () => {
  const ws = workspace();
  for (const args of [['address'], ['promo', '--sections']]) {
    const result = feel(ws, 'add', 'fragment', ...args);
    assert.equal(result.status, 0, result.out);
  }
  assert.ok(Array.isArray(readYamlFile(fragmentFile(ws, 'address')).fields));
  assert.ok(Array.isArray(readYamlFile(fragmentFile(ws, 'promo')).sections));
  assert.notEqual(feel(ws, 'add', 'fragment', 'address').status, 0, 'no pisa uno existente');
  assert.notEqual(feel(ws, 'add', 'fragment', 'Address').status, 0);
  editYaml(pageFile(ws, 'catalog', 'product-list'), (p) => {
    p.sections = [{ use: 'promo' }, { id: 'f', type: 'form', fields: [{ use: 'address' }] }];
  });
  const report = run(ws);
  assert.deepEqual(ids(report.errors), []);
});

test('contract fake: una demanda en un fragmento se deriva una vez y se reescribe en el fragmento', () => {
  const ws = workspace();
  writeYamlFile(fragmentFile(ws, 'reviews'), {
    fragment: 'reviews',
    sections: [{ id: 'review-list', type: 'list', needs: { service: 'reviews', description: 'Reseñas' }, item: { title: 'author' }, empty: 'Sin reseñas' }]
  });
  fs.appendFileSync(fragmentFile(ws, 'reviews'), '# comentario del diseñador\n');
  editYaml(pageFile(ws, 'catalog', 'product-list'), (p) => {
    p.sections = [{ id: 'hero', type: 'hero', content: 'Hola' }, { use: 'reviews' }];
  });
  writeYamlFile(pageFile(ws, 'catalog', 'other'), { page: 'other', route: '/other', sections: [{ use: 'reviews' }] });
  const pageBefore = fs.readFileSync(pageFile(ws, 'catalog', 'product-list'), 'utf8');

  const result = feel(ws, 'contract', 'fake', 'reviews');
  assert.equal(result.status, 0, result.out);
  assert.match(result.out, /reviews: 1 operación/);
  const fragment = fs.readFileSync(fragmentFile(ws, 'reviews'), 'utf8');
  assert.match(fragment, /operation: reviews\.listReview/);
  assert.match(fragment, /# comentario del diseñador/);
  assert.equal(fs.readFileSync(pageFile(ws, 'catalog', 'product-list'), 'utf8'), pageBefore, 'la página no se toca');
  assert.ok(!ids(run(ws).pending).includes('OBL-DATA-NEED'));
});

test('evolución: cambiar un fragmento marca las páginas que lo usan', () => {
  const ws = workspace();
  writeYamlFile(fragmentFile(ws, 'address'), ADDRESS);
  writeYamlFile(pageFile(ws, 'catalog', 'product-new'), productForm([{ name: 'name' }, { use: 'address' }]));
  const model = () => buildAppModel({ root: ws, appDir: appDir(ws) });
  const before = designSnapshot(model());
  editYaml(fragmentFile(ws, 'address'), (f) => {
    f.fields.push({ name: 'zip', label: 'CP', widget: 'input' });
  });
  const diff = diffDesign(before, designSnapshot(model()));
  assert.deepEqual(diff.pages.changed.map((c) => c.id), ['catalog/product-new']);
  assert.deepEqual(diff.pages.changed[0].sections.changed.map((s) => s.id), ['product-form']);
  assert.ok(YAML.stringify(readYamlFile(pageFile(ws, 'catalog', 'product-new'))).includes('use: address'), 'la página no cambió');
});
