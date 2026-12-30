// La lógica de las regiones de un layout (gen/code/layout.js) y la de las secciones custom sin lectura (hasLogic).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { coversNavigation, hasLogic, hasSession, layoutPage, layoutsWithActions, menuDismissal, menuItems, narrowOnly, onlyLinks, panelClasses, usesConditions, usesListChanges, usesTracking, wideOnly } from '../src/gen/code/index.js';
import { appTexts } from '../src/gen/index.js';
import { structurePlan } from '../src/gen/structure.js';
import { submenuName } from '../src/gen/code/i18n.js';

const region = (id, actions, type = 'header') => ({ id, type, actions });
const layout = (regions, scope = 'app') => ({ name: 'main', scope, regions });

test('un layout es una página sin ruta: solo sus regiones con acciones', () => {
  const page = layoutPage(layout([region('header', [{ id: 'home', label: 'Inicio', kind: 'navigate', to: 'public/home' }]), { id: 'content', type: 'outlet' }, { id: 'footer', type: 'footer' }]));
  assert.deepEqual(page.spec.sections.map((s) => [s.id, s.type]), [['header', 'region']]);
  assert.equal(page.module, null);
  assert.equal(layoutPage(layout([], 'admin')).module, 'admin');
});

test('lo que solo tiene sentido en una página queda por resolver, con lo que decía', () => {
  const [header] = layoutPage(
    layout([region('header', [
      { id: 'a', label: 'Abrir', kind: 'open', to: 'cart' },
      { id: 'b', label: 'Ficha', kind: 'navigate', to: 'catalog/detail', params: { id: 'route.id' } },
      { id: 'c', label: 'Gorros', kind: 'navigate', to: 'catalog/list', params: { category: 'hat' } }
    ])])
  ).spec.sections;
  assert.deepEqual(header.actions.map((a) => a.kind), ['custom', 'custom', 'navigate']);
  assert.match(header.actions[0].description, /open cart/);
});

test('una región de solo enlaces no necesita el navegador; un contador, una condición o un cambio, sí', () => {
  const link = { label: 'Inicio', kind: 'navigate', to: 'public/home' };
  assert.equal(onlyLinks({ actions: [link, { label: 'Web', kind: 'link', to: 'https://x.y' }] }), true);
  assert.equal(onlyLinks({ texts: { copyright: '©' } }), true, 'solo textos');
  for (const more of [{ badge: 'state.cart.items.length' }, { visible: { when: 'session.id', empty: false } }, { kind: 'custom' }, { track: 'home' }]) assert.equal(onlyLinks({ actions: [{ ...link, ...more }] }), false, JSON.stringify(more));
});

test('lo que usa un layout cuenta para la app: condiciones, listas y eventos', () => {
  const model = (action) => ({ pages: [], layouts: [layout([region('header', [action])])] });
  assert.equal(usesConditions(model({ kind: 'custom', visible: { when: 'state.x.y', eq: 1 } })), true);
  assert.equal(usesListChanges(model({ kind: 'add', to: 'state.cart.items' })), true);
  assert.equal(usesTracking(model({ kind: 'custom', track: 'menu_open' })), true);
  assert.equal(usesConditions(model({ kind: 'custom' })), false);
  assert.equal(layoutsWithActions({ ...model({ kind: 'custom' }) }).length, 0, 'un layout que ninguna página usa no se genera');
});

test('D23: una región que solo declara textos tiene lógica, los lleva al árbol que se traduce y feel:check sabe que hay que enseñarlos', () => {
  const footer = { id: 'footer', type: 'footer', texts: { copyright: 'Mi tienda ©' } };
  const own = layout([footer]);
  assert.deepEqual(layoutPage(own).spec.sections.map((s) => [s.id, s.actions, s.texts]), [['footer', [], footer.texts]]);
  const texts = appTexts({ name: 'x', manifest: { data: {} }, layouts: [{ name: 'main', data: { regions: [footer, { id: 'content', type: 'outlet' }] } }], modules: [] });
  assert.deepEqual(texts.app.layouts, { main: { footer: { texts: { copyright: 'Mi tienda ©' } } } });
  const plan = structurePlan({ modules: [], pages: [], layouts: [own] }, new Map([['l', '']]), { layoutFile: () => 'l', pagePlan: null });
  assert.deepEqual(plan.layouts[0].texts, { footer: ['copyright'] });
});

test('los textos de las acciones de los layouts están en el árbol que se traduce', () => {
  const data = { regions: [region('header', [{ id: 'go-home', label: 'Inicio', kind: 'navigate' }]), { id: 'content', type: 'outlet' }] };
  const texts = appTexts({ name: 'x', manifest: { data: {} }, layouts: [{ name: 'main', data }], modules: [{ name: 'admin', data: { title: 'Admin' }, layouts: [{ name: 'shell', data }], pages: [] }] });
  assert.deepEqual(texts.app.layouts, { main: { header: { actions: { 'go-home': { label: 'Inicio' } } } } });
  assert.deepEqual(texts.modules.admin.layouts, { shell: { header: { actions: { 'go-home': { label: 'Inicio' } } } } });
});

test('una sección custom con acciones tiene lógica; sin ellas, o repetida en el módulo sin leer nada, no', () => {
  const page = (name, section) => ({ id: `m/${name}`, name, module: 'm', spec: { sections: [section] } });
  const social = { id: 'social', type: 'custom', actions: [{ label: 'Instagram', kind: 'link', to: 'https://x.y' }] };
  const logic = (section, others = []) => {
    const own = page('home', section);
    return hasLogic({ page: own, model: { operations: new Map(), pages: [own, ...others] } }, section);
  };
  assert.equal(logic(social), true);
  assert.equal(logic({ id: 'viewer', type: 'custom' }), false);
  assert.equal(logic(social, [page('about', { ...social })]), false);
});

test('F44: una cabecera que ya lleva a todo lo que ofrece la navegación no la repite', () => {
  const pages = { 'catalog/list': { path: '/products' }, 'public/about': { path: '/about' } };
  const model = { navigation: [{ path: '/products' }, { path: '/about' }, { path: '/orders/:id' }], page: (id) => pages[id] };
  const to = (id) => ({ kind: 'navigate', to: id });
  assert.equal(coversNavigation(model, { actions: [to('catalog/list'), to('public/about')] }), true);
  assert.equal(coversNavigation(model, { actions: [to('catalog/list')] }), false);
  assert.equal(coversNavigation({ ...model, navigation: [] }, { actions: [] }), false);
});

test('D20: el submenú y el total llegan a la región; una lectura necesita el navegador', () => {
  const entry = { id: 'products', label: 'Productos', kind: 'navigate', to: 'catalog/list', menu: ['hats'] };
  const hats = { id: 'hats', label: 'Gorros', kind: 'navigate', to: 'catalog/list', params: { category: 'hat' } };
  const [header] = layoutPage(layout([region('header', [entry, hats])])).spec.sections;
  assert.deepEqual(header.actions[0].menu, ['hats']);
  assert.deepEqual([...menuItems(header.actions)], ['hats']);
  // F51: el submenú se cierra con Escape, y eso lo hace el navegador.
  assert.equal(onlyLinks(header), false);
  assert.match(menuDismissal(layoutPage(layout([region('header', [entry, hats])]))), /event\.key === 'Escape'/);
  assert.match(menuDismissal(layoutPage(layout([region('header', [entry, hats])]))), /panel\.style\.transform = `translateX\(\$\{/); // F59: dentro de la ventana
  assert.equal(menuDismissal(layoutPage(layout([region('header', [hats])]))), null);
  assert.equal(onlyLinks({ ...header, actions: [{ ...entry, menu: { operation: 'a.b', label: 'name', to: 'x/y' } }] }), false);
  assert.equal(onlyLinks({ ...header, actions: [{ ...hats, total: { list: 'state.cart.items', sum: ['price'] } }] }), false);
});

test('collapse: cada ancho del DSL se pliega con su clase de Tailwind y con el mismo ancho en la consulta', () => {
  for (const [below, at] of Object.entries({ 640: 'sm', 768: 'md', 1024: 'lg', 1280: 'xl' })) {
    assert.equal(narrowOnly(below), `${at}:hidden`);
    assert.equal(wideOnly(below, 'flex'), `hidden ${at}:flex`);
    assert.match(panelClasses(below, 'aside'), new RegExp(`hidden .*open:flex .*${at}:static ${at}:block`));
    assert.match(panelClasses(below), new RegExp(`${at}:static ${at}:flex .*max-${at}:`));
  }
  assert.doesNotMatch(panelClasses(), /static|(sm|md|lg|xl):/);
});

test('F99: sin auth ni páginas que pidan entrar, no hay sesión que cerrar', () => {
  const app = (own, access = 'public') => ({ auth: null, modules: [{ access: 'public' }], pages: [{ access }], ...own });
  assert.equal(hasSession(app({})), false);
  assert.equal(hasSession(app({}, 'authenticated')), true);
  assert.equal(hasSession(app({ auth: { signIn: {} } })), true);
});

test('F89: lo que abre un submenú no se llama como su enlace, en el idioma de la app', () => {
  assert.equal(submenuName('es-CL', 'Productos'), 'Submenú de Productos');
  assert.equal(submenuName('de', 'Produkte'), 'Untermenü von Produkte');
  assert.equal(submenuName('ja', 'X'), 'Submenu of X');
});
