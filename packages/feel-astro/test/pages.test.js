// Las páginas: qué lee el servidor, qué bloque lleva JavaScript y cómo llegan los datos al navegador.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { buildAppModel } from '@feel-system/feel-core/gen';
import { scaffoldApp } from '../src/scaffold/index.js';
import { blocksOf } from '../src/scaffold/blocks.js';
import { fixtureWorkspace } from './helpers.js';

let ws;
let model;
let files;
const emit = async (m) => new Map((await scaffoldApp(m, { stack: {} })).map((f) => [f.path, f.content]));
before(async () => {
  ws = fixtureWorkspace();
  model = buildAppModel({ root: ws, appDir: path.join(ws, 'specs', 'store') });
  files = await emit(model);
});
after(() => fs.rmSync(ws, { recursive: true, force: true }));

const DIR = (module, page) => `src/modules/${module}/pages/${page}`;
/** El modelo con la página `id` cambiada; la fixture no se toca. */
const withPage = (id, change) => ({
  ...model,
  pages: model.pages.map((page) => {
    if (page.id !== id) return page;
    const spec = structuredClone(page.spec);
    change(spec);
    return { ...page, spec };
  }),
  page: undefined
});
/** `model.page(id)` busca en las páginas del modelo cambiado. */
const changed = (id, change) => {
  const m = withPage(id, change);
  m.page = (ref) => m.pages.find((p) => p.id === ref) ?? null;
  return m;
};

test('el servidor lee lo que la página enseña, con su flag; y un 403 va a la página de prohibido', () => {
  const read = files.get(`${DIR('storefront', 'home')}/read-home.gen.ts`);
  assert.match(read, /client\.query\(getCatalogStatsQuery\(\)\)/);
  assert.match(read, /isOn\('reviews'\) \? \[client\.query\(listLatestReviewsQuery\(\)\)\] : \[\]/);
  assert.match(files.get('src/pages/catalog/index.astro'), /if \(forbidden\) return Astro\.redirect\('\/auth\/forbidden'\);/);
});

test('lo que un visitante no ve no se pide por él; lo que solo sabe el navegador, tampoco', async () => {
  const at = `${DIR('storefront', 'home')}/read-home.gen.ts`;
  const session = await emit(changed('storefront/home', (spec) => (spec.sections[1].visible = { when: 'session.roles', has: 'admin' })));
  assert.match(session.get(at), /requestContext\(\)\?\.user \?\? null/);
  assert.match(session.get(at), /\? \[client\.query\(getCatalogStatsQuery\(\)\)\] : \[\]/);
});

test('el título y la miga de un registro salen de la lectura', () => {
  const route = files.get('src/pages/admin/products/[id]/edit/index.astro');
  assert.match(route, /const \{ title, crumb, forbidden \} = await readProductEdit\(Astro\.url\)/);
  assert.match(route, /<Document title=\{title\}>/);
  assert.match(route, /<PageHead client:load \/>/);
});

test('solo lleva JavaScript el bloque que responde en el navegador', () => {
  const home = files.get(`${DIR('storefront', 'home')}/home-page.astro`);
  assert.match(home, /^ {2}<WelcomeBlock \/>$/m);
  assert.match(home, /<FeaturedBlock client:load \/>/, 'pagina: responde');
  assert.match(home, /\{failed \? <HighlightsBlock client:load \/> : <HighlightsBlock \/>\}/, 'si su lectura falla, hace falta Reintentar');
  // Un formulario o una mutación en la página pueden cambiar lo leído: entonces ningún bloque con datos es solo HTML.
  for (const page of model.pages) {
    const blocks = blocksOf(model, page);
    if ((page.spec.sections ?? []).some((s) => s.type === 'form' && s.operation)) assert.ok(blocks.every((b) => !b.html || !b.reads), page.id);
  }
});

test('un modal local vive en la isla de la sección que lo abre; uno con dirección, en la suya; ninguno se pierde', () => {
  const blocks = files.get(`${DIR('catalog', 'product-list')}/product-list-blocks.tsx`);
  assert.match(blocks, /function ProductsView\(\) \{[\s\S]*?open=\{modal === 'quick-create'\}[\s\S]*?\n\}\n/);
  assert.match(blocks, /export const PreviewModalBlock = island\(PreviewModalView\)/);
  for (const page of model.pages) {
    const placed = blocksOf(model, page).flatMap((b) => [...b.modals, ...(b.routedModal ? [b.routedModal] : [])].map((m) => m.id));
    for (const modal of page.spec.modals ?? []) assert.ok(placed.includes(modal.id), `${page.id}: ${modal.id}`);
  }
});

test('los datos viajan una vez, escapados, y en el servidor cada petición lleva su sesión', () => {
  assert.equal(files.get('src/common/layouts/document.astro').split('set:html={pageStart()}').length, 2);
  assert.ok(files.get('src/common/lib/page-data.ts').includes(String.raw`.replace(/</g, '\\u003c')`));
  assert.match(files.get('src/common/lib/http.ts'), /requestContext\(\)\?\.credentials/);
  for (const [file, content] of files) if (/\.(astro|tsx?)$/.test(file)) assert.doesNotMatch(String(content), /boot=\{/, file);
});

test('la aceptación es la derivada del diseño, contra la app compilada y por el proxy', () => {
  assert.ok([...files.keys()].filter((f) => f.endsWith('.accept.gen.ts')).length > 5);
  assert.match(files.get('playwright.config.ts'), /astro build --outDir dist-accept/);
  assert.match(files.get('accept/adapter.ts'), /store\.session/);
  assert.ok(files.has('accept/mock-server.mjs'));
});

test('las imágenes de los ejemplos de los contratos se sirven en desarrollo y en la aceptación, sin publicarse', async () => {
  assert.equal(files.has('astro.feel-media.mjs'), false, 'sin imágenes no hay integración');
  const source = path.join(ws, 'foto.png');
  fs.writeFileSync(source, 'png');
  const media = await emit({ ...model, media: [{ service: 'catalog', file: 'foto.png', source, url: '/feel-media/catalog/foto.png' }] });
  assert.ok(media.has('mocks/feel-media/catalog/foto.png'));
  assert.match(media.get('astro.config.mjs'), /integrations: \[react\(\), feelMedia\(\)\]/);
  assert.match(media.get('astro.feel-media.mjs'), /FEEL_MEDIA === 'true'/);
  assert.match(media.get('playwright.config.ts'), /FEEL_MEDIA: 'true'/);
});

test('las acciones de un layout: con su lógica generada, isla solo si algo responde en el navegador', async () => {
  const at = structuredClone(model.layouts.find((l) => l.name === 'main'));
  at.regions.find((r) => r.id === 'header').actions = [{ id: 'cart', label: 'Carrito', kind: 'navigate', to: 'catalog/product-list', badge: 'state.cart.items.length' }];
  at.regions.find((r) => r.id === 'footer').actions = [{ id: 'list', label: 'Catálogo', kind: 'navigate', to: 'catalog/product-list' }];
  const actions = (id) => ({ [id === 'cart' ? 'header' : 'footer']: { actions: { [id]: { label: id } } } });
  const texts = (base) => ({ ...base, app: { ...base.app, layouts: { main: { ...actions('cart'), ...actions('list') } } } });
  const out = await emit({ ...model, layouts: model.layouts.map((l) => (l.name === 'main' ? at : l)), texts: texts(model.texts), textsIn: (locale) => texts(model.textsIn(locale)) });
  const astro = out.get('src/common/layouts/main-layout.astro');
  assert.match(astro, /<HeaderActions client:load \/>\n\s*<\/header>/);
  assert.match(astro, /<FooterActions \/>\n\s*<\/footer>/);
  assert.match(out.get('src/common/layouts/use-main-layout.gen.ts'), /badge: cartState\.items\.length/);
  assert.match(out.get('src/common/layouts/main-layout-actions.tsx'), /export const HeaderActions = island\(function HeaderActions/);
});
