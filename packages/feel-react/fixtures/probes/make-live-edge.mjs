// Uso: node packages/feel-react/fixtures/probes/make-live-edge.mjs <carpeta temporal>; después se copian specs/ y contracts/ a
// fixtures/workspace (las sondas se cambian con la CLI, como pide CLAUDE.md).
// Monta la sonda live-edge con la CLI de feel en un workspace temporal (argv[2]): lo que una SPA hace con la página abierta (carga sin
// fin con tamaño, eventos que invalidan otra lectura, cambios al momento con remove y set, token en localStorage, página de error,
// aviso sin conexión, subida de varios archivos, los tres formatos de orden y las variantes que nadie más declara).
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
const APP = 'live-edge';
const FIGMA = (node) => `https://www.figma.com/design/probe/live-edge?node-id=${node}`;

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
const page = (id, fn) => edit(`modules/desk/pages/${id}.page.feel.yaml`, (p) => { p.status = 'ready'; fn(p); });

fs.rmSync(ws, { recursive: true, force: true });
fs.mkdirSync(ws, { recursive: true });
feel('init');
feel('new', APP, '--title', 'Live edge');
feel('contract', 'add', 'helpdesk', '--from', path.join(here, 'helpdesk.openapi.yaml'));
feel('add', 'module', 'desk', '--app', APP);
const PAGES = [['tickets', '/', 'Incidencias'], ['ticket', '/tickets/:id', 'Incidencia'], ['activity', '/activity', 'Actividad'], ['login', '/login', 'Entrar'], ['error', '/error', 'Error']];
PAGES.forEach(([id, route, title], i) => feel('add', 'page', `desk/${id}`, '--app', APP, '--route', route, '--title', title, '--figma', FIGMA(`${i + 1}-1`)));

edit('app.feel.yaml', (a) => {
  a.app.description = 'Sonda: carga sin fin, tiempo real, cambios al momento, sesión entre visitas, página de error y aviso sin conexión.';
  a.contracts = ['helpdesk'];
  a.routing = { layout: 'main', home: 'desk/tickets', login: 'desk/login', error: 'desk/error' };
  a.motion = { level: 'expressive', why: 'El equipo sigue la incidencia de la lista a su ficha' };
  a.errors = { '5xx': 'error', offline: { banner: 'Sin conexión: lo que cambies no se guardará.' } };
  a.auth = {
    signIn: 'helpdesk.openSession',
    // Pide el id de la sesión, que nadie tiene: TODO auth-operation-args.
    signOut: 'helpdesk.closeSession',
    me: 'helpdesk.getMe',
    token: { from: 'token', storage: 'local' },
    user: { id: 'id', name: 'fullName' }
  };
  a.state = [{ id: 'view', description: 'Cómo se ve la lista; se olvida al recargar.', persist: 'none', shape: { dense: 'boolean' } }];
});
edit('layouts/main.layout.feel.yaml', (l) => {
  l.status = 'ready';
  l.regions = [
    // En un móvil, la barra lateral se abre desde la cabecera, y lo suelto de la cabecera pasa a otra región.
    {
      id: 'header',
      type: 'header',
      component: 'navbar',
      collapse: { below: 768, into: 'extras' },
      actions: [
        { id: 'menu', label: 'Menú', kind: 'open', to: 'navigation' },
        { id: 'more', label: 'Más', kind: 'open', to: 'extras' },
        { id: 'activity', label: 'Ver la actividad', kind: 'navigate', to: 'desk/activity' }
      ]
    },
    { id: 'extras', type: 'custom', actions: [{ id: 'queue', label: 'Volver a la cola', kind: 'navigate', to: 'desk/tickets' }] },
    { id: 'navigation', type: 'sidebar', component: 'menu', source: 'navigation', collapse: { below: 1024 } },
    { id: 'content', type: 'outlet' },
    // Una región que solo declara textos (D23).
    { id: 'footer', type: 'footer', texts: { copyright: 'Mesa de ayuda © Todos los derechos reservados' } }
  ];
});
edit('modules/desk/module.feel.yaml', (m) => {
  m.title = 'Mesa de ayuda';
  m.access = 'authenticated';
  m.navigation = { label: 'Mesa de ayuda', order: 10, page: 'tickets' };
});

const row = (label, operation, optimistic, tone) => ({
  label,
  kind: 'operation',
  operation: `helpdesk.${operation}`,
  params: { id: 'item.id' },
  confirm: { title: label, message: `¿${label} la incidencia?`, tone, confirmLabel: 'Sí', cancelLabel: 'No' },
  optimistic,
  on: { success: { toast: `${label}: hecho` } }
});
page('tickets', (p) => {
  p.sections = [
    {
      id: 'summary',
      type: 'detail',
      title: 'Resumen',
      operation: 'helpdesk.getSummary',
      fields: [{ name: 'open', label: 'Abiertas', widget: 'text', format: 'number' }]
    },
    {
      id: 'queue',
      type: 'table',
      title: 'Cola',
      motion: { shared: 'ticket', why: 'La cola se convierte en la ficha' },
      operation: 'helpdesk.listTickets',
      pagination: { mode: 'infinite', pageSize: 2, param: 'page', sizeParam: 'per' },
      sort: { param: 'order', default: '-priority', format: 'colon' },
      realtime: { sse: '/events/tickets', event: 'changed', invalidates: ['helpdesk.getSummary'] },
      columns: [
        { field: 'subject', label: 'Asunto', sortable: true },
        { field: 'priority', label: 'Prioridad', format: 'number', sortable: true }
      ],
      filters: [{ name: 'status', label: 'Estado', widget: 'input', type: 'text' }],
      selection: 'single',
      bulkActions: [{ label: 'Cerrar', kind: 'operation', operation: 'helpdesk.closeTickets', params: { ids: 'selection.ids' }, on: { success: { toast: 'Cerrada', reload: true } } }],
      empty: 'No hay incidencias',
      actions: [
        { label: 'Exportar', kind: 'download', operation: 'helpdesk.exportTickets', format: 'csv', filename: 'incidencias' },
        { label: 'Vista densa', kind: 'set', to: 'state.view.dense', value: true }
      ],
      rowActions: [
        { label: 'Abrir', kind: 'navigate', to: 'desk/ticket', params: { id: 'item.id' } },
        row('Escalar', 'escalateTicket', { set: { priority: 9 } }, 'default'),
        row('Descartar', 'dismissTicket', { remove: true }, 'error'),
        { ...row('Borrar', 'deleteTicket', true, 'error'), visible: { when: 'item.status', in: ['closed'] } }
      ]
    }
  ];
});
page('ticket', (p) => {
  p.params = [{ name: 'id', in: 'route' }];
  p.sections = [
    {
      id: 'ticket-card',
      type: 'detail',
      motion: { shared: 'ticket', why: 'Llega desde la cola' },
      operation: 'helpdesk.getTicket',
      params: { id: 'route.id' },
      fields: [{ name: 'subject', label: 'Asunto', widget: 'text' }, { name: 'status', label: 'Estado', widget: 'text' }],
      actions: [{ label: 'Responder', kind: 'open', to: 'reply' }, { label: 'Ver la guía', kind: 'open', to: 'guide' }]
    },
    {
      id: 'help',
      type: 'tabs',
      tabs: [
        { id: 'team', label: 'Equipo', detail: { operation: 'helpdesk.getSummary', field: 'team', format: 'text' }, sections: [{ id: 'team-note', type: 'content', content: 'Responde en una hora.' }] },
        { id: 'hours', label: 'Horario', sections: [{ id: 'hours-note', type: 'content', content: 'De 9 a 18.' }] },
        // Un formulario dentro de una pestaña: ni cambiar de pestaña ni abrir la guía pierde lo escrito.
        { id: 'note', label: 'Nota', sections: [{ id: 'note-form', type: 'form', operation: 'helpdesk.createReply', params: { id: 'route.id' }, unsaved: 'confirm', fields: [{ name: 'message', label: 'Nota interna', widget: 'textarea', type: 'text', required: true }], actions: [{ label: 'Guardar nota', kind: 'submit' }], on: { success: { toast: 'Nota guardada', reset: true }, error: { alert: 'No se pudo guardar' } } }] }
      ]
    }
  ];
  p.modals = [{
    id: 'reply',
    title: 'Responder',
    kind: 'modal',
    sections: [{
      id: 'reply-form',
      type: 'form',
      operation: 'helpdesk.createReply',
      params: { id: 'route.id' },
      unsaved: { title: '¿Salir sin enviar?', message: 'Se pierde la respuesta.', tone: 'error', confirmLabel: 'Salir', cancelLabel: 'Seguir' },
      fields: [
        { name: 'message', label: 'Mensaje', widget: 'textarea', type: 'text', required: true },
        { name: 'fileIds', label: 'Adjuntos', widget: 'file', upload: { operation: 'helpdesk.uploadFile', multiple: true, accept: 'image/*', maxSize: '2MB' } }
      ],
      actions: [{ label: 'Enviar', kind: 'submit', style: 'btn-primary' }],
      on: { success: { close: true, toast: 'Respuesta enviada' }, error: { alert: 'No se pudo enviar' } }
    }]
  }, { id: 'guide', title: 'Guía', kind: 'drawer', route: 'guide', sections: [{ id: 'guide-note', type: 'content', content: 'Saluda, pregunta y resume.' }] }];
});
page('activity', (p) => {
  p.sections = [
    { id: 'entries', type: 'list', title: 'Últimos cambios', operation: 'helpdesk.listActivity', pagination: 'infinite', sort: { default: '-at', format: 'signed' }, item: { title: 'text', subtitle: 'at' }, empty: 'Sin actividad' },
    { id: 'agents', type: 'table', title: 'Agentes', operation: 'helpdesk.listAgents', pagination: { mode: 'none' }, selection: 'none', sort: { default: 'name', format: 'comma' }, columns: [{ field: 'name', label: 'Nombre', sortable: true }, { field: 'load', label: 'Carga', format: 'number', sortable: true }], empty: 'Sin agentes' },
    // Solo fotos: cada una abre la ficha de su agente, y ni el nombre ni la etiqueta de la ficha se dibujan.
    { id: 'faces', type: 'cards', title: 'De guardia', operation: 'helpdesk.listAgents', item: { title: 'name', titleHidden: true, image: 'photo' }, rowLink: { modal: 'agent', params: { agentId: 'item.id' } }, empty: 'Nadie de guardia' }
  ];
  p.modals = [{
    id: 'agent',
    title: 'Agente',
    kind: 'modal',
    route: 'agents/:agentId',
    sections: [{
      id: 'agent-card',
      type: 'detail',
      operation: 'helpdesk.getAgent',
      params: { id: 'route.agentId' },
      fields: [{ name: 'name', label: 'Nombre', labelHidden: true, widget: 'text' }, { name: 'load', label: 'Carga', widget: 'text', format: 'number' }]
    }]
  }];
});
page('login', (p) => {
  p.access = 'public';
  p.sections = [{
    id: 'sign-in',
    type: 'form',
    operation: 'helpdesk.openSession',
    unsaved: { message: 'Aún no has entrado.', tone: 'default' },
    fields: [
      { name: 'email', label: 'Email', widget: 'input', type: 'email', required: true },
      { name: 'password', label: 'Contraseña', widget: 'input', type: 'password', required: true }
    ],
    actions: [{ label: 'Entrar', kind: 'submit', style: 'btn-primary' }],
    on: { success: { navigate: 'desk/tickets' }, error: { alert: 'No se pudo entrar' } }
  }];
});
page('error', (p) => {
  p.access = 'public';
  p.sections = [{ id: 'sorry', type: 'content', content: 'Algo no ha ido bien.', actions: [{ label: 'Volver', kind: 'navigate', to: 'desk/tickets' }] }];
});

console.log(feel('validate', APP, '--ready', '--soft'));
