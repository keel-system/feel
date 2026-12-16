import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { spawn } from 'node:child_process';
import YAML from 'yaml';
import { assignTexts, buildRow, extractRecords, parseNumber, shownSlots } from '../src/lib/design-examples.js';
import { CLI, appDir, editYaml, feel, pageFile, workspace } from './helpers.js';

const B = (x, y, width, height) => ({ absoluteBoundingBox: { x, y, width, height } });
const text = (id, characters, box, extra = {}) => ({ id, name: characters, type: 'TEXT', characters, ...box, ...extra });

/**
 * Una tarjeta de producto como las de un e-commerce de Figma: foto, cinta (oculta o visible), nombre, categoría y
 * precio, tachado si está rebajado. `n` desplaza la tarjeta en la rejilla.
 */
function card(n, { name, category, price, was = null, ribbon = 'hot', ribbonVisible = false }) {
  const x = (n % 4) * 340;
  const y = Math.floor(n / 4) * 500;
  return {
    id: `c${n}`,
    name: 'card',
    type: 'INSTANCE',
    componentId: was ? 'C:sale' : 'C:card',
    ...B(x, y, 312, 478),
    children: [
      {
        id: `top${n}`,
        name: 'top',
        type: 'GROUP',
        ...B(x, y, 312, 400),
        children: [
          { id: `img${n}`, name: 'image', type: 'RECTANGLE', fills: [{ type: 'IMAGE', imageRef: `r${n}` }], ...B(x, y, 312, 400) },
          { id: `rib${n}`, name: 'ribbon', type: 'INSTANCE', visible: ribbonVisible, ...B(x + 8, y + 8, 52, 24), children: [text(`ribt${n}`, ribbon, B(x + 12, y + 12, 28, 16))] }
        ]
      },
      {
        id: `bot${n}`,
        name: 'bottom',
        type: 'GROUP',
        ...B(x, y + 410, 292, 60),
        children: [
          text(`cat${n}`, category, B(x, y + 440, 40, 22)),
          text(`price${n}`, price, B(x + 240, y + 440, 50, 22)),
          ...(was ? [text(`was${n}`, was, B(x + 180, y + 442, 50, 19), { style: { textDecoration: 'STRIKETHROUGH' } })] : []),
          { id: `title${n}`, name: 'title', type: 'GROUP', ...B(x, y + 410, 200, 22), children: [text(`name${n}`, name, B(x, y + 410, 200, 22))] }
        ]
      }
    ]
  };
}

/** La sección de Figma: título, pestañas y, dentro de un grupo, las tarjetas (desordenadas en el árbol). */
function productsFrame() {
  return {
    id: '5:1',
    name: 'grid-products',
    type: 'FRAME',
    ...B(0, -100, 1320, 1100),
    children: [
      { id: 't', name: 'section title', type: 'INSTANCE', ...B(300, -100, 700, 59), children: [text('tt', 'Novedades', B(300, -100, 700, 59))] },
      {
        id: 'tabs',
        name: 'tabs',
        type: 'FRAME',
        ...B(0, -40, 400, 22),
        children: [text('tab1', 'all products', B(0, -40, 90, 22)), text('tab2', 't-shirt', B(100, -40, 50, 22))]
      },
      {
        id: 'products',
        name: 'products',
        type: 'GROUP',
        ...B(0, 0, 1320, 980),
        children: [
          card(1, { name: 'Basic Dress Green', category: 'Dress', price: '$236.00', ribbonVisible: true }),
          card(0, { name: 'Adicolor Classics Joggers', category: 'Dress', price: '$63.85' }),
          card(2, { name: 'Yellow Reserved Hoodie', category: 'Dress', price: '$155.00', was: '$364.00', ribbon: 'sale', ribbonVisible: true })
        ]
      }
    ]
  };
}

const ROW = {
  type: 'object',
  properties: {
    id: { type: 'string' },
    name: { type: 'string' },
    category: { type: 'string' },
    price: { type: 'number' },
    originalPrice: { type: 'number' },
    imageUrl: { type: 'string' },
    badge: { type: 'string', enum: ['SALE', 'HOT'] }
  }
};
const PRODUCTS = { id: 'featured', type: 'cards', item: { title: 'name', subtitle: 'category', image: 'imageUrl', badge: 'badge', meta: ['price', 'originalPrice'] } };

test('parseNumber: moneda, separadores de miles y decimales, y textos que no son números', () => {
  assert.equal(parseNumber('$63.85'), 63.85);
  assert.equal(parseNumber('1.234,50 €'), 1234.5);
  assert.equal(parseNumber('$1,250'), 1250);
  assert.equal(parseNumber('12,5'), 12.5);
  assert.equal(parseNumber('200 product'), null);
  assert.equal(parseNumber('Dress'), null);
});

test('extractRecords + assignTexts: cada tarjeta del frame es un registro con sus campos', () => {
  const records = extractRecords(productsFrame());
  // Las tarjetas, no las pestañas ni el título; en orden de lectura aunque el árbol las tenga desordenadas.
  assert.equal(records.length, 3);
  assert.deepEqual(records.map((r) => r.image), ['img0', 'img1', 'img2']);

  const { fields } = shownSlots(PRODUCTS);
  const rows = records.map((record, i) => {
    const { values } = assignTexts(record, fields, ROW.properties);
    return buildRow({}, ROW, values, i + 1);
  });
  assert.deepEqual(rows, [
    // La cinta oculta («hot») no es su badge; sin precio tachado no se inventa originalPrice.
    { id: '1', name: 'Adicolor Classics Joggers', category: 'Dress', price: 63.85 },
    { id: '2', name: 'Basic Dress Green', category: 'Dress', price: 236, badge: 'HOT' },
    // El tachado va al precio anterior; la cinta visible casa con el enum.
    { id: '3', name: 'Yellow Reserved Hoodie', category: 'Dress', price: 155, originalPrice: 364, badge: 'SALE' }
  ]);
});

test('assignTexts: sin texto visible para el nombre, uno oculto que cambia entre registros antes que una etiqueta fija', () => {
  // Mosaico de categorías: solo la foto se ve; el pie con el nombre está oculto y una cinta «hot» se repite.
  const tile = (n, name, ribbonVisible) => ({
    id: `k${n}`,
    name: 'card',
    type: 'INSTANCE',
    ...B(n * 320, 0, 312, 312),
    children: [
      { id: `ki${n}`, name: 'img', type: 'RECTANGLE', fills: [{ type: 'IMAGE' }], ...B(n * 320, 0, 312, 312) },
      { id: `kr${n}`, name: 'ribbon', type: 'INSTANCE', visible: ribbonVisible, ...B(n * 320 + 8, 8, 52, 24), children: [text(`krt${n}`, n === 2 ? 'sale' : 'hot', B(n * 320 + 12, 12, 28, 16))] },
      { id: `kb${n}`, name: 'bottom', type: 'FRAME', visible: false, ...B(n * 320, 260, 312, 52), children: [text(`kn${n}`, name, B(n * 320, 270, 47, 22))] }
    ]
  });
  const frame = { id: '6:1', name: 'hot', type: 'FRAME', ...B(0, 0, 1320, 312), children: [tile(0, 'Pants', false), tile(1, 'Shirt', false), tile(2, 'Coat', true)] };
  const names = extractRecords(frame).map((r) => assignTexts(r, ['name'], { name: { type: 'string' } }).values.name);
  assert.deepEqual(names, ['Pants', 'Shirt', 'Coat']);
});

/** Figma falso: el árbol del nodo 5:1 y un render JPG por nodo. */
function fakeFigma() {
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://x');
    const json = (body) => res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(body));
    if (url.pathname.startsWith('/img/')) return res.writeHead(200, { 'content-type': 'image/jpeg' }).end(`JPG ${url.pathname}`);
    if (req.headers['x-figma-token'] !== 'secreto') return res.writeHead(403).end('{}');
    if (url.pathname === '/v1/files/AbC/nodes') return json({ nodes: { '5:1': { document: productsFrame() } } });
    if (url.pathname === '/v1/images/AbC') {
      const base = `http://127.0.0.1:${server.address().port}/img`;
      return json({ err: null, images: Object.fromEntries(url.searchParams.get('ids').split(',').map((id) => [id, `${base}/${id}.jpg`])) });
    }
    res.writeHead(404).end('{}');
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve({ server, api: `http://127.0.0.1:${server.address().port}` })));
}

function feelAsync(cwd, env, ...args) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [CLI, ...args], { cwd, env: { ...process.env, NO_COLOR: '1', ...env } });
    let out = '';
    child.stdout.on('data', (d) => (out += d));
    child.stderr.on('data', (d) => (out += d));
    child.on('close', (status) => resolve({ status, out }));
  });
}

/** Workspace con una sección de tarjetas que lee de un contrato provisional «promo» y tiene frame en Figma. */
function withProvisional() {
  const ws = workspace();
  editYaml(pageFile(ws, 'catalog', 'product-list'), (p) => {
    p.sections = [
      {
        id: 'featured',
        type: 'cards',
        reference: { figma: 'https://www.figma.com/design/AbC/Tienda?node-id=5-1' },
        needs: { service: 'promo', description: 'Productos destacados' },
        item: PRODUCTS.item,
        pagination: 'none'
      }
    ];
  });
  const fake = feel(ws, 'contract', 'fake', 'promo');
  assert.equal(fake.status, 0, fake.out);
  // El contrato derivado no conoce el enum del badge: el diseñador lo afina, y el comando lo respeta.
  const file = path.join(ws, 'contracts', 'promo', 'openapi.yaml');
  const doc = YAML.parseDocument(fs.readFileSync(file, 'utf8'));
  const item = ['paths', '/featured', 'get', 'responses', '200', 'content', 'application/json', 'schema', 'properties', 'items', 'items', 'properties'];
  doc.setIn([...item, 'badge', 'enum'], doc.createNode(['SALE', 'HOT']));
  doc.setIn([...item, 'price', 'type'], 'number');
  doc.setIn([...item, 'originalPrice', 'type'], 'number');
  fs.writeFileSync(file, `# contrato provisional de promo\n${doc.toString()}`);
  return { ws, file };
}

test('contract examples: el contenido del frame pasa al ejemplo del provisional, con sus imágenes', async () => {
  const { ws, file } = withProvisional();
  const figma = await fakeFigma();
  try {
    const result = await feelAsync(ws, { FIGMA_TOKEN: 'secreto', FIGMA_API_URL: figma.api }, 'contract', 'examples', 'promo');
    assert.equal(result.status, 0, result.out);
    assert.match(result.out, /3 registro\(s\), 3 imagen\(es\)/);

    const source = fs.readFileSync(file, 'utf8');
    assert.match(source, /^# contrato provisional de promo/);
    const doc = YAML.parse(source);
    const example = doc.paths['/featured'].get.responses['200'].content['application/json'].example;
    assert.equal(example.items.length, 3);
    assert.deepEqual(example.items[2], {
      id: '3',
      name: 'Yellow Reserved Hoodie',
      category: 'Dress',
      price: 155,
      originalPrice: 364,
      imageUrl: 'media/listFeatured-3.jpg',
      badge: 'SALE'
    });
    const media = path.join(ws, 'contracts', 'promo', 'media');
    assert.deepEqual(fs.readdirSync(media).sort(), ['listFeatured-1.jpg', 'listFeatured-2.jpg', 'listFeatured-3.jpg']);
    assert.equal(fs.readFileSync(path.join(media, 'listFeatured-1.jpg'), 'utf8'), 'JPG /img/img0.jpg');

    // El spec sigue siendo válido y el ejemplo no rompe nada de lo que lee el contrato.
    const validated = feel(ws, 'validate', 'shop');
    assert.equal(validated.status, 0, validated.out);
  } finally {
    figma.server.close();
  }
});

test('contract examples: no toca un contrato real ni funciona sin token', async () => {
  const ws = workspace();
  editYaml(pageFile(ws, 'catalog', 'product-list'), (p) => {
    p.sections = [{ id: 'list', type: 'cards', operation: 'catalog.listProducts', item: { title: 'name' }, reference: { figma: 'https://www.figma.com/design/AbC/T?node-id=5-1' } }];
  });
  const real = await feelAsync(ws, { FIGMA_TOKEN: 'secreto' }, 'contract', 'examples', 'catalog');
  assert.equal(real.status, 1);
  assert.match(real.out, /contrato real del backend/);
  assert.ok(!fs.existsSync(path.join(appDir(ws), '..', '..', 'contracts', 'catalog', 'media')));

  const { ws: other } = withProvisional();
  const noToken = await feelAsync(other, { FIGMA_TOKEN: '' }, 'contract', 'examples', 'promo');
  assert.equal(noToken.status, 1);
  assert.match(noToken.out, /necesita un token de Figma/);
});

test('figma export: renderiza los nodos con el nombre de su capa (o --name) y el token del .env de arriba', async () => {
  const { exportFigma, findFigmaToken } = await import('../src/commands/figma.js');
  const ws = workspace();
  fs.writeFileSync(path.join(ws, '.env'), 'FIGMA_TOKEN=desde-env\n');
  const project = path.join(ws, 'apps', 'shop-react');
  fs.mkdirSync(project, { recursive: true });
  const saved = { cwd: process.cwd(), token: process.env.FIGMA_TOKEN };
  delete process.env.FIGMA_TOKEN;
  const seen = [];
  const fakeFetch = async (url, init) => {
    seen.push({ url: String(url), token: init?.headers?.['X-Figma-Token'] });
    const u = new URL(url);
    const json = (body) => ({ ok: true, json: async () => body });
    if (u.pathname.endsWith('/nodes')) return json({ nodes: { '7:1': { document: { id: '7:1', name: 'Logo Coral' } }, '7:2': { document: { id: '7:2', name: 'Hero photo' } } } });
    if (u.pathname.startsWith('/v1/images/')) return json({ err: null, images: { '7:1': 'https://cdn/7-1', '7:2': 'https://cdn/7-2' } });
    return { ok: true, arrayBuffer: async () => new TextEncoder().encode(`render ${u.pathname}`).buffer };
  };
  try {
    process.chdir(project);
    assert.equal(findFigmaToken(), 'desde-env');
    const url = (id) => `https://www.figma.com/design/AbC/T?node-id=${id}`;
    await exportFigma([url('7-1'), url('7-2')], { out: 'src/assets/design', format: 'svg', fetch: fakeFetch });
    assert.deepEqual(fs.readdirSync(path.join(project, 'src/assets/design')).sort(), ['hero-photo.svg', 'logo-coral.svg']);
    assert.ok(seen.every((s) => s.url.startsWith('https://cdn') || s.token === 'desde-env'));
    assert.match(seen.find((s) => s.url.includes('/v1/images/')).url, /format=svg/);

    await exportFigma([url('7-2')], { out: 'src/assets/design', name: 'hero', format: 'jpg', fetch: fakeFetch });
    assert.equal(fs.readFileSync(path.join(project, 'src/assets/design/hero.jpg'), 'utf8'), 'render /7-2');
    await assert.rejects(exportFigma([url('7-1'), url('7-2')], { name: 'x', fetch: fakeFetch }), /--name solo vale con una URL/);
  } finally {
    process.chdir(saved.cwd);
    if (saved.token !== undefined) process.env.FIGMA_TOKEN = saved.token;
  }
});

test('figma export: sin --format ni --scale, cada nodo toma el formato y la escala que le van', async () => {
  const { exportChoice } = await import('../src/commands/figma.js');
  const box = (width, height) => ({ absoluteBoundingBox: { x: 0, y: 0, width, height } });
  const photo = (extra = {}) => ({ type: 'RECTANGLE', fills: [{ type: 'IMAGE' }], ...box(400, 300), ...extra });
  // Un logo vectorial: svg.
  assert.deepEqual(exportChoice({ type: 'FRAME', ...box(200, 70), children: [{ type: 'VECTOR', ...box(200, 70) }] }), { format: 'svg', scale: 2 });
  // Una foto que llena su caja: jpg.
  assert.deepEqual(exportChoice({ type: 'FRAME', ...box(400, 300), children: [photo()] }), { format: 'jpg', scale: 2 });
  // La misma foto con esquinas redondeadas necesita transparencia: png.
  assert.deepEqual(exportChoice({ type: 'FRAME', ...box(400, 300), children: [photo({ cornerRadius: 160 })] }), { format: 'png', scale: 2 });
  // Un banner a sangre con fondo opaco y foto: jpg a escala 1 (más de 1200 px).
  assert.deepEqual(exportChoice({ type: 'FRAME', fills: [{ type: 'SOLID', color: { r: 0, g: 0, b: 0, a: 1 } }], ...box(1920, 776), children: [photo()] }), { format: 'jpg', scale: 1 });
});
