import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { acceptanceFiles, buildAppModel, fidelityFiles } from '../src/gen/index.js';
import { frameTargets, loadDesignFrames } from '../src/lib/design-frames.js';
import { appDir, editYaml, pageFile, workspace } from './helpers.js';

const url = (node) => `https://www.figma.com/design/AbC/Tienda?node-id=${node}`;
const B = (x, y, width, height) => ({ absoluteBoundingBox: { x, y, width, height } });

/** Página con frame 1-2, una sección con nodo propio (1-4) y otra sin él; el layout main con cabecera 1-3. */
function withFrames() {
  const ws = workspace();
  editYaml(path.join(appDir(ws), 'layouts', 'main.layout.feel.yaml'), (l) => {
    l.regions = [
      { id: 'header', type: 'header', reference: { figma: url('1-3') } },
      { id: 'content', type: 'outlet' }
    ];
  });
  editYaml(pageFile(ws, 'catalog', 'product-list'), (p) => {
    p.reference.figma = url('1-2');
    p.sections = [
      { id: 'products', type: 'table', operation: 'catalog.listProducts', reference: { figma: url('1-4') } },
      { id: 'intro', type: 'content', content: 'Hola' }
    ];
  });
  return ws;
}

/** El frame 1-2 a partir de (100, 1000): cabecera arriba y la tabla, con dos imágenes (una oculta no cuenta). */
function frameTree() {
  return {
    id: '1:2',
    name: 'Productos',
    type: 'FRAME',
    ...B(100, 1000, 1440, 900),
    children: [
      { id: '1:3', name: 'Cabecera', type: 'INSTANCE', ...B(100, 1000, 1440, 80) },
      {
        id: '1:4',
        name: 'Tabla',
        type: 'FRAME',
        ...B(200, 1100, 1200, 600),
        children: [
          { id: '9:1', name: 'foto', type: 'RECTANGLE', fills: [{ type: 'IMAGE' }], ...B(200, 1100, 100, 100) },
          { id: '9:2', name: 'foto', type: 'RECTANGLE', fills: [{ type: 'IMAGE' }], ...B(300, 1100, 100, 100) },
          { id: '9:3', name: 'oculta', type: 'RECTANGLE', visible: false, fills: [{ type: 'IMAGE' }], ...B(400, 1100, 100, 100) }
        ]
      }
    ]
  };
}

function fakeFetch(calls) {
  return async (target) => {
    const u = new URL(String(target));
    calls.push(u.pathname);
    const json = (body) => ({ ok: true, json: async () => body });
    if (u.pathname === '/v1/files/AbC/nodes') return json({ nodes: { '1:2': { document: frameTree() } } });
    if (u.pathname === '/v1/images/AbC') {
      assert.match(u.search, /scale=1/);
      return json({ err: null, images: { '1:2': 'https://cdn/frame' } });
    }
    return { ok: true, arrayBuffer: async () => new TextEncoder().encode('PNG-FRAME').buffer };
  };
}

test('frameTargets: por página con frame, las secciones y regiones con nodo propio del mismo archivo', () => {
  const ws = withFrames();
  const model = buildAppModel({ root: ws, appDir: appDir(ws) });
  assert.deepEqual(frameTargets(model), [
    {
      page: 'catalog/product-list',
      fileKey: 'AbC',
      frame: '1-2',
      anchors: [
        { kind: 'region', id: 'header', node: '1-3' },
        { kind: 'section', id: 'products', node: '1-4' }
      ]
    }
  ]);
});

test('loadDesignFrames + fidelityFiles: render, cajas relativas al frame, imágenes visibles y caché sin red', async () => {
  const ws = withFrames();
  const saved = process.env.FIGMA_TOKEN;
  process.env.FIGMA_TOKEN = 'secreto';
  try {
    const calls = [];
    const model = buildAppModel({ root: ws, appDir: appDir(ws) });
    model.designFrames = await loadDesignFrames(model, { fetch: fakeFetch(calls) });
    assert.equal(model.designFrames.source, 'figma');
    assert.deepEqual(model.designFrames.warnings, []);

    const files = fidelityFiles(model, { header: '// @generated\n' });
    const plan = JSON.parse(files.find((f) => f.path === 'accept/design-fidelity.gen.json').content);
    assert.deepEqual(plan.pages, [
      {
        id: 'catalog/product-list',
        url: '/catalog',
        signIn: { roles: [], permissions: [] },
        frame: 'accept/design-frames/catalog/product-list.png',
        width: 1440,
        height: 900,
        anchors: [
          { kind: 'region', id: 'header', box: { x: 0, y: 0, w: 1440, h: 80 }, images: 0 },
          { kind: 'section', id: 'products', box: { x: 100, y: 100, w: 1200, h: 600 }, images: 2 }
        ]
      }
    ]);
    assert.equal(files.find((f) => f.path === 'accept/design-frames/catalog/product-list.png').content.toString(), 'PNG-FRAME');
    assert.match(files.find((f) => f.path === 'accept/design-fidelity.gen.ts').content, /^\/\/ @generated\n\/\/ Design fidelity gate/);
    // El índice de capturas toma el render como imagen de referencia del revisor.
    const index = JSON.parse(acceptanceFiles(model).find((f) => f.path === 'accept/design-screens.gen.json').content);
    assert.equal(index.screens[0].image, 'accept/design-frames/catalog/product-list.png');
    assert.ok(fs.existsSync(path.join(appDir(ws), '.preview', 'fidelity', 'AbC_1-2.png')));

    // Sin red (check): lo guardado, sin llamar a Figma.
    const offline = buildAppModel({ root: ws, appDir: appDir(ws) });
    const before = calls.length;
    offline.designFrames = await loadDesignFrames(offline, { online: false, fetch: fakeFetch(calls) });
    assert.equal(calls.length, before);
    assert.equal(offline.designFrames.frames.get('catalog/product-list').nodes['1-4'].images, 2);
  } finally {
    if (saved === undefined) delete process.env.FIGMA_TOKEN;
    else process.env.FIGMA_TOKEN = saved;
  }
});

test('fidelityFiles: sin frames, las páginas salen sin frame (el runner las salta) y sin Figma no hay puerta', async () => {
  const ws = withFrames();
  const model = buildAppModel({ root: ws, appDir: appDir(ws) });
  model.designFrames = await loadDesignFrames(model, { online: false });
  assert.match(model.designFrames.warnings.join('\n'), /Sin frame de Figma para catalog\/product-list/);
  const plan = JSON.parse(fidelityFiles(model).find((f) => f.path === 'accept/design-fidelity.gen.json').content);
  assert.deepEqual(plan.pages[0], { id: 'catalog/product-list', url: '/catalog', signIn: { roles: [], permissions: [] }, frame: null, width: null, height: null, anchors: [] });

  editYaml(pageFile(ws, 'catalog', 'product-list'), (p) => {
    delete p.reference;
  });
  assert.deepEqual(fidelityFiles(buildAppModel({ root: ws, appDir: appDir(ws) })), []);
});
