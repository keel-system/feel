// DSL 0.2, navegación móvil (D11): el bloque mobile de la app y de los layouts, la heurística y la presentación de
// los modales.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { loadApp } from '../src/lib/app.js';
import { validateApp } from '../src/lib/validate-app.js';
import { buildAppModel, mobileNavigation, modalPresentation, pushOf } from '../src/gen/index.js';
import { FIXTURES, appDir, editYaml, feel, pageFile, workspace, writeYamlFile } from './helpers.js';

const run = (ws) => validateApp(loadApp(appDir(ws)), { root: ws });
const messages = (items, id) => items.filter((i) => i.id === id).map((i) => i.message);
const model = (ws) => buildAppModel({ root: ws, appDir: appDir(ws) });
const navOf = (ws, key) => model(ws).layouts.find((l) => `${l.scope}:${l.name}` === key).mobile;

const page = (name, route, extra = {}) => ({ page: name, status: 'ready', route, sections: [{ id: 'intro', type: 'custom', component: 'intro' }], ...extra });

/** shop con catalog y orders en el layout main (con navegación), y admin en su propio layout sin ella. */
function mobileWorkspace({ app = () => {}, main = () => {}, withAdmin = true } = {}) {
  const ws = workspace();
  writeYamlFile(pageFile(ws, 'catalog', 'product-list'), page('product-list', '/'));
  for (const args of [['add', 'module', 'orders'], ['add', 'page', 'orders/order-list', '--route', '/']]) {
    const { status, out } = feel(ws, ...args);
    assert.equal(status, 0, out);
  }
  writeYamlFile(pageFile(ws, 'orders', 'order-list'), page('order-list', '/'));
  editYaml(path.join(appDir(ws), 'modules', 'catalog', 'module.feel.yaml'), (m) => (m.navigation.icon = 'storefront'));
  editYaml(path.join(appDir(ws), 'modules', 'orders', 'module.feel.yaml'), (m) => (m.navigation = { label: 'Pedidos', order: 20, icon: 'receipt_long' }));
  if (withAdmin) {
    for (const args of [['add', 'module', 'admin'], ['add', 'page', 'admin/dashboard', '--route', '/']]) {
      const { status, out } = feel(ws, ...args);
      assert.equal(status, 0, out);
    }
    writeYamlFile(pageFile(ws, 'admin', 'dashboard'), page('dashboard', '/'));
    writeYamlFile(path.join(appDir(ws), 'modules', 'admin', 'layouts', 'admin-shell.layout.feel.yaml'), {
      layout: 'admin-shell',
      status: 'ready',
      regions: [{ id: 'header', type: 'header' }, { id: 'content', type: 'outlet' }]
    });
    editYaml(path.join(appDir(ws), 'modules', 'admin', 'module.feel.yaml'), (m) => {
      m.layout = 'admin-shell';
      m.navigation = { label: 'Admin', order: 30, icon: 'settings' };
    });
  }
  editYaml(path.join(appDir(ws), 'layouts', 'main.layout.feel.yaml'), main);
  editYaml(path.join(appDir(ws), 'app.feel.yaml'), (data) => {
    data.routing.home = 'catalog/product-list';
    app(data);
  });
  return ws;
}

test('mobileNavigation: la heurística sin declarar', () => {
  const layout = { key: 'app:main', regions: [{ source: 'navigation' }] };
  const entry = (module, where = 'app:main') => ({ module, layout: where });
  assert.equal(mobileNavigation({ layout, entries: [entry('a'), entry('b')] }).kind, 'tabs');
  assert.equal(mobileNavigation({ layout, entries: [entry('a')] }).kind, 'stack');
  assert.equal(mobileNavigation({ layout, entries: [] }).kind, 'stack');
  assert.equal(mobileNavigation({ layout, entries: [entry('a'), entry('b', 'admin:shell')] }).kind, 'drawer');
  assert.equal(mobileNavigation({ layout, entries: 'abcdef'.split('').map((m) => entry(m)) }).kind, 'drawer');
  // Sin la región de navegación no hay entradas: pila, aunque la app pida pestañas.
  const bare = { key: 'admin:shell', regions: [{ type: 'outlet' }] };
  const nav = mobileNavigation({ layout: bare, appMobile: { navigation: 'tabs' }, entries: [entry('a'), entry('b')] });
  assert.deepEqual([nav.kind, nav.source, nav.tabs.length], ['stack', 'heuristic', 0]);
  // Lo del layout manda sobre lo de la app.
  const own = mobileNavigation({ layout: { ...layout, mobile: { navigation: 'drawer' } }, appMobile: { navigation: 'tabs' }, entries: [entry('a'), entry('b')] });
  assert.deepEqual([own.kind, own.source], ['drawer', 'layout']);
});

test('modalPresentation: la declarada o la de su kind', () => {
  assert.equal(modalPresentation({ kind: 'modal' }), 'modal');
  assert.equal(modalPresentation({}), 'modal');
  assert.equal(modalPresentation({ kind: 'sheet' }), 'sheet');
  assert.equal(modalPresentation({ kind: 'drawer' }), 'sheet');
  assert.equal(modalPresentation({ kind: 'sheet', mobile: { presentation: 'fullscreen' } }), 'fullscreen');
});

test('modelo: cada layout lleva su navegación móvil; sin bloque mobile, la heurística y ningún aviso', () => {
  const ws = mobileWorkspace();
  const main = navOf(ws, 'app:main');
  // admin lleva a otro layout: un drawer puede llevar allí, una barra de pestañas no.
  assert.deepEqual([main.kind, main.source], ['drawer', 'heuristic']);
  assert.deepEqual(main.tabs.map((e) => e.module), ['catalog', 'orders']);
  assert.deepEqual(main.outside.map((e) => e.module), ['admin']);
  assert.equal(navOf(ws, 'admin:admin-shell').kind, 'stack');
  assert.equal(model(ws).mobile.navigation, null);
  const report = run(ws);
  assert.deepEqual([...messages(report.errors, 'CHK-MOBILE-NAV'), ...messages(report.warnings, 'CHK-MOBILE-TABS')], []);

  const tabs = mobileWorkspace({ withAdmin: false });
  assert.equal(navOf(tabs, 'app:main').kind, 'tabs');
});

test('CHK-MOBILE-TABS: pestañas que salen del layout, sin icono, demasiadas o una sola', () => {
  const ws = mobileWorkspace({ app: (a) => (a.mobile = { navigation: 'tabs' }) });
  const nav = navOf(ws, 'app:main');
  assert.deepEqual([nav.kind, nav.source], ['tabs', 'app']);
  let report = run(ws);
  assert.deepEqual(report.errors, []);
  assert.match(messages(report.warnings, 'CHK-MOBILE-TABS').join('\n'), /«admin» lleva a una página de otro layout/);

  const plain = mobileWorkspace({ withAdmin: false, main: (l) => (l.mobile = { navigation: 'tabs' }) });
  editYaml(path.join(appDir(plain), 'modules', 'orders', 'module.feel.yaml'), (m) => delete m.navigation.icon);
  report = run(plain);
  assert.deepEqual(messages(report.warnings, 'CHK-MOBILE-TABS'), ['navigation.icon: «orders» es una pestaña en el móvil y no tiene icono (nombre de Material Symbols)']);
  assert.equal(report.warnings.find((w) => w.id === 'CHK-MOBILE-TABS').file, 'specs/shop/modules/orders/module.feel.yaml');

  editYaml(path.join(appDir(plain), 'modules', 'orders', 'module.feel.yaml'), (m) => (m.navigation.hidden = true));
  assert.match(messages(run(plain).warnings, 'CHK-MOBILE-TABS').join('\n'), /tabs con 1 pestaña/);

  for (const name of ['a1', 'a2', 'a3', 'a4', 'a5']) {
    for (const args of [['add', 'module', name], ['add', 'page', `${name}/home`, '--route', '/']]) {
      const { status, out } = feel(plain, ...args);
      assert.equal(status, 0, out);
    }
    writeYamlFile(pageFile(plain, name, 'home'), page('home', '/'));
    editYaml(path.join(appDir(plain), 'modules', name, 'module.feel.yaml'), (m) => (m.navigation.icon = 'circle'));
  }
  assert.match(messages(run(plain).errors, 'CHK-MOBILE-TABS').join('\n'), /6 pestañas y caben 5/);
});

test('CHK-MOBILE-NAV: pestañas o drawer en un layout sin navegación', () => {
  const ws = mobileWorkspace();
  editYaml(path.join(appDir(ws), 'modules', 'admin', 'layouts', 'admin-shell.layout.feel.yaml'), (l) => (l.mobile = { navigation: 'drawer' }));
  const report = run(ws);
  assert.match(messages(report.warnings, 'CHK-MOBILE-NAV').join('\n'), /mobile.navigation: drawer sin una región source: navigation; su menú/);
  assert.equal(navOf(ws, 'admin:admin-shell').kind, 'drawer');

  const none = mobileWorkspace({ main: (l) => (l.regions = l.regions.filter((r) => r.source !== 'navigation')), app: (a) => (a.mobile = { navigation: 'tabs' }) });
  assert.match(messages(run(none).warnings, 'CHK-MOBILE-NAV').join('\n'), /no hay ninguno/);
});

test('schema: mobile solo admite lo declarado', () => {
  const ws = mobileWorkspace({ app: (a) => (a.mobile = { navigation: 'bottom' }) });
  editYaml(pageFile(ws, 'catalog', 'product-list'), (p) => {
    p.modals = [{ id: 'quick', kind: 'sheet', mobile: { presentation: 'half' }, sections: [{ id: 'x', type: 'custom', component: 'x' }] }];
  });
  const schema = messages(run(ws).errors, 'SCHEMA').join('\n');
  assert.match(schema, /mobile.navigation: must be equal to one of the allowed values: tabs, drawer, stack/);
  assert.match(schema, /modals.0.mobile.presentation: must be equal to one of the allowed values: modal, sheet, fullscreen/);
});

/** shop con el contrato devices (registrar y borrar el token del dispositivo) y el bloque mobile.push que se pase. */
function pushWorkspace(push) {
  const ws = workspace();
  const { status, out } = feel(ws, 'contract', 'add', 'devices', '--from', path.join(FIXTURES, 'devices.openapi.yaml'));
  assert.equal(status, 0, out);
  editYaml(path.join(appDir(ws), 'app.feel.yaml'), (data) => {
    data.contracts = ['catalog', 'devices'];
    data.mobile = { push };
  });
  return ws;
}

test('pushOf: sin ask, al abrir la sesión con auth y al arrancar sin ella', () => {
  assert.equal(pushOf(null), null);
  assert.equal(pushOf({ navigation: 'tabs' }), null);
  assert.deepEqual(pushOf({ push: { register: 'devices.registerDevice' } }, { auth: true }), { register: 'devices.registerDevice', unregister: null, ask: 'signIn' });
  assert.equal(pushOf({ push: { register: 'devices.registerDevice' } }).ask, 'launch');
  assert.equal(pushOf({ push: { register: 'devices.registerDevice', ask: 'signIn' } }).ask, 'launch');
  assert.equal(pushOf({ push: { register: 'devices.registerDevice', ask: 'manual' } }).ask, 'manual');
});

test('mobile.push: el modelo lleva sus operaciones resueltas; sin auth, el borrado solo avisa', () => {
  const ws = pushWorkspace({ register: 'devices.registerDevice', unregister: 'devices.unregisterDevice', ask: 'manual' });
  const report = run(ws);
  assert.deepEqual([...report.errors, ...report.warnings].filter((i) => /MOBILE|SCHEMA|REF/.test(i.id)).map((i) => i.message), [
    'mobile.push.unregister: la app no declara auth y no hay sesión que cerrar: nadie lo llama'
  ]);
  const m = model(ws);
  assert.deepEqual(m.mobile.push, { register: 'devices.registerDevice', unregister: 'devices.unregisterDevice', ask: 'manual' });
  assert.equal(m.operations.get('devices.registerDevice').path, '/devices');
  assert.equal(m.operations.get('devices.unregisterDevice').method, 'DELETE');
});

test('CHK-MOBILE-PUSH: un registro que no escribe o no recibe token, y un borrado sin token', () => {
  const read = run(pushWorkspace({ register: 'devices.listDevices' }));
  assert.match(messages(read.errors, 'CHK-MOBILE-PUSH').join('\n'), /devices.listDevices no es una escritura \(GET\)/);
  const legacy = run(pushWorkspace({ register: 'devices.registerLegacy', unregister: 'devices.registerLegacy' }));
  const found = messages(legacy.errors, 'CHK-MOBILE-PUSH').join('\n');
  assert.match(found, /el cuerpo JSON de devices.registerLegacy no tiene «token»/);
  assert.match(found, /unregister: devices.registerLegacy no recibe el token/);
  assert.match(messages(legacy.warnings, 'CHK-MOBILE-PUSH').join('\n'), /no declara auth y no hay sesión que cerrar/);
  const missing = run(pushWorkspace({ register: 'devices.nope' }));
  assert.match(messages(missing.errors, 'REF-OPERATION').join('\n'), /no tiene la operación «nope»/);
  assert.equal(model(pushWorkspace({ register: 'devices.nope' })).mobile.push, null);
});

test('schema: mobile.push exige register y conoce ask', () => {
  const schema = messages(run(pushWorkspace({ ask: 'later' })).errors, 'SCHEMA').join('\n');
  assert.match(schema, /mobile.push: must have required property 'register'/);
  assert.match(schema, /mobile.push.ask: must be equal to one of the allowed values: signIn, launch, manual/);
});
