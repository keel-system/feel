// Uso: node packages/feel-react/fixtures/probes/make-shell-edge.mjs <carpeta temporal>; después se copian specs/ y contracts/ a
// fixtures/workspace (las sondas se cambian con la CLI, como pide CLAUDE.md).
// Monta la sonda shell-edge con la CLI de feel en un workspace temporal (argv[2]): lo que rodea a las páginas
// (acceso y layout por página, feature, modal sheet, acciones link/custom/set, notFound, errores, cookie, idioma
// sin textos comunes conocidos, fragmento con prefijo, confirmación con tono).
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..', '..');
const require = createRequire(`${REPO}/packages/feel-react/package.json`);
const YAML = require('yaml');
const FEEL = `${REPO}/packages/feel-core/src/cli.js`;
const IDENTITY = `${REPO}/packages/feel-react/fixtures/workspace/contracts/identity/openapi.yaml`;
const ws = path.resolve(process.argv[2]);
const APP = 'shell-edge';
const FIGMA = (node) => `https://www.figma.com/design/probe/shell-edge?node-id=${node}`;

const feel = (...all) => {
  const soft = all.includes('--soft');
  const args = all.filter((a) => a !== '--soft');
  const r = spawnSync(process.execPath, [FEEL, ...args], { cwd: ws, encoding: 'utf8', env: { ...process.env, NO_COLOR: '1' } });
  console.log(`$ feel ${args.join(' ')} → ${r.status}`);
  if (r.status !== 0) { console.log(r.stdout + r.stderr); if (!soft) process.exit(1); }
  return r.stdout + r.stderr;
};
const file = (rel) => path.join(ws, 'specs', APP, rel);
const write = (rel, data) => {
  fs.mkdirSync(path.dirname(file(rel)), { recursive: true });
  fs.writeFileSync(file(rel), YAML.stringify(data, { lineWidth: 120 }));
};
const edit = (rel, fn) => {
  const data = YAML.parse(fs.readFileSync(file(rel), 'utf8'));
  fn(data);
  write(rel, data);
};

fs.rmSync(ws, { recursive: true, force: true });
fs.mkdirSync(ws, { recursive: true });
feel('init');
feel('new', APP, '--title', 'Shell edge');
feel('contract', 'add', 'identity', '--from', IDENTITY);
feel('add', 'module', 'public', '--app', APP);
feel('add', 'module', 'admin', '--app', APP);
feel('add', 'layout', 'focus', '--app', APP);
feel('add', 'fragment', 'address', '--app', APP);
feel('add', 'page', 'public/home', '--app', APP, '--route', '/', '--title', 'Inicio', '--figma', FIGMA('1-1'));
feel('add', 'page', 'public/login', '--app', APP, '--route', '/login', '--title', 'Entrar', '--figma', FIGMA('2-1'));
feel('add', 'page', 'public/not-found', '--app', APP, '--route', '/not-found', '--title', 'No encontrada', '--figma', FIGMA('3-1'));
feel('add', 'page', 'admin/reports', '--app', APP, '--route', '/reports', '--title', 'Informes', '--figma', FIGMA('4-1'));
feel('add', 'page', 'admin/shipping', '--app', APP, '--route', '/shipping', '--title', 'Envío', '--figma', FIGMA('5-1'));

edit('app.feel.yaml', (a) => {
  a.app.description = 'Sonda: acceso y layout por página, feature, modal sheet, link/custom/set, notFound, errores, cookie, idioma sin textos comunes.';
  a.contracts = ['identity'];
  a.routing = { layout: 'main', home: 'public/home', login: 'public/login', notFound: 'public/not-found' };
  a.i18n = { default: 'es', locales: ['es', 'ja'] };
  a.features = [{ id: 'beta-reports', description: 'Los informes nuevos' }];
  a.state = [{ id: 'prefs', description: 'Preferencias de vista', persist: 'session', shape: { compact: 'boolean' } }];
  a.errors = { 401: 'signOut', 403: 'toast', '5xx': 'toast', offline: 'toast' };
  a.auth = {
    signIn: 'identity.login',
    signOut: 'identity.logout',
    me: 'identity.getMe',
    refresh: 'identity.refresh',
    token: { from: 'accessToken', storage: 'cookie' },
    user: { id: 'id', name: 'fullName', roles: 'roles', permissions: 'permissions' }
  };
});
edit('layouts/main.layout.feel.yaml', (l) => {
  l.status = 'ready';
  l.regions = [
    { id: 'header', type: 'header', component: 'navbar' },
    { id: 'notices', type: 'custom', source: 'notifications' },
    { id: 'navigation', type: 'sidebar', component: 'menu', source: 'navigation' },
    { id: 'content', type: 'outlet' }
  ];
});
edit('layouts/focus.layout.feel.yaml', (l) => {
  l.status = 'ready';
  l.reference = { figma: FIGMA('9-1') };
  l.regions = [{ id: 'content', type: 'outlet' }, { id: 'footer', type: 'footer' }];
});
edit('fragments/address.fragment.feel.yaml', (f) => {
  f.description = 'Una dirección postal.';
  f.fields = [
    { name: 'street', label: 'Calle', widget: 'input', required: true },
    { name: 'city', label: 'Ciudad', widget: 'input', required: true }
  ];
});
edit('modules/public/module.feel.yaml', (m) => {
  m.title = 'Público';
  m.access = 'public';
  m.navigation = { label: 'Inicio', order: 10, page: 'home' };
});
edit('modules/admin/module.feel.yaml', (m) => {
  m.title = 'Administración';
  m.access = 'authenticated';
  m.navigation = { label: 'Informes', order: 20, page: 'reports' };
});

edit('modules/public/pages/home.page.feel.yaml', (p) => {
  p.status = 'ready';
  p.sections = [
    {
      id: 'welcome',
      type: 'hero',
      title: 'Bienvenida',
      content: 'Todo lo que rodea a las páginas, en una sola app.',
      actions: [
        { label: 'Ayuda', kind: 'link', to: 'https://example.com/help' },
        { label: 'Compartir', kind: 'custom', description: 'Abre el diálogo de compartir del sistema.' },
        { label: 'Vista compacta', kind: 'set', to: 'state.prefs.compact', value: true },
        { label: 'Informes', kind: 'navigate', to: 'admin/reports', style: 'btn-primary' }
      ]
    }
  ];
});
edit('modules/public/pages/login.page.feel.yaml', (p) => {
  p.status = 'ready';
  p.sections = [{
    id: 'sign-in',
    type: 'form',
    operation: 'identity.login',
    fields: [
      { name: 'email', label: 'Email', widget: 'input', type: 'email', required: true },
      { name: 'password', label: 'Contraseña', widget: 'input', type: 'password', required: true }
    ],
    actions: [{ label: 'Entrar', kind: 'submit', style: 'btn-primary' }],
    on: { success: { toast: 'Hola', navigate: 'public/home' }, error: { alert: 'No se pudo entrar' } }
  }];
});
edit('modules/public/pages/not-found.page.feel.yaml', (p) => {
  p.status = 'ready';
  p.layout = 'focus';
  p.sections = [{ id: 'lost', type: 'content', content: 'Esta página no existe.', actions: [{ label: 'Ir al inicio', kind: 'navigate', to: 'public/home' }] }];
});
edit('modules/admin/pages/reports.page.feel.yaml', (p) => {
  p.status = 'ready';
  p.feature = 'beta-reports';
  p.roles = ['admin'];
  p.layout = 'focus';
  p.sections = [{
    id: 'intro',
    type: 'content',
    content: 'Informes del mes.',
    actions: [
      { label: 'Detalles', kind: 'open', to: 'details' },
      {
        label: 'Reiniciar vista',
        kind: 'set',
        to: 'state.prefs.compact',
        value: false,
        confirm: { title: 'Reiniciar', message: '¿Volver a la vista normal?', tone: 'warning', confirmLabel: 'Sí', cancelLabel: 'No' }
      }
    ]
  }];
  p.modals = [{
    id: 'details',
    title: 'Detalles',
    kind: 'sheet',
    reference: { figma: FIGMA('4-2') },
    sections: [{ id: 'details-text', type: 'content', content: 'Cifras del mes en detalle.' }]
  }];
});
edit('modules/admin/pages/shipping.page.feel.yaml', (p) => {
  p.status = 'ready';
  p.access = 'public';
  p.sections = [{
    id: 'shipping-form',
    type: 'form',
    needs: { service: 'shipping', description: 'Guardar la dirección de envío', input: ['shipping.street', 'shipping.city'], output: ['id'] },
    fields: [{ use: 'address', with: { prefix: 'shipping' } }],
    actions: [{ label: 'Guardar', kind: 'submit', style: 'btn-primary' }],
    on: { success: { toast: 'Guardado' }, error: { alert: 'No se pudo guardar' } }
  }];
});

feel('contract', 'fake', 'shipping', '--app', APP);
edit('app.feel.yaml', (a) => { a.contracts = [...new Set([...(a.contracts ?? []), 'shipping'])]; });
feel('i18n', 'extract', APP);
// Una traducción de prueba: cada texto vacío de ja.yaml, con una marca.
const fill = (node, at = []) => { for (const [k, v] of Object.entries(node)) { if (v && typeof v === 'object') fill(v, [...at, k]); else if (v === null || v === '') node[k] = '訳 ' + [...at, k].join('.'); } };
edit('i18n/ja.yaml', fill);
console.log(feel('validate', APP, '--ready', '--soft'));
