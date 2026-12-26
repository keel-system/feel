// DSL 0.2, feature flags y analítica (D10): features en la app; feature y track en páginas, secciones y acciones.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { loadApp } from '../src/lib/app.js';
import { validateApp } from '../src/lib/validate-app.js';
import { acceptanceFiles, acceptancePlan, buildAppModel, declaredFeatures, designSnapshot, diffDesign, featureShows, trackOf, withFeatures } from '../src/gen/index.js';
import { appDir, editYaml, feel, pageFile, workspace, writeYamlFile } from './helpers.js';

const run = (ws) => validateApp(loadApp(appDir(ws)), { root: ws });
const messages = (items, id) => items.filter((i) => i.id === id).map((i) => i.message);
const manifest = (ws) => path.join(appDir(ws), 'app.feel.yaml');

const CONTRACT = `openapi: 3.1.0
info: { title: catalog, version: 1.0.0 }
paths:
  /products:
    get: { operationId: listProducts, responses: { "200": { description: ok, content: { application/json: { schema: { type: array, items: { $ref: "#/components/schemas/Product" } }, example: [{ id: p-1, name: Desk lamp }] } } } } }
components:
  schemas:
    Product: { type: object, properties: { id: { type: string }, name: { type: string } } }
`;

const LIST = {
  page: 'product-list',
  title: 'Productos',
  status: 'ready',
  route: '/',
  track: { event: 'list_viewed', props: { source: 'menu' } },
  sections: [
    {
      id: 'products',
      type: 'table',
      title: 'Todos los productos',
      operation: 'catalog.listProducts',
      columns: [{ field: 'name', label: 'Nombre' }],
      actions: [{ label: 'Pagar', kind: 'navigate', to: 'catalog/checkout', feature: 'new-checkout', track: 'checkout_started' }],
      rowActions: [
        { label: 'Ver', kind: 'navigate', to: 'catalog/checkout', track: { event: 'product_opened', props: { id: 'item.id', from: 'list' } } },
        { label: 'Vista clásica', kind: 'navigate', to: 'catalog/checkout', feature: { not: 'new-checkout' } }
      ]
    },
    { id: 'promo', type: 'content', title: 'Promoción', content: 'Rebajas', feature: 'promo', track: 'promo_seen' }
  ]
};

const FEATURES = ['new-checkout', { id: 'promo', description: 'El banner de rebajas', default: true }, 'beta-checkout'];

function featuresWorkspace({ features = FEATURES, list = LIST } = {}) {
  const ws = workspace();
  fs.writeFileSync(path.join(ws, 'contracts', 'catalog', 'openapi.yaml'), CONTRACT);
  const { status, out } = feel(ws, 'add', 'page', 'catalog/checkout', '--route', '/checkout');
  assert.equal(status, 0, out);
  editYaml(manifest(ws), (data) => {
    data.features = features;
  });
  writeYamlFile(pageFile(ws, 'catalog', 'product-list'), list);
  editYaml(pageFile(ws, 'catalog', 'checkout'), (data) => {
    data.title = 'Pago';
    data.feature = 'beta-checkout';
  });
  return ws;
}

test('flags declaradas, lo que se ve con ellas y el evento de cada sitio', () => {
  const features = declaredFeatures({ features: FEATURES });
  assert.deepEqual(features.map((f) => [f.id, f.default]), [['new-checkout', false], ['promo', true], ['beta-checkout', false]]);
  const on = new Set(['promo']);
  assert.equal(featureShows(LIST.sections[0].actions[0], on), false);
  assert.equal(featureShows(LIST.sections[0].rowActions[1], on), true);
  const spec = withFeatures(LIST, on);
  assert.deepEqual(spec.sections[0].actions, []);
  assert.deepEqual(spec.sections[0].rowActions.map((a) => a.label), ['Ver', 'Vista clásica']);
  assert.deepEqual(withFeatures(LIST, new Set(['new-checkout'])).sections.map((s) => s.id), ['products']);
  assert.deepEqual(trackOf(LIST.sections[0].actions[0]), { event: 'checkout_started', props: {} });
});

test('valida; REF-FEATURE, CHK-FEATURE, CHK-TRACK-DUP y REF-EXPR en props', () => {
  assert.deepEqual(run(featuresWorkspace()).errors, []);
  const list = structuredClone(LIST);
  list.sections[0].actions.push({ label: 'Otra', kind: 'navigate', to: 'catalog/checkout', feature: 'nope', track: { event: 'checkout_started', props: { total: 'form.total' } } });
  const report = run(featuresWorkspace({ features: [...FEATURES, 'new-checkout', 'unused'], list }));
  assert.deepEqual(messages(report.errors, 'REF-FEATURE'), ['sections.products.actions.Otra.feature: «nope» no está en features de la app']);
  assert.ok(messages(report.errors, 'REF-EXPR').some((m) => m.startsWith('sections.products.actions.Otra.track.props.total: «form.total»')), JSON.stringify(report.errors));
  assert.deepEqual(messages(report.errors, 'CHK-FEATURE'), ['features: «new-checkout» está dos veces']);
  assert.deepEqual(messages(report.warnings, 'CHK-FEATURE'), ['features: «unused» no la usa ninguna página, sección ni acción']);
  assert.deepEqual(messages(report.warnings, 'CHK-TRACK-DUP'), [
    'sections.products.actions.Otra.track: «checkout_started» lleva props (total) y en sections.products.actions.Pagar.track (ninguna): un evento, una forma'
  ]);
});

test('evolución: cambiar las flags cambia la app', () => {
  const ws = featuresWorkspace();
  const before = designSnapshot(buildAppModel({ root: ws, appDir: appDir(ws) }));
  editYaml(manifest(ws), (data) => {
    data.features[0] = { id: 'new-checkout', default: true };
  });
  assert.equal(diffDesign(before, designSnapshot(buildAppModel({ root: ws, appDir: appDir(ws) }))).app, true);
});

test('aceptación: con las flags de por defecto, al revés y los eventos registrados', () => {
  const ws = featuresWorkspace();
  const model = buildAppModel({ root: ws, appDir: appDir(ws) });
  const plans = acceptancePlan(model);
  const list = plans.find((p) => p.page === 'catalog/product-list');
  const byTitle = (title) => list.cases.find((c) => c.title === title);
  const titles = list.cases.map((c) => c.title).join('\n');
  assert.ok(!list.cases[0].steps.some((s) => s.text === 'Pagar'), titles);
  assert.equal(list.cases[0].features, undefined);
  assert.deepEqual(byTitle('con «new-checkout» encendida «Pagar» se ve')?.features, ['new-checkout', 'promo'], titles);
  assert.deepEqual(byTitle('con «new-checkout» encendida «Pagar» se ve').steps.slice(1), [{ text: 'Pagar', scope: 'page' }]);
  assert.deepEqual(byTitle('con «new-checkout» encendida «Vista clásica» no se ve').steps.slice(1), [{ gone: 'Vista clásica' }]);
  assert.deepEqual(byTitle('con «promo» apagada «promo» no se ve').steps.slice(1), [{ gone: 'Promoción' }]);
  assert.deepEqual(byTitle('entrar registra «list_viewed»').steps.slice(1), [{ tracked: 'list_viewed', props: { source: 'menu' } }]);
  assert.deepEqual(byTitle('«promo» registra «promo_seen» al verse').steps.slice(1), [{ tracked: 'promo_seen', props: {} }]);
  assert.deepEqual(byTitle('«Ver» registra «product_opened»').steps.slice(1), [
    { press: 'Ver', scope: 'page', row: true },
    { tracked: 'product_opened', props: { id: 'p-1', from: 'list' } }
  ]);

  // Una página con su flag apagada por defecto se prueba encendida, y apagada no existe.
  const checkout = plans.find((p) => p.page === 'catalog/checkout');
  assert.ok(checkout.cases.filter((c) => !c.title.startsWith('con «')).every((c) => c.features?.join() === 'beta-checkout,promo'), JSON.stringify(checkout.cases));
  assert.deepEqual(checkout.cases.find((c) => c.title === 'con «beta-checkout» apagada la página no existe')?.features, ['promo']);

  const files = acceptanceFiles(model);
  const code = files.find((f) => f.path.endsWith('product-list.accept.gen.ts')).content;
  assert.match(code, /await features\(page, \["new-checkout","promo"\]\);/);
  assert.match(code, /await recordTracking\(page\);/);
  assert.ok(code.includes('await expect.poll(() => tracked(page)).toContainEqual(expect.objectContaining({ event: "list_viewed", props: expect.objectContaining({"source":"menu"}) }));'), code);
  const support = files.find((f) => f.path.endsWith('feel.gen.ts')).content;
  assert.ok(support.includes(`localStorage.setItem("shop.features", value)`), support);
  // Una app servida decide sus flags por petición: la prueba las manda en una cookie.
  const served = acceptanceFiles(model, { served: { api: '/api', origin: 'http://localhost:4317' } }).find((f) => f.path.endsWith('feel.gen.ts')).content;
  assert.ok(served.includes(`addCookies([{ name: "shop.features", value: ids.join('.'), url: "http://localhost:4317" }])`), served);
  assert.doesNotMatch(served, /localStorage/);
  assert.ok(support.includes(`window.addEventListener(name, (event) => store.__feelTracked.push((event as CustomEvent).detail));`), support);
});
