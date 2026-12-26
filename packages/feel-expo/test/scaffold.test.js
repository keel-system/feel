// Lo que feel-expo emite para la fixture `store` de feel-react (E2 de PLAN-FEEL-EXPO.md): rutas de Expo Router por
// grupo de layout, guardas, redirecciones, plataforma nativa en lo compartido, cabeceras y appId.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import YAML from 'yaml';
import { buildAppModel } from '@feel-system/feel-core/gen';
import { fixtureWorkspace } from '../../feel-react/test/helpers.js';
import { scaffoldApp } from '../src/scaffold/index.js';
import { routeFile, routeSegments } from '../src/scaffold/render.js';
import { appIdOf, placeholderAppId } from '../src/lib/stack.js';

const ws = fixtureWorkspace();
const model = buildAppModel({ root: ws, appDir: path.join(ws, 'specs', 'store') });
const files = await scaffoldApp(model, { stack: { appId: 'com.example.store' } });
const byPath = new Map(files.map((f) => [f.path, f]));
const edit = (file, fn) => {
  const data = YAML.parse(fs.readFileSync(file, 'utf8'));
  fn(data);
  fs.writeFileSync(file, YAML.stringify(data));
};
const content = (p) => {
  assert.ok(byPath.has(p), `falta ${p}`);
  return byPath.get(p).content;
};

test('rutas del DSL a archivos de Expo Router', () => {
  assert.deepEqual(routeSegments('/catalog/:id'), ['catalog', '[id]']);
  assert.deepEqual(routeSegments('/'), []);
  assert.equal(routeFile(model.page('catalog/product-detail')), 'src/app/(main)/(catalog)/catalog/[id]/index.tsx');
  assert.equal(routeFile(model.page('storefront/home')), 'src/app/(main)/(storefront)/index.tsx');
  assert.equal(routeFile(model.page('admin/dashboard')), 'src/app/(admin-admin-shell)/(admin)/admin/index.tsx');
});

test('cada página tiene ruta (del generador) y pantalla (del agente)', () => {
  for (const page of model.pages) {
    assert.equal(byPath.get(routeFile(page))?.owner, 'generator', page.id);
    assert.equal(byPath.get(`src/modules/${page.module}/pages/${page.name}/${page.name}-screen.tsx`)?.owner, 'agent', page.id);
  }
});

test('navegación móvil: drawer en main (mobile.navigation de la app), pila en admin-shell', () => {
  const main = content('src/app/(main)/_layout.tsx');
  assert.match(main, /import \{ Drawer \} from 'expo-router\/drawer';/);
  assert.match(main, /<NavigationMenu onNavigate=\{\(\) => props\.navigation\.closeDrawer\(\)\} \/>/);
  const order = [...main.matchAll(/name="\((\w+)\)"/g)].map((m) => m[1]);
  assert.deepEqual(order, ['storefront', 'catalog', 'auth'], 'las entradas primero, en el orden de la navegación');
  // Cada módulo con su pila: la de una entrada empieza en su página y abre el menú; la de auth, desde su primera página.
  const catalog = content('src/app/(main)/(catalog)/_layout.tsx');
  assert.match(catalog, /initialRouteName: 'catalog\/index'/);
  assert.match(catalog, /<Stack\.Screen name="catalog\/index" options=\{\{ headerLeft: \(\{ tintColor \}\) => <DrawerButton/);
  // auth no es una entrada, pero con drawer su pila también abre el menú desde su página de ruta más corta.
  assert.match(content('src/app/(main)/(auth)/_layout.tsx'), /initialRouteName: 'auth\/login\/index'[\s\S]*DrawerButton/);
  assert.match(content('src/app/(admin-admin-shell)/_layout.tsx'), /return <Stack \/>;/);
  assert.ok(!byPath.has('src/app/(admin-admin-shell)/(admin)/_layout.tsx'), 'con pila, el subgrupo del módulo no lleva _layout');
  // Las entradas, con su acceso: el menú oculta Administración a quien no es admin.
  const entries = content('src/common/navigation/navigation.gen.ts');
  assert.match(entries, /admin: \{\n    module: 'admin',\n    label: 'Administración',\n    path: '\/admin',/);
  assert.match(entries, /authenticated: true,\n    roles: \['admin'\],/);
  assert.equal(byPath.get('src/common/navigation/navigation-menu.tsx').owner, 'agent');
  assert.equal(byPath.get('src/common/navigation/drawer-button.tsx').owner, 'generator');
});

test('navegación móvil con mobile.navigation: tabs', async () => {
  const tabsWs = fixtureWorkspace();
  const spec = path.join(tabsWs, 'specs', 'store');
  edit(path.join(spec, 'app.feel.yaml'), (app) => (app.mobile = { navigation: 'tabs' }));
  edit(path.join(spec, 'modules', 'storefront', 'module.feel.yaml'), (m) => (m.navigation.icon = 'storefront'));
  edit(path.join(spec, 'modules', 'catalog', 'module.feel.yaml'), (m) => (m.navigation.icon = 'inventory_2'));
  const tabsModel = buildAppModel({ root: tabsWs, appDir: spec });
  const out = new Map((await scaffoldApp(tabsModel, { stack: {} })).map((f) => [f.path, f.content]));
  const main = out.get('src/app/(main)/_layout.tsx');
  assert.match(main, /<Tabs screenOptions=\{\{ headerShown: false \}\}>/);
  assert.match(main, /name="\(catalog\)"\n        options=\{\{\n          title: ENTRIES\.catalog\.label,\n          tabBarItemStyle: visible\.has\('catalog'\) \? undefined : HIDDEN,/);
  // Nunca href: null (en el SDK 58 la ruta deja de abrirse por su dirección): se oculta el botón y la barra.
  assert.match(main, /<Tabs.Screen name="\(auth\)" options=\{\{ tabBarItemStyle: HIDDEN, tabBarStyle: HIDDEN \}\} \/>/);
  assert.doesNotMatch(main, /^\s+href: /m);
  assert.doesNotMatch(main, /admin/, 'una entrada de otro layout no es pestaña');
  assert.match(out.get('src/app/(main)/(catalog)/_layout.tsx'), /initialRouteName: 'catalog\/index'[\s\S]*<Stack \/>/);
  assert.match(out.get('src/common/navigation/navigation.gen.ts'), /icon: \{ ios: 'shippingbox', android: 'inventory_2', web: 'inventory_2' \}/);
  assert.ok(!out.has('src/common/navigation/navigation-menu.tsx'), 'sin drawer no hay menú');
});

test('las páginas con acceso pasan por la guarda; las públicas no', () => {
  const admin = content('src/app/(admin-admin-shell)/(admin)/admin/index.tsx');
  assert.match(admin, /<Guard access=\{ACCESS\}>/);
  assert.match(admin, /authenticated: true, roles: \['admin'\]/);
  assert.doesNotMatch(content('src/app/(main)/(catalog)/catalog/index.tsx'), /Guard/);
  const guard = content('src/common/navigation/guard.tsx');
  assert.match(guard, /LOGIN_PATH: string \| null = '\/auth\/login'/);
  assert.match(guard, /FORBIDDEN_PATH: string \| null = '\/auth\/forbidden'/);
});

test('las redirecciones del diseño son rutas con Redirect', () => {
  assert.match(content('src/app/products/index.tsx'), /<Redirect href=\{'\/catalog'\} \/>/);
  assert.ok(!byPath.has('src/app/index.tsx'), 'la portada ya es la ruta /');
});

test('lo compartido con feel-react usa el almacenamiento nativo y la cabecera de feel-expo', () => {
  const session = content('src/common/stores/session.store.ts');
  assert.match(session, /import \{ memoryStorage \} from '\.\.\/lib\/storage';/, 'token en sesión: memoria hasta cerrar la app');
  assert.match(content('src/common/stores/cart.store.ts'), /createJSONStorage\(\(\) => appStorage\)/);
  for (const file of files.filter((f) => f.owner === 'generator' && /\.(tsx?|js|cjs|mjs)$/.test(f.path))) {
    // Un script ejecutable lleva antes su shebang.
    assert.match(file.content, /^(#!.*\n)?\/\/ @generated by feel-expo from specs\/store/, file.path);
  }
});

test('nada de la web ni de Vite en el código de la app', () => {
  const WEB = /import\.meta\.env|\blocalStorage\b|\bsessionStorage\b|@tanstack\/react-router|className="[^"]*\bbtn\b|VITE_/;
  for (const file of files.filter((f) => f.path.startsWith('src/') && !f.path.endsWith('mocks.gen.ts'))) {
    // features.gen.ts lee globalThis.localStorage?. para probar una flag en la web (y en la aceptación), y storage.ts guarda
    // la sesión «de la pestaña» en la del navegador cuando corre en la web; en el móvil no existen.
    const code = file.content.replace(/globalThis.(localStorage|sessionStorage)?./g, '');
    assert.doesNotMatch(code, WEB, file.path);
  }
});

test('app.config.ts lleva el appId por variante y eas.json los tres perfiles', () => {
  const config = content('app.config.ts');
  assert.match(config, /const APP_ID = 'com\.example\.store';/);
  assert.match(config, /runtimeVersion: \{ policy: 'appVersion' \}/);
  const eas = JSON.parse(content('eas.json'));
  assert.deepEqual(Object.keys(eas.build), ['development', 'preview', 'production', 'e2e']);
  assert.equal(eas.build.development.developmentClient, true);
  assert.equal(eas.cli.appVersionSource, 'remote');
  assert.equal(byPath.get('eas.json').owner, 'agent', 'eas.json es del usuario (submit, credenciales)');
});

test('el tema sale de los tokens de feel-ui en RGB', () => {
  const tokens = content('src/theme/tokens.ts');
  assert.match(tokens, /'--color-primary': '\d+ \d+ \d+'/);
  assert.match(content('tailwind.config.js'), /'primary': 'rgb\(var\(--color-primary\) \/ <alpha-value>\)'/);
});

test('los docs de Expo llevan los datos de la app', () => {
  const concepts = content('docs/expo/00-concepts.md');
  assert.match(concepts, /com\.example\.store\.dev/);
  assert.doesNotMatch(concepts, /\{\{\w+\}\}/);
});

test('appId: valida el de --app-id y propone uno provisional', () => {
  assert.deepEqual(appIdOf({ option: 'com.acme.store', app: 'store' }), { appId: 'com.acme.store', placeholder: false });
  assert.throws(() => appIdOf({ option: 'store', app: 'store' }), /--app-id store/);
  assert.throws(() => appIdOf({ option: 'com.1acme.store', app: 'store' }), /--app-id/);
  assert.deepEqual(appIdOf({ app: 'my-shop' }), { appId: 'dev.feel.myshop', placeholder: true });
  assert.deepEqual(appIdOf({ saved: placeholderAppId('store'), app: 'store' }), { appId: 'dev.feel.store', placeholder: true });
});

test('movimiento (D19): cada plataforma conserva la suya; solo cambia una página que entra distinto o una app sin transición', async () => {
  const stackOf = async (motion, enter) => {
    const own = fixtureWorkspace();
    edit(path.join(own, 'specs', 'store', 'app.feel.yaml'), (a) => {
      a.motion = motion;
    });
    edit(path.join(own, 'specs', 'store', 'modules', 'catalog', 'pages', 'product-detail.page.feel.yaml'), (p) => {
      if (enter) p.motion = { enter, why: 'x' };
      else delete p.motion;
    });
    const emitted = await scaffoldApp(buildAppModel({ root: own, appDir: path.join(own, 'specs', 'store') }), { stack: { appId: 'com.example.store' } });
    return emitted.find((f) => f.path === 'src/app/(main)/(catalog)/_layout.tsx').content;
  };
  const subtle = { level: 'subtle', why: 'x' };
  assert.doesNotMatch(await stackOf(subtle), /animation/);
  assert.match(await stackOf(subtle, 'fade'), /<Stack\.Screen name="catalog\/\[id\]\/index" options=\{\{ animation: 'fade' \}\} \/>/);
  assert.match(await stackOf(subtle, 'none'), /name="catalog\/\[id\]\/index" options=\{\{ animation: 'none' \}\}/);
  const still = await stackOf({ ...subtle, navigation: 'none' }, 'slide');
  assert.match(still, /<Stack screenOptions=\{\{ animation: 'none' \}\}>/);
  assert.match(still, /name="catalog\/\[id\]\/index" options=\{\{ animation: 'default' \}\}/);
});
