import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { loadApp } from '../src/lib/app.js';
import { renderPreview } from '../src/lib/preview.js';
import { validateApp } from '../src/lib/validate-app.js';
import { CLI, appDir, editYaml, feel, pageFile, workspace, writeYamlFile } from './helpers.js';

const render = (ws) => {
  const model = loadApp(appDir(ws));
  return renderPreview(model, { root: ws, report: validateApp(model, { root: ws }) });
};

test('feel preview escribe specs/<app>/.preview/index.html con el mapa y una vista por página', () => {
  const ws = workspace();
  writeYamlFile(pageFile(ws, 'catalog', 'product-edit'), {
    page: 'product-edit',
    route: '/:id/edit',
    sections: [{ id: 'main', type: 'content', content: 'Por diseñar' }]
  });
  const { status, out } = feel(ws, 'preview');
  assert.equal(status, 0, out);

  const dir = path.join(appDir(ws), '.preview');
  const html = fs.readFileSync(path.join(dir, 'index.html'), 'utf8');
  assert.match(html, /data-route="#\/"/);
  assert.match(html, /data-route="#\/catalog\/product-list"/);
  assert.match(html, /data-route="#\/catalog\/product-edit"/);
  assert.equal(fs.readFileSync(path.join(dir, '.gitignore'), 'utf8'), '*\n');
});

test('la página dice en qué módulo está, cómo se llama, qué layout la envuelve y a dónde llevan sus CTA', () => {
  const ws = workspace();
  editYaml(pageFile(ws, 'catalog', 'product-list'), (p) => {
    p.title = 'Productos';
    p.sections = [
      {
        id: 'products',
        type: 'table',
        operation: 'catalog.listProducts',
        rowActions: [{ label: 'Editar', kind: 'navigate', to: 'catalog/product-edit' }]
      }
    ];
  });
  const html = render(ws);
  assert.match(html, /<em>MÓDULO<\/em> <b class="fp-name">catalog<\/b>/);
  assert.match(html, /<em>PÁGINA<\/em> <b class="fp-name">product-list<\/b> <small class="fp-title">«Productos»<\/small>/);
  assert.match(html, /<em>layout<\/em> main <small>← app<\/small>/);
  // Maqueta: el layout main de la app (header, sidebar) envuelve a la página, que contiene la sección.
  assert.match(html, /fp-l-layout fp-m-header" data-node="L:header">\s*<span>LAYOUT main · header<\/span>/);
  assert.match(html, /fp-l-page" data-node="P"><span>PÁGINA product-list<\/span>/);
  // La tabla no declara columnas: el hallazgo va en su rótulo, en la jerarquía y, en la lista, con su pieza.
  assert.match(html, /data-node="S:products">\s*<span>SECCIÓN table · products <b class="fp-flag text-error" title="\[SCHEMA\] sections\.0: [^"]*">⚠ 1<\/b><\/span>/);
  assert.match(html, /<b>products<\/b>[^\n]*<details class="fp-at-list"><summary>1 hallazgo\(s\)<\/summary>/);
  assert.match(html, /<code>SCHEMA<\/code> <span class="fp-t fp-t-sección fp-at" data-node="S:products">sección products<\/span>/);
  // El CTA lleva a su página, en el lienzo y en el árbol.
  assert.match(html, /<a class="fp-cta" href="#\/catalog\/product-edit" data-node="A:products:0"[^>]*>Editar <b>→ catalog\/product-edit<\/b><\/a>/);
  assert.match(html, /<a class="fp-t fp-t-cta" href="#\/catalog\/product-edit"/);
  // Y el árbol va de la app a la sección.
  assert.match(html, /<em>APP<\/em>[\s\S]*<em>LAYOUT<\/em>[\s\S]*<em>MÓDULO<\/em>[\s\S]*<em>PÁGINA<\/em>[\s\S]*<em>SECCIÓN<\/em>/);
});

test('una sección con needs va en ámbar y su demanda queda a la vista', () => {
  const ws = workspace();
  editYaml(pageFile(ws, 'catalog', 'product-list'), (p) => {
    p.sections = [{ id: 'reviews', type: 'list', needs: { service: 'reviews', description: 'Reseñas del producto' } }];
  });
  const html = render(ws);
  assert.match(html, /fp-l-section fp-l-need" data-node="S:reviews"/);
  assert.match(html, /needs: Reseñas del producto/);
  assert.match(html, /OBL-DATA-NEED/);
});

test('modales, pestañas y tipos sin pintor propio salen en la maqueta y el texto se escapa', () => {
  const ws = workspace();
  editYaml(pageFile(ws, 'catalog', 'product-list'), (p) => {
    p.sections = [
      { id: 'open', type: 'hero', title: 'Hola <b>', actions: [{ label: 'Crear', kind: 'open', to: 'create' }] },
      { id: 'tabs', type: 'tabs', tabs: [{ id: 'a', label: 'A', sections: [{ id: 'board', type: 'custom', description: 'Kanban' }] }] },
      { id: 'weird', type: 'unknown-type' }
    ];
    p.modals = [{ id: 'create', title: 'Nuevo', sections: [{ id: 'f', type: 'form' }] }];
  });
  const html = render(ws);
  assert.match(html, /data-node="A:open:0" data-also="M:create"/, 'abrir un modal enlaza con el modal');
  // El formulario del modal no declara campos: el hallazgo es de esa sección, no del modal.
  assert.match(html, /fp-l-modal" data-node="M:create"><span>MODAL create · Nuevo<\/span>/);
  assert.match(html, /<span>SECCIÓN form · f <b class="fp-flag text-error"/);
  assert.match(html, /pestaña A[\s\S]*SECCIÓN custom · board/);
  assert.match(html, /Kanban/);
  assert.match(html, /SECCIÓN unknown-type · weird/);
  assert.match(html, /Hola &lt;b&gt;/);
});

test('sin --figma, la captura de reference.image se copia a refs/ y se muestra bajo la maqueta', () => {
  const ws = workspace();
  const png = path.join(path.dirname(pageFile(ws, 'catalog', 'product-list')), 'product-list.png');
  fs.writeFileSync(png, 'png');
  editYaml(pageFile(ws, 'catalog', 'product-list'), (p) => {
    p.reference.image = './product-list.png';
  });
  const { status, out } = feel(ws, 'preview');
  assert.equal(status, 0, out);
  const dir = path.join(appDir(ws), '.preview');
  assert.ok(fs.existsSync(path.join(dir, 'refs', 'modules', 'catalog', 'pages', 'product-list.png')));
  assert.match(fs.readFileSync(path.join(dir, 'index.html'), 'utf8'), /<img src="refs\/modules\/catalog\/pages\/product-list\.png"/);
});

// ── --figma, contra un servidor local que hace de API de Figma ────────────────

const B = (x, y, width, height) => ({ absoluteBoundingBox: { x, y, width, height } });
const FRAME = B(100, 100, 1000, 800);
const go = (destinationId) => [{ trigger: { type: 'ON_CLICK' }, actions: [{ type: 'NODE', destinationId, navigation: 'NAVIGATE', transition: null }] }];

/**
 * El frame de product-list como lo haría un diseñador desordenado: todo dentro de un "Body", el header con
 * otro nombre que en el frame del layout (pero del mismo componente) y enlaces de prototipo.
 */
function figmaNodes() {
  const button = { id: '1:5', name: 'Btn', type: 'FRAME', ...B(1000, 720, 80, 30), interactions: go('3:1'), children: [{ id: '1:8', name: 'label', type: 'TEXT', characters: 'Editar', ...B(1010, 725, 60, 20) }] };
  const help = { id: '1:7', name: 'Ayuda', type: 'TEXT', characters: 'Ayuda', ...B(900, 110, 60, 20) };
  const table = { id: '1:4', name: 'Tabla productos', type: 'GROUP', ...B(120, 300, 960, 400) };
  const body = {
    id: '1:10',
    name: 'Body',
    type: 'FRAME',
    ...FRAME,
    children: [
      { id: '1:3', name: 'Layout/header', type: 'INSTANCE', componentId: 'C:1', ...B(100, 100, 1000, 80), children: [help] },
      table,
      { id: '1:6', name: 'Promo', type: 'GROUP', ...B(120, 720, 400, 100), interactions: go('9:9') },
      button,
      { id: '1:9', name: 'Oculta', type: 'GROUP', visible: false, ...FRAME }
    ]
  };
  return {
    '1:2': { document: { id: '1:2', name: 'Productos', type: 'FRAME', ...FRAME, children: [body] } },
    '1:4': { document: table },
    '1:7': { document: help },
    '3:1': { document: { id: '3:1', name: 'Editar producto', type: 'FRAME', ...B(2000, 1000, 1000, 800), children: [] } },
    // El frame del layout main: solo se mide. Su cabecera se llama distinto, pero sale del mismo componente.
    '2:1': { document: { id: '2:1', name: 'Layout main', type: 'FRAME', ...B(2000, 0, 1000, 800), children: [{ id: '2:2', name: 'Cabecera', type: 'INSTANCE', componentId: 'C:1', ...B(2000, 0, 1000, 80) }] } },
    ...singleFrame()
  };
}

/**
 * Una app de una sola pantalla, con el layout y la página en el mismo frame: no hay otro frame con el que ver qué
 * se repite. El pie, con un nombre que no lo dice, está dentro del envoltorio de la página, junto al formulario.
 */
function singleFrame() {
  const form = { id: '4:4', name: 'Tarjeta', type: 'FRAME', ...B(300, 1100, 600, 500) };
  const footer = { id: '4:5', name: 'Marcas del grupo', type: 'INSTANCE', componentId: 'C:9', ...B(0, 1700, 1200, 100) };
  const wrapper = { id: '4:3', name: 'Frame 42', type: 'FRAME', ...B(0, 1100, 1200, 700), children: [form, footer] };
  const header = { id: '4:2', name: 'Header', type: 'INSTANCE', componentId: 'C:8', ...B(0, 1000, 1200, 80) };
  return {
    '4:1': { document: { id: '4:1', name: 'Datos', type: 'FRAME', ...B(0, 1000, 1200, 800), children: [header, wrapper] } },
    '4:2': { document: header },
    '4:3': { document: wrapper },
    '4:4': { document: form },
    '4:5': { document: footer },
    // Otro frame del mismo elemento (un menú abierto): fuera del frame de la página.
    '4:6': { document: { id: '4:6', name: 'Menú abierto', type: 'FRAME', ...B(3000, 0, 300, 400) } },
    // La pantalla con un drawer abierto (mide como el frame) y el panel del drawer dentro de ella.
    '4:7': { document: { id: '4:7', name: 'Datos con drawer', type: 'FRAME', ...B(5000, 1000, 1200, 800), children: [{ id: '4:8', name: 'Drawer', type: 'FRAME', ...B(5700, 1000, 500, 800) }] } },
    '4:8': { document: { id: '4:8', name: 'Drawer', type: 'FRAME', ...B(5700, 1000, 500, 800) } }
  };
}

function fakeFigma() {
  const hits = { nodes: 0, images: 0, png: 0 };
  const state = { down: false };
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://x');
    const json = (body) => res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(body));
    if (state.down) return res.writeHead(429).end('{}');
    if (req.headers['x-figma-token'] !== 'secreto' && !url.pathname.startsWith('/img/')) return res.writeHead(403).end('{}');
    if (url.pathname === '/v1/files/AbC/nodes') {
      hits.nodes++;
      const all = figmaNodes();
      const ids = url.searchParams.get('ids').split(',');
      return json({ lastModified: '2026-11-01T00:00:00Z', nodes: Object.fromEntries(ids.map((id) => [id, all[id] ?? null])) });
    }
    if (url.pathname === '/v1/images/AbC') {
      hits.images++;
      const base = `http://127.0.0.1:${server.address().port}/img`;
      return json({ err: null, images: Object.fromEntries(url.searchParams.get('ids').split(',').map((id) => [id, `${base}/${id}.png`])) });
    }
    if (url.pathname.startsWith('/img/')) {
      hits.png++;
      return res.writeHead(200, { 'content-type': 'image/png' }).end('PNG');
    }
    res.writeHead(404).end('{}');
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve({ server, hits, state, api: `http://127.0.0.1:${server.address().port}` })));
}

/** `feel …` sin bloquear el proceso: el servidor falso tiene que poder responder. */
function feelAsync(cwd, env, ...args) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [CLI, ...args], { cwd, env: { ...process.env, NO_COLOR: '1', ...env } });
    let out = '';
    child.stdout.on('data', (d) => (out += d));
    child.stderr.on('data', (d) => (out += d));
    child.on('close', (status) => resolve({ status, out }));
  });
}

test('--figma separa sobre el frame el layout, la página, sus secciones y sus CTA, con caché', async () => {
  const ws = workspace();
  const url = (node) => `https://www.figma.com/design/AbC/Tienda?node-id=${node}`;
  editYaml(path.join(appDir(ws), 'layouts', 'main.layout.feel.yaml'), (l) => {
    l.reference = { figma: url('2-1') };
  });
  writeYamlFile(pageFile(ws, 'catalog', 'product-edit'), {
    page: 'product-edit',
    route: '/edit',
    reference: { figma: url('3-1') },
    sections: [{ id: 'main', type: 'content', content: 'Editar' }]
  });
  editYaml(pageFile(ws, 'catalog', 'product-list'), (p) => {
    p.reference.figma = url('1-2');
    p.sections = [
      {
        id: 'products',
        type: 'table',
        operation: 'catalog.listProducts',
        reference: { figma: url('1-4') },
        rowActions: [{ label: 'Editar', kind: 'navigate', to: 'catalog/product-edit' }]
      },
      {
        id: 'intro',
        type: 'content',
        content: 'Hola',
        actions: [
          { label: 'Ayuda', kind: 'link', to: 'https://x.dev/ayuda', reference: { figma: url('1-7') } },
          { label: 'Volver', kind: 'navigate', to: 'catalog/product-list' }
        ]
      }
    ];
  });
  const { server, hits, state, api } = await fakeFigma();
  try {
    const env = { FIGMA_TOKEN: 'secreto', FIGMA_API_URL: api };
    const first = await feelAsync(ws, env, 'preview', '--figma');
    assert.equal(first.status, 0, first.out);
    assert.match(first.out, /2 frame\(s\) de Figma/);

    const dir = path.join(appDir(ws), '.preview');
    assert.equal(fs.readFileSync(path.join(dir, 'figma', 'AbC_1-2.png'), 'utf8'), 'PNG');
    const all = fs.readFileSync(path.join(dir, 'index.html'), 'utf8');
    const html = all.slice(all.indexOf('data-route="#/catalog/product-list"'));
    assert.match(html, /<img src="figma\/AbC_1-2\.png"/);
    // Envoltorio: los bloques se buscan dentro de «Body».
    assert.match(html, /frame «Productos» <small>\(dentro de «Body»\)<\/small>/);
    // Layout por componente: «Layout/header» y «Cabecera» son instancias de C:1.
    assert.match(html, /fp-l-layout" style="left:0\.00%;top:0\.00%;width:100\.00%;height:10\.00%" data-node="L:header"[^>]*>\s*<span>LAYOUT main · header<\/span>/);
    // La página es la unión del resto: tabla, Promo y el botón.
    assert.match(html, /fp-l-page" style="left:2\.00%;top:25\.00%;width:96\.00%;height:65\.00%" data-node="P"><span>PÁGINA product-list<\/span>/);
    assert.match(html, /fp-l-section" style="left:2\.00%;top:25\.00%;width:96\.00%;height:50\.00%" data-node="S:products"/);
    // CTA por reference.figma de la acción.
    assert.match(html, /<a class="fp-l fp-l-cta" href="https:\/\/x\.dev\/ayuda" data-node="A:intro:0" style="left:80\.00%;top:1\.25%;width:6\.00%;height:2\.50%"/);
    // CTA por el prototipo: el botón lleva al frame de product-edit, y el spec tiene esa navegación.
    assert.match(html, /<a class="fp-l fp-l-cta" href="#\/catalog\/product-edit" data-node="A:products:0" style="left:90\.00%;top:77\.50%;width:8\.00%;height:3\.75%"/);
    // Lo que solo está en un lado se señala.
    assert.match(html, /fp-l-proto" style="[^"]*" title="Solo en el prototipo de Figma: «Promo» → frame 9-9"/);
    assert.match(html, /El prototipo de Figma enlaza y el spec no lo declara: <b>Promo → frame 9-9<\/b>/);
    assert.match(html, /El spec navega y el prototipo no lo enlaza: <b>Volver → catalog\/product-list<\/b>/);
    assert.doesNotMatch(html, /Oculta/);
    assert.match(html, /Secciones sin nodo en el frame: <b>intro<\/b>/);

    const second = await feelAsync(ws, env, 'preview', '--figma');
    assert.equal(second.status, 0, second.out);
    assert.deepEqual(hits, { nodes: 2, images: 1, png: 2 }, 'con el mismo lastModified no se vuelve a renderizar');

    // Con Figma caído (o el límite de uso agotado), vale la última lectura guardada.
    state.down = true;
    const third = await feelAsync(ws, env, 'preview', '--figma');
    assert.equal(third.status, 0, third.out);
    assert.match(third.out, /429[\s\S]*Uso la última lectura guardada/);
    assert.match(third.out, /2 frame\(s\) de Figma/);
    assert.equal(fs.readFileSync(path.join(dir, 'index.html'), 'utf8').match(/fp-l-cta/g).length, all.match(/fp-l-cta/g).length);
  } finally {
    server.close();
  }
});

test('--figma avisa del texto del spec que no está en su nodo (CHK-FIGMA-TEXT), salvo corrección anotada', async () => {
  const ws = workspace();
  const url = (node) => `https://www.figma.com/design/AbC/Tienda?node-id=${node}`;
  editYaml(pageFile(ws, 'catalog', 'product-list'), (p) => {
    p.reference.figma = url('1-2');
    p.sections = [
      // Título del nodo (otra caja de letra) y una nota de autoría como contenido: solo avisa la nota.
      {
        id: 'help',
        type: 'content',
        title: 'AYUDA',
        content: 'Bloque de ayuda (estático).',
        reference: { figma: url('1-7') },
        // La label de una acción se compara con su propio nodo: «Ayuda» en Figma.
        actions: [{ id: 'edit', label: 'Modificar', kind: 'custom', reference: { figma: url('1-7') } }]
      },
      // Un nodo sin texto (una tira de logos) con una nota como contenido: también avisa.
      { id: 'strip', type: 'content', content: 'Logos (estáticos).', reference: { figma: url('1-4') } },
      // Una corrección deliberada, anotada: no avisa.
      { id: 'fixed', type: 'content', content: 'Ayuda y soporte', reference: { figma: url('1-7') }, notes: 'Texto corregido con el diseñador: en Figma pone «Ayuda».' },
      // Lo estático sin texto propio es custom: no se compara.
      { id: 'logos', type: 'custom', description: 'Logos', reference: { figma: url('1-7') } }
    ];
  });
  const { server, api } = await fakeFigma();
  try {
    const { status, out } = await feelAsync(ws, { FIGMA_TOKEN: 'secreto', FIGMA_API_URL: api }, 'preview', '--figma');
    assert.equal(status, 0, out);
    const warned = out.split('\n').filter((line) => line.includes('[CHK-FIGMA-TEXT]'));
    assert.equal(warned.length, 3, out);
    assert.match(warned[0], /sections\.help\.content «Bloque de ayuda \(estático\)\.» no es un texto de su nodo de Figma \(«Ayuda»\)/);
    assert.match(warned[1], /sections\.help\.actions\.edit\.label «Modificar» no es un texto de su nodo de Figma \(«Ayuda»\)/);
    assert.match(warned[2], /sections\.strip\.content «Logos \(estáticos\)\.» no es un texto de su nodo de Figma \(el nodo no tiene ningún texto/);
    assert.match(fs.readFileSync(path.join(appDir(ws), '.preview', 'index.html'), 'utf8'), /CHK-FIGMA-TEXT/);
  } finally {
    server.close();
  }
});

test('--figma dibuja las regiones del layout con un solo frame y avisa de lo que impide medirlas (CHK-FIGMA-REGION)', async () => {
  const ws = workspace();
  const url = (node) => `https://www.figma.com/design/AbC/Tienda?node-id=${node}`;
  const layoutFile = path.join(appDir(ws), 'layouts', 'main.layout.feel.yaml');
  editYaml(layoutFile, (l) => {
    l.reference = { figma: url('4-1') };
    l.regions = [{ id: 'header', type: 'header' }, { id: 'content', type: 'outlet' }, { id: 'footer', type: 'footer' }];
  });
  editYaml(pageFile(ws, 'catalog', 'product-list'), (p) => {
    p.reference.figma = url('4-1');
    p.sections = [{ id: 'form', type: 'custom', description: 'Formulario', reference: { figma: url('4-3') } }];
  });
  const { server, api } = await fakeFigma();
  const run = async () => {
    const { status, out } = await feelAsync(ws, { FIGMA_TOKEN: 'secreto', FIGMA_API_URL: api }, 'preview', '--figma');
    assert.equal(status, 0, out);
    const all = fs.readFileSync(path.join(appDir(ws), '.preview', 'index.html'), 'utf8');
    const lines = out.split('\n');
    return { warned: lines.filter((line) => line.includes('[CHK-FIGMA-REGION]')), states: lines.filter((line) => line.includes('[CHK-FIGMA-STATE]')), modals: lines.filter((line) => line.includes('[CHK-FIGMA-MODAL]')), html: all.slice(all.indexOf('data-route="#/catalog/product-list"')) };
  };
  try {
    // Sin referencias: «Header» dice su región por el nombre; el pie no se puede adivinar.
    const first = await run();
    assert.match(first.html, /fp-l-layout" style="left:0\.00%;top:0\.00%;width:100\.00%;height:10\.00%" data-node="L:header"/);
    assert.doesNotMatch(first.html, /fp-l-layout"[^>]*data-node="L:footer"/);
    assert.doesNotMatch(first.html, /Capa de Figma sin sección/, 'el header ya no es una capa suelta');
    assert.equal(first.warned.length, 1, first.warned.join('\n'));
    assert.match(first.warned[0], /main\.layout\.feel\.yaml: la región footer del layout main no tiene capa en el frame/);
    assert.match(first.html, /Regiones del layout sin capa en el frame: <b>footer<\/b>/);
    // Sin saber dónde está el pie, la página llega hasta abajo.
    assert.match(first.html, /fp-l-page" style="left:0\.00%;top:12\.50%;width:100\.00%;height:87\.50%" data-node="P"/);
    assert.match(first.html, /data-node="L:footer"><em>REGIÓN<\/em> footer · <b>footer<\/b> <small class="fp-muted" title="[^"]*">sin capa · falta reference\.figma/);

    // Con su reference.figma, el pie se dibuja aunque esté anidado; la sección que lo envuelve se señala.
    editYaml(layoutFile, (l) => {
      l.regions[2].reference = { figma: url('4-5') };
    });
    const second = await run();
    assert.match(second.html, /fp-l-layout" style="left:0\.00%;top:87\.50%;width:100\.00%;height:12\.50%" data-node="L:footer"/);
    // Y la página acaba donde empieza el pie, aunque el envoltorio lo incluya.
    assert.match(second.html, /fp-l-page" style="left:0\.00%;top:12\.50%;width:100\.00%;height:75\.00%" data-node="P"/);
    assert.equal(second.warned.length, 1, second.warned.join('\n'));
    assert.match(second.warned[0], /product-list\.page\.feel\.yaml: sections\.form: su reference\.figma es un nodo que incluye la región footer/);

    // Citando el nodo interior de la sección, sin avisos.
    editYaml(pageFile(ws, 'catalog', 'product-list'), (p) => {
      p.sections[0].reference.figma = url('4-4');
    });
    const third = await run();
    assert.deepEqual(third.warned, []);
    assert.match(third.html, /data-node="L:footer"><em>REGIÓN<\/em> footer · <b>footer<\/b> <small class="text-success">en el frame/);
    assert.deepEqual(third.states, []);

    // Una sección cuyo nodo es otro frame (un estado), junto a una hermana dentro del frame: CHK-FIGMA-STATE.
    editYaml(pageFile(ws, 'catalog', 'product-list'), (p) => {
      p.sections.push({ id: 'menu-open', type: 'custom', description: 'Menú abierto del select', reference: { figma: url('4-6') } });
    });
    const fourth = await run();
    assert.equal(fourth.states.length, 1, fourth.states.join('\n'));
    assert.match(fourth.states[0], /product-list\.page\.feel\.yaml: sections\.menu-open: su reference\.figma está fuera del frame de la página.*decláralo en reference\.states de la sección que lo contiene/);
    assert.deepEqual(fourth.modals, []);

    // Un drawer que cita la pantalla con él abierto: CHK-FIGMA-MODAL; citando su panel, nada.
    editYaml(pageFile(ws, 'catalog', 'product-list'), (p) => {
      p.modals = [{ id: 'detail', title: 'Detalle', kind: 'drawer', route: 'detail', reference: { figma: url('4-7') }, sections: [{ id: 'info', type: 'content', content: 'Info' }] }];
    });
    const fifth = await run();
    assert.equal(fifth.modals.length, 1, fifth.modals.join('\n'));
    assert.match(fifth.modals[0], /product-list\.page\.feel\.yaml: modals\.detail: su reference\.figma mide como la pantalla entera: es la página con el drawer abierto, no el drawer\. Cita el nodo del panel/);
    editYaml(pageFile(ws, 'catalog', 'product-list'), (p) => {
      p.modals[0].reference.figma = url('4-8');
    });
    assert.deepEqual((await run()).modals, []);
  } finally {
    server.close();
  }
});

test('--figma sin FIGMA_TOKEN explica cómo conseguirlo', async () => {
  const ws = workspace();
  const { status, out } = await feelAsync(ws, { FIGMA_TOKEN: '' }, 'preview', '--figma');
  assert.equal(status, 1);
  assert.match(out, /FIGMA_TOKEN/);
});

// ── Varias apps en el workspace ────────────────────────────────────────────────

test('con varias apps, preview pide cuál (o --all) y cada app tiene su preview y su selector', () => {
  const ws = workspace();
  assert.equal(feel(ws, 'new', 'landing', '--title', 'Landing').status, 0);
  const specs = path.join(ws, 'specs');

  const none = feel(ws, 'preview');
  assert.equal(none.status, 1);
  assert.match(none.out, /Hay varias apps: landing \(Landing\), shop \(Shop\)\. Indica cuál: feel preview <app>, o todas con feel preview --all/);

  assert.equal(feel(ws, 'preview', 'landing').status, 0);
  assert.ok(fs.existsSync(path.join(specs, 'landing', '.preview', 'index.html')));
  assert.ok(!fs.existsSync(path.join(specs, 'shop', '.preview')), 'solo la app pedida');
  assert.doesNotMatch(fs.readFileSync(path.join(specs, 'landing', '.preview', 'index.html'), 'utf8'), /aria-label="App"/, 'sin otras apps con preview, no hay selector');

  const all = feel(ws, 'preview', '--all');
  assert.equal(all.status, 0, all.out);
  const index = fs.readFileSync(path.join(specs, '.preview', 'index.html'), 'utf8');
  assert.match(index, /href="\.\.\/landing\/\.preview\/index\.html"/);
  assert.match(index, /href="\.\.\/shop\/\.preview\/index\.html"/);
  assert.match(index, /<em class="fp-kind">APP<\/em> Landing/);
  assert.equal(fs.readFileSync(path.join(specs, '.preview', '.gitignore'), 'utf8'), '*\n');

  const shop = fs.readFileSync(path.join(specs, 'shop', '.preview', 'index.html'), 'utf8');
  assert.match(shop, /<option value="\.\.\/\.\.\/\.preview\/index\.html">Todas las apps<\/option>/);
  assert.match(shop, /<option value="\.\.\/\.\.\/shop\/\.preview\/index\.html" selected>shop<\/option>/);
  assert.match(shop, /<option value="\.\.\/\.\.\/landing\/\.preview\/index\.html">landing<\/option>/);

  assert.match(feel(ws, 'preview', 'shop', '--all').out, /no le pases una app/);
  // Los comandos que eligen la app con --app lo siguen diciendo así.
  assert.match(feel(ws, 'add', 'module', 'blog').out, /Indica cuál: --app <app>/);
});

test('D20: el visor dice el submenú, la búsqueda y la suma de la cabecera', () => {
  const ws = workspace();
  editYaml(path.join(appDir(ws), 'app.feel.yaml'), (app) => {
    app.feel = '0.3';
    app.state = [{ id: 'cart', shape: { items: [{ id: 'string', price: 'number' }] } }];
  });
  editYaml(path.join(appDir(ws), 'layouts', 'main.layout.feel.yaml'), (l) => {
    l.regions.find((r) => r.type === 'header').actions = [
      { id: 'list', label: 'Lista', kind: 'navigate', to: 'catalog/product-list', menu: ['again'], total: { list: 'state.cart.items', sum: ['price'] } },
      { id: 'again', label: 'Otra vez', kind: 'navigate', to: 'catalog/product-list' },
      { id: 'find', label: 'Buscar', kind: 'search', to: 'catalog/product-list' }
    ];
  });
  const { status, out } = feel(ws, 'preview', 'shop');
  assert.equal(status, 0, out);
  const html = fs.readFileSync(path.join(appDir(ws), '.preview', 'index.html'), 'utf8');
  assert.match(html, /submenú: again · suma de price en state\.cart\.items/);
  assert.match(html, /catalog\/product-list\?q=…/);
});
