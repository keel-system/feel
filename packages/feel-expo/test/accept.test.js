// Aceptación web de feel-expo (E6 de PLAN-FEEL-EXPO.md): las pruebas neutrales de feel-core escritas con el dialecto
// del móvil (tarjetas, hojas de opciones, selector de archivos, sin migas), el adaptador y la configuración de Playwright.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { acceptanceFiles, acceptancePlan, buildAppModel } from '@feel-system/feel-core/gen';
import { fixtureWorkspace } from '../../feel-react/test/helpers.js';
import { scaffoldApp } from '../src/scaffold/index.js';
import { MOBILE_DIALECT, PHONE } from '../src/scaffold/accept.js';

const ws = fixtureWorkspace();
const model = buildAppModel({ root: ws, appDir: path.join(ws, 'specs', 'store') });
const files = await scaffoldApp(model, { stack: { appId: 'com.example.store' } });
const byPath = new Map(files.map((f) => [f.path, f]));
const content = (p) => {
  assert.ok(byPath.has(p), `falta ${p}`);
  return byPath.get(p).content;
};

test('la aceptación es del generador: pruebas neutrales, adaptador, Playwright y el servidor de la web exportada', () => {
  for (const p of ['accept/feel.gen.ts', 'accept/adapter.ts', 'accept/mock-server.mjs', 'accept/mocks.gen.json', 'accept/web-server.mjs', 'playwright.config.ts', 'tsconfig.accept.json', 'accept/catalog/product-list.accept.gen.ts']) {
    assert.equal(byPath.get(p)?.owner, 'generator', p);
  }
  const config = content('playwright.config.ts');
  assert.match(config, /expo export -p web --output-dir dist-accept/);
  assert.match(config, new RegExp(`width: ${PHONE.width}`));
  assert.match(config, /EXPO_PUBLIC_API_MOCKS: 'false'/);
  const pkg = JSON.parse(content('package.json'));
  assert.equal(pkg.scripts.accept, 'playwright test --project=acceptance');
  assert.match(pkg.scripts.typecheck, /tsc --noEmit -p tsconfig\.accept\.json/);
  assert.ok(pkg.devDependencies['@playwright/test'] && pkg.devDependencies['@types/node']);
  // Las pruebas corren en Node: el tsconfig de la app no las mira y el suyo cambia expo-localization por un sustituto.
  assert.ok(JSON.parse(content('tsconfig.json')).exclude.includes('accept'));
  assert.deepEqual(JSON.parse(content('tsconfig.accept.json')).compilerOptions.paths, { 'expo-localization': ['./accept/stubs/expo-localization.ts'] });
  assert.match(content('accept/stubs/expo-localization.ts'), /languageTag: 'es'/);
});

test('el adaptador entra con la sesión donde la guarda la app en la web y cambia el idioma del teléfono', () => {
  const adapter = content('accept/adapter.ts');
  // persist: session → memoryStorage, que en la web es la sesión del navegador.
  assert.match(adapter, /sessionStorage\.setItem\(key, value\), \["store\.session"/);
  assert.match(content('src/common/lib/storage.ts'), /Platform\.OS === 'web'\s*\?\s*\{\s*getItem: \(name\) => globalThis\.sessionStorage/);
  assert.match(adapter, /export async function chooseLocale[\s\S]*navigator, 'languages'/);
  assert.match(adapter, /labels = \{[^}]*done: messages\.done, loadMore: messages\.loadMore/);
  for (const helper of ['column', 'pickFirst', 'pickNext', 'chooseOption', 'pickSearched', 'expectEmpty']) assert.match(adapter, new RegExp(`export (async function|const) ${helper}\\b`), helper);
});

test('el dialecto móvil: tarjetas, hojas de opciones, selector de archivos y sin migas ni título de pestaña', () => {
  const list = content('accept/catalog/product-list.accept.gen.ts');
  assert.doesNotMatch(list, /getByRole\('(columnheader|cell|row)'/);
  assert.match(list, /getByRole\('listitem'\)\.filter\(\{ hasText: "Desk lamp" \}\)\.first\(\)\.getByRole\('checkbox'\)\.click\(\)/);
  assert.match(list, /await pickSearched\(field\(dialog\(page\), /);
  assert.match(list, /from '\.\.\/adapter';/);
  const edit = content('accept/admin/product-edit.accept.gen.ts');
  assert.match(edit, /await pickNext\(field\(page, "Categoría"\)\);/);
  assert.match(edit, /await expectEmpty\(field\(page, "Subcategoría"\)\);/);
  const created = content('accept/admin/product-new.accept.gen.ts');
  assert.match(created, /waitForEvent\('filechooser'\)\.then\(\(chooser\) => chooser\.setFiles\(\{ name: "prueba\.png", mimeType: "image\/png"/);
  assert.doesNotMatch(created, /setInputFiles/);
  const all = files.filter((f) => f.path.endsWith('.accept.gen.ts')).map((f) => f.content).join('\n');
  assert.doesNotMatch(all, /labels\.breadcrumbs|toHaveTitle|locator\('html'\)/);
  assert.match(all, /heading', \{ level: 1, name: "Panel" \}\)\.filter\(\{ visible: true \}\)\.first\(\)/);
  // Los de las migas y los de uso real de un navegador (`web`) no se generan; el resto, todos.
  const plans = acceptancePlan(model);
  const crumbs = plans.flatMap((p) => p.cases).filter((c) => c.web || MOBILE_DIALECT.skipCase(c));
  assert.ok(crumbs.length > 0);
  const cases = (all.match(/^ {2}test\(/gm) ?? []).length;
  assert.equal(cases, plans.flatMap((p) => p.cases).length - crumbs.length);
});

test('las capturas para la revisión de diseño, al ancho de un teléfono', () => {
  assert.match(content('accept/design-screens.gen.ts'), new RegExp(`FEEL_SCREEN_WIDTH \\?\\? ${PHONE.width}\\)`));
  assert.equal(JSON.parse(content('accept/design-screens.gen.json')).width.default, PHONE.width);
});

test('sin dialecto, feel-core escribe la aceptación de la web', () => {
  const web = acceptanceFiles(model).find((f) => f.path === 'accept/catalog/product-list.accept.gen.ts').content;
  assert.match(web, /getByRole\('columnheader'/);
});

test('la página que registra un evento lo hace al verse y el modal con route es un diálogo', () => {
  const detail = content('src/app/(main)/(catalog)/catalog/[id]/index.tsx');
  assert.match(detail, /useTrackOnce\('product_viewed', \{ id: params\['id'\] \}\)/);
  assert.match(detail, /<Entered \/>/);
  assert.match(content('src/app/(main)/(catalog)/catalog/preview/[id]/index.tsx'), /<View role="dialog" aria-label="Vista rápida" className="flex-1">/);
});

test('salir de un formulario con cambios pregunta también al abrir otra pantalla encima', () => {
  const router = content('src/common/navigation/router.ts');
  assert.match(router, /async function leave\(path: string, move: \(\) => void\)/);
  assert.match(router, /blockers\.add\(ask\)/);
  assert.match(router, /await leave\(path, \(\) => \(options\.replace \? router\.replace\(href\) : router\.push\(href\)\)\)/);
});

test('sin conexión: el aviso y las lecturas leen el mismo onlineManager (NetInfo solo en el teléfono)', () => {
  assert.match(content('src/common/hooks/use-online.ts'), /useSyncExternalStore\(onlineManager\.subscribe/);
  assert.match(content('src/common/lib/query-client.ts'), /if \(Platform\.OS !== 'web'\) \{\n {2}onlineManager\.setEventListener/);
});

test('Maestro: flujos contra el build de preview, entrando por el formulario de login', () => {
  const flows = files.filter((f) => f.path.startsWith('.maestro/') && f.path.endsWith('.yaml') && !f.path.endsWith('config.yaml'));
  assert.ok(flows.length > 40);
  assert.ok(flows.every((f) => f.owner === 'generator' && f.content.startsWith('# @generated by feel-expo')));
  const edit = flows.find((f) => f.path.startsWith('.maestro/admin/product-edit/01-'));
  assert.match(edit.content, /appId: com\.example\.store\.preview/);
  assert.match(edit.content, /- openLink: "store-preview:\/\/auth\/login"[\s\S]*- tapOn: "Entrar"[\s\S]*- openLink: "store-preview:\/\/admin\/products\/1\/edit"/);
  assert.match(edit.content, /ACTION: session\n {6}BODY: "\{\\"roles\\":\[\\"admin\\"\]/);
  const readme = content('.maestro/README.md');
  assert.match(readme, /## |These cases stay in the web acceptance only/);
  assert.match(readme, /`catalog\/product-list` — «Exportar» descarga el archivo: una descarga/);
  assert.equal(JSON.parse(content('package.json')).scripts['accept:native'], 'maestro test .maestro');
});
