import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { loadApp } from '../src/lib/app.js';
import { parseFigmaUrl } from '../src/lib/figma.js';
import { collectNeeds } from '../src/lib/needs.js';
import { validateApp } from '../src/lib/validate-app.js';
import { appDir, editYaml, feel, pageFile, readYamlFile, workspace, writeYamlFile } from './helpers.js';

const ids = (items) => items.map((i) => i.id);
const run = (ws, options = {}) => validateApp(loadApp(appDir(ws)), { root: ws, ...options });
const FILE = 'https://www.figma.com/design/AbC123/Tienda';

test('parseFigmaUrl distingue archivo, nodo, rama, prototipo y FigJam', () => {
  assert.deepEqual(parseFigmaUrl(FILE), { kind: 'design', fileKey: 'AbC123', nodeId: null });
  assert.deepEqual(parseFigmaUrl(`${FILE}?node-id=12-34&t=x`), { kind: 'design', fileKey: 'AbC123', nodeId: '12-34' });
  assert.equal(parseFigmaUrl(`${FILE}?node-id=12%3A34`).nodeId, '12-34');
  assert.equal(parseFigmaUrl('https://www.figma.com/design/AbC123/branch/Br4nch/Tienda?node-id=1-2').fileKey, 'Br4nch');
  assert.equal(parseFigmaUrl('https://www.figma.com/file/AbC123/Tienda').kind, 'file');
  assert.equal(parseFigmaUrl('https://www.figma.com/proto/AbC123/Tienda').kind, 'proto');
  assert.equal(parseFigmaUrl('https://example.com/x').kind, null);
});

test('SCHEMA: una URL de prototipo o de FigJam no vale como referencia', () => {
  const ws = workspace();
  editYaml(pageFile(ws, 'catalog', 'product-list'), (p) => {
    p.reference.figma = 'https://www.figma.com/proto/AbC123/Tienda?node-id=1-2';
  });
  assert.ok(run(ws).errors.some((e) => e.id === 'SCHEMA' && /reference\.figma/.test(e.message)));
});

test('CHK-FIGMA-NODE: una página con la URL del archivo', () => {
  const ws = workspace();
  editYaml(pageFile(ws, 'catalog', 'product-list'), (p) => {
    p.reference.figma = FILE;
  });
  assert.ok(ids(run(ws).warnings).includes('CHK-FIGMA-NODE'));
});

test('CHK-FIGMA-FILE: una página de otro archivo que el de la app', () => {
  const ws = workspace();
  editYaml(path.join(appDir(ws), 'app.feel.yaml'), (app) => {
    app.design = { figma: FILE };
  });
  const report = run(ws); // la página del workspace base apunta al archivo «x»
  assert.ok(ids(report.warnings).includes('CHK-FIGMA-FILE'));

  editYaml(pageFile(ws, 'catalog', 'product-list'), (p) => {
    p.reference.figma = `${FILE}?node-id=5-6`;
  });
  assert.ok(!ids(run(ws).warnings).includes('CHK-FIGMA-FILE'));
});

test('needs: pendiente OBL-DATA-NEED, bloquea --ready y cuenta como operación del form', () => {
  const ws = workspace();
  editYaml(pageFile(ws, 'catalog', 'product-list'), (p) => {
    p.sections = [
      {
        id: 'review-form',
        type: 'form',
        needs: { service: 'reviews', description: 'Publicar una reseña', input: ['rating', 'comment'], output: ['id'] },
        fields: [{ name: 'rating', widget: 'rating' }, { name: 'comment', widget: 'textarea' }],
        on: { success: { toast: 'Gracias' }, error: { alert: 'No se pudo publicar' } }
      }
    ];
  });
  const report = run(ws);
  assert.equal(report.errors.length, 0);
  assert.ok(ids(report.pending).includes('OBL-DATA-NEED'));
  assert.ok(!ids(report.pending).includes('OBL-FORM-OPERATION'));
  assert.ok(ids(run(ws, { ready: true }).errors).includes('OBL-DATA-NEED'));
});

test('SCHEMA: operation y needs a la vez', () => {
  const ws = workspace();
  editYaml(pageFile(ws, 'catalog', 'product-list'), (p) => {
    p.sections = [
      { id: 'list', type: 'list', operation: 'catalog.listProducts', needs: { description: 'Productos' }, empty: 'Nada' }
    ];
  });
  assert.ok(ids(run(ws).errors).includes('SCHEMA'));
});

test('collectNeeds recoge secciones y acciones, con su acceso de lectura o escritura', () => {
  const ws = workspace();
  editYaml(pageFile(ws, 'catalog', 'product-list'), (p) => {
    p.sections = [
      {
        id: 'products',
        type: 'table',
        needs: { service: 'catalog', description: 'Productos con stock' },
        columns: [{ field: 'name' }],
        empty: 'Sin productos',
        rowActions: [{ label: 'Archivar', kind: 'operation', needs: { service: 'catalog', description: 'Archivar un producto' } }]
      }
    ];
  });
  const found = collectNeeds(loadApp(appDir(ws)));
  assert.deepEqual(
    found.map((n) => [n.where, n.access]),
    [
      ['sections.products', 'read'],
      ['sections.products.rowActions.Archivar', 'write']
    ]
  );
});

test('feel needs escribe API-NEEDS.md por servicio y lo retira cuando ya no hay demandas', () => {
  const ws = workspace();
  editYaml(pageFile(ws, 'catalog', 'product-list'), (p) => {
    p.sections = [
      { id: 'reviews', type: 'list', needs: { service: 'reviews', description: 'Reseñas del producto' }, empty: 'Sin reseñas' },
      { id: 'banner', type: 'stats', needs: { description: 'Ventas del día' } }
    ];
  });
  const file = path.join(appDir(ws), 'API-NEEDS.md');
  const first = feel(ws, 'needs');
  assert.equal(first.status, 0, first.out);
  const md = fs.readFileSync(file, 'utf8');
  assert.match(md, /## reviews/);
  assert.match(md, /## Sin servicio asignado/);
  assert.match(md, /Reseñas del producto/);
  assert.ok(md.indexOf('## reviews') < md.indexOf('## Sin servicio asignado'));

  editYaml(pageFile(ws, 'catalog', 'product-list'), (p) => {
    p.sections = [{ id: 'main', type: 'content', content: 'x' }];
  });
  assert.equal(feel(ws, 'needs').status, 0);
  assert.ok(!fs.existsSync(file));
});

test('feel add page avisa si --figma es la URL del archivo y rechaza un prototipo', () => {
  const ws = workspace();
  const withFile = feel(ws, 'add', 'page', 'catalog/product-detail', '--route', '/detail', '--figma', FILE);
  assert.equal(withFile.status, 0, withFile.out);
  assert.match(withFile.out, /Copy link to selection/);

  const proto = feel(ws, 'add', 'page', 'catalog/promo', '--route', '/promo', '--figma', 'https://www.figma.com/proto/AbC123/x');
  assert.equal(proto.status, 1);
});

test('feel new --figma declara design.figma en el manifiesto', () => {
  const ws = workspace();
  assert.equal(feel(ws, 'new', 'store', '--figma', FILE).status, 0);
  assert.equal(readYamlFile(path.join(ws, 'specs', 'store', 'app.feel.yaml')).design.figma, FILE);
});

test('CHK-FIGMA-FILE: los archivos de design.files también son de la app', () => {
  const ws = workspace();
  const manifest = path.join(appDir(ws), 'app.feel.yaml');
  editYaml(manifest, (app) => {
    app.design = { figma: FILE, files: [{ figma: 'https://www.figma.com/design/x/Entrega', scope: 'catálogo' }] };
  });
  assert.ok(!ids(run(ws).warnings).includes('CHK-FIGMA-FILE'));
  editYaml(manifest, (app) => {
    app.design.files = [];
  });
  assert.ok(ids(run(ws).warnings).includes('CHK-FIGMA-FILE'));
});

test('CHK-FIGMA-DUP: dos páginas con el mismo frame; una página y un layout sí pueden compartirlo', () => {
  const ws = workspace();
  const frame = 'https://www.figma.com/design/x?node-id=1-2';
  const copy = pageFile(ws, 'catalog', 'product-copy');
  writeYamlFile(copy, { page: 'product-copy', route: '/copy', reference: { figma: frame }, sections: [{ id: 'main', type: 'content', content: 'x' }] });
  assert.equal(run(ws).warnings.filter((w) => w.id === 'CHK-FIGMA-DUP').length, 1);

  fs.rmSync(copy);
  editYaml(path.join(appDir(ws), 'layouts', 'main.layout.feel.yaml'), (layout) => {
    layout.reference = { figma: frame };
  });
  assert.ok(!ids(run(ws).warnings).includes('CHK-FIGMA-DUP'));
});
