import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as nodeModule from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { parseFigmaUrl } from '../src/lib/figma.js';
import { hasLogic } from '../src/gen/code/expressions.js';
import { FIDELITY_LEVELS, acceptanceFiles, buildAppModel, fidelityAnchors, fidelityFiles, fidelityThresholds, screensPlan, FIDELITY_METRICS } from '../src/gen/index.js';
import { visibleTexts } from '../src/lib/figma-texts.js';
import { frameTargets, loadDesignFrames } from '../src/lib/design-frames.js';
import { appDir, editYaml, feel, pageFile, workspace } from './helpers.js';

const url = (node) => `https://www.figma.com/design/AbC/Tienda?node-id=${node}`;
const B = (x, y, width, height) => ({ absoluteBoundingBox: { x, y, width, height } });
const text = (id, characters, box, { size = 16, weight = 400, rgb = [0, 0, 0] } = {}) => ({
  id,
  name: characters,
  type: 'TEXT',
  characters,
  style: { fontSize: size, fontWeight: weight, lineHeightPx: size * 1.5 },
  fills: [{ type: 'SOLID', color: { r: rgb[0], g: rgb[1], b: rgb[2], a: 1 } }],
  ...box
});

/**
 * Página con frame 1-2: una tabla con nodo propio (1-4), una sección sin él, unas pestañas cuya sección «notes»
 * tiene su nodo (2-1) y un modal «quick» con nodo (3-1) y una sección con nodo dentro (3-2); el layout main con su
 * cabecera (1-3).
 */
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
      {
        id: 'products',
        type: 'table',
        operation: 'catalog.listProducts',
        reference: { figma: url('1-4') },
        columns: [{ field: 'name', label: 'Nombre' }],
        actions: [{ label: 'Alta rápida', kind: 'open', to: 'quick' }]
      },
      { id: 'intro', type: 'content', content: 'Hola' },
      {
        id: 'more',
        type: 'tabs',
        tabs: [
          { id: 'main', label: 'General', sections: [{ id: 'summary', type: 'content', content: 'Resumen' }] },
          { id: 'extra', label: 'Notas', sections: [{ id: 'notes', type: 'content', content: 'Notas', reference: { figma: url('2-1') } }] }
        ]
      }
    ];
    p.modals = [{ id: 'quick', title: 'Alta rápida', reference: { figma: url('3-1') }, sections: [{ id: 'quick-intro', type: 'content', content: 'Rápido', reference: { figma: url('3-2') } }] }];
  });
  return ws;
}

/** Los árboles de Figma de los nodos raíz (frame, modal y la sección de la pestaña). */
function trees() {
  return {
    '1:2': {
      id: '1:2',
      name: 'Productos',
      type: 'FRAME',
      ...B(100, 1000, 1440, 900),
      children: [
        { id: '1:3', name: 'Cabecera', type: 'INSTANCE', ...B(100, 1000, 1440, 80), children: [text('t1', 'Tienda', B(120, 1020, 80, 24), { size: 20, weight: 700 })] },
        {
          id: '1:4',
          name: 'Tabla',
          type: 'FRAME',
          ...B(200, 1100, 1200, 600),
          children: [
            text('t2', 'Productos', B(200, 1100, 200, 32), { size: 24, weight: 600, rgb: [0.1, 0.1, 0.1] }),
            { id: '9:1', name: 'foto', type: 'RECTANGLE', fills: [{ type: 'IMAGE' }], ...B(200, 1150, 100, 100) },
            { id: '9:2', name: 'foto', type: 'RECTANGLE', fills: [{ type: 'IMAGE' }], ...B(300, 1150, 100, 100) },
            { id: '9:3', name: 'oculta', type: 'RECTANGLE', visible: false, fills: [{ type: 'IMAGE' }], ...B(400, 1150, 100, 100) },
            { ...text('t3', 'Oculto', B(400, 1300, 50, 20)), visible: false }
          ]
        }
      ]
    },
    '3:1': {
      id: '3:1',
      name: 'Modal',
      type: 'FRAME',
      ...B(3000, 0, 480, 320),
      children: [{ id: '3:2', name: 'Intro', type: 'FRAME', ...B(3020, 40, 440, 100), children: [text('t4', 'Rápido', B(3020, 40, 100, 20))] }]
    },
    '2:1': { id: '2:1', name: 'Notas', type: 'FRAME', ...B(5000, 0, 1200, 400), children: [] },
    // Un nodo dentro de una instancia: su id lleva la ruta de la instancia (I<instancia>;<nodo>).
    '4:1': { id: '4:1', name: 'Vista previa', type: 'FRAME', ...B(7000, 0, 500, 600), children: [] },
    // La página a 390 (5-1), con su tabla (5-2), y el modal a ese ancho (5-3).
    '5:1': { id: '5:1', name: 'Productos móvil', type: 'FRAME', ...B(9000, 0, 390, 1200), children: [{ id: '5:2', name: 'Tabla', type: 'FRAME', ...B(9016, 100, 358, 700), children: [] }] },
    // Estados de la tabla dibujados aparte: con dos filas elegidas (6-1) y su menú de acciones abierto (6-2).
    '6:1': { id: '6:1', name: 'Tabla con selección', type: 'FRAME', ...B(11000, 0, 1200, 640), children: [text('t6', 'Dos elegidos', B(11000, 0, 200, 24))] },
    '6:2': { id: '6:2', name: 'Menú', type: 'FRAME', ...B(11500, 0, 240, 180), children: [] },
    // El estado con dos filas elegidas, a 390 px.
    '6:3': { id: '6:3', name: 'Tabla con selección móvil', type: 'FRAME', ...B(12000, 0, 358, 720), children: [] },
    '5:3': { id: '5:3', name: 'Modal móvil', type: 'FRAME', ...B(9500, 0, 390, 844), children: [] },
    'I2:1;7:1': { id: 'I2:1;7:1', name: 'Aviso', type: 'FRAME', ...B(5000, 0, 600, 120), children: [] }
  };
}

function fakeFetch(calls) {
  return async (target) => {
    const u = new URL(String(target));
    calls.push(u.pathname);
    const json = (body) => ({ ok: true, json: async () => body });
    const ids = (u.searchParams.get('ids') ?? '').split(',');
    if (u.pathname === '/v1/files/AbC/nodes') return json({ nodes: Object.fromEntries(ids.map((id) => [id, { document: trees()[id] }])) });
    if (u.pathname === '/v1/images/AbC') {
      assert.match(u.search, /scale=1/);
      return json({ err: null, images: Object.fromEntries(ids.map((id) => [id, `https://cdn/${id}`])) });
    }
    return { ok: true, arrayBuffer: async () => new TextEncoder().encode(`PNG ${u.pathname}`).buffer };
  };
}

test('frameTargets: el frame, lo que se mide dentro, los modales y las secciones de las pestañas', () => {
  const ws = withFrames();
  const model = buildAppModel({ root: ws, appDir: appDir(ws) });
  assert.deepEqual(frameTargets(model), [
    {
      page: 'catalog/product-list',
      fileKey: 'AbC',
      frame: '1-2',
      inside: ['1-3', '1-4'],
      modals: [{ id: 'quick', node: '3-1', inside: ['3-2'] }],
      tabs: [{ tabs: 'more', tab: 'extra', label: 'Notas', section: 'notes', node: '2-1' }]
    }
  ]);
});

test('fidelityThresholds: un nivel y umbrales sueltos encima; sin nada, default', () => {
  assert.deepEqual(fidelityThresholds(null), { level: 'default', ...FIDELITY_LEVELS.default });
  const strict = fidelityThresholds({ level: 'strict', similarity: 0.8, typography: { color: 0.1 } });
  assert.equal(strict.level, 'strict');
  assert.equal(strict.similarity, 0.8);
  assert.equal(strict.pageSimilarity, FIDELITY_LEVELS.strict.pageSimilarity);
  assert.deepEqual(strict.typography, { ...FIDELITY_LEVELS.strict.typography, color: 0.1 });
  assert.equal(fidelityThresholds({ level: 'otro' }).level, 'default');
  // Los anchos de desbordamiento: por defecto 1280/768/390; lo declarado los sustituye entero ([] no comprueba).
  assert.deepEqual(fidelityThresholds(null).widths, [1280, 1024, 768, 390]);
  assert.deepEqual(fidelityThresholds({ level: 'strict', widths: [] }).widths, []);
  assert.deepEqual(fidelityThresholds({ widths: [1024] }).widths, [1024]);
});

test('loadDesignFrames + fidelityFiles: página, modal y pestaña, con imágenes, textos, umbrales del diseñador y caché', async () => {
  const ws = withFrames();
  editYaml(path.join(appDir(ws), 'app.feel.yaml'), (a) => {
    a.fidelity = { level: 'strict', similarity: 0.8 };
  });
  const saved = process.env.FIGMA_TOKEN;
  process.env.FIGMA_TOKEN = 'secreto';
  try {
    const calls = [];
    const model = buildAppModel({ root: ws, appDir: appDir(ws) });
    model.designFrames = await loadDesignFrames(model, { fetch: fakeFetch(calls) });
    assert.equal(model.designFrames.source, 'figma');
    assert.deepEqual(model.designFrames.warnings, []);

    const files = fidelityFiles(model, { header: '// @generated\n', screens: screensPlan(model) });
    const plan = JSON.parse(files.find((f) => f.path === 'accept/design-fidelity.gen.json').content);
    assert.equal(plan.thresholds.level, 'strict');
    assert.equal(plan.thresholds.similarity, 0.8);
    const [page] = plan.pages;
    assert.equal(page.frame, 'accept/design-frames/catalog/product-list.png');
    assert.deepEqual([page.width, page.height], [1440, 900]);
    assert.deepEqual(
      page.anchors.map(({ kind, id, box, images }) => ({ kind, id, box, images })),
      [
        { kind: 'region', id: 'header', box: { x: 0, y: 0, w: 1440, h: 80 }, images: 0 },
        { kind: 'section', id: 'products', box: { x: 100, y: 100, w: 1200, h: 600 }, images: 2 }
      ]
    );
    // Los textos visibles, con su estilo en Figma; el oculto no.
    assert.deepEqual(page.anchors[1].texts, [{ text: 'Productos', size: 24, weight: 600, lineHeight: 36, color: '#1a1a1a', align: 'left', box: { x: 0, y: 0, w: 200, h: 32 } }]);

    const [modal, tab] = page.states;
    assert.deepEqual(
      { ...modal, texts: undefined, anchors: undefined },
      { kind: 'modal', id: 'quick', press: 'Alta rápida', dialog: 'Alta rápida', frame: 'accept/design-frames/catalog/product-list--quick.png', width: 480, height: 320, images: 0, texts: undefined, anchors: undefined }
    );
    assert.deepEqual(modal.anchors.map((a) => [a.id, a.box]), [['quick-intro', { x: 20, y: 40, w: 440, h: 100 }]]);
    assert.deepEqual(
      { ...tab, anchors: undefined },
      { kind: 'tab', id: 'more/extra/notes', tab: 'Notas', frame: 'accept/design-frames/catalog/product-list--more-extra-notes.png', anchors: undefined }
    );
    assert.deepEqual(tab.anchors[0].box, { x: 0, y: 0, w: 1200, h: 400 });
    assert.equal(files.find((f) => f.path === modal.frame).content.toString(), 'PNG /3:1');
    assert.match(files.find((f) => f.path === 'accept/design-fidelity.gen.ts').content, /^\/\/ @generated\n\/\/ Design fidelity gate/);

    // El índice de capturas toma el render como imagen de referencia del revisor.
    const index = JSON.parse(acceptanceFiles(model).find((f) => f.path === 'accept/design-screens.gen.json').content);
    assert.equal(index.screens.find((s) => s.unit === 'page catalog/product-list' && s.state === 'loaded').image, 'accept/design-frames/catalog/product-list.png');
    assert.ok(fs.existsSync(path.join(appDir(ws), '.preview', 'fidelity', 'AbC_3-1.png')));

    // Sin red (check): lo guardado, sin llamar a Figma.
    const offline = buildAppModel({ root: ws, appDir: appDir(ws) });
    const before = calls.length;
    offline.designFrames = await loadDesignFrames(offline, { online: false, fetch: fakeFetch(calls) });
    assert.equal(calls.length, before);
    assert.equal(offline.designFrames.nodes.get('AbC/1-4').images, 2);
    assert.equal(offline.designFrames.nodes.get('AbC/2-1').png.toString(), 'PNG /2:1');

    // El manifiesto con fidelity sigue siendo válido.
    const validated = feel(ws, 'validate', 'shop');
    assert.equal(validated.status, 0, validated.out);
  } finally {
    if (saved === undefined) delete process.env.FIGMA_TOKEN;
    else process.env.FIGMA_TOKEN = saved;
  }
});

test('fidelityFiles: una sección citada con un nodo de instancia (I…%3B…) se mide con su render', async () => {
  const ws = withFrames();
  editYaml(pageFile(ws, 'catalog', 'product-list'), (p) => {
    p.sections[2].tabs[1].sections[0].reference.figma = url('I2-1%3B7-1');
  });
  const saved = process.env.FIGMA_TOKEN;
  process.env.FIGMA_TOKEN = 'secreto';
  try {
    const model = buildAppModel({ root: ws, appDir: appDir(ws) });
    model.designFrames = await loadDesignFrames(model, { fetch: fakeFetch([]) });
    const plan = JSON.parse(fidelityFiles(model, { screens: screensPlan(model) }).find((f) => f.path === 'accept/design-fidelity.gen.json').content);
    const tab = plan.pages[0].states.find((s) => s.kind === 'tab');
    assert.equal(tab?.id, 'more/extra/notes');
    assert.deepEqual(tab.anchors[0].box, { x: 0, y: 0, w: 600, h: 120 });
  } finally {
    if (saved === undefined) delete process.env.FIGMA_TOKEN;
    else process.env.FIGMA_TOKEN = saved;
  }
});

test('runner: recorta el render al nodo (Figma exporta su sombra) y mide un diálogo sin hueco de barra de scroll', async () => {
  const runner = fs.readFileSync(path.join(import.meta.dirname, '..', 'src', 'gen', 'fidelity-runner.ts.txt'), 'utf8');
  // Cada render se lee con el tamaño de su nodo: página, modal y sección de pestaña.
  assert.match(runner, /readPng\(entry\.frame!, \{ w: entry\.width, h: entry\.height \}\)/);
  assert.match(runner, /readPng\(state\.frame, node\)/);
  // La función, sobre una imagen de 520x344 con el nodo de 500x320 a (10, 8): el mismo código, sin tipos.
  const body = runner.slice(runner.indexOf('function readPng'), runner.indexOf('function crop'));
  const js = body.replace(/\(file: string, node\?: \{[^)]*\): PNG/, '(png, node)').replace(/\n\s*const png = PNG[^\n]+/, '').replaceAll(': number', '').replace('(i) => number', '').replace(/, at\)/, ', at)').replace('at: ', 'at');
  const cut = new Function('crop', `${js}; return readPng;`)((png, box) => box);
  const png = { width: 520, height: 344, data: new Uint8Array(520 * 344 * 4) };
  for (let y = 8; y < 328; y += 1) for (let x = 10; x < 510; x += 1) png.data[(y * 520 + x) * 4 + 3] = 255;
  assert.deepEqual(cut(png, { w: 500, h: 320 }), { x: 10, y: 8, w: 500, h: 320 });
  // Sin sobrante, la imagen tal cual; sin borde opaco (un nodo sin fondo), centrado.
  assert.equal(cut({ ...png, width: 500, height: 320 }, { w: 500, h: 320 }).width, 500);
  assert.deepEqual(cut({ ...png, data: new Uint8Array(520 * 344 * 4) }, { w: 500, h: 320 }), { x: 10, y: 12, w: 500, h: 320 });
  // Un modal cuyo nodo es la pantalla entera se compara donde la app lo pinta; un panel a toda la altura de la
  // ventana no se mide por la altura con la que se dibujó su frame.
  assert.match(runner, /const screen = entry\.width !== null && state\.width >= entry\.width \* 0\.95 && at\.w < state\.width \* 0\.95;/);
  assert.match(runner, /const frameCrop = screen \? crop\(frame, at\) : box\.hidden \|\| windowTall \?/);
  assert.match(runner, /if \(!screen && !windowTall && Math\.abs\(height - state\.height\)/);
  // El color de un texto cuenta la opacidad de lo que lo contiene: el frame lo dibuja ya atenuado.
  assert.match(runner, /opacity \*= Number\(getComputedStyle\(up\)\.opacity\) \|\| 1;/);
  assert.match(runner, /color: hexOf\(cs\.color, opacity\)/);
  assert.match(runner, /scrollbar-gutter: auto !important[^\n]+\n\s+const shot = PNG\.sync\.read\(await page\.screenshot/);
});

test('reference.variants (DSL 0.3): la página a otro ancho se mide contra su frame, con lo que tiene nodo a ese ancho', async () => {
  const ws = withFrames();
  editYaml(pageFile(ws, 'catalog', 'product-list'), (p) => {
    p.reference.variants = [{ width: 390, figma: url('5-1') }];
    p.sections[0].reference.variants = [{ width: 390, figma: url('5-2') }];
    p.modals[0].reference.variants = [{ width: 390, figma: url('5-3') }];
  });
  const saved = process.env.FIGMA_TOKEN;
  process.env.FIGMA_TOKEN = 'secreto';
  try {
    const model = buildAppModel({ root: ws, appDir: appDir(ws) });
    const [target] = frameTargets(model);
    assert.deepEqual(target.variants, [{ width: 390, frame: '5-1', inside: ['5-2'], modals: [{ id: 'quick', node: '5-3', inside: [] }] }]);
    model.designFrames = await loadDesignFrames(model, { fetch: fakeFetch([]) });
    assert.deepEqual(model.designFrames.warnings, []);
    const files = fidelityFiles(model, { screens: screensPlan(model) });
    const [page] = JSON.parse(files.find((f) => f.path === 'accept/design-fidelity.gen.json').content).pages;
    assert.equal(page.width, 1440, 'el frame principal no cambia');
    const [mobile] = page.variants;
    assert.deepEqual([mobile.variant, mobile.width, mobile.height, mobile.frame], [390, 390, 1200, 'accept/design-frames/catalog/product-list@390.png']);
    // Solo lo que tiene nodo a ese ancho: la tabla (relativa a su frame), no la cabecera ni la pestaña.
    assert.deepEqual(mobile.anchors.map((a) => [a.kind, a.id, a.box]), [['section', 'products', { x: 16, y: 100, w: 358, h: 700 }]]);
    assert.deepEqual(mobile.states.map((s) => [s.kind, s.id, s.width, s.frame]), [['modal', 'quick', 390, 'accept/design-frames/catalog/product-list--quick@390.png']]);
    assert.ok(files.some((f) => f.path === 'accept/design-frames/catalog/product-list@390.png'));
    // El runner mide cada ancho con su frame, y una excepción vale para el ancho que nombra.
    const runner = files.find((f) => f.path === 'accept/design-fidelity.gen.ts').content;
    assert.match(runner, /const views: Entry\[\] = \[base, \.\.\.\(base\.variants \?\? \[\]\)/);
    assert.match(runner, /\(e\.width \?\? null\) === \(entry\.variant \?\? null\)/);
    // Un modal que llena la ventana (en un teléfono) es el panel: es opaco, y un fondo oscurecido no.
    assert.match(runner, /if \(el !== root && alpha >= 0\.99\) break;/);
    // Las capturas para la revisión de diseño, también a ese ancho.
    const shots = acceptanceFiles(model).find((f) => f.path === 'accept/design-screens.gen.ts').content;
    assert.ok(shots.includes(`await page.setViewportSize({ width: 390, height: 900 });\n    await page.screenshot({ path: "accept/design-screens/catalog/product-list@390.png"`), shots);
    const index = JSON.parse(acceptanceFiles(model).find((f) => f.path === 'accept/design-screens.gen.json').content);
    assert.deepEqual(index.screens.find((s) => s.unit === 'page catalog/product-list' && s.state === 'loaded').variants, [{ width: 390, screen: 'accept/design-screens/catalog/product-list@390.png', figma: url('5-1') }]);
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
  assert.deepEqual(plan.pages[0], { id: 'catalog/product-list', url: '/catalog', signIn: { roles: [], permissions: [] }, features: null, frame: null, width: null, height: null, layout: 'app/main', headers: ['header'], anchors: [], states: [] });

  editYaml(pageFile(ws, 'catalog', 'product-list'), (p) => {
    delete p.reference;
  });
  assert.deepEqual(fidelityFiles(buildAppModel({ root: ws, appDir: appDir(ws) })), []);
});

test('F38: una página sin frame entra a medir su desborde, y un carrito guardado, con una fila', () => {
  const ws = withFrames();
  assert.equal(feel(ws, 'add', 'page', 'catalog/cart', '--route', '/cart').status, 0);
  editYaml(path.join(appDir(ws), 'app.feel.yaml'), (app) => {
    app.feel = '0.3';
    app.state = [{ id: 'cart', persist: 'local', shape: { items: [{ productId: 'string', name: 'string', price: 'number' }], note: 'string' } }];
  });
  editYaml(pageFile(ws, 'catalog', 'cart'), (page) => {
    delete page.reference;
    page.sections = [{ id: 'lines', type: 'table', source: 'state.cart.items', columns: [{ field: 'name', label: 'Producto' }] }];
  });
  const model = buildAppModel({ root: ws, appDir: appDir(ws) });
  const plan = JSON.parse(fidelityFiles(model, { screens: screensPlan(model) }).find((f) => f.path === 'accept/design-fidelity.gen.json').content);
  const cart = plan.pages.find((page) => page.id === 'catalog/cart');
  assert.equal(cart.frame, null);
  assert.deepEqual(cart.stored, [
    { area: 'localStorage', key: `${model.name}.cart`, value: { state: { items: [{ productId: 'feel-1', name: 'Polera negra de prueba', price: 99990 }], note: '' }, version: 0 } }
  ]);
  assert.equal(plan.pages.find((page) => page.id === 'catalog/product-list').stored, undefined);
  // F50: la captura para la revisión de diseño, también con la fila.
  const shots = acceptanceFiles(model).find((f) => f.path === 'accept/design-screens.gen.ts').content;
  assert.match(shots, /test\("catalog\/cart"[\s\S]+?addInitScript[\s\S]+?"area":"localStorage" as const[\s\S]+?page\.goto/);
});

test('runner: solapes, contenido fuera de su caja, deshabilitados que parecen activos, fuentes y excepciones caducas (F42, F45-F49, F52)', () => {
  // Tercera corrida de tienda en Astro: las ocho puertas en verde con la cabecera pintada encima del contenido a 390 px.
  const runner = fs.readFileSync(path.join(import.meta.dirname, '..', 'src', 'gen', 'fidelity-runner.ts.txt'), 'utf8');
  assert.match(runner, /await collisions\(page\)/);
  assert.match(runner, /node\.checkVisibility\(\)/);
  assert.match(runner, /await liveLooking\(page\)/);
  assert.match(runner, /run\.color !== null && !s\.disabled/);
  assert.match(runner, /rule instanceof CSSFontFaceRule/);
  assert.match(runner, /metric: 'font'/);
  assert.match(runner, /unmatched\.length \? \{ unmatched \}/);
  assert.match(runner, /page\.locator\('summary'\)/);
  assert.match(runner, /Exception that excuses nothing/);
});

test('runner: el color de los iconos y lo atenuado dos veces, también en los estados y los modales (F133, F136)', () => {
  // Control de offering en Angular: el regalo del aviso activado salía azul, y las casillas bloqueadas al 10 %.
  const runner = fs.readFileSync(new URL('../src/gen/fidelity-runner.ts.txt', import.meta.url), 'utf8');
  assert.equal(runner.match(/await iconsOff\(/g).length, 3);
  assert.equal(runner.match(/await fadedIn\(\)/g).length, 3);
  assert.match(runner, /await faded\(page\)/);
  const js = (name) => new RegExp(`function ${name}\\([\\s\\S]*?\\n\\}\\n`).exec(runner)[0];
  const plain = (code) => code.replace('(png: PNG, box: Box): string | null', '(png, box)').replace('(png: PNG, box: Box): PNG', '(png, box)').replace('(x: number, y: number)', '(x, y)').replace(/new Map<[^(]*>\(/, 'new Map(').replace(/(\w|\])!/g, '$1');
  class PNG { constructor({ width, height }) { Object.assign(this, { width, height, data: Buffer.alloc(width * height * 4, 255) }); } }
  const inkOf = new Function('PNG', `${plain(js('crop'))}${plain(js('inkOf'))}return inkOf;`)(PNG);
  const png = new PNG({ width: 40, height: 40 });
  // Una casilla: el borde gris con el blanco dentro. Su tinta es el borde, y no lo de dentro.
  for (let i = 8; i < 32; i++) for (const [x, y] of [[i, 8], [i, 31], [8, i], [31, i]]) png.data.set([0x82, 0x82, 0x82, 255], (y * 40 + x) * 4);
  assert.equal(inkOf(png, { x: 8, y: 8, w: 24, h: 24 }), '#828282');
  assert.equal(inkOf(png, { x: 12, y: 12, w: 14, h: 14 }), null);
});

test('F42: el plan lleva las familias de cada frame, si lo guardado las trae', () => {
  const ws = withFrames();
  const model = buildAppModel({ root: ws, appDir: appDir(ws) });
  const texts = [{ text: 'Hola', family: 'Ubuntu' }, { text: 'Menú', family: 'Blanch' }, { text: 'Otra', family: 'Ubuntu' }];
  const plan = () => JSON.parse(fidelityFiles(model, { screens: screensPlan(model) }).find((f) => f.path === 'accept/design-fidelity.gen.json').content);
  const ref = parseFigmaUrl(model.page('catalog/product-list').spec.reference.figma);
  const key = `${ref.fileKey}/${ref.nodeId}`;
  const node = { box: { x: 0, y: 0, w: 1440, h: 900 }, png: Buffer.from('x'), images: 0 };
  model.designFrames = { nodes: new Map([[key, { ...node, texts }]]) };
  assert.deepEqual(plan().pages.find((p) => p.id === 'catalog/product-list').fonts, ['Blanch', 'Ubuntu']);
  model.designFrames = { nodes: new Map([[key, { ...node, texts: [{ text: 'Hola' }] }]]) };
  assert.equal(plan().pages.find((p) => p.id === 'catalog/product-list').fonts, undefined);
});

test('F79, F80: el plan lleva los pesos de cada familia y los textos del frame que no son de ninguna pieza', () => {
  const ws = withFrames();
  const model = buildAppModel({ root: ws, appDir: appDir(ws) });
  const text = (label, weight, x) => ({ text: label, family: 'Ubuntu', size: 16, weight, lineHeight: 20, color: '#000000', box: { x, y: 850, w: 80, h: 20 } });
  const ref = parseFigmaUrl(model.page('catalog/product-list').spec.reference.figma);
  const node = { box: { x: 0, y: 0, w: 1440, h: 900 }, png: Buffer.from('x'), images: 0, texts: [text('Suelto', 700, 20), text('Otro', 500, 200)] };
  model.designFrames = { nodes: new Map([[`${ref.fileKey}/${ref.nodeId}`, node]]) };
  const files = fidelityFiles(model, { screens: screensPlan(model) });
  const page = JSON.parse(files.find((f) => f.path === 'accept/design-fidelity.gen.json').content).pages.find((p) => p.id === 'catalog/product-list');
  assert.deepEqual(page.fontWeights.Ubuntu, [500, 700]);
  assert.deepEqual(page.texts.map((t) => t.text), ['Suelto', 'Otro']);
});

test('runner: el sustituto se mide por su ancho, las acciones de una tabla a la vista y un campo abierto con sitio (F78, F82, F83)', () => {
  const runner = fs.readFileSync(new URL('../src/gen/fidelity-runner.ts.txt', import.meta.url), 'utf8');
  for (const piece of ['amountOff', 'gluedIn', 'isReplaced', 'widthOff', 'weightsOut', 'in view without scrolling its table', 'to type in the field']) assert.ok(runner.includes(piece), piece);
});

test('runner: el ancho al que se despliega la cabecera, lo elegido a la vista y lo deshabilitado de menús y enlaces (F84-F86, F88)', () => {
  // Sexta corrida de tienda, en Angular: siete puertas en verde con el carrito encima del buscador a 1024 px y el color elegido sin marca visible.
  const runner = fs.readFileSync(new URL('../src/gen/fidelity-runner.ts.txt', import.meta.url), 'utf8');
  for (const piece of ['...(entry.folds ?? [])', 'contrastOf', 'MARK_PIXELS', '[aria-disabled="true"]:not(', 'region && said']) assert.ok(runner.includes(piece), piece);
  const ws = withFrames();
  const model = buildAppModel({ root: ws, appDir: appDir(ws) });
  const page = model.page('catalog/product-list');
  model.layouts.find((l) => l.name === page.layout.name).regions.find((r) => r.type === 'header').collapse = { below: 640 };
  const plan = JSON.parse(fidelityFiles(model, { screens: screensPlan(model) }).find((f) => f.path === 'accept/design-fidelity.gen.json').content);
  assert.deepEqual(plan.pages.find((p) => p.id === page.id).folds, [640]);
});

test('runner: una sección sobre otra, imágenes deformadas, lo que no se cierra y las fuentes por su nombre (F92-F97)', () => {
  // Lo que mide se probó con la app de la séptima corrida, que falla por cada uno; aquí, que sigue en la puerta.
  const runner = fs.readFileSync(new URL('../src/gen/fidelity-runner.ts.txt', import.meta.url), 'utf8');
  for (const piece of ['await sectionsOver(page)', 'await stretched(page)', "metric: 'closing'", 'familyIn(finding)', '[el as HTMLElement, ...Array.from(', 'narrower: a larger']) assert.ok(runner.includes(piece), piece);
});

test('runner: textos en un host sin caja, controles sin tamaño o cortados, la cabecera con importe y lo que no cierra al pulsar fuera (F101-F106)', () => {
  // Lo que mide se probó con la app de la octava corrida, que falla por cada uno; aquí, que sigue en la puerta.
  const runner = fs.readFileSync(new URL('../src/gen/fidelity-runner.ts.txt', import.meta.url), 'utf8');
  for (const piece of ['await squeezed(page)', 'await squeezed(page, dialog)', 'await clipped(page)', 'await overlaid(page)', 'await overlaid(page, dialog)', 'await grown(page, id)', 'await pressedOutside(page, opener)', 'strength(control) / full > FAINT']) assert.ok(runner.includes(piece), piece);
  // En Angular el texto de una celda cuelga de un host con display: contents, y checkVisibility lo daba por oculto.
  assert.doesNotMatch(runner, /(?:!node|text\.parentElement\?)\.checkVisibility\(\)/);
});

test('F54: las métricas que emite la puerta son las que el plan admite en una excepción', () => {
  const runner = fs.readFileSync(path.join(import.meta.dirname, '..', 'src', 'gen', 'fidelity-runner.ts.txt'), 'utf8');
  const emitted = new Set([...runner.matchAll(/metric: '([a-z]+)'/g)].map((m) => m[1]));
  assert.ok(emitted.has('font') && emitted.has('disabled'));
  assert.deepEqual([...emitted].filter((metric) => !FIDELITY_METRICS.includes(metric)), []);
  const ws = withFrames();
  const model = buildAppModel({ root: ws, appDir: appDir(ws) });
  const plan = JSON.parse(fidelityFiles(model, { screens: screensPlan(model) }).find((f) => f.path === 'accept/design-fidelity.gen.json').content);
  assert.deepEqual(plan.metrics, [...FIDELITY_METRICS]);
});

test('runner: el grupo o su panel por sus textos, lo animado, los menús cerrados, los sustitutos y lo abierto en estrecho (F55-F60)', () => {
  // Cuarta corrida de tienda en Astro: ocho puertas en verde con la × de la ficha y un submenú fuera de la pantalla a 390 px.
  const runner = fs.readFileSync(path.join(import.meta.dirname, '..', 'src', 'gen', 'fidelity-runner.ts.txt'), 'utf8');
  assert.match(runner, /titled: titledBy\(state\)/);
  assert.match(runner, /await still\(page\);\n\s+const shot = PNG/);
  assert.equal(runner.match(/el\.checkVisibility\(\{ visibilityProperty: true \}\)(?:\)|;) ?(?:el\.setAttribute\('data-feel-before'|\n)/g)?.length, 2);
  assert.match(runner, /await substitutes\(page, fontsOf\(entry\)\)/);
  assert.match(runner, /await menusOut\(page, lookLive\)/);
  assert.match(runner, /await collisions\(page, dialog\)/);
  assert.match(runner, /room between the label of/);
});

test('fidelity en app.feel.yaml: el schema rechaza un nivel que no existe', () => {
  const ws = workspace();
  editYaml(path.join(appDir(ws), 'app.feel.yaml'), (a) => {
    a.fidelity = { level: 'máximo' };
  });
  const result = feel(ws, 'validate', 'shop');
  assert.equal(result.status, 1, result.out);
  assert.match(result.out, /fidelity/);
});

test('visibleTexts: el texto como se ve (caja de letra de Figma), su color sobre blanco con opacidad y su caja', async () => {
  const node = {
    type: 'FRAME',
    opacity: 0.5,
    children: [
      { type: 'TEXT', characters: 'About us', style: { fontSize: 16, fontWeight: 600, textCase: 'UPPER' }, fills: [{ type: 'SOLID', color: { r: 0, g: 0, b: 0, a: 1 } }], absoluteBoundingBox: { x: 10, y: 20, width: 80, height: 22 } },
      { type: 'TEXT', characters: 'scroll to top', style: { fontSize: 14, textCase: 'TITLE' }, fills: [], absoluteBoundingBox: { x: 0, y: 0, width: 10, height: 10 } },
      { type: 'TEXT', characters: 'Oculto', visible: false, style: {}, fills: [] }
    ]
  };
  const texts = visibleTexts(node);
  assert.deepEqual(texts.map((t) => t.text), ['ABOUT US', 'Scroll To Top']);
  assert.equal(texts[0].color, '#808080', 'negro al 50 % sobre blanco');
  assert.deepEqual(texts[0].box, { x: 10, y: 20, w: 80, h: 22 });
  assert.equal(texts[1].color, null);
});

test('visibleTexts: un texto con estilos por tramos toma el más largo y los da todos en runs', async () => {
  const solid = (r, g, b) => [{ type: 'SOLID', color: { r, g, b, a: 1 } }];
  // La base dice Bold, pero todas las letras están en Regular (lo normal en una instancia).
  const regular = {
    type: 'TEXT',
    characters: 'Auxilio funerario',
    style: { fontSize: 16, fontWeight: 700 },
    fills: solid(0, 0, 0),
    characterStyleOverrides: Array(17).fill(1),
    styleOverrideTable: { 1: { fontWeight: 400 } }
  };
  const [only] = visibleTexts(regular);
  assert.equal(only.weight, 400);
  assert.equal(only.runs, undefined, 'un solo estilo: sin runs');
  // Enlace en negrita azul y el resto en Medium negro; la base (20 px, gris) no la usa ninguna letra.
  const link = 'Activa la asistencia';
  const rest = ' al agregar 3 coberturas, sin costo de nada.';
  const mixed = {
    type: 'TEXT',
    characters: link + rest,
    style: { fontSize: 20, fontWeight: 700 },
    fills: solid(0.8, 0.8, 0.8),
    characterStyleOverrides: [...Array(link.length).fill(1), ...Array(rest.length).fill(2)],
    styleOverrideTable: { 1: { fontSize: 16, fontWeight: 700, fills: solid(0, 0, 1) }, 2: { fontSize: 16, fontWeight: 500, fills: solid(0, 0, 0) } }
  };
  const [text] = visibleTexts(mixed);
  assert.deepEqual([text.size, text.weight, text.color], [16, 500, '#000000'], 'el tramo más largo');
  assert.deepEqual(text.runs, [
    { size: 16, weight: 500, color: '#000000', chars: 36 },
    { size: 16, weight: 700, color: '#0000ff', chars: 18 }
  ]);
});

test('screensPlan + fidelityFiles: un modal con dirección que no abre ninguna acción se abre por su dirección', async () => {
  const ws = withFrames();
  // Una lista con ejemplo y su detalle por id: la dirección del modal toma la primera fila.
  fs.writeFileSync(
    path.join(ws, 'contracts', 'catalog', 'openapi.yaml'),
    `openapi: 3.1.0
info: { title: catalog, version: 1.0.0 }
paths:
  /products:
    get: { operationId: listProducts, responses: { "200": { description: ok, content: { application/json: { schema: { type: array, items: { $ref: "#/components/schemas/Product" } }, example: [{ id: p-7, name: Lamp }] } } } } }
  /products/{id}:
    parameters: [{ name: id, in: path, required: true, schema: { type: string } }]
    get: { operationId: getProduct, responses: { "200": { description: ok, content: { application/json: { schema: { $ref: "#/components/schemas/Product" } } } } } }
components:
  schemas:
    Product: { type: object, properties: { id: { type: string }, name: { type: string } } }
`
  );
  editYaml(pageFile(ws, 'catalog', 'product-list'), (p) => {
    p.modals.push({
      id: 'preview',
      title: 'Vista previa',
      route: 'preview/:productId',
      reference: { figma: url('4-1') },
      notes: 'Lo abre el nombre de cada producto.',
      sections: [{ id: 'product', type: 'detail', operation: 'catalog.getProduct', params: { id: 'route.productId' }, fields: [{ name: 'name', label: 'Nombre', widget: 'text' }] }]
    });
  });
  const saved = process.env.FIGMA_TOKEN;
  process.env.FIGMA_TOKEN = 'secreto';
  try {
    const model = buildAppModel({ root: ws, appDir: appDir(ws) });
    const screens = screensPlan(model);
    const shot = screens.find((s) => s.id === 'catalog/product-list#preview');
    // El parámetro, del primer registro de la colección que lee su sección (GET /products/{id} → /products).
    const id = 'p-7';
    assert.deepEqual(shot.open, { goto: `/catalog/preview/${id}`, dialog: 'Vista previa' });
    // El modal que abre una acción sigue abriéndose con ella.
    assert.equal(screens.find((s) => s.id === 'catalog/product-list#quick').open.press, 'Alta rápida');

    const files = acceptanceFiles(model);
    const script = files.find((f) => f.path === 'accept/design-screens.gen.ts').content;
    assert.ok(script.includes(`await page.goto("/catalog/preview/${id}");
    await ready(page);
    await expect(page.getByRole('dialog', { name: "Vista previa" })).toBeVisible();`), script);

    model.designFrames = await loadDesignFrames(model, { fetch: fakeFetch([]) });
    const plan = JSON.parse(fidelityFiles(model, { screens }).find((f) => f.path === 'accept/design-fidelity.gen.json').content);
    const state = plan.pages[0].states.find((s) => s.id === 'preview');
    assert.equal(state.goto, `/catalog/preview/${id}`);
    assert.equal(state.press, undefined);
  } finally {
    if (saved === undefined) delete process.env.FIGMA_TOKEN;
    else process.env.FIGMA_TOKEN = saved;
  }
});

test('runner: un ancla que no está a la vista se busca abriendo los controles desplegables (F19)', () => {
  // El frame puede dibujar un control abierto (el menú de un select, CHK-FIGMA-STATE): su ancla vive en el menú, que
  // solo existe abierto. Antes la puerta lo daba por ausente y el agente lo excusaba (offering, dos corridas).
  const runner = fs.readFileSync(path.join(import.meta.dirname, '..', 'src', 'gen', 'fidelity-runner.ts.txt'), 'utf8');
  assert.match(runner, /async function reveal\(page: Page, selector: string\)/);
  assert.match(runner, /page\.locator\('\[aria-haspopup\]:visible, \[role="combobox"\]:visible, \[popovertarget\]:visible'\)/);
  assert.match(runner, /if \(!m\.box && !anchor\.selector && \(await reveal\(page, selector\)\)\) \{\s+ctx\.shot = PNG\.sync\.read/);
});

test('runner: espera el popup que abre un estado, no espera imágenes que no se pintan y limpia lo que ya no está en el plan', () => {
  // Segunda corrida de offering: el menú de un control se pinta un instante después del clic y la puerta lo buscaba una
  // sola vez (fallaba a ratos); una imagen perezosa oculta a ese ancho agotaba 15 s en cada prueba; y los recortes de una
  // sección eliminada seguían en la carpeta como si fueran medidas de hoy.
  const runner = fs.readFileSync(path.join(import.meta.dirname, '..', 'src', 'gen', 'fidelity-runner.ts.txt'), 'utf8');
  assert.match(runner, /\.waitForFunction\(\s+\(\{ popups, id, height, titled \}\) => \{[\s\S]+?!el\.hasAttribute\('data-feel-before'\)[\s\S]+?\{ timeout: 5_000 \}/);
  assert.match(runner, /image\.complete \|\| image\.getClientRects\(\)\.length === 0/);
  assert.match(runner, /if \(!image\.complete && image\.loading === 'lazy'\) image\.loading = 'eager'/);
  assert.match(runner, /test\.beforeAll\(\(\) => \{[\s\S]+?if \(!exact\.has\(name\) && !starts\.some\(\(start\) => name\.startsWith\(start\)\)\) fs\.rmSync/);
});

test('CHK-FIGMA-VARIANT y CHK-DSL-VERSION: anchos repetidos, el mismo frame, y una pieza a un ancho que su página no dibuja', async () => {
  const { loadApp } = await import('../src/lib/app.js');
  const { validateApp } = await import('../src/lib/validate-app.js');
  const ws = withFrames();
  const check = (id) => validateApp(loadApp(appDir(ws)), { root: ws }).warnings.filter((w) => w.id === id).map((w) => w.message);
  editYaml(pageFile(ws, 'catalog', 'product-list'), (p) => {
    p.reference.variants = [{ width: 390, figma: url('5-1') }];
    p.sections[0].reference.variants = [{ width: 390, figma: url('5-2') }];
  });
  assert.deepEqual(check('CHK-FIGMA-VARIANT'), []);
  assert.deepEqual(check('CHK-DSL-VERSION'), []);

  editYaml(pageFile(ws, 'catalog', 'product-list'), (p) => {
    p.reference.variants.push({ width: 390, figma: url('1-2') });
    p.sections[0].reference.variants = [{ width: 834, figma: url('5-2') }];
  });
  const found = check('CHK-FIGMA-VARIANT');
  assert.ok(found.some((m) => /^reference\.variants: el ancho 390 está dos veces/.test(m)), found.join('\n'));
  assert.ok(found.some((m) => /el frame de 390 px es el mismo que reference\.figma/.test(m)), found.join('\n'));
  assert.ok(found.some((m) => /sections\.products\.reference\.variants: la página no declara un frame a 834 px/.test(m)), found.join('\n'));
  // A 390 px ya solo la página tiene frame: se avisa de que a ese ancho no se mide cada sección.
  assert.ok(found.some((m) => /^reference\.variants: a 390 px solo la página tiene frame/.test(m)), found.join('\n'));

  const manifest = path.join(appDir(ws), 'app.feel.yaml');
  fs.writeFileSync(manifest, fs.readFileSync(manifest, 'utf8').replace('feel: "0.3"', 'feel: "0.2"'));
  assert.ok(check('CHK-DSL-VERSION').some((m) => /usa reference\.variants, del DSL 0\.3/.test(m)));
});

test('reference.states (DSL 0.3): un estado de una sección se alcanza con sus pasos y se mide contra su nodo', async () => {
  const { loadApp } = await import('../src/lib/app.js');
  const { validateApp } = await import('../src/lib/validate-app.js');
  const ws = withFrames();
  editYaml(pageFile(ws, 'catalog', 'product-list'), (p) => {
    p.sections[0].reference.states = [
      { id: 'two-chosen', figma: url('6-1'), when: [{ check: 'Desk lamp' }, { press: 'Alta rápida' }] },
      { id: 'menu-open', figma: url('6-2'), part: 'popup', when: [{ open: 'Nombre' }] }
    ];
  });
  const warnings = (id) => validateApp(loadApp(appDir(ws)), { root: ws }).warnings.filter((w) => w.id === id).map((w) => w.message);
  assert.deepEqual(validateApp(loadApp(appDir(ws)), { root: ws }).errors.filter((e) => e.id === 'SCHEMA'), []);
  assert.deepEqual(warnings('CHK-FIGMA-STATES'), []);

  const saved = process.env.FIGMA_TOKEN;
  process.env.FIGMA_TOKEN = 'secreto';
  try {
    const model = buildAppModel({ root: ws, appDir: appDir(ws) });
    assert.deepEqual(frameTargets(model)[0].states, [{ section: 'products', id: 'two-chosen', node: '6-1' }, { section: 'products', id: 'menu-open', node: '6-2' }]);
    model.designFrames = await loadDesignFrames(model, { fetch: fakeFetch([]) });
    assert.deepEqual(model.designFrames.warnings, []);
    const files = fidelityFiles(model, { screens: screensPlan(model) });
    const drawn = JSON.parse(files.find((f) => f.path === 'accept/design-fidelity.gen.json').content).pages[0].states.filter((s) => s.kind === 'state');
    assert.deepEqual(drawn.map((s) => [s.id, s.part ?? null, s.steps, s.frame]), [
      ['products@two-chosen', null, [{ check: 'Desk lamp' }, { press: 'Alta rápida' }], 'accept/design-frames/catalog/product-list--products--two-chosen.png'],
      ['products@menu-open', 'popup', [{ open: 'Nombre' }], 'accept/design-frames/catalog/product-list--products--menu-open.png']
    ]);
    // La sección en ese estado se busca por su ancla; lo que se abre, por la marca que le pone el runner.
    assert.deepEqual(drawn.map((s) => [s.anchors[0].id, s.anchors[0].selector, s.anchors[0].box]), [
      ['products@two-chosen', '[data-feel-section="products"]', { x: 0, y: 0, w: 1200, h: 640 }],
      ['products@menu-open', '[data-feel-state="products@menu-open"]', { x: 0, y: 0, w: 240, h: 180 }]
    ]);
    assert.equal(drawn[0].anchors[0].texts[0].text, 'Dos elegidos');
    const runner = files.find((f) => f.path === 'accept/design-fidelity.gen.ts').content;
    assert.match(runner, /await perform\(page, state\.steps\);/);
    assert.match(runner, /el\?\.setAttribute\('data-feel-state', id\);/);
  } finally {
    if (saved === undefined) delete process.env.FIGMA_TOKEN;
    else process.env.FIGMA_TOKEN = saved;
  }

  // Avisos: fuera de una sección, un id repetido, un paso que no nombra nada de la página y un popup que nada abre.
  editYaml(pageFile(ws, 'catalog', 'product-list'), (p) => {
    p.reference.states = [{ id: 'empty', figma: url('6-1'), when: [{ press: 'Alta rápida' }] }];
    p.sections[0].reference.states.push({ id: 'menu-open', figma: url('6-2'), part: 'popup', when: [{ fill: 'No existe' }] });
  });
  const found = warnings('CHK-FIGMA-STATES');
  assert.ok(found.some((m) => /^reference\.states: solo vale en una sección/.test(m)), found.join('\n'));
  assert.ok(found.some((m) => /el estado «menu-open» está dos veces/.test(m)), found.join('\n'));
  assert.ok(found.some((m) => /ningún campo ni acción de la página se llama «No existe»: el paso no encontrará qué rellenar/.test(m)), found.join('\n'));
  assert.ok(found.some((m) => /part: popup compara lo que abre el último paso/.test(m)), found.join('\n'));
  const manifest = path.join(appDir(ws), 'app.feel.yaml');
  fs.writeFileSync(manifest, fs.readFileSync(manifest, 'utf8').replace('feel: "0.3"', 'feel: "0.2"'));
  assert.ok(warnings('CHK-DSL-VERSION').some((m) => /usa reference\.states, del DSL 0\.3/.test(m)));
});

test('estados a otros anchos y el frame de «salir con cambios» (DSL 0.3)', async () => {
  const { loadApp } = await import('../src/lib/app.js');
  const { validateApp } = await import('../src/lib/validate-app.js');
  const { drawnStates, unsavedSteps } = await import('../src/lib/design-states.js');
  // La pregunta de unsaved es un estado más: un cambio y una salida de la sección, o los pasos que declare.
  const form = {
    id: 'profile',
    type: 'form',
    fields: [{ name: 'age', type: 'number' }, { name: 'name', label: 'Nombre' }],
    actions: [{ kind: 'operation', label: 'Guardar' }, { kind: 'navigate', label: 'Volver', to: 'x/y' }],
    unsaved: { message: '¿Salir?', reference: { figma: url('7-1'), variants: [{ width: 390, figma: url('7-2') }] } }
  };
  assert.deepEqual(unsavedSteps(form), [{ fill: 'Nombre', value: 'Sin guardar' }, { press: 'Volver' }]);
  assert.deepEqual(drawnStates(form), [{ id: 'unsaved', figma: url('7-1'), part: 'popup', when: [{ fill: 'Nombre', value: 'Sin guardar' }, { press: 'Volver' }], variants: [{ width: 390, figma: url('7-2') }] }]);
  assert.equal(unsavedSteps({ ...form, actions: [] }), null, 'sin una salida no hay cómo llegar');
  assert.deepEqual(drawnStates({ ...form, actions: [], unsaved: { message: 'x', reference: { figma: url('7-1'), when: [{ press: 'Atrás' }] } } })[0].when, [{ press: 'Atrás' }]);
  assert.deepEqual(drawnStates({ ...form, unsaved: 'confirm' }), []);

  const ws = withFrames();
  editYaml(pageFile(ws, 'catalog', 'product-list'), (p) => {
    p.reference.variants = [{ width: 390, figma: url('5-1') }];
    p.sections[0].reference.variants = [{ width: 390, figma: url('5-2') }];
    p.sections[0].reference.states = [
      { id: 'two-chosen', figma: url('6-1'), when: [{ check: 'Desk lamp' }], variants: [{ width: 390, figma: url('6-3') }] },
      { id: 'menu-open', figma: url('6-2'), part: 'popup', when: [{ open: 'Nombre' }] }
    ];
  });
  const warnings = () => validateApp(loadApp(appDir(ws)), { root: ws }).warnings.filter((w) => w.id === 'CHK-FIGMA-STATES').map((w) => w.message);
  assert.deepEqual(validateApp(loadApp(appDir(ws)), { root: ws }).errors.filter((e) => e.id === 'SCHEMA'), []);
  assert.deepEqual(warnings(), []);

  const saved = process.env.FIGMA_TOKEN;
  process.env.FIGMA_TOKEN = 'secreto';
  try {
    const model = buildAppModel({ root: ws, appDir: appDir(ws) });
    assert.deepEqual(frameTargets(model)[0].variants[0].apart, ['6-3']);
    model.designFrames = await loadDesignFrames(model, { fetch: fakeFetch([]) });
    const files = fidelityFiles(model, { screens: screensPlan(model) });
    const page = JSON.parse(files.find((f) => f.path === 'accept/design-fidelity.gen.json').content).pages[0];
    // A 390 px solo se mide el estado que tiene nodo a ese ancho, contra él.
    assert.deepEqual(page.variants[0].states.filter((s) => s.kind === 'state').map((s) => [s.id, s.frame]), [
      ['products@two-chosen', 'accept/design-frames/catalog/product-list--products--two-chosen@390.png']
    ]);
    assert.ok(files.some((f) => f.path === 'accept/design-frames/catalog/product-list--products--two-chosen@390.png'));
  } finally {
    if (saved === undefined) delete process.env.FIGMA_TOKEN;
    else process.env.FIGMA_TOKEN = saved;
  }

  // Avisos: un ancho que la página no dibuja y el mismo nodo que el estado.
  editYaml(pageFile(ws, 'catalog', 'product-list'), (p) => {
    p.sections[0].reference.states[0].variants = [{ width: 834, figma: url('6-1') }];
  });
  const found = warnings();
  assert.ok(found.some((m) => /two-chosen\.variants: el nodo de 834 px es el mismo que el del estado/.test(m)), found.join('\n'));
  assert.ok(found.some((m) => /two-chosen\.variants: la página no declara un frame a 834 px/.test(m)), found.join('\n'));
});

test('tabs[].detail leído de una operación (DSL 0.3): su texto, su lectura y sus avisos', async () => {
  const { loadApp } = await import('../src/lib/app.js');
  const { validateApp } = await import('../src/lib/validate-app.js');
  const { tabDetailText } = await import('../src/gen/texts.js');
  assert.equal(tabDetailText('Todo el directorio'), 'Todo el directorio');
  assert.equal(tabDetailText({ operation: 'a.b', field: 'price', text: '{value} al mes' }), '{value} al mes');
  assert.equal(tabDetailText({ operation: 'a.b', field: 'price' }), '{value}');

  const ws = workspace();
  const FIELD = 'total';
  const contract = fs.readdirSync(ws, { recursive: true }).map((f) => path.join(ws, String(f))).find((f) => f.endsWith('.yaml') && fs.readFileSync(f, 'utf8').includes('operationId: listProducts'));
  fs.writeFileSync(
    contract,
    fs.readFileSync(contract, 'utf8').replace(
      'get: { operationId: listProducts, responses: { "200": { description: ok } } }',
      'get: { operationId: listProducts, responses: { "200": { description: ok, content: { application/json: { schema: { type: object, properties: { total: { type: integer }, items: { type: array, items: { type: object } } } } } } } } }'
    )
  );
  const detail = (value) =>
    editYaml(pageFile(ws, 'catalog', 'product-list'), (p) => {
      p.sections = p.sections.filter((section) => section.id !== 'views');
      p.sections.push({ id: 'views', type: 'tabs', tabs: [{ id: 'general', label: 'General', detail: value, sections: [{ id: 'note', type: 'content', content: 'Nota.' }] }] });
    });
  const result = () => validateApp(loadApp(appDir(ws)), { root: ws });
  detail({ operation: 'catalog.listProducts', field: FIELD, format: 'number', text: '{value} productos' });
  assert.deepEqual(result().errors.filter((e) => e.id === 'SCHEMA'), []);
  assert.deepEqual(result().warnings.filter((w) => w.id === 'CHK-DETAIL-FIELD'), []);
  // La lectura cuenta entre las operaciones de la página.
  const model = buildAppModel({ root: ws, appDir: appDir(ws) });
  assert.ok(model.pages.find((p) => p.id === 'catalog/product-list'));

  detail({ operation: 'catalog.listProducts', field: 'nope' });
  assert.ok(result().warnings.some((w) => w.id === 'CHK-DETAIL-FIELD' && /tabs\.general\.detail\.field: «nope» no está en la respuesta de catalog\.listProducts/.test(w.message)));
  detail({ operation: 'catalog.nope', field: FIELD });
  assert.ok([...result().errors, ...result().warnings].some((e) => /tabs\.general\.detail\.operation/.test(e.message)));
  detail({ operation: 'catalog.listProducts', field: FIELD, text: 'sin hueco' });
  assert.ok(result().errors.some((e) => e.id === 'SCHEMA'), 'text lleva {value}');
});

test('checksPlan: lo que se comprobará, pieza por pieza y ancho por ancho, sale del plan de la puerta y de los tests', async () => {
  const { checksPlan } = await import('../src/gen/checks.js');
  const ws = withFrames();
  editYaml(pageFile(ws, 'catalog', 'product-list'), (p) => {
    p.reference.variants = [{ width: 390, figma: url('5-1') }];
    p.sections[0].reference.states = [{ id: 'two-chosen', figma: url('6-1'), when: [{ check: 'Desk lamp' }], variants: [{ width: 390, figma: url('6-3') }] }];
  });
  const saved = process.env.FIGMA_TOKEN;
  process.env.FIGMA_TOKEN = 'secreto';
  try {
    const model = buildAppModel({ root: ws, appDir: appDir(ws) });
    // Sin los renders, la puerta no mide: el plan lo dice, con su motivo.
    const blind = checksPlan(model, fidelityFiles(model, { screens: screensPlan(model) })).fidelity['catalog/product-list'];
    assert.equal(blind.frame, false);
    assert.match(blind.reason, /no está descargado/);

    model.designFrames = await loadDesignFrames(model, { fetch: fakeFetch([]) });
    const accept = { path: 'accept/catalog/product-list.accept.gen.ts', content: 'test.describe("catalog/product-list", () => {\n  test("muestra sus secciones", async () => {});\n  test("«products» vacía muestra su estado vacío", async () => {});\n});\n' };
    const checks = checksPlan(model, [...fidelityFiles(model, { screens: screensPlan(model) }), accept]);
    const cover = checks.fidelity['catalog/product-list'];
    assert.deepEqual(cover.widths, [1440, 390]);
    const piece = (id) => cover.pieces.find((p) => p.id === id);
    // La tabla tiene nodo en el frame principal y no a 390 px; su estado dibujado, en los dos.
    assert.deepEqual(piece('products').widths, [1440]);
    assert.equal(piece('products').declared, true);
    assert.deepEqual(piece('products@two-chosen').widths, [1440, 390]);
    assert.deepEqual(piece('header').widths, [1440]);
    assert.deepEqual(checks.acceptance['catalog/product-list'].map((c) => c.title), ['muestra sus secciones', '«products» vacía muestra su estado vacío']);
    assert.ok(checks.thresholds);
  } finally {
    if (saved === undefined) delete process.env.FIGMA_TOKEN;
    else process.env.FIGMA_TOKEN = saved;
  }
});

test('una región citada en el frame de otra página se sitúa en el de cada una', () => {
  const ws = workspace();
  assert.equal(feel(ws, 'add', 'page', 'catalog/about', '--route', '/about').status, 0);
  editYaml(path.join(appDir(ws), 'layouts', 'main.layout.feel.yaml'), (l) => {
    l.regions = [
      { id: 'header', type: 'header', reference: { figma: url('1-3') } },
      { id: 'side', type: 'sidebar', reference: { figma: url('1-5') } },
      { id: 'content', type: 'outlet' },
      { id: 'footer', type: 'footer', reference: { figma: url('1-6') } },
      { id: 'loose', type: 'custom', reference: { figma: url('1-7') } }
    ];
  });
  editYaml(pageFile(ws, 'catalog', 'product-list'), (p) => {
    p.reference.figma = url('1-2');
  });
  editYaml(pageFile(ws, 'catalog', 'about'), (p) => {
    p.reference = { figma: url('2-2') };
  });
  const model = buildAppModel({ root: ws, appDir: appDir(ws) });
  const node = (x, y, w, h, extra) => ({ box: { x, y, w, h }, images: 0, texts: [], ...extra });
  model.designFrames = {
    nodes: new Map([
      ['AbC/1-2', node(0, 0, 1440, 2960, { png: 'a' })],
      ['AbC/2-2', node(1516, 40, 1440, 1344, { png: 'b' })],
      ['AbC/1-3', node(0, 0, 1440, 95)],
      ['AbC/1-5', node(0, 95, 200, 2606)],
      ['AbC/1-6', node(0, 2701, 1440, 259)],
      ['AbC/1-7', node(9000, 0, 100, 100)]
    ])
  };
  const boxes = (id) => Object.fromEntries(fidelityAnchors(model, model.pages.find((p) => p.id === id)).map((a) => [a.id, a.box]));
  assert.deepEqual(boxes('catalog/product-list'), {
    header: { x: 0, y: 0, w: 1440, h: 95 },
    side: { x: 0, y: 95, w: 200, h: 2606 },
    footer: { x: 0, y: 2701, w: 1440, h: 259 }
  });
  // En otro frame, más bajo: la cabecera arriba, el pie abajo y la barra lateral entre los dos. Lo que no está en ningún frame, no se mide.
  assert.deepEqual(boxes('catalog/about'), {
    header: { x: 0, y: 0, w: 1440, h: 95 },
    side: { x: 0, y: 95, w: 200, h: 990 },
    footer: { x: 0, y: 1085, w: 1440, h: 259 }
  });
});

test('runner: una lista de filas finas algo desplazadas se parece a sí misma, y lo que falta sigue contando (F31)', async () => {
  const { stripTypeScriptTypes } = await import('node:module');
  const runner = fs.readFileSync(new URL('../src/gen/fidelity-runner.ts.txt', import.meta.url), 'utf8');
  const code = runner.slice(runner.indexOf('/** Box-average downscale'), runner.indexOf('/** Frame crop and app crop side by side'));
  assert.ok(code.includes('function similarity('));
  const make = new Function('t', 'SIDE', `${stripTypeScriptTypes(code)}\nreturn similarity;`);
  const similarity = make(FIDELITY_LEVELS.default, 64);
  const rigid = make({ geometry: { px: 0 } }, 64);
  // Filas de una lista: una raya fina y un texto encima, a la altura que se diga.
  const list = (rows, width = 214, height = 376) => {
    const data = Buffer.alloc(width * height * 4, 255);
    const dark = (x0, x1, y0, y1) => {
      for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) data.fill(0, (y * width + x) * 4, (y * width + x) * 4 + 3);
    };
    rows.forEach((y, i) => { dark(4, 60 + ((i * 37) % 90), y - 16, y - 8); dark(188, 206, y - 22, y - 4); dark(4, 210, y, y + 2); });
    return { width, height, data };
  };
  const even = Array.from({ length: 9 }, (_, i) => 90 + i * 34);
  const frame = list(even);
  const moved = list(even.map((y, i) => y + [0, 5, -4, 7, -6, 6, 3, -7, 4][i]));
  assert.ok(rigid(frame, moved) < FIDELITY_LEVELS.default.similarity, 'sin tolerancia, unos píxeles la hunden');
  assert.ok(similarity(frame, moved) > 0.8, String(similarity(frame, moved)));
  const missing = similarity(frame, list(even.slice(0, 4)));
  assert.ok(missing - rigid(frame, list(even.slice(0, 4))) < 0.02, 'la tolerancia no tapa las filas que faltan');
  assert.ok(similarity(frame, list([])) < 0.5);
  // Lo que sobra cuenta igual que lo que falta.
  assert.ok(Math.abs(missing - similarity(list(even.slice(0, 4)), frame)) < 0.05);
});

test('un modal con dirección se abre con el registro que su frame enseña, no con el primero', () => {
  const ws = fs.mkdtempSync(path.join(os.tmpdir(), 'feel-drawn-'));
  fs.cpSync(new URL('../../feel-react/fixtures/workspace', import.meta.url), ws, { recursive: true });
  editYaml(path.join(ws, 'specs/live-edge/modules/desk/pages/activity.page.feel.yaml'), (p) => { p.modals[0].reference = { figma: url('9-9') }; });
  const model = buildAppModel({ root: ws, appDir: path.join(ws, 'specs', 'live-edge') });
  const address = (texts) => {
    model.designFrames = texts && { nodes: new Map([['AbC/9-9', { texts: texts.map((text) => ({ text })) }]]) };
    return screensPlan(model).find((s) => s.id === 'desk/activity#agent').open.goto;
  };
  assert.equal(address(null), '/desk/activity/agents/g-1');
  assert.equal(address(['Agente', 'Alan  Turing', '7']), '/desk/activity/agents/g-2');
  // Un frame con datos de ejemplo que el contrato no tiene: el primero.
  assert.equal(address(['Agente', 'Ada']), '/desk/activity/agents/g-1');
  fs.rmSync(ws, { recursive: true, force: true });
});

test('F87: una sección custom que solo declara textos tiene lógica, que se los da', () => {
  const page = { module: 'storefront', spec: { sections: [] } };
  const ctx = { page, model: { pages: [page], operations: new Map() } };
  assert.equal(hasLogic(ctx, { id: 'benefits', type: 'custom', texts: { eco: 'Eco-friendly' } }), true);
  assert.equal(hasLogic(ctx, { id: 'benefits', type: 'custom' }), false);
});

test('F115: un texto dibujado en 400 donde el diseño lo dibuja en 500 no pasa; un peso raro de Figma (410), sí', () => {
  const { weight } = fidelityThresholds().typography;
  assert.ok(Math.abs(500 - 400) > weight);
  assert.ok(Math.abs(410 - 400) <= weight);
});

test('F121: una sección cuyo nodo contiene el de una hermana (o el de su estado) la lleva en holds; la contenida, no', () => {
  const ws = withFrames();
  const pick = { id: 'on', when: [{ press: 'Alta rápida' }] };
  editYaml(pageFile(ws, 'catalog', 'product-list'), (p) => {
    p.sections.find((s) => s.id === 'more').tabs[1].sections = [
      { id: 'banner', type: 'content', content: 'Aviso', reference: { figma: url('8-2'), states: [{ ...pick, figma: url('8-4') }] } },
      { id: 'panel', type: 'content', content: 'Notas', reference: { figma: url('8-1'), states: [{ ...pick, figma: url('8-3') }] } },
      { id: 'after', type: 'content', content: 'Fuera', reference: { figma: url('8-5') } }
    ];
  });
  const model = buildAppModel({ root: ws, appDir: appDir(ws) });
  const node = (x, y, w, h) => ({ box: { x, y, w, h }, png: Buffer.from('x'), images: 0, texts: [] });
  const { fileKey, nodeId } = parseFigmaUrl(url('1-2'));
  const nodes = { '8:1': node(0, 0, 800, 900), '8:2': node(32, 32, 736, 100), '8:3': node(2000, 0, 800, 900), '8:4': node(2032, 32, 736, 90), '8:5': node(0, 950, 800, 90), [nodeId]: node(5000, 0, 1440, 900) };
  model.designFrames = { nodes: new Map(Object.entries(nodes).map(([id, n]) => [`${fileKey}/${nodeId.includes('-') ? id.replace(':', '-') : id}`, n])) };
  const page = JSON.parse(fidelityFiles(model, { screens: screensPlan(model) }).find((f) => f.path === 'accept/design-fidelity.gen.json').content).pages.find((p) => p.id === 'catalog/product-list');
  const held = Object.fromEntries(page.states.flatMap((s) => s.anchors.map((a) => [a.id, a.holds])));
  assert.deepEqual(held, { banner: undefined, panel: ['banner'], after: undefined, 'banner@on': undefined, 'panel@on': ['banner'] });
});

test('F124, F127: un nodo guarda más de 40 textos y cuántas letras lleva cada tramo', () => {
  const box = { absoluteBoundingBox: { x: 0, y: 0, width: 10, height: 10 } };
  const many = { type: 'FRAME', children: Array.from({ length: 60 }, (_, i) => ({ type: 'TEXT', characters: `Texto ${i}`, style: { fontSize: 14, fontWeight: 400 }, ...box })) };
  assert.equal(visibleTexts(many).length, 60);
  const mixed = { type: 'TEXT', characters: '$4 al mes', style: { fontSize: 16, fontWeight: 400 }, characterStyleOverrides: [0, 0, 0, 1, 1], styleOverrideTable: { 1: { fontSize: 14 } }, ...box };
  assert.deepEqual(visibleTexts(mixed)[0].runs.map((run) => [run.size, run.chars]), [[16, 5], [14, 2]]);
});

test('F126: lo guardado sin fuentes ni marca de lectura vale, y avisa de lo que no se mide', async () => {
  const ws = withFrames();
  const model = buildAppModel({ root: ws, appDir: appDir(ws) });
  const dir = path.join(model.dir, '.preview', 'fidelity');
  fs.mkdirSync(dir, { recursive: true });
  const { fileKey, nodeId } = parseFigmaUrl(url('1-2'));
  fs.writeFileSync(path.join(dir, 'f.png'), 'PNG');
  const save = (extra, text) => fs.writeFileSync(path.join(dir, 'fidelity.json'), JSON.stringify({ version: 4, ...extra, nodes: { [`${fileKey}/${nodeId}`]: { box: { x: 0, y: 0, w: 1440, h: 900 }, images: 0, png: 'f.png', texts: [{ text: 'Hola', ...text }] } } }));
  save({}, {});
  const old = await loadDesignFrames(model, { online: false });
  assert.equal(old.nodes.size, 1);
  assert.ok(old.warnings.some((w) => /versión anterior: no trae las fuentes/.test(w)), old.warnings.join('\n'));
  save({ reads: 3 }, { family: 'Ubuntu' });
  assert.ok((await loadDesignFrames(model, { online: false })).warnings.some((w) => /no trae los iconos ni las fotos, que no se medirán/.test(w)));
  save({ reads: 4 }, { family: 'Ubuntu' });
  assert.ok((await loadDesignFrames(model, { online: false })).warnings.some((w) => /no trae dónde va cada foto, que no se medirán/.test(w)));
  save({ reads: 5 }, { family: 'Ubuntu' });
  assert.ok(!(await loadDesignFrames(model, { online: false })).warnings.some((w) => /versión anterior/.test(w)));
});

test('runner: lo que solo oye un lector de pantalla no cambia cómo se lee un texto, y un modal sin textos medidos se dice (F124, F130)', () => {
  const runner = fs.readFileSync(new URL('../src/gen/fidelity-runner.ts.txt', import.meta.url), 'utf8');
  for (const piece of ['const unseen =', 'so its typography is not measured', "(run.chars ?? 3) > 2", '([$€£¥]) (?=\\d)']) assert.ok(runner.includes(piece), piece);
});

test('F125, F128, F133: un nodo guarda a qué lado se alinea cada texto y sus separadores, no los recuadros; y sus iconos, no las letras de un logo', async () => {
  const ws = withFrames();
  const model = buildAppModel({ root: ws, appDir: appDir(ws) });
  const solid = [{ type: 'SOLID', color: { r: 0, g: 0, b: 0, a: 1 } }];
  const at = (x, y, width, height) => ({ absoluteBoundingBox: { x, y, width, height } });
  const frame = {
    id: '1:2', type: 'FRAME', ...at(100, 1000, 1440, 900),
    children: [
      { id: 'a', type: 'LINE', strokes: solid, strokeWeight: 1.1, ...at(200, 1016, 0, 47) },
      { id: 'b', type: 'FRAME', strokes: solid, individualStrokeWeights: { top: 0, right: 0, bottom: 1, left: 0 }, ...at(100, 1000, 1440, 80) },
      { id: 'c', type: 'FRAME', strokes: solid, strokeWeight: 1, ...at(300, 1100, 184, 40) },
      { id: 'g', type: 'INSTANCE', ...at(400, 1300, 24, 24), children: [{ id: 'g1', type: 'VECTOR', ...at(402, 1302, 18, 18) }] },
      { id: 'j', type: 'TEXT', characters: '\uf002', style: { fontFamily: 'Font Awesome 6 Free', fontSize: 20, fontWeight: 900 }, fills: solid, ...at(700, 1300, 20, 19) },
      { id: 'h', type: 'GROUP', ...at(110, 1010, 200, 40), children: [{ id: 'h1', type: 'VECTOR', ...at(110, 1010, 10, 11) }, { id: 'h2', type: 'VECTOR', ...at(122, 1010, 10, 11) }] },
      { id: 'i', type: 'FRAME', visible: false, ...at(500, 1300, 24, 24), children: [{ id: 'i1', type: 'VECTOR', ...at(500, 1300, 24, 24) }] },
      { id: 'd', type: 'LINE', visible: false, strokes: solid, ...at(300, 1200, 400, 0) },
      { id: 'k', type: 'FRAME', clipsContent: true, ...at(100, 1500, 300, 200), children: [{ id: 'k1', type: 'RECTANGLE', fills: [{ type: 'IMAGE' }], ...at(60, 1480, 200, 300) }] },
      { id: 'l', type: 'GROUP', ...at(600, 1500, 500, 90), children: [{ id: 'l1', type: 'VECTOR', ...at(600, 1500, 80, 90), absoluteRenderBounds: { x: 602, y: 1505, width: 74, height: 80 } }, { id: 'l2', type: 'VECTOR', ...at(1000, 1500, 100, 60) }] },
      { id: 'e', type: 'TEXT', characters: '$0', style: { fontSize: 16, fontWeight: 400, textAlignHorizontal: 'RIGHT' }, fills: solid, ...at(900, 1100, 80, 20) }
    ]
  };
  const fetch = async (target) => {
    const u = new URL(String(target));
    const ids = (u.searchParams.get('ids') ?? '').split(',');
    if (u.pathname.endsWith('/nodes')) return { ok: true, json: async () => ({ nodes: Object.fromEntries(ids.map((id) => [id, { document: { ...frame, id } }])) }) };
    if (u.pathname.startsWith('/v1/images/')) return { ok: true, json: async () => ({ err: null, images: Object.fromEntries(ids.map((id) => [id, `https://cdn/${id}`])) }) };
    return { ok: true, arrayBuffer: async () => new TextEncoder().encode('PNG').buffer };
  };
  process.env.FIGMA_TOKEN = 'x';
  try {
    const { nodes } = await loadDesignFrames(model, { fetch });
    const { fileKey, nodeId } = parseFigmaUrl(url('1-2'));
    const node = nodes.get(`${fileKey}/${nodeId}`);
    assert.deepEqual(node.lines, [{ x: 100, y: 16, w: 1.1, h: 47, color: '#000000' }, { x: 0, y: 79, w: 1440, h: 1, color: '#000000' }]);
    assert.deepEqual(node.icons, [{ x: 300, y: 300, w: 24, h: 24 }, { x: 600, y: 300, w: 20, h: 19 }]);
    // F98: de una foto, lo que se ve; los dibujos sueltos de un grupo, por separado y por donde se ven.
    assert.deepEqual(node.photos, [{ x: 0, y: 500, w: 160, h: 200 }, { x: 502, y: 505, w: 74, h: 80, drawn: true }, { x: 900, y: 500, w: 100, h: 60, drawn: true }]);
    // F138: el icono de una fuente de iconos es un icono, y no un texto ni una fuente que cargar.
    assert.deepEqual(node.texts.map((text) => text.text), ['$0']);
    assert.equal(node.texts[0].align, 'right');
    model.designFrames = { nodes };
    const plan = JSON.parse(fidelityFiles(model, { screens: screensPlan(model) }).find((f) => f.path === 'accept/design-fidelity.gen.json').content);
    assert.deepEqual(plan.thresholds.spacing, { edge: 10, gap: 10 });
    assert.ok(JSON.stringify(plan.pages).includes('"lines":['));
    assert.ok(JSON.stringify(plan.pages).includes('"icons":['));
    assert.ok(plan.metrics.includes('icons'));
  } finally {
    delete process.env.FIGMA_TOKEN;
  }
});

test('F132: un texto del frame que la app lee con dos palabras pegadas se dice; un espacio de más del frame, no', () => {
  const runner = fs.readFileSync(path.join(import.meta.dirname, '..', 'src', 'gen', 'fidelity-runner.ts.txt'), 'utf8');
  const code = /function gluedIn\([\s\S]*?\n\}\n/.exec(runner)[0].replace('(text: string, reads: string): string | null', '(text, reads)').replace('(s: string)', '(s)');
  const gluedIn = new Function(`${code}return gluedIn;`)();
  const frame = 'Has activado las asistencias de viaje. (Para el titular)';
  assert.equal(gluedIn(frame, 'Has activado las asistencias de viaje.(Para el titular)'), 'ncias de viaje.(para el titula');
  assert.equal(gluedIn(frame, 'Has activado las asistencias de viaje.\n(Para el titular)'), null);
  assert.equal(gluedIn(frame, 'Otra cosa'), null);
  assert.equal(gluedIn('Sin costo .', 'Sin costo.'), null);
  assert.equal(gluedIn('$ 30.500 al mes', '$30.500 al mes'), null);
});

test('F143: una sección dibujada desde el borde de la página lleva en holdsRegions la cabecera que tiene dentro', () => {
  const ws = withFrames();
  const model = buildAppModel({ root: ws, appDir: appDir(ws) });
  const held = (section) => {
    const node = (x, y, w, h) => ({ box: { x, y, w, h }, png: Buffer.from('x'), images: 0, texts: [] });
    const nodes = { '1-2': node(0, 0, 1440, 900), '1-3': node(60, 20, 1320, 80), '1-4': section };
    model.designFrames = { nodes: new Map(Object.entries(nodes).map(([id, n]) => [`${parseFigmaUrl(url('1-2')).fileKey}/${id}`, { ...node(0, 0, 1, 1), ...n }])) };
    const plan = JSON.parse(fidelityFiles(model, { screens: screensPlan(model) }).find((f) => f.path === 'accept/design-fidelity.gen.json').content);
    return plan.pages.find((p) => p.id === 'catalog/product-list').anchors.find((a) => a.id === 'products').holdsRegions;
  };
  assert.deepEqual(held({ box: { x: 0, y: 0, w: 1440, h: 600 } }), ['header']);
  assert.equal(held({ box: { x: 0, y: 120, w: 1440, h: 600 } }), undefined);
});

test('F142, F144: el icono es el elemento de más adentro y un texto pegado al borde de la ventana no pasa', () => {
  const ws = withFrames();
  const model = buildAppModel({ root: ws, appDir: appDir(ws) });
  model.designFrames = { nodes: new Map([[`${parseFigmaUrl(url('1-2')).fileKey}/1-2`, { box: { x: 0, y: 0, w: 1440, h: 900 }, png: Buffer.from('x'), images: 0, texts: [] }]]) };
  const runner = fidelityFiles(model, { screens: screensPlan(model) }).find((f) => f.path === 'accept/design-fidelity.gen.ts').content;
  assert.match(runner, /children\)\.some\(\(child\) => child\.textContent\?\.trim\(\) === text\)\) return \[\]/);
  assert.match(runner, /of await edgeTexts\(page\)/);
});

test('F145, F146: la puerta mira lo escondido en una fila, las flechas que no mueven nada y las pestañas sin teclado', () => {
  const ws = withFrames();
  const model = buildAppModel({ root: ws, appDir: appDir(ws) });
  model.designFrames = { nodes: new Map([[`${parseFigmaUrl(url('1-2')).fileKey}/1-2`, { box: { x: 0, y: 0, w: 1440, h: 900 }, png: Buffer.from('x'), images: 0, texts: [] }]]) };
  const runner = fidelityFiles(model, { screens: screensPlan(model) }).find((file) => file.path === 'accept/design-fidelity.gen.ts').content;
  for (const call of ['outOfSight(page)', 'idleArrows(page)', 'stuckTabs(page)']) assert.ok(runner.includes(`of await ${call}`), call);
  // Pulsan botones y teclas: después de todo lo que solo mira.
  assert.ok(runner.indexOf('of await idleArrows(page)') > runner.indexOf('of await unmarked(page)'));
});

test('F153: la cabecera cuyo nodo dibuja también el menú, otra región sin nodo, se compara con las dos', () => {
  const ws = withFrames();
  const entry = (label) => ({ id: label.toLowerCase(), label, kind: 'navigate', to: 'catalog/product-list' });
  editYaml(path.join(appDir(ws), 'layouts', 'main.layout.feel.yaml'), (l) => {
    l.regions.splice(1, 0, { id: 'menu', type: 'nav', actions: [entry('Ropa'), entry('Hogar')] });
  });
  const model = buildAppModel({ root: ws, appDir: appDir(ws) });
  const held = (labels) => {
    const node = (x, y, w, h, texts = []) => ({ box: { x, y, w, h }, png: Buffer.from('x'), images: 0, texts });
    const texts = labels.map((text, i) => ({ text, size: 16, weight: 400, color: '#000000', box: { x: i * 100, y: 0, w: 60, h: 20 } }));
    const nodes = { '1-2': node(0, 0, 1440, 900), '1-3': node(60, 20, 1320, 120, texts) };
    model.designFrames = { nodes: new Map(Object.entries(nodes).map(([id, n]) => [`${parseFigmaUrl(url('1-2')).fileKey}/${id}`, n])) };
    const plan = JSON.parse(fidelityFiles(model, { screens: screensPlan(model) }).find((f) => f.path === 'accept/design-fidelity.gen.json').content);
    return plan.pages.find((p) => p.id === 'catalog/product-list').anchors.find((a) => a.id === 'header').holdsRegions;
  };
  assert.deepEqual(held(['Tienda', 'ROPA', 'Hogar']), ['menu']);
  assert.equal(held(['Tienda', 'Ropa']), undefined, 'si falta una etiqueta, el nodo no la lleva dentro');
});

test('F98: la foto girada o recortada de otro modo se distingue de la misma, algo movida, y de otra foto', { skip: !nodeModule.stripTypeScriptTypes && 'pide Node 22.13' }, () => {
  const runner = fs.readFileSync(new URL('../src/gen/fidelity-runner.ts.txt', import.meta.url), 'utf8');
  const pick = (name) => new RegExp('^(?:function |const )' + name + '(?:\\(| = )(?:[^\\n]*(?:\\}|;)\\n|[\\s\\S]*?\\n\\}\\n)', 'm').exec(runner)[0];
  const cut = new Function(nodeModule.stripTypeScriptTypes(['shrink', 'gray', 'grays', 'alikeAt', 'cutOtherwise'].map(pick).join('\n')) + '; return cutOtherwise')();
  // Una «foto»: manchas suaves en sitios fijos, vista desde (dx, dy).
  const photo = (seed, { dx = 0, dy = 0, flip = false, w = 200, h = 200 } = {}) => {
    const spots = Array.from({ length: 9 }, (_, i) => [((seed * (i + 3) * 37) % 260) - 30, ((seed * (i + 5) * 53) % 260) - 30, 18 + ((seed * i) % 20)]);
    const data = Buffer.alloc(w * h * 4, 255);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const [px, py] = [(flip ? w - 1 - x : x) + dx, y + dy];
      const v = 255 - Math.min(230, spots.reduce((sum, [a, b, r]) => sum + 230 * Math.exp(-((px - a) ** 2 + (py - b) ** 2) / (2 * r * r)), 0));
      data.fill(v, (y * w + x) * 4, (y * w + x) * 4 + 3);
    }
    return { width: w, height: h, data };
  };
  assert.equal(cut(photo(9), photo(9)), null);
  assert.equal(cut(photo(9), photo(9, { dy: 3 })), null, 'unos píxeles no son otro recorte');
  assert.match(cut(photo(9), photo(9, { dy: 40 })).how, /^moved 0,-?4\dpx|^moved 0,-?3\dpx/);
  assert.equal(cut(photo(9), photo(9, { flip: true })).how, 'mirrored');
  assert.equal(cut(photo(9), photo(13)), null, 'otra foto (los datos de los mocks) no dice nada');
  assert.match(cut(photo(9), photo(13), true).how, /^drawn otherwise/, 'pero un dibujo no es un dato');
});

test('F155: la sección cuyo nodo puede dibujar otra sin nodo lleva cuáles; la puerta lo sabe por sus textos', () => {
  const ws = withFrames();
  const model = buildAppModel({ root: ws, appDir: appDir(ws) });
  const node = (x, y, w, h) => ({ box: { x, y, w, h }, png: Buffer.from('x'), images: 0, texts: [] });
  const { fileKey } = parseFigmaUrl(url('1-2'));
  model.designFrames = { nodes: new Map(Object.entries({ '1-2': node(0, 0, 1440, 900), '1-4': node(100, 100, 1200, 600) }).map(([id, n]) => [`${fileKey}/${id}`, n])) };
  const page = model.pages.find((p) => p.id === 'catalog/product-list');
  assert.deepEqual(fidelityAnchors(model, page).find((a) => a.id === 'products').bare, ['intro', 'more']);
  assert.match(fs.readFileSync(new URL('../src/gen/fidelity-runner.ts.txt', import.meta.url), 'utf8'), /const also = await drawnInside\(page, anchor, m\);/);
});

test('F134: los huecos que van bien uno a uno pero se acumulan se dicen; los que se compensan, no', { skip: !nodeModule.stripTypeScriptTypes && 'pide Node 22.13' }, () => {
  const runner = fs.readFileSync(new URL('../src/gen/fidelity-runner.ts.txt', import.meta.url), 'utf8');
  const start = runner.indexOf('function placing(');
  const code = nodeModule.stripTypeScriptTypes(runner.slice(start, runner.indexOf('\n}\n', start) + 3));
  const placing = new Function('t', 'px', `${code}; return placing`)(FIDELITY_LEVELS.default, (v) => `${Math.round(v)}px`);
  // Filas de 20 px con 16 de hueco en el frame; en la app, el hueco que se diga entre cada dos.
  const off = (gaps) => {
    const texts = [0, ...gaps].map((_, i) => ({ text: `Fila ${i}`, box: { x: 0, y: i * 36, w: 80, h: 20 } }));
    let y = 0;
    const styles = [0, ...gaps].map((gap, i) => {
      y += i ? 20 + gap : 0;
      return { id: i, lines: 1, pitch: 20, size: 14, at: { l: 0, r: 80, t: y, b: y + 20 } };
    });
    const findings = [];
    placing('filas', { texts, lines: [], w: 200 }, { styles, spots: [] }, { x: 0, y: 0, w: 200, h: 400 }, findings);
    return findings.map((f) => f.actual).join();
  };
  assert.equal(off([16, 16, 16, 16, 16]), '');
  assert.equal(off([20, 12, 21, 11, 16]), '', 'lo que sube y baja no se acumula');
  assert.equal(off([18, 18, 18, 18, 18]), '', 'dos píxeles por fila no se ven');
  assert.match(off([24, 24, 24, 24, 24]), /«Fila 3» 24px too far down from «Fila 0»: the gaps between them add up/);
});

test('F156: un botón activo que parece desactivado se mide a cada ancho', () => {
  const runner = fs.readFileSync(new URL('../src/gen/fidelity-runner.ts.txt', import.meta.url), 'utf8');
  assert.match(runner, /await deadLooking\(page\)/);
  assert.match(runner, /looks disabled and can be pressed/);
});

test('F161 y F162: la puerta rellena los campos y, solo si el diseño declara tema oscuro, mira la página en él', () => {
  const ws = withFrames();
  const planOf = (dark) => {
    editYaml(path.join(appDir(ws), 'app.feel.yaml'), (app) => {
      app.theme = { default: 'feel-light', ...(dark ? { dark: 'feel-dark' } : {}) };
    });
    const model = buildAppModel({ root: ws, appDir: appDir(ws) });
    return JSON.parse(fidelityFiles(model).find((f) => f.path === 'accept/design-fidelity.gen.json')?.content ?? 'null');
  };
  assert.equal(planOf(true).dark, true);
  assert.equal('dark' in planOf(false), false);
  assert.ok(planOf(false).metrics.includes('filled'));
  const runner = fs.readFileSync(new URL('../src/gen/fidelity-runner.ts.txt', import.meta.url), 'utf8');
  assert.match(runner, /await fillFields\(page\);/);
  assert.match(runner, /await labelsOver\(page\)/);
  assert.match(runner, /if \(plan\.dark && wide\)/);
});

test('F165–F167: ningún icono del frame falla, lo dibujado en otra sección cuenta siempre y una opción cerrada no se ve', () => {
  const runner = fs.readFileSync(new URL('../src/gen/fidelity-runner.ts.txt', import.meta.url), 'utf8');
  assert.match(runner, /wanted\.length >= 3 && !taken\.size/);
  assert.match(runner, /iconsOff\(page, anchor\.id, everywhere,/);
  assert.match(runner, /photosOff\(page, anchor\.id, everywhere,/);
  assert.match(runner, /selector, m, also\.length > 0\)/);
  assert.match(runner, /node instanceof HTMLOptionElement && !node\.selected/);
});

test('F134: el primer texto de una columna se mide dentro de su sección', () => {
  const runner = fs.readFileSync(new URL('../src/gen/fidelity-runner.ts.txt', import.meta.url), 'utf8');
  assert.match(runner, /above === undefined && frame\.h && wraps\(i\)/);
  assert.match(runner, /w: anchor\.box\.w, h: anchor\.box\.h \}/);
});

test('F169–F172: la fuente de cada texto, el ejemplo de un campo vacío, el modo oscuro con sus imágenes y dos columnas pegadas', () => {
  const runner = fs.readFileSync(new URL('../src/gen/fidelity-runner.ts.txt', import.meta.url), 'utf8');
  // La familia solo se pide si la app la tiene: la que falta ya es un hallazgo `font`.
  assert.match(runner, /family && faces\.has\(bare\(family\)\) && bare\(first\) !== bare\(family\)/);
  assert.match(runner, /family: text\.family \?\? null/);
  assert.match(runner, /getComputedStyle\(field, '::placeholder'\)/);
  const dark = runner.slice(runner.indexOf('const seen = async (colorScheme'), runner.indexOf("'overflow-dark.png'"));
  assert.match(dark, /await settle\(page\);/);
  assert.match(runner, /behind\(img, alone\(img, r\)\)/);
  assert.match(runner, /starts where it ends/);
});

test('F174, F175: el paso entre líneas con espacio entre párrafos, y el color que llena una sección', () => {
  const text = (characters, height, paragraphSpacing) => ({ type: 'TEXT', characters, style: { fontSize: 30, fontWeight: 400, lineHeightPx: 55, paragraphSpacing }, fills: [{ type: 'SOLID', color: { r: 0, g: 0, b: 0, a: 1 } }], absoluteBoundingBox: { x: 0, y: 0, width: 682, height } });
  assert.equal(visibleTexts(text('Una línea\nOtra', 119, 9))[0].pitch, 64);
  // Sin saltos, sin espacio o con un párrafo que parte en dos líneas, no hay un solo paso.
  assert.equal('pitch' in visibleTexts(text('Una línea', 55, 9))[0], false);
  assert.equal('pitch' in visibleTexts(text('Una línea\nOtra', 110, 0))[0], false);
  assert.equal('pitch' in visibleTexts(text('Una línea que parte\nOtra', 174, 9))[0], false);
  const runner = fs.readFileSync(new URL('../src/gen/fidelity-runner.ts.txt', import.meta.url), 'utf8');
  assert.match(runner, /const pitch = text\.pitch \?\? box\.h \/ s\.lines;/);
  assert.match(runner, /\[ground\(frameCrop\), ground\(appCrop\)\]/);
  assert.match(runner, /metric: 'background'/);
});
