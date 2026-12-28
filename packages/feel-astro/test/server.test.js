// El servidor de la app generada: rutas, guardas y sesión según lo que declara cada diseño.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { buildAppModel } from '@feel-system/feel-core/gen';
import { scaffoldApp } from '../src/scaffold/index.js';
import { fixtureWorkspace, readyWorkspace } from './helpers.js';

const APPS = ['store', 'shell-edge', 'contract-edge', 'forms-edge', 'live-edge'];
const out = {};
let ws;
let shop;
const modelOf = (root, app) => buildAppModel({ root, appDir: path.join(root, 'specs', app) });
const emit = async (model) => new Map((await scaffoldApp(model, { stack: {} })).map((f) => [f.path, f]));
before(async () => {
  ws = fixtureWorkspace();
  shop = readyWorkspace();
  for (const app of APPS) out[app] = await emit(modelOf(ws, app));
  out.shop = await emit(modelOf(shop, 'shop'));
});
after(() => {
  for (const dir of [ws, shop]) fs.rmSync(dir, { recursive: true, force: true });
});
const text = (app, file) => out[app].get(file)?.content;

test('una ruta por dirección, también la de un modal y una pestaña, y todas con su acceso', () => {
  for (const file of ['index', 'catalog/index', 'catalog/[id]/index', 'catalog/[id]/reviews/index', 'catalog/preview/[id]/index', 'admin/products/new/index', '404', '500']) {
    assert.ok(out.store.has(`src/pages/${file}.astro`), file);
  }
  for (const [app, files] of Object.entries(out)) {
    const table = files.get('src/common/pages.gen.ts').content;
    for (const file of files.keys()) {
      const route = /^src\/pages\/(.*?)\/?index\.astro$/.exec(file);
      if (route) assert.ok(table.includes(`'/${route[1]}':`), `${app}: ${file} no está en la tabla de las guardas`);
    }
  }
  assert.match(text('store', 'src/common/pages.gen.ts'), /const adminProductNew: PageInfo = \{[\s\S]*?access: \{ authenticated: true, roles: \['admin'\], permissions: \['catalog:write'\] \}/);
});

test('routing: la página del diseño para 404 y 500; sin ella, un aviso; y las direcciones antiguas', () => {
  assert.match(text('shell-edge', 'src/pages/404.astro'), /NotFoundPage/);
  assert.match(text('store', 'src/pages/500.astro'), /ServerErrorPage/);
  assert.match(text('store', 'src/pages/404.astro'), /messages\.notFound/);
  assert.match(text('store', 'astro.config.mjs'), /'\/products': \{ status: 302, destination: '\/catalog' \}/);
});

test('sesión con token: solo el servidor lo conoce', () => {
  const session = text('store', 'src/server/session.ts');
  assert.match(session, /authorization: `Bearer \$\{session\}`/);
  assert.match(session, /HttpOnly; SameSite=Lax/);
  assert.match(text('store', 'src/pages/api/[...path].ts'), /withoutToken\(data\)/);
  // En el navegador la sesión es una cookie que renueva otro: ni token ni renovación.
  assert.doesNotMatch(text('store', 'src/common/lib/auth.gen.ts'), /accessToken|onUnauthorized/);
  assert.doesNotMatch(text('store', 'src/common/lib/http.ts'), /refreshing/);
  for (const [file, { content }] of out.store) if (/^src\/(common|modules)\//.test(file)) assert.doesNotMatch(content, /server\/session/, file);
});

test('sesión en una cookie del backend: se adopta y al backend solo llegan las suyas', () => {
  const session = text('shell-edge', 'src/server/session.ts');
  assert.match(session, /getSetCookie\(\)/);
  assert.match(session, /filter\(\(\[name\]\) => !name\.startsWith\(OWN\)\)/);
  assert.doesNotMatch(session, /Bearer|withoutToken/);
});

test('sin auth no hay sesión que guardar, y las guardas siguen', () => {
  for (const app of ['contract-edge', 'forms-edge', 'shop']) {
    assert.equal(out[app].has('src/server/session.ts'), false, app);
    assert.match(text(app, 'src/middleware.ts'), app === 'shop' ? /user: rememberedUser\(request\)/ : /user: null/, app);
    assert.doesNotMatch(text(app, 'src/pages/api/[...path].ts'), /credentials/, app);
  }
  assert.match(text('shop', 'src/server/guards.ts'), /LOGIN_PATH: string \| null = '\/catalog'/);
  // Sin `auth`, quién entró lo dice una cookie: la lee una expresión con su punto escapado.
  assert.ok(text('shop', 'src/server/guards.ts').includes(String.raw`shop\.user=`));
});

test('auth sin me, refresh ni signOut: el usuario es el del login y salir es olvidar', async () => {
  const model = modelOf(ws, 'store');
  const { me: _me, refresh: _refresh, signOut: _signOut, ...auth } = model.auth;
  const files = await emit({ ...model, auth: { ...auth, token: { ...auth.token, storage: 'local' } } });
  const session = files.get('src/server/session.ts').content;
  assert.match(session, /USER_COOKIE/);
  assert.match(session, /Max-Age=2592000/, 'storage: local sobrevive a cerrar el navegador');
  assert.doesNotMatch(session, /function renew|REFRESH/);
  const proxy = files.get('src/pages/api/[...path].ts').content;
  assert.match(proxy, /userCookie\(toUser\(data\), secure\)/);
  assert.match(proxy, /request\.method === 'DELETE'/);
  assert.match(files.get('src/common/hooks/use-sign-out.ts').content, /method: 'DELETE'/);
});

test('nada de la petición se decide al cargar un módulo', () => {
  assert.match(text('store', 'src/common/navigation.gen.ts'), /exists: \(\) =>/);
  assert.match(text('store', 'src/common/navigation.gen.ts'), /export const appTitle = \(\): string =>/);
  assert.match(text('store', 'src/common/lib/format.ts'), /formats\(\)\.currency\.format/);
  assert.doesNotMatch(text('store', 'src/common/lib/format.ts'), /\bLOCALE\b/);
  assert.doesNotMatch(text('store', 'src/common/lib/i18n.ts'), /localStorage|export const LOCALE\b/);
  assert.match(text('store', 'src/common/lib/features.gen.ts'), /isOn = \(feature: Feature\): boolean => enabledFeatures\(\)/);
});

test('cada layout, región y sección lleva su ancla', () => {
  const model = modelOf(ws, 'store');
  const files = [...out.store].filter(([file]) => /-(layout|page)\.astro$|-blocks\.tsx$/.test(file)).map(([, f]) => f.content).join('\n');
  for (const layout of model.layouts) {
    assert.ok(files.includes(`data-feel-layout="${layout.scope}/${layout.name}"`), layout.name);
    for (const region of layout.regions) assert.ok(files.includes(`data-feel-region="${region.id}"`), region.id);
  }
  for (const page of model.pages) for (const section of page.spec.sections) assert.ok(files.includes(`data-feel-section="${section.id}"`), `${page.id}#${section.id}`);
});
