// Uso: node packages/feel-react/fixtures/probes/make-contract-edge.mjs <carpeta temporal>; después se copian specs/ y contracts/ a
// fixtures/workspace (las sondas se cambian con la CLI, como pide CLAUDE.md).
// Monta la sonda contract-edge con la CLI de feel en un workspace temporal (argv[2]): un contrato pobre que obliga
// al generador a rendirse (TODO(feel)) en cada sitio donde puede hacerlo sin que el diseño deje de estar listo.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..', '..');
const require = createRequire(`${REPO}/packages/feel-react/package.json`);
const YAML = require('yaml');
const FEEL = `${REPO}/packages/feel-core/src/cli.js`;
const here = path.dirname(fileURLToPath(import.meta.url));
const ws = path.resolve(process.argv[2]);
const APP = 'contract-edge';
const FIGMA = (node) => `https://www.figma.com/design/probe/contract-edge?node-id=${node}`;

const feel = (...all) => {
  const soft = all.includes("--soft");
  const args = all.filter((a) => a !== "--soft");
  const r = spawnSync(process.execPath, [FEEL, ...args], { cwd: ws, encoding: 'utf8', env: { ...process.env, NO_COLOR: '1' } });
  console.log(`$ feel ${args.join(' ')} → ${r.status}`);
  if (r.status !== 0) { console.log(r.stdout + r.stderr); if (!soft) process.exit(1); }
  return r.stdout + r.stderr;
};
const file = (rel) => path.join(ws, 'specs', APP, rel);
const edit = (rel, fn) => {
  const data = YAML.parse(fs.readFileSync(file(rel), 'utf8'));
  fn(data);
  fs.writeFileSync(file(rel), YAML.stringify(data, { lineWidth: 120 }));
};

fs.rmSync(ws, { recursive: true, force: true });
fs.mkdirSync(ws, { recursive: true });
feel('init');
feel('new', APP, '--title', 'Contract edge');
feel('contract', 'add', 'inventory', '--from', path.join(here, 'inventory.openapi.yaml'));
feel('add', 'module', 'stock', '--app', APP);
feel('add', 'page', 'stock/items', '--app', APP, '--route', '/', '--title', 'Artículos', '--figma', FIGMA('1-1'));
feel('add', 'page', 'stock/new-item', '--app', APP, '--route', '/new', '--title', 'Nuevo artículo', '--figma', FIGMA('2-1'));
feel('add', 'page', 'stock/overview', '--app', APP, '--route', '/overview', '--title', 'Resumen', '--figma', FIGMA('3-1'));
feel('add', 'page', 'stock/loose', '--app', APP, '--route', '/loose', '--title', 'Sin datos', '--figma', FIGMA('5-1'));
feel('add', 'page', 'stock/board', '--app', APP, '--route', '/board', '--title', 'Tablero', '--figma', FIGMA('4-1'));

edit('app.feel.yaml', (a) => {
  a.app.description = 'Sonda: un contrato pobre (sin sort, page, search ni recuento; lecturas sin colección; subida con path params).';
  a.contracts = ['inventory'];
  a.state = [
    {
      id: 'basket',
      description: 'Lo apartado para reponer.',
      persist: 'local',
      shape: { lines: [ { id: 'string', price: 'number', quantity: 'number' } ] }
    }
  ];
  a.routing = { ...(a.routing ?? {}), layout: 'main', home: 'stock/items' };
});
const HEADER = [
  { id: 'stock-entry', label: 'Existencias', kind: 'navigate', to: 'stock/items', menu: [ 'see-board', 'see-overview' ] },
  { id: 'see-board', label: 'Ver el tablero', kind: 'navigate', to: 'stock/board', params: { compact: 'true' } },
  { id: 'see-overview', label: 'Ver el resumen', kind: 'navigate', to: 'stock/overview' },
  {
    id: 'by-log',
    label: 'Por registro',
    kind: 'navigate',
    to: 'stock/overview',
    menu: {
      operation: 'inventory.listLogs',
      query: { page: 1 },
      label: 'message',
      to: 'stock/board',
      params: { compact: 'item.id' }
    }
  },
  { id: 'find', label: 'Buscar artículos', kind: 'search', to: 'stock/items' },
  {
    id: 'basket',
    label: 'Cesta',
    kind: 'navigate',
    to: 'stock/new-item',
    total: { list: 'state.basket.lines', sum: [ 'price', 'quantity' ] }
  },
  {
    id: 'set-aside',
    label: 'Apartar uno',
    kind: 'add',
    to: 'state.basket.lines',
    key: 'id',
    increment: 'quantity',
    value: { id: 'i1', price: 5, quantity: 1 }
  },
  { id: 'unfold', label: 'Desplegar', kind: 'open', to: 'header' },
  { id: 'soon', label: 'Próximamente', kind: 'custom', disabled: true, description: 'Destino pendiente de diseño.' }
];
edit('layouts/main.layout.feel.yaml', (l) => {
  l.status = 'ready';
  l.regions = [
    // Lo que lleva una cabecera (D20): submenús fijos y de una lectura, buscador, importe y un destino sin diseñar.
    { id: 'header', type: 'header', component: 'navbar', collapse: { below: 1024, keep: ['basket'] }, actions: HEADER },
    { id: 'promo', type: 'custom', description: 'Banda con la promoción del mes.' },
    { id: 'navigation', type: 'sidebar', component: 'menu', source: 'navigation' },
    { id: 'content', type: 'outlet' }
  ];
});
edit('modules/stock/module.feel.yaml', (m) => {
  m.title = 'Inventario';
  m.access = 'public';
  m.navigation = { label: 'Inventario', order: 10, page: 'items' };
});

edit('modules/stock/pages/items.page.feel.yaml', (p) => {
  p.status = 'ready';
  p.sections = [
    {
      id: 'items',
      type: 'table',
      operation: 'inventory.listItems',
      sort: { default: 'name' },
      search: { label: 'Buscar' },
      pagination: { mode: 'pages', pageSize: 20 },
      columns: [
        { field: 'name', label: 'Nombre', sortable: true },
        { field: 'stock', label: 'Existencias', format: 'number' }
      ],
      empty: 'No hay artículos',
      actions: [{ label: 'Nuevo', kind: 'navigate', to: 'stock/new-item', style: 'btn-primary btn-wide' }],
      rowActions: [
        { label: 'Revisado', kind: 'operation', operation: 'inventory.touchItem', params: { id: 'item.id' }, optimistic: true, on: { success: { toast: 'Marcado' } } },
        { label: 'Ver ficha', kind: 'operation', operation: 'inventory.getItem', params: { id: 'item.id' }, on: { success: { toast: 'Ficha leída' } } }
      ]
    },
    {
      id: 'logs',
      type: 'list',
      title: 'Registro',
      operation: 'inventory.listLogs',
      pagination: 'pages',
      item: { title: 'message', badge: 'level' },
      empty: 'Sin registro'
    }
  ];
});

edit('modules/stock/pages/new-item.page.feel.yaml', (p) => {
  p.status = 'ready';
  p.sections = [{
    id: 'item-form',
    type: 'form',
    operation: 'inventory.createItem',
    fields: [
      { name: 'name', label: 'Nombre', widget: 'input', required: true },
      { name: 'stock', label: 'Existencias', widget: 'input', type: 'number', visible: { when: 'form.name', empty: false } },
      { name: 'category', label: 'Categoría', widget: 'select', options: { operation: 'inventory.getStats', value: 'total', label: 'total' } },
      { name: 'fileId', label: 'Ficha técnica', widget: 'file', upload: { operation: 'inventory.uploadItemFile', accept: 'application/pdf', maxSize: '2MB' } }
    ],
    actions: [{ label: 'Guardar', kind: 'submit', style: 'btn-primary' }],
    on: { success: { toast: 'Guardado', navigate: 'stock/items' }, error: { alert: 'No se pudo guardar' } }
  }];
});

edit('modules/stock/pages/overview.page.feel.yaml', (p) => {
  p.status = 'ready';
  p.sections = [
    { id: 'stats-as-rows', type: 'table', title: 'Métricas', operation: 'inventory.getStats', columns: [{ field: 'total', label: 'Total' }], empty: 'Sin métricas' },
    { id: 'first-item', type: 'detail', title: 'Primer artículo', operation: 'inventory.listItems', fields: [{ name: 'name', label: 'Nombre', widget: 'text' }] },
    { id: 'stock-chart', type: 'chart', title: 'Existencias', operation: 'inventory.listItems', fields: [{ name: 'stock', label: 'Existencias' }] },
    {
      id: 'stats-form',
      type: 'form',
      title: 'Filtrar métricas',
      operation: 'inventory.getStats',
      fields: [{ name: 'total', label: 'Total', widget: 'input', type: 'number' }],
      actions: [{ label: 'Aplicar', kind: 'submit', style: 'btn-primary' }],
      on: { success: { toast: 'Aplicado' }, error: { alert: 'No se pudo aplicar' } }
    }
  ];
});

// custom con operation: el hook se genera y el componente ya lo usa (colección con vacío y acciones, respuesta suelta,
// con visible y dentro de un modal).
edit('modules/stock/pages/board.page.feel.yaml', (p) => {
  p.status = 'ready';
  p.params = [{ name: 'compact', in: 'query' }];
  p.sections = [
    {
      id: 'stock-board',
      type: 'custom',
      title: 'Existencias por categoría',
      description: 'Tablero con una columna por categoría y una tarjeta por artículo.',
      operation: 'inventory.listItems',
      empty: 'El tablero está vacío',
      actions: [
        { label: 'Ver cifras', kind: 'open', to: 'figures' },
        { label: 'Nuevo artículo', kind: 'navigate', to: 'stock/new-item' }
      ]
    },
    { id: 'stock-gauge', type: 'custom', description: 'Aguja con el total de existencias.', operation: 'inventory.getStats', visible: { when: 'query.compact', empty: true } }
  ];
  p.modals = [{
    id: 'figures',
    title: 'Cifras',
    sections: [{
      id: 'figures-map',
      type: 'custom',
      description: 'Mapa de calor de las existencias.',
      operation: 'inventory.getStats',
      actions: [{ label: 'Marcar revisado', kind: 'operation', operation: 'inventory.touchItem', params: { id: 'i1' }, on: { success: { close: true, toast: 'Revisado' } } }]
    }]
  }];
});

// Lo que el diseño deja sin decir y --ready solo avisa (CHK-PATH-PARAM, CHK-DATA-SOURCE): de dónde salen los datos, qué artículo se marca,
// unas opciones que no son una lectura y un estilo que no es de la librería.
edit('modules/stock/pages/loose.page.feel.yaml', (p) => {
  p.status = 'ready';
  p.sections = [
    { id: 'loose-rows', type: 'table', title: 'Filas sueltas', columns: [{ field: 'name', label: 'Nombre' }] },
    { id: 'loose-record', type: 'detail', title: 'Ficha suelta', fields: [{ name: 'name', label: 'Nombre', widget: 'text' }] },
    { id: 'loose-chart', type: 'chart', title: 'Gráfica suelta', fields: [{ name: 'name', label: 'Nombre' }, { name: 'stock', label: 'Existencias' }] },
    {
      id: 'loose-actions',
      type: 'content',
      content: 'Acciones a medias.',
      actions: [
        { label: 'Marcar', kind: 'operation', operation: 'inventory.touchItem', on: { success: { toast: 'Marcado' } } },
        { label: 'Artículos', kind: 'navigate', to: 'stock/items', style: 'btn-primary stock-shadow' }
      ]
    },
    {
      id: 'loose-form',
      type: 'form',
      operation: 'inventory.createItem',
      fields: [
        { name: 'name', label: 'Nombre nuevo', widget: 'input', required: true },
        { name: 'stock', label: 'Unidades', widget: 'input', type: 'number', required: true },
        { name: 'category', label: 'Familia', widget: 'select', options: { operation: 'inventory.touchItem', value: 'id', label: 'id' } }
      ],
      actions: [{ label: 'Crear', kind: 'submit', style: 'btn-primary' }],
      on: { success: { toast: 'Creado' }, error: { alert: 'No se pudo crear' } }
    }
  ];
});

console.log(feel('validate', APP, '--ready', '--soft'));
