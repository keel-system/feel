// `@feel-system/feel-react/shared` (E1 de PLAN-FEEL-EXPO.md): lo que se comparte con otros generadores React no
// nombra el navegador ni el router, y con la plataforma web emite exactamente lo mismo que feel-react.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { buildAppModel } from '@feel-system/feel-core/gen';
import * as shared from '@feel-system/feel-react/shared';
import * as web from '@feel-system/feel-react/web';
import { scaffoldApp } from '../src/scaffold/index.js';
import { fixtureWorkspace } from './helpers.js';

const ws = fixtureWorkspace();
const model = buildAppModel({ root: ws, appDir: path.join(ws, 'specs', 'store') });

/** Una plataforma nativa de prueba: un almacenamiento propio, importado desde el proyecto. */
const NATIVE = {
  name: 'native',
  storage: (kind, purpose) => ({
    expression: purpose === 'session' ? 'secureStorage' : 'appStorage',
    from: 'src/common/lib/storage.ts',
    kept: kind === 'local' ? 'kept on the device' : 'kept until the app closes'
  })
};

async function sharedFiles(platform) {
  return [
    ...(await shared.apiFiles(model)),
    shared.sessionStoreFile(model, { header: shared.HEADER(model.name), platform }),
    ...shared.stateFiles(model, { platform }),
    shared.conditionsFile(model),
    shared.pagingLibFile(model),
    shared.optimisticLibFile(model),
    shared.recordLibFile(shared.HEADER(model.name))
  ].filter(Boolean);
}

// Lo que no existe fuera del navegador o ata a un router concreto. `mocks.gen.ts` (MSW) corre en Node y en los
// tests de cualquier plataforma.
const WEB_ONLY = /\bwindow\.|\bdocument\.|\blocalStorage\b|\bsessionStorage\b|import\.meta\.env|\bnavigator\.|EventSource|XMLHttpRequest|@tanstack\/react-router|className=/;

test('shared: con una plataforma nativa no queda nada de la web ni del router', async () => {
  const files = await sharedFiles(NATIVE);
  assert.ok(files.length > 10, 'la fixture usa la capa de API, la sesión y el estado');
  for (const file of files) assert.doesNotMatch(file.content, WEB_ONLY, file.path);
});

test('shared: los stores persistidos importan el almacenamiento de la plataforma', async () => {
  const files = await sharedFiles(NATIVE);
  const session = files.find((f) => f.path === shared.SESSION_STORE_FILE).content;
  assert.match(session, /import \{ secureStorage \} from '\.\.\/lib\/storage';/);
  assert.match(session, /createJSONStorage\(\(\) => secureStorage\)/);
  const cart = files.find((f) => f.path === 'src/common/stores/cart.store.ts').content;
  assert.match(cart, /createJSONStorage\(\(\) => appStorage\)/);
  assert.match(cart, /kept on the device/);
});

test('shared: con la plataforma web emite lo mismo que feel-react', async () => {
  const react = new Map((await scaffoldApp(model, { stack: {} })).map((f) => [f.path, f.content]));
  for (const file of shared.rebrand(await sharedFiles(shared.WEB), model.name, 'feel-react')) assert.equal(file.content, react.get(file.path), file.path);
});

test('shared: rebrand cambia solo la cabecera @generated', async () => {
  const files = shared.rebrand(await sharedFiles(NATIVE), model.name, 'feel-expo');
  for (const file of files) {
    assert.ok(file.content.startsWith(shared.HEADER(model.name, 'feel-expo')), file.path);
    assert.doesNotMatch(file.content.split('\n')[0], /feel-react/, file.path);
  }
  const untouched = shared.rebrand([shared.seed('a.ts', 'export {};\n')], model.name, 'feel-expo');
  assert.equal(untouched[0].content, 'export {};\n');
});

// E5: los hooks de página con el router y el archivo de otra plataforma.
const NATIVE_PAGES = {
  ...NATIVE,
  router: {
    module: 'src/common/navigation/router.ts',
    path: (p) => p.replace(/:([A-Za-z_]\w*)/g, '[$1]'),
    routeId: (page) => page.path.replace(/:([A-Za-z_]\w*)/g, '[$1]'),
    childRouteId: (page, child) => child.path.replace(/:([A-Za-z_]\w*)/g, '[$1]')
  },
  file: { type: 'PickedFile', from: 'src/common/sections/section-types.ts', schema: (message, imports) => `${imports.add('src/common/lib/picked-file.ts', 'pickedFile')}(${message ?? ''})` }
};

test('shared: los hooks de página importan el router de la plataforma, no TanStack Router', () => {
  for (const page of model.pages) {
    const { file } = shared.pageHook(model, page, { platform: NATIVE_PAGES });
    assert.doesNotMatch(file.content, /@tanstack\/react-router|\bFile\b(?!s)|z\.instanceof/, file.path);
  }
  const list = shared.pageHook(model, model.page('catalog/product-list'), { platform: NATIVE_PAGES }).file.content;
  assert.match(list, /import \{ getRouteApi, useMatch, useNavigate \} from '\.\.\/\.\.\/\.\.\/\.\.\/common\/navigation\/router';/);
  assert.match(list, /const route = getRouteApi\('\/catalog'\);/);
  assert.match(list, /rowLink: \(row: \(typeof rows\)\[number\]\) => \(\{ to: '\/catalog\/\[id\]' as const, params: \{ id: String\(row\.id\) \} \}\)/);
  const upload = shared.pageHook(model, model.page('admin/product-new'), { platform: NATIVE_PAGES }).file.content;
  assert.match(upload, /upload: \(file: PickedFile, onProgress/);
  assert.match(upload, /import type \{ PickedFile \} from '\.\.\/\.\.\/\.\.\/\.\.\/common\/sections\/section-types';/);
});

test('shared: sin plataforma, pageHook y pageView emiten lo mismo que feel-react', async () => {
  const react = new Map((await scaffoldApp(model, { stack: {} })).map((f) => [f.path, f.content]));
  for (const page of model.pages) {
    const { file, hooks } = shared.pageHook(model, page);
    assert.equal(file.content, react.get(file.path), file.path);
    const view = shared.pageView(model, page, hooks);
    assert.equal(view.content, react.get(view.path), view.path);
  }
  for (const file of shared.rebrand(shared.pageSupportFiles(model), model.name, 'feel-react')) assert.equal(file.content, react.get(file.path), file.path);
});

// Otra plataforma web (páginas servidas): las mismas vistas, con su router.
test('web: las vistas toman el Link del router de la plataforma y conservan sus anclas', () => {
  const platform = { ...shared.WEB, router: { ...NATIVE_PAGES.router, module: 'src/common/navigation/router.tsx' } };
  let links = 0;
  for (const page of model.pages) {
    const { hooks } = shared.pageHook(model, page, { platform });
    const view = shared.pageView(model, page, hooks, { platform }).content;
    assert.doesNotMatch(view, /@tanstack\/react-router/, page.id);
    assert.match(view, /data-feel-section=/, page.id);
    if (/import \{ Link \} from '\.\.\/\.\.\/\.\.\/\.\.\/common\/navigation\/router';/.test(view)) links++;
  }
  assert.ok(links > 0, 'alguna página enlaza');
});

test('web: los componentes y las secciones no dependen del router', () => {
  for (const file of [...web.commonFiles(model), ...web.sectionFiles()]) assert.doesNotMatch(file.content, /@tanstack\/react-router/, file.path);
});

test('la página de / con subrutas lleva una ruta sin dirección, y sus hijas cuelgan de ella', () => {
  const { routeId, childRouteId } = shared.TANSTACK_ROUTER;
  const home = (layout, route) => ({ path: '/', module: 'shop', name: 'home', layout, spec: { modals: route ? [{ id: 'm', route }] : [] } });
  const main = { scope: 'app', name: 'main' };
  assert.equal(routeId(home(main, 'product/:id')), '/layout-app-main/page-shop-home');
  assert.equal(childRouteId(home(main, 'product/:id'), { segment: 'product/:id' }), '/layout-app-main/page-shop-home/product/$id');
  assert.equal(routeId(home(null, 'cart')), '/page-shop-home');
  assert.equal(routeId(home(main, null)), '/layout-app-main/', 'sin subrutas, su dirección de siempre');
});
