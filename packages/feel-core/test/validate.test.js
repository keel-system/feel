import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { loadApp } from '../src/lib/app.js';
import { validateApp } from '../src/lib/validate-app.js';
import { appDir, editYaml, pageFile, workspace, writeYamlFile } from './helpers.js';

const ids = (items) => items.map((i) => i.id);
const run = (ws, options = {}) => validateApp(loadApp(appDir(ws)), { root: ws, ...options });

/** Página de formulario de alta de producto, completa salvo lo que cada test rompa. */
function productForm(overrides = {}) {
  return {
    page: 'product-new',
    title: 'Nuevo producto',
    status: 'ready',
    route: '/new',
    reference: { figma: 'https://www.figma.com/design/x?node-id=3-4' },
    sections: [
      {
        id: 'product-form',
        type: 'form',
        operation: 'catalog.createProduct',
        fields: [
          { name: 'name', label: 'Nombre', widget: 'input', required: true },
          { name: 'price', label: 'Precio', widget: 'input', type: 'number' }
        ],
        actions: [{ label: 'Guardar', kind: 'submit', style: 'btn-primary' }],
        on: { success: { navigate: 'catalog/product-list', toast: 'Guardado' }, error: { alert: 'No se pudo guardar' } }
      }
    ],
    ...overrides
  };
}

const newPage = (ws, data) => writeYamlFile(pageFile(ws, 'catalog', data.page), data);

/** Lleva el workspace base a un estado listo para generar. */
function makeReady(ws) {
  editYaml(path.join(appDir(ws), 'app.feel.yaml'), (app) => {
    // Un diseño 0.1: el login es una página cualquiera, sin auth (D1), y no bloquea --ready.
    app.feel = '0.1';
    app.routing = { layout: 'main', home: 'catalog/product-list', login: 'catalog/product-list' };
  });
  editYaml(path.join(appDir(ws), 'layouts', 'main.layout.feel.yaml'), (l) => {
    l.status = 'ready';
  });
  editYaml(pageFile(ws, 'catalog', 'product-list'), (p) => {
    p.status = 'ready';
    p.sections = [
      {
        id: 'products',
        type: 'table',
        operation: 'catalog.listProducts',
        columns: [{ field: 'name' }, { field: 'price', format: 'currency' }],
        empty: 'Aún no hay productos',
        rowActions: [
          {
            label: 'Borrar',
            kind: 'operation',
            operation: 'catalog.deleteProduct',
            params: { id: 'item.id' },
            confirm: '¿Borrar el producto?',
            on: { success: { reload: true } }
          }
        ]
      }
    ];
  });
}

test('un diseño completo pasa --ready', () => {
  const ws = workspace();
  makeReady(ws);
  // El idioma de sus textos (F158).
  editYaml(path.join(appDir(ws), 'app.feel.yaml'), (app) => {
    app.i18n = { default: 'es', currency: 'EUR' };
  });
  newPage(ws, productForm());
  const report = run(ws, { ready: true });
  assert.deepEqual(report.errors, []);
  assert.deepEqual(report.warnings, []);
});

test('sin cerrar, los pendientes no fallan validate pero sí --ready', () => {
  const ws = workspace();
  const relaxed = run(ws);
  assert.equal(relaxed.errors.length, 0);
  assert.ok(ids(relaxed.pending).includes('OBL-HOME'));
  assert.ok(ids(relaxed.pending).includes('OBL-AUTH-LOGIN'));
  assert.ok(ids(run(ws, { ready: true }).errors).includes('RDY-STATUS'));
});

test('SCHEMA: tipo de sección desconocido y form sin fields', () => {
  const ws = workspace();
  editYaml(pageFile(ws, 'catalog', 'product-list'), (p) => {
    p.sections = [{ id: 'x', type: 'carousel' }, { id: 'y', type: 'form' }];
  });
  const report = run(ws);
  assert.ok(report.errors.some((e) => e.id === 'SCHEMA' && /type/.test(e.message)));
  assert.ok(report.errors.some((e) => e.id === 'SCHEMA' && /fields/.test(e.message)));
});

test('REF-OPERATION y REF-CONTRACT; con --wip son avisos', () => {
  const ws = workspace();
  newPage(
    ws,
    productForm({
      sections: [{ ...productForm().sections[0], operation: 'catalog.createProdcut' }, { id: 'o', type: 'list', operation: 'orders.listOrders' }]
    })
  );
  assert.deepEqual(ids(run(ws).errors).sort(), ['REF-CONTRACT', 'REF-OPERATION']);
  const wip = run(ws, { wip: true });
  assert.equal(wip.errors.length, 0);
  assert.equal(wip.warnings.length, 2);
});

test('CHK-FORM-FIELD: campo que no está en el cuerpo y obligatorio que falta', () => {
  const ws = workspace();
  newPage(ws, productForm({ sections: [{ ...productForm().sections[0], fields: [{ name: 'title' }] }] }));
  const messages = run(ws).warnings.filter((w) => w.id === 'CHK-FORM-FIELD').map((w) => w.message);
  assert.ok(messages.some((m) => /fields\.title/.test(m)));
  assert.ok(messages.some((m) => /«name»/.test(m)));
  assert.ok(messages.some((m) => /«price»/.test(m)));
});

test('REF-PAGE, REF-MODAL y REF-LAYOUT', () => {
  const ws = workspace();
  newPage(
    ws,
    productForm({
      layout: 'wizard',
      sections: [
        {
          ...productForm().sections[0],
          actions: [
            { label: 'Volver', kind: 'navigate', to: 'catalog/missing' },
            { label: 'Ayuda', kind: 'open', to: 'help' }
          ]
        }
      ]
    })
  );
  const found = ids(run(ws).errors);
  for (const id of ['REF-PAGE', 'REF-MODAL', 'REF-LAYOUT']) assert.ok(found.includes(id), `falta ${id}`);
});

test('CHK-ROUTE-DUP, CHK-NAME y CHK-OUTLET', () => {
  const ws = workspace();
  newPage(ws, productForm({ route: '/' })); // misma ruta que product-list
  writeYamlFile(pageFile(ws, 'catalog', 'other'), { ...productForm(), route: '/other' }); // page: product-new en other
  editYaml(path.join(appDir(ws), 'layouts', 'main.layout.feel.yaml'), (l) => {
    l.regions = l.regions.filter((r) => r.type !== 'outlet');
  });
  const found = ids(run(ws).errors);
  for (const id of ['CHK-ROUTE-DUP', 'CHK-NAME', 'CHK-OUTLET']) assert.ok(found.includes(id), `falta ${id}`);
});

test('obligaciones de cierre: borrar sin confirmar, form sin outcome, colección sin vacío', () => {
  const ws = workspace();
  makeReady(ws);
  editYaml(pageFile(ws, 'catalog', 'product-list'), (p) => {
    delete p.sections[0].empty;
    delete p.sections[0].rowActions[0].confirm;
  });
  newPage(ws, productForm({ sections: [{ ...productForm().sections[0], on: { success: { reload: true } } }] }));
  const found = ids(run(ws, { ready: true }).errors);
  for (const id of ['OBL-DELETE-CONFIRM', 'OBL-FORM-OUTCOME', 'OBL-COLLECTION-EMPTY']) assert.ok(found.includes(id), `falta ${id}`);
});

test('CHK-FIGMA-NODE también en el reference.figma de una acción', () => {
  const ws = workspace();
  editYaml(pageFile(ws, 'catalog', 'product-list'), (p) => {
    p.sections = [
      { id: 'hero', type: 'hero', actions: [{ label: 'Ver', kind: 'navigate', to: 'catalog/product-list', reference: { figma: 'https://www.figma.com/design/AbC/Tienda' } }] }
    ];
  });
  const report = validateApp(loadApp(appDir(ws)), { root: ws });
  assert.ok(report.errors.every((e) => e.id !== 'SCHEMA'), JSON.stringify(report.errors));
  assert.ok(report.warnings.some((w) => w.id === 'CHK-FIGMA-NODE' && /actions\.Ver\.reference\.figma/.test(w.message)));
});

test('CHK-MODAL-TITLE: un modal sin título se anunciaría con su id', () => {
  const ws = workspace();
  editYaml(pageFile(ws, 'catalog', 'product-list'), (p) => {
    p.modals = [
      { id: 'product-detail', route: 'preview', sections: [{ id: 'a', type: 'content', content: 'A' }] },
      { id: 'titled', title: 'Con título', route: 'other', sections: [{ id: 'b', type: 'content', content: 'B' }] }
    ];
  });
  const warned = validateApp(loadApp(appDir(ws)), { root: ws }).warnings.filter((w) => w.id === 'CHK-MODAL-TITLE');
  assert.equal(warned.length, 1, JSON.stringify(warned));
  assert.match(warned[0].message, /^modals\.product-detail: .*«Product detail»/);
});

test('CHK-PATH-PARAM y CHK-DATA-SOURCE: lo que nadie da y los datos que no salen de ningún sitio', () => {
  const ws = fs.mkdtempSync(path.join(os.tmpdir(), 'feel-params-'));
  fs.cpSync(new URL('../../feel-react/fixtures/workspace', import.meta.url), ws, { recursive: true });
  const dir = path.join(ws, 'specs', 'live-edge');
  const warned = () => validateApp(loadApp(dir), { root: ws }).warnings.filter((w) => ['CHK-PATH-PARAM', 'CHK-DATA-SOURCE'].includes(w.id)).map((w) => `${w.id} ${w.message}`);
  // La fila, la ruta y los params declarados bastan; la sonda solo avisa de cerrar la sesión por su id.
  assert.deepEqual(warned(), ['CHK-PATH-PARAM auth.signOut: helpdesk.closeSession pide «id» en su ruta y nada lo da: declara params.id']);
  const activity = path.join(dir, 'modules/desk/pages/activity.page.feel.yaml');
  editYaml(activity, (p) => {
    p.sections[1].actions = [{ label: 'Ir', kind: 'navigate', to: 'desk/ticket' }, { label: 'Escalar', kind: 'operation', operation: 'helpdesk.escalateTicket', on: { success: { toast: 'x' } } }];
    p.sections[1].rowActions = [{ label: 'Ficha', kind: 'navigate', to: 'desk/ticket' }];
    p.sections.push({ id: 'one', type: 'detail', operation: 'helpdesk.getTicket', fields: [{ name: 'subject', label: 'Asunto', widget: 'text' }] });
    p.sections.push({ id: 'none', type: 'table', columns: [{ field: 'a', label: 'A' }] });
    p.sections.push({ id: 'writes', type: 'list', operation: 'helpdesk.closeTickets', item: { title: 'id' }, empty: 'Nada' });
  });
  const found = warned().join('\n');
  for (const pattern of [/agents\.actions\.Ir: la página desk\/ticket pide «id»/, /agents\.actions\.Escalar: helpdesk\.escalateTicket pide «id»/, /sections\.one: helpdesk\.getTicket pide «id»/, /DATA-SOURCE sections\.none: no dice/, /DATA-SOURCE sections\.writes: helpdesk\.closeTickets no es una lectura \(POST\)/]) assert.match(found, pattern);
  // Una fila con id llega sola a la ficha.
  assert.doesNotMatch(found, /Ficha/);
  fs.rmSync(ws, { recursive: true, force: true });
});

test('rowLink a un modal, titleHidden y labelHidden (DSL 0.3): dirección, nombre y versión', () => {
  const ws = fs.mkdtempSync(path.join(os.tmpdir(), 'feel-rowlink-'));
  fs.cpSync(new URL('../../feel-react/fixtures/workspace', import.meta.url), ws, { recursive: true });
  const dir = path.join(ws, 'specs', 'live-edge');
  const activity = path.join(dir, 'modules/desk/pages/activity.page.feel.yaml');
  const run = () => validateApp(loadApp(dir), { root: ws });
  const said = (list) => list.map((x) => `${x.id} ${x.message}`).join('\n');
  const clean = run();
  assert.deepEqual(clean.errors, []);
  // Nada avisa del modal que abre la tarjeta, ni toma titleHidden por un campo de la respuesta.
  assert.doesNotMatch(said(clean.warnings), /MODAL-OPENER|ITEM-FIELD|ITEM-NAME/);
  const original = fs.readFileSync(activity, 'utf8');
  const faces = (p) => p.sections.find((s) => s.id === 'faces');
  const after = (fn) => { fs.writeFileSync(activity, original); editYaml(activity, fn); return run(); };
  assert.match(said(after((p) => { faces(p).rowLink.modal = 'nobody'; }).errors), /REF-MODAL sections\.faces\.rowLink: el modal «nobody» no existe/);
  assert.match(said(after((p) => { delete p.modals[0].route; }).errors), /CHK-MODAL-ROUTE sections\.faces\.rowLink: el modal «agent» no tiene route/);
  assert.match(said(after((p) => { delete faces(p).item.title; }).warnings), /CHK-ITEM-NAME sections\.faces\.item: sin title/);
  assert.match(said(after((p) => { delete faces(p).rowLink.params; }).warnings), /CHK-PATH-PARAM sections\.faces\.rowLink: el modal agent pide «agentId»/);
  fs.writeFileSync(activity, original);
  editYaml(path.join(dir, 'app.feel.yaml'), (app) => { app.feel = '0.2'; });
  assert.match(said(run().warnings), /CHK-DSL-VERSION usa (?=.*rowLink\.modal)(?=.*item\.titleHidden)(?=.*labelHidden)/);
  fs.rmSync(ws, { recursive: true, force: true });
});

test('collapse (DSL 0.3): lo plegado se puede abrir, lo que queda a la vista existe y una cabecera llena dice cómo se pliega', () => {
  const ws = fs.mkdtempSync(path.join(os.tmpdir(), 'feel-collapse-'));
  fs.cpSync(new URL('../../feel-react/fixtures/workspace', import.meta.url), ws, { recursive: true });
  const dir = path.join(ws, 'specs', 'live-edge');
  const layout = path.join(dir, 'layouts/main.layout.feel.yaml');
  const original = fs.readFileSync(layout, 'utf8');
  const run = (fn = () => {}) => {
    fs.writeFileSync(layout, original);
    editYaml(layout, (l) => fn(Object.fromEntries(l.regions.map((r) => [r.id, r]))));
    const { errors, warnings } = validateApp(loadApp(dir), { root: ws });
    return [...errors, ...warnings].map((x) => `${x.id} ${x.message}`).join('\n');
  };
  assert.doesNotMatch(run(), /LAYOUT|SCHEMA/);
  assert.match(run((r) => { r.header.actions = r.header.actions.filter((a) => a.id !== 'menu'); }), /CHK-LAYOUT-COLLAPSE regions\.navigation\.collapse: nada abre lo plegado/);
  assert.match(run((r) => { r.header.collapse.keep = ['logo']; }), /CHK-LAYOUT-COLLAPSE regions\.header\.collapse\.keep: «logo» no es una acción suelta/);
  assert.match(run((r) => { r.header.collapse.into = 'content'; }), /CHK-LAYOUT-COLLAPSE regions\.header\.collapse\.into: «content» tiene que ser otra región con acciones/);
  assert.match(run((r) => { r.header.actions[0].to = 'nowhere'; }), /CHK-LAYOUT-COLLAPSE regions\.header\.actions\.menu: en un layout, open abre como panel otra de sus regiones/);
  assert.match(run((r) => { delete r.header.collapse; r.header.actions[0].to = 'header'; }), /abre su propia región, que no se pliega/);
  assert.match(run((r) => { delete r.header.collapse; r.header.actions.push(...['a', 'b'].map((id) => ({ id, label: id, kind: 'navigate', to: 'desk/activity' }))); }), /CHK-LAYOUT-NARROW regions\.header: 5 entradas/);
  fs.rmSync(ws, { recursive: true, force: true });
});

test('CHK-MODAL-OPENER: un modal sin acción que lo abra, sin route y sin notes que digan qué lo dispara', () => {
  const ws = workspace();
  editYaml(pageFile(ws, 'catalog', 'product-list'), (p) => {
    p.sections = [{ id: 'hero', type: 'hero', title: 'Hola', actions: [{ label: 'Ver', kind: 'open', to: 'opened' }] }];
    p.modals = [
      { id: 'opened', sections: [{ id: 'a', type: 'content', content: 'A' }] },
      { id: 'routed', route: 'preview', sections: [{ id: 'b', type: 'content', content: 'B' }] },
      { id: 'timer', notes: 'Se abre tras 5 minutos sin actividad.', sections: [{ id: 'c', type: 'content', content: 'C' }] },
      { id: 'orphan', sections: [{ id: 'd', type: 'content', content: 'D' }] }
    ];
  });
  const report = validateApp(loadApp(appDir(ws)), { root: ws });
  assert.ok(report.errors.every((e) => e.id !== 'SCHEMA'), JSON.stringify(report.errors));
  const warned = report.warnings.filter((w) => w.id === 'CHK-MODAL-OPENER');
  assert.equal(warned.length, 1, JSON.stringify(warned));
  assert.match(warned[0].message, /^modals\.orphan: nada lo abre/);
});
