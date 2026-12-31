// DSL 0.2, idiomas (D7): i18n en el manifiesto, el árbol de textos, las traducciones y `feel i18n extract`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { loadApp } from '../src/lib/app.js';
import { validateApp } from '../src/lib/validate-app.js';
import { acceptanceFiles, acceptancePlan, actionTextKeys, appTexts, buildAppModel, designSnapshot, localizeTexts, mergeTranslation, translationGaps } from '../src/gen/index.js';
import { appDir, editYaml, feel, pageFile, readYamlFile, workspace, writeYamlFile } from './helpers.js';

const run = (ws, options = {}) => validateApp(loadApp(appDir(ws)), { root: ws, ...options });
const messages = (items, id) => items.filter((i) => i.id === id).map((i) => i.message);
const manifest = (ws) => path.join(appDir(ws), 'app.feel.yaml');
const translation = (ws, locale) => path.join(appDir(ws), 'i18n', `${locale}.yaml`);

const LIST = {
  page: 'product-list',
  title: 'Productos',
  status: 'draft',
  route: '/',
  document: { title: 'Lista {query.q}' },
  params: [{ name: 'q', in: 'query' }],
  sections: [
    {
      id: 'products',
      type: 'table',
      operation: 'catalog.listProducts',
      columns: [{ field: 'name', label: 'Nombre' }, { field: 'price', label: 'Precio', format: 'currency' }],
      empty: 'Sin productos',
      rowActions: [
        { label: 'Borrar', kind: 'operation', operation: 'catalog.deleteProduct', confirm: '¿Borrar?', on: { success: { toast: 'Borrado' } } },
        { label: 'Ver', kind: 'navigate', to: 'catalog/product-list' }
      ]
    }
  ]
};

/** Una app con la lista de productos y, si se pide, i18n en es y en. */
function shop({ i18n = { default: 'es', locales: ['es', 'en'], currency: 'EUR' } } = {}) {
  const ws = workspace();
  writeYamlFile(pageFile(ws, 'catalog', 'product-list'), LIST);
  editYaml(manifest(ws), (data) => {
    data.routing.home = 'catalog/product-list';
    if (i18n) data.i18n = i18n;
  });
  return ws;
}

test('textos: árbol neutral con claves del spec y de las acciones', () => {
  const ws = shop();
  const texts = appTexts(loadApp(appDir(ws)));
  assert.equal(texts.app.title, 'Shop');
  const page = texts.modules.catalog.pages['product-list'];
  assert.equal(page.title, 'Productos');
  assert.equal(page.document, 'Lista {query.q}');
  assert.deepEqual(page.sections.products.columns, { name: 'Nombre', price: 'Precio' });
  assert.deepEqual(Object.keys(page.sections.products.rowActions), ['delete-product', 'go-product-list']);
  assert.deepEqual(page.sections.products.rowActions['delete-product'], { label: 'Borrar', confirm: '¿Borrar?', success: { toast: 'Borrado' } });
  assert.deepEqual(actionTextKeys([{ kind: 'submit' }, { kind: 'submit' }, { kind: 'signOut' }]), ['submit', 'submit-2', 'sign-out']);
});

test('textos: traducir, lo que falta y lo que sobra', () => {
  const texts = { app: { title: 'Tienda', document: '{page} · Tienda' }, modules: { m: { title: 'Módulo', pages: {} } } };
  const t = { app: { title: 'Shop', document: '{page} · {app}' }, modules: { m: { title: '', old: 'x' } }, gone: 'y' };
  assert.deepEqual(localizeTexts(texts, t).app, { title: 'Shop', document: '{page} · {app}' });
  assert.equal(localizeTexts(texts, t).modules.m.title, 'Módulo', 'un texto vacío sale en el idioma por defecto');
  const gaps = translationGaps(texts, t);
  assert.deepEqual(gaps.missing, ['modules.m.title']);
  assert.deepEqual(gaps.extra.sort(), ['gone', 'modules.m.old']);
  assert.deepEqual(gaps.placeholders, ['app.document']);
  assert.deepEqual(mergeTranslation(texts, t), { app: { title: 'Shop', document: '{page} · {app}' }, modules: { m: { title: null, pages: {} } } });
});

test('validación: sin traducción es pendiente (OBL-I18N-MISSING) y bloquea con --ready', () => {
  const ws = shop();
  assert.match(messages(run(ws).pending, 'OBL-I18N-MISSING')[0], /«en» no tiene traducción/);
  assert.ok(run(ws, { ready: true }).errors.some((e) => e.id === 'OBL-I18N-MISSING'));
  // Con la traducción completa, nada.
  const texts = appTexts(loadApp(appDir(ws)));
  const english = JSON.parse(JSON.stringify(texts, (key, value) => (typeof value === 'string' ? `${value} (en)` : value)));
  writeYamlFile(translation(ws, 'en'), english);
  const report = run(ws);
  assert.deepEqual([...report.pending, ...report.errors, ...report.warnings].filter((i) => i.id.includes('I18N')), []);
  // Un texto sin traducir, una clave de más y un marcador que el original no tiene.
  english.modules.catalog.pages['product-list'].title = null;
  english.modules.catalog.pages['product-list'].document = 'List {query.term}';
  english.modules.catalog.extra = 'x';
  writeYamlFile(translation(ws, 'en'), english);
  const after = run(ws);
  assert.match(messages(after.pending, 'OBL-I18N-MISSING')[0], /faltan 1 textos por traducir \(modules\.catalog\.pages\.product-list\.title\)/);
  assert.match(messages(after.warnings, 'CHK-I18N')[0], /1 claves que el diseño ya no tiene \(modules\.catalog\.extra\)/);
  assert.match(messages(after.errors, 'CHK-I18N')[0], /document: usa un \{marcador\}/);
});

test('validación: idioma por defecto fuera de locales, traducciones sin uso y moneda (CHK-I18N, OBL-I18N-CURRENCY)', () => {
  const ws = shop({ i18n: { default: 'es', locales: ['en'] } });
  assert.match(messages(run(ws).errors, 'CHK-I18N')[0], /«es» no está en i18n\.locales/);
  assert.match(messages(run(ws).pending, 'OBL-I18N-CURRENCY')[0], /declara i18n\.currency/);
  writeYamlFile(translation(ws, 'fr'), { app: { title: 'Boutique' } });
  assert.ok(messages(run(ws).warnings, 'CHK-I18N').some((m) => /«fr» no está en i18n\.locales/.test(m)));

  const plain = shop({ i18n: null });
  writeYamlFile(translation(plain, 'en'), { app: { title: 'Shop' } });
  assert.match(messages(run(plain).warnings, 'CHK-I18N')[0], /no declara i18n/);
  // El schema: una etiqueta de idioma y una moneda ISO.
  editYaml(manifest(plain), (data) => (data.i18n = { default: 'Spanish', currency: 'euro' }));
  assert.ok(run(plain).errors.filter((e) => e.id === 'SCHEMA').length >= 2);
});

test('feel i18n extract: deja la traducción con la forma del diseño y conserva lo traducido', () => {
  const ws = shop();
  const first = feel(ws, 'i18n', 'extract');
  assert.equal(first.status, 0, first.out);
  assert.match(first.out, /specs\/shop\/i18n\/en\.yaml \(\d+ por traducir\)/);
  const text = fs.readFileSync(translation(ws, 'en'), 'utf8');
  assert.match(text, /title: # Productos/, 'lo que falta, vacío y con su original al lado');
  editYaml(translation(ws, 'en'), (data) => {
    data.modules.catalog.pages['product-list'].title = 'Products';
    data.modules.catalog.gone = 'x';
  });
  const second = feel(ws, 'i18n', 'extract', '--locale', 'en');
  assert.match(second.out, /1 quitadas/);
  const data = readYamlFile(translation(ws, 'en'));
  assert.equal(data.modules.catalog.pages['product-list'].title, 'Products');
  assert.equal(data.modules.catalog.gone, undefined);
  assert.equal(data.modules.catalog.pages['product-list'].sections.products.empty, null);

  assert.notEqual(feel(ws, 'i18n', 'extract', '--locale', 'de').status, 0);
  const plain = shop({ i18n: null });
  assert.match(feel(plain, 'i18n', 'extract').out, /no declara i18n/);
});

test('modelo, evolución y aceptación: textos por idioma y el caso de cambio de idioma', () => {
  const ws = shop();
  editYaml(path.join(appDir(ws), 'layouts', 'main.layout.feel.yaml'), (data) => (data.status = 'ready'));
  feel(ws, 'i18n', 'extract');
  editYaml(translation(ws, 'en'), (data) => (data.modules.catalog.pages['product-list'].title = 'Products'));
  const model = buildAppModel({ root: ws, appDir: appDir(ws) });
  assert.deepEqual(model.i18n.locales, ['es', 'en']);
  assert.equal(model.i18n.currency, 'EUR');
  assert.equal(model.textsIn('en').modules.catalog.pages['product-list'].title, 'Products');
  assert.equal(model.textsIn('en').modules.catalog.pages['product-list'].sections.products.empty, 'Sin productos', 'lo que falta, en el idioma por defecto');

  const plan = acceptancePlan(model).find((p) => p.page === 'catalog/product-list');
  const locale = plan.cases.find((c) => c.title.includes('«en»'));
  assert.deepEqual(locale.steps.slice(1), [{ chooseLocale: 'en' }, { lang: 'en' }, { heading: 'Products' }, { reload: true }, { heading: 'Products' }]);
  const file = acceptanceFiles(model).find((f) => f.path.endsWith('product-list.accept.gen.ts'));
  assert.match(file.content, /import \{ chooseLocale, ready, signIn \} from '\.\.\/adapter';/);
  assert.match(file.content, /await chooseLocale\(page, "en"\);/);

  // Traducir no cambia la foto de la evolución; cambiar los idiomas, sí.
  const before = designSnapshot(model);
  editYaml(translation(ws, 'en'), (data) => (data.app.title = 'Shop'));
  assert.equal(designSnapshot(buildAppModel({ root: ws, appDir: appDir(ws) })).app, before.app);
  editYaml(manifest(ws), (data) => (data.i18n.currency = 'USD'));
  assert.notEqual(designSnapshot(buildAppModel({ root: ws, appDir: appDir(ws) })).app, before.app);

  // Con un solo idioma no hay caso.
  editYaml(manifest(ws), (data) => (data.i18n = { default: 'es' }));
  const single = acceptancePlan(buildAppModel({ root: ws, appDir: appDir(ws) }));
  assert.ok(single.every((p) => p.cases.every((c) => !c.steps.some((s) => s.chooseLocale))));
});

test('CHK-I18N-REGION (F120): un idioma sin país escribe los importes de otra forma que el país de su moneda', () => {
  const warned = (i18n) => messages(run(shop({ i18n })).warnings, 'CHK-I18N-REGION');
  assert.match(warned({ default: 'es', currency: 'COP' })[0], /«35\.400 COP»; en su país se escriben «\$ 35\.400».*declara es-CO/);
  for (const i18n of [{ default: 'es-CO', currency: 'COP' }, { default: 'es', currency: 'EUR' }, { default: 'es', currency: 'USD' }, { default: 'pt', currency: 'BRL' }]) assert.deepEqual(warned(i18n), [], JSON.stringify(i18n));
});

test('CHK-I18N-DEFAULT (F158): un diseño con textos en otro idioma que no declara cuál avisa: los de la herramienta saldrán en inglés', () => {
  assert.equal(messages(run(shop({ i18n: { default: 'es' } })).warnings, 'CHK-I18N-DEFAULT').length, 0);
  const undeclared = shop({ i18n: null });
  editYaml(pageFile(undeclared, 'catalog', 'product-list'), (data) => {
    data.title = 'Catálogo';
    data.sections[0].empty = 'Aún no hay productos';
  });
  assert.match(messages(run(undeclared).warnings, 'CHK-I18N-DEFAULT').join(), /Declara i18n\.default/);
  const english = shop({ i18n: null });
  editYaml(pageFile(english, 'catalog', 'product-list'), (data) => {
    data.sections[0].rowActions[0].confirm = 'Delete?';
  });
  assert.deepEqual(messages(run(english).warnings, 'CHK-I18N-DEFAULT'), []);
});
