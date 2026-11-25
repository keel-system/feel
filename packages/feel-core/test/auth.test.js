// DSL 0.2, autenticación y sesión (D1): auth, routing.forbidden, permissions, kind: signOut y session.*.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { loadApp } from '../src/lib/app.js';
import { validateApp } from '../src/lib/validate-app.js';
import { acceptancePlan, buildAppModel, createMockState, designSnapshot, diffDesign, mockData, mockRespond } from '../src/gen/index.js';
import { FIXTURES, appDir, editYaml, feel, pageFile, workspace, writeYamlFile } from './helpers.js';

const ids = (items) => items.map((i) => i.id);
const run = (ws, options = {}) => validateApp(loadApp(appDir(ws)), { root: ws, ...options });
const messages = (items, id) => items.filter((i) => i.id === id).map((i) => i.message);
const manifest = (ws) => path.join(appDir(ws), 'app.feel.yaml');

const AUTH = {
  signIn: 'identity.login',
  signOut: 'identity.logout',
  me: 'identity.getMe',
  refresh: 'identity.refresh',
  token: { from: 'accessToken' },
  user: { name: 'fullName', roles: 'roles', permissions: 'permissions' }
};

const LOGIN = {
  page: 'login',
  title: 'Entrar',
  status: 'ready',
  route: '/login',
  reference: { figma: 'https://www.figma.com/design/x?node-id=9-1' },
  sections: [
    {
      id: 'sign-in',
      type: 'form',
      operation: 'identity.login',
      fields: [
        { name: 'email', label: 'Email', widget: 'input', type: 'email', required: true },
        { name: 'password', label: 'Contraseña', widget: 'input', type: 'password', required: true }
      ],
      actions: [{ label: 'Entrar', kind: 'submit' }],
      on: { success: { navigate: 'admin/panel' }, error: { alert: 'Email o contraseña incorrectos' } }
    }
  ]
};

const FORBIDDEN = {
  page: 'forbidden',
  title: 'Sin permiso',
  status: 'ready',
  route: '/forbidden',
  sections: [{ id: 'why', type: 'content', content: 'No puedes ver esta página.', actions: [{ label: 'Cambiar de cuenta', kind: 'signOut' }] }]
};

const PANEL = { page: 'panel', title: 'Panel', status: 'ready', route: '/', sections: [{ id: 'hello', type: 'content', content: 'Hola' }] };

/** Workspace con identity, un módulo auth (login y 403) y un módulo admin con rol y permiso. */
function authWorkspace({ auth = AUTH } = {}) {
  const ws = workspace();
  for (const args of [
    ['contract', 'add', 'identity', '--from', path.join(FIXTURES, 'identity.openapi.yaml')],
    ['add', 'module', 'auth'],
    ['add', 'module', 'admin']
  ]) {
    const { status, out } = feel(ws, ...args);
    assert.equal(status, 0, out);
  }
  writeYamlFile(pageFile(ws, 'auth', 'login'), LOGIN);
  writeYamlFile(pageFile(ws, 'auth', 'forbidden'), FORBIDDEN);
  writeYamlFile(pageFile(ws, 'admin', 'panel'), PANEL);
  editYaml(path.join(appDir(ws), 'modules', 'admin', 'module.feel.yaml'), (m) => {
    Object.assign(m, { access: 'authenticated', roles: ['admin'], permissions: ['catalog:write'] });
  });
  editYaml(manifest(ws), (app) => {
    app.contracts = ['catalog', 'identity'];
    app.routing = { home: 'catalog/product-list', login: 'auth/login', forbidden: 'auth/forbidden' };
    if (auth) app.auth = auth;
  });
  return ws;
}

test('una app con auth completa valida sin errores ni avisos de D1 (kind: signOut y permissions son del schema)', () => {
  const ws = authWorkspace();
  const report = run(ws);
  const d1 = (items) => ids(items).filter((id) => /AUTH|EXPR|SCHEMA/.test(id));
  assert.deepEqual(d1(report.errors), [], JSON.stringify(report.errors));
  assert.deepEqual(d1(report.warnings), []);
  assert.deepEqual(d1(report.pending), []);
});

test('OBL-AUTH-SIGNIN: páginas authenticated y routing.login sin auth (en 0.2; una app 0.1 sigue como antes)', () => {
  const ws = authWorkspace({ auth: null });
  assert.ok(ids(run(ws).pending).includes('OBL-AUTH-SIGNIN'));
  assert.ok(ids(run(ws, { ready: true }).errors).includes('OBL-AUTH-SIGNIN'));
  editYaml(manifest(ws), (app) => {
    app.feel = '0.1';
  });
  assert.ok(!ids(run(ws).pending).includes('OBL-AUTH-SIGNIN'));
});

test('REF-AUTH-FIELD: token y usuario frente a sus respuestas, token sin from y permisos sin auth.user.permissions', () => {
  const ws = authWorkspace({ auth: { ...AUTH, token: { from: 'jwt' }, user: { name: 'displayName', roles: 'roles' } } });
  const refs = messages(run(ws).errors, 'REF-AUTH-FIELD');
  assert.ok(refs.some((m) => /auth\.token\.from: «jwt» no está en la respuesta de identity\.login/.test(m)), refs.join('\n'));
  assert.ok(refs.some((m) => /«jwt» no está en la respuesta de identity\.refresh/.test(m)));
  assert.ok(refs.some((m) => /auth\.user\.name: «displayName» no está en la respuesta de identity\.getMe/.test(m)));
  assert.ok(refs.some((m) => /declara auth\.user\.permissions/.test(m)), 'el módulo admin exige permisos');

  editYaml(manifest(ws), (app) => {
    app.auth = { signIn: 'identity.login', user: { permissions: 'permissions' } };
  });
  const noMe = messages(run(ws).errors, 'REF-AUTH-FIELD');
  assert.ok(noMe.some((m) => /auth\.token\.from: con storage session hace falta/.test(m)), noMe.join('\n'));
  assert.ok(noMe.some((m) => /auth\.user\.id: «id» \(por defecto\) no está en la respuesta de identity\.login/.test(m)), 'sin me, el usuario sale de signIn');

  editYaml(manifest(ws), (app) => {
    app.auth = { ...AUTH, token: { storage: 'cookie' } };
  });
  assert.deepEqual(messages(run(ws).errors, 'REF-AUTH-FIELD'), [], 'con cookie no hay token en el cliente');
});

test('CHK-AUTH-FORM, REF-PAGE en routing.forbidden y REF-OPERATION en auth', () => {
  const ws = authWorkspace();
  editYaml(pageFile(ws, 'auth', 'login'), (p) => {
    p.sections[0].operation = 'catalog.createProduct';
  });
  editYaml(manifest(ws), (app) => {
    app.routing.forbidden = 'auth/missing';
    app.auth.refresh = 'identity.renew';
  });
  const report = run(ws);
  assert.ok(messages(report.warnings, 'CHK-AUTH-FORM').some((m) => /ningún formulario suyo envía identity\.login/.test(m)));
  assert.ok(messages(report.errors, 'REF-PAGE').some((m) => /routing\.forbidden: la página «auth\/missing» no existe/.test(m)));
  assert.ok(messages(report.errors, 'REF-OPERATION').some((m) => /auth\.refresh: .* no tiene la operación «renew»/.test(m)));
});

test('REF-EXPR: session.* lee el usuario de la sesión, solo con auth y con sus campos', () => {
  const ws = authWorkspace();
  editYaml(pageFile(ws, 'catalog', 'product-list'), (p) => {
    p.sections = [
      {
        id: 'products',
        type: 'table',
        operation: 'catalog.listProducts',
        columns: [{ field: 'name' }],
        empty: 'Nada',
        actions: [
          { label: 'Míos', kind: 'navigate', to: 'catalog/product-list', params: { owner: 'session.id', who: 'session.email', deep: 'session.roles.first' } }
        ]
      }
    ];
  });
  const refs = messages(run(ws).errors, 'REF-EXPR');
  assert.equal(refs.length, 2, refs.join('\n'));
  assert.ok(refs.some((m) => /«session\.email» no es un campo de la sesión \(id, name, roles, permissions\)/.test(m)));
  assert.ok(refs.some((m) => /«session\.roles\.first» no es un campo de la sesión/.test(m)));
});

test('modelo: auth resuelta, permisos heredados del módulo, login y forbidden; evolución estable sin D1', () => {
  const ws = authWorkspace();
  const model = buildAppModel({ root: ws, appDir: appDir(ws) });
  assert.deepEqual(model.auth.token, { from: 'accessToken', storage: 'session' });
  assert.deepEqual(model.auth.user, { id: 'id', name: 'fullName', roles: 'roles', permissions: 'permissions' });
  assert.equal(model.auth.me, 'identity.getMe');
  assert.deepEqual(model.operations.get('identity.getMe').usedBy, ['auth/login'], 'las de la sesión cuentan para el login');
  assert.equal(model.routing.forbidden, 'auth/forbidden');
  const panel = model.page('admin/panel');
  assert.deepEqual([panel.roles, panel.permissions, panel.login], [['admin'], ['catalog:write'], false]);
  assert.equal(model.page('auth/login').login, true);

  // Cambiar los permisos marca la página; una foto de antes de D1 (sin permissions) no ve cambios.
  const before = designSnapshot(model);
  editYaml(pageFile(ws, 'admin', 'panel'), (p) => {
    p.permissions = ['catalog:read'];
  });
  const diff = diffDesign(before, designSnapshot(buildAppModel({ root: ws, appDir: appDir(ws) })));
  assert.equal(diff.pages.changed.find((c) => c.id === 'admin/panel').access, true);

  const plain = workspace();
  const snapshot = designSnapshot(buildAppModel({ root: plain, appDir: appDir(plain) }));
  assert.equal(snapshot.pages['catalog/product-list'].permissions, undefined, 'fuera del hash: el de antes no cambia');
});

test('servidor de mocks: el login abre la sesión, me y refresh piden sesión, el logout la cierra', () => {
  const ws = authWorkspace();
  const model = buildAppModel({ root: ws, appDir: appDir(ws) });
  const data = mockData(model);
  assert.deepEqual(data.auth, {
    signIn: 'POST /auth/login',
    signOut: 'POST /auth/logout',
    me: 'GET /me',
    refresh: 'POST /auth/refresh',
    token: 'accessToken',
    user: model.auth.user
  });
  const state = createMockState(data);
  assert.equal(mockRespond(state, { method: 'GET', pathname: '/me' }).status, 401);
  state.session.user = { roles: ['editor'], permissions: [] };
  assert.equal(mockRespond(state, { method: 'POST', pathname: '/auth/login', body: {} }).body.accessToken, 'mock-token');
  const me = mockRespond(state, { method: 'GET', pathname: '/me' });
  assert.deepEqual([me.status, me.body.fullName, me.body.roles, me.body.permissions], [200, 'Ada Lovelace', ['editor'], []]);
  assert.equal(mockRespond(state, { method: 'POST', pathname: '/auth/refresh' }).body.accessToken, 'mock-token');
  mockRespond(state, { method: 'POST', pathname: '/auth/logout' });
  assert.equal(mockRespond(state, { method: 'POST', pathname: '/auth/refresh' }).status, 401);
});

test('aceptación: login con vuelta a ?redirect, credenciales malas, 403 y cerrar sesión', () => {
  const ws = authWorkspace();
  const plans = acceptancePlan(buildAppModel({ root: ws, appDir: appDir(ws) }));
  const plan = (id) => plans.find((p) => p.page === id);
  const find = (id, title) => plan(id).cases.find((c) => c.title === title);

  const anonymous = find('admin/panel', 'un anónimo no entra');
  assert.deepEqual(anonymous.steps.slice(1), [{ path: '/auth/login' }, { query: 'redirect' }]);
  const forbidden = find('admin/panel', 'sin el rol va a «auth/forbidden»');
  assert.deepEqual([forbidden.signIn, forbidden.steps[1]], [{ roles: [], permissions: [] }, { path: '/auth/forbidden' }]);
  assert.deepEqual(find('admin/panel', 'muestra sus secciones con los datos').signIn, { roles: ['admin'], permissions: ['catalog:write'] });

  const sent = find('auth/login', '«sign-in» se envía');
  assert.deepEqual(sent.session, { roles: ['admin'], permissions: ['catalog:write'] }, 'el login devuelve el usuario que pide su destino');
  assert.deepEqual(sent.steps.at(-1), { path: '/admin' });
  const back = find('auth/login', '«sign-in» vuelve a la página de ?redirect');
  assert.equal(back.steps[0].goto, '/auth/login?redirect=%2Fadmin');
  const wrong = find('auth/login', '«sign-in» con credenciales incorrectas lo avisa');
  assert.deepEqual(wrong.mocks, [{ operation: 'POST /auth/login', status: 401 }]);
  assert.ok(wrong.steps.some((s) => s.alert === 'Email o contraseña incorrectos'));

  const signOut = find('auth/forbidden', '«Cambiar de cuenta» cierra la sesión');
  assert.deepEqual([signOut.signIn, signOut.steps.at(-1)], [{ roles: [], permissions: [] }, { path: '/auth/login' }]);
});
