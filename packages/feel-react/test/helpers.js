import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import YAML from 'yaml';

const here = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
export const CLI = path.join(here, '..', 'src', 'cli.js');
const FEEL_CLI = path.join(path.dirname(require.resolve('@feel-system/feel-core/package.json')), 'src', 'cli.js');
const CATALOG = path.join(here, '..', 'fixtures', 'workspace', 'contracts', 'catalog', 'openapi.yaml');

const exec = (cli, cwd, args) => {
  const result = spawnSync(process.execPath, [cli, ...args], { cwd, encoding: 'utf8', env: { ...process.env, NO_COLOR: '1' } });
  return { status: result.status, out: `${result.stdout}${result.stderr}` };
};
export const feel = (cwd, ...args) => exec(FEEL_CLI, cwd, args);
export const feelReact = (cwd, ...args) => exec(CLI, cwd, args);

const write = (file, data) => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, YAML.stringify(data));
};
const edit = (file, fn) => {
  const data = YAML.parse(fs.readFileSync(file, 'utf8'));
  fn(data);
  write(file, data);
};

/**
 * Workspace con la app `shop` lista para generar: módulo público `catalog` (tabla con borrado) y
 * módulo `admin` autenticado con rol (formulario de alta), layout `main` con header y sidebar.
 */
export function readyWorkspace() {
  const ws = fs.mkdtempSync(path.join(os.tmpdir(), 'feel-react-'));
  for (const args of [
    ['init'],
    ['new', 'shop', '--title', 'Shop'],
    ['contract', 'add', 'catalog', '--from', CATALOG],
    ['add', 'module', 'catalog'],
    ['add', 'module', 'admin'],
    ['add', 'page', 'catalog/product-list', '--route', '/', '--figma', 'https://www.figma.com/design/x?node-id=1-2'],
    ['add', 'page', 'admin/product-new', '--route', '/products/new', '--figma', 'https://www.figma.com/design/x?node-id=3-4']
  ]) {
    const { status, out } = feel(ws, ...args);
    if (status !== 0) throw new Error(`feel ${args.join(' ')} falló:\n${out}`);
  }
  const app = path.join(ws, 'specs', 'shop');
  edit(path.join(app, 'app.feel.yaml'), (a) => {
    // Un diseño 0.1: el login es una página cualquiera, sin auth (D1); la sesión de D1 la prueba la fixture store.
    a.feel = '0.1';
    a.routing = { layout: 'main', home: 'catalog/product-list', login: 'catalog/product-list' };
  });
  write(path.join(app, 'layouts', 'main.layout.feel.yaml'), {
    layout: 'main',
    status: 'ready',
    regions: [
      { id: 'header', type: 'header', component: 'navbar' },
      { id: 'navigation', type: 'sidebar', component: 'menu', source: 'navigation' },
      { id: 'content', type: 'outlet' }
    ]
  });
  edit(path.join(app, 'modules', 'catalog', 'module.feel.yaml'), (m) => {
    m.title = 'Catálogo';
    m.access = 'public';
    m.navigation = { label: 'Catálogo', order: 10, page: 'product-list' };
  });
  edit(path.join(app, 'modules', 'admin', 'module.feel.yaml'), (m) => {
    m.access = 'authenticated';
    m.roles = ['admin'];
    m.navigation = { label: 'Administración', order: 20, page: 'product-new' };
  });
  edit(path.join(app, 'modules', 'catalog', 'pages', 'product-list.page.feel.yaml'), (p) => {
    p.status = 'ready';
    p.title = 'Productos';
    p.params = [{ name: 'q', in: 'query' }];
    p.sections = [
      {
        id: 'products',
        type: 'table',
        operation: 'catalog.listProducts',
        columns: [{ field: 'name', label: 'Nombre' }, { field: 'price', label: 'Precio', format: 'currency' }],
        filters: [{ name: 'q', label: 'Buscar', widget: 'input', type: 'search' }],
        empty: 'Aún no hay productos',
        actions: [{ label: 'Nuevo producto', kind: 'navigate', to: 'admin/product-new', style: 'btn-primary' }],
        rowActions: [
          { label: 'Ver', kind: 'navigate', to: 'catalog/product-detail', params: { id: 'item.id' }, style: 'btn-ghost' },
          {
            label: 'Borrar',
            kind: 'operation',
            operation: 'catalog.deleteProduct',
            params: { id: 'item.id' },
            confirm: '¿Borrar el producto?',
            on: { success: { reload: true, toast: 'Producto borrado' } }
          }
        ]
      }
    ];
  });
  edit(path.join(app, 'modules', 'admin', 'pages', 'product-new.page.feel.yaml'), (p) => {
    p.status = 'ready';
    p.title = 'Nuevo producto';
    p.sections = [
      {
        id: 'product-form',
        type: 'form',
        operation: 'catalog.createProduct',
        fields: [
          { name: 'name', label: 'Nombre', widget: 'input', validation: { maxLength: 80 } },
          { name: 'price', label: 'Precio', widget: 'input', type: 'number', validation: { min: 0 } },
          { name: 'description', label: 'Descripción', widget: 'textarea' }
        ],
        actions: [{ label: 'Guardar', kind: 'submit', style: 'btn-primary' }],
        on: { success: { navigate: 'catalog/product-list', toast: 'Guardado' }, error: { alert: 'No se pudo guardar' } }
      }
    ];
  });
  write(path.join(app, 'modules', 'catalog', 'pages', 'product-detail.page.feel.yaml'), {
    page: 'product-detail',
    title: 'Producto',
    status: 'ready',
    route: '/:id',
    params: [{ name: 'id' }],
    reference: { figma: 'https://www.figma.com/design/x?node-id=5-6' },
    sections: [
      {
        id: 'details',
        type: 'tabs',
        tabs: [
          {
            id: 'general',
            label: 'General',
            sections: [
              {
                id: 'product',
                type: 'detail',
                operation: 'catalog.getProduct',
                fields: [
                  { name: 'name', label: 'Nombre', widget: 'text' },
                  { name: 'price', label: 'Precio', widget: 'text', format: 'currency' }
                ],
                actions: [{ label: 'Volver', kind: 'navigate', to: 'catalog/product-list', style: 'btn-ghost' }]
              }
            ]
          },
          { id: 'about', label: 'Acerca de', sections: [{ id: 'about-text', type: 'content', content: 'Ficha del producto.' }] }
        ]
      }
    ]
  });
  const check = feel(ws, 'validate', 'shop', '--ready');
  if (check.status !== 0) throw new Error(`el workspace de prueba no está listo:\n${check.out}`);
  return ws;
}

export const projectDir = (ws) => path.join(ws, 'apps', 'shop-react');
export const read = (ws, relative) => fs.readFileSync(path.join(projectDir(ws), relative), 'utf8');

const FIXTURE = path.join(here, '..', 'fixtures', 'workspace');

export const FIXTURE_WORKSPACE = FIXTURE;

// Lo que no se copia de un workspace: lo generado y lo instalado.
const NOT_COPIED = new Set(['apps', 'node_modules', '.git']);

/**
 * Copia temporal de un workspace de diseño, lista para generar `app`. Por defecto, la app `store` de
 * fixtures/workspace (specs y contrato versionados): tres módulos, todos los tipos de sección, modal, pestañas,
 * paginación, filtros, select con opciones y layout de módulo. Con `source`, otro workspace (un diseño real): se
 * copia sin `apps/`, así la generación nunca escribe en el original.
 */
export function fixtureWorkspace({ source = FIXTURE, app = 'store' } = {}) {
  const ws = fs.mkdtempSync(path.join(os.tmpdir(), `feel-react-${app}-`));
  const init = feel(ws, 'init');
  if (init.status !== 0) throw new Error(`feel init falló:\n${init.out}`);
  fs.cpSync(source, ws, { recursive: true, filter: (from) => !NOT_COPIED.has(path.relative(source, from).split(path.sep)[0]) });
  const check = feel(ws, 'validate', app, '--ready');
  if (check.status !== 0) throw new Error(`${app} no está lista:\n${check.out}`);
  return ws;
}

export const appDir = (ws, app) => path.join(ws, 'apps', `${app}-react`);
export const storeDir = (ws) => appDir(ws, 'store');
