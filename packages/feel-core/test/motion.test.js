// DSL 0.3, movimiento (D19): motion en la app, en una página y en una sección; lo que sobra se dice y lo emitido no
// depende de la vista.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { loadApp } from '../src/lib/app.js';
import { validateApp } from '../src/lib/validate-app.js';
import { renderPreview } from '../src/lib/preview.js';
import { MOTION_TIMING, acceptanceFiles, buildAppModel, designSnapshot, motionJourney, motionOf } from '../src/gen/index.js';
import { MOTION_CSS, MOTION_LIB, motionFiles } from '../src/gen/code/index.js';
import { appDir, editYaml, feel, pageFile, workspace, writeYamlFile } from './helpers.js';

const manifest = (ws) => path.join(appDir(ws), 'app.feel.yaml');
const report = (ws) => validateApp(loadApp(appDir(ws)), { root: ws });
const found = (ws, id) => {
  const { errors, warnings } = report(ws);
  return [...errors.map((e) => ({ ...e, level: 'error' })), ...warnings.map((w) => ({ ...w, level: 'warning' }))].filter((p) => p.id === id);
};
const model = (ws) => buildAppModel({ root: ws, appDir: appDir(ws) });
const content = (id, extra = {}) => ({ id, type: 'content', content: `Texto de ${id}`, ...extra });

const LIST = { page: 'product-list', title: 'Productos', status: 'ready', route: '/', params: [{ name: 'q', in: 'query' }], sections: [content('intro')] };
const DETAIL = {
  page: 'product-detail',
  title: 'Producto',
  status: 'ready',
  route: '/:id',
  params: [{ name: 'id' }],
  motion: { enter: 'slide', why: 'Se baja a un producto' },
  sections: [
    { id: 'tabs', type: 'tabs', routed: true, tabs: [{ id: 'one', label: 'Uno', sections: [content('first')] }, { id: 'two', label: 'Dos', sections: [content('second', { motion: { enter: 'fade', why: 'Cambia la pestaña' } })] }] }
  ]
};

function motionWorkspace({ motion = { level: 'subtle', why: 'Orientar' }, list = LIST, detail = DETAIL } = {}) {
  const ws = workspace();
  feel(ws, 'add', 'layout', 'main');
  writeYamlFile(path.join(appDir(ws), 'layouts', 'main.layout.feel.yaml'), { layout: 'main', status: 'ready', regions: [{ id: 'top', type: 'header' }, { id: 'body', type: 'outlet' }] });
  editYaml(manifest(ws), (a) => {
    a.feel = '0.3';
    a.routing = { layout: 'main', home: 'catalog/product-list' };
    if (motion) a.motion = motion;
  });
  writeYamlFile(pageFile(ws, 'catalog', 'product-list'), list);
  writeYamlFile(pageFile(ws, 'catalog', 'product-detail'), detail);
  return ws;
}
const file = (ws, name) => motionFiles(model(ws)).find((f) => f.path === name).content;

/** pageMotion de lo emitido, ejecutada: sin tipos y con la preferencia del sistema simulada. */
function pageMotion(ws, { reduced = false, typed = true } = {}) {
  const js = file(ws, MOTION_LIB)
    .replace(/^export type .*$/m, '')
    .replace(/: readonly \(readonly \[RegExp, PageMotion \| null\]\)\[\]/, '')
    .replace('export const', 'const')
    .replace('(path: string)', '(path)')
    .replace(/export function pageMotion\(from: string \| undefined, to: string\): PageMotion \| null/, 'return function pageMotion(from, to)');
  return new Function('window', js)({ matchMedia: () => ({ matches: reduced }), CSS: { supports: () => typed } });
}

test('sin motion, o con level none, no se genera nada', () => {
  for (const motion of [null, { level: 'none', why: 'Se usa sin parar' }]) {
    const ws = motionWorkspace({ motion });
    assert.equal(motionOf(model(ws)), null);
    assert.deepEqual(motionFiles(model(ws)), []);
    assert.match(found(ws, 'CHK-MOTION-OFF')[0]?.message, /no tiene efecto/);
  }
});

test('un movimiento bien declarado no da avisos y se ve en feel describe', () => {
  const ws = motionWorkspace();
  const { errors, warnings } = report(ws);
  assert.deepEqual(errors, []);
  assert.deepEqual(warnings.filter((w) => w.id.startsWith('CHK-MOTION') || w.id === 'CHK-DSL-VERSION'), []);
  const { out } = feel(ws, 'describe', 'shop');
  assert.match(out, /movimiento: subtle · Orientar/);
  assert.match(out, /movimiento: entra con slide, second entra con fade/);
});

test('navegar anima; cambiar de búsqueda, de pestaña o cargar la primera página, no', () => {
  const motion = pageMotion(motionWorkspace());
  assert.equal(motion('/catalog', '/catalog/p-1'), 'slide');
  assert.equal(motion('/catalog/p-1', '/catalog'), 'fade');
  assert.equal(motion('/catalog/p-1', '/catalog/p-2'), 'slide', 'otro registro es otra página');
  assert.equal(motion('/catalog/p-1', '/catalog/p-1/two'), null, 'una pestaña con dirección no es otra página');
  assert.equal(motion('/catalog', '/catalog'), null, 'solo cambia la búsqueda');
  assert.equal(motion(undefined, '/catalog'), null, 'la primera página');
  assert.equal(motion('/catalog', '/nowhere/at/all'), null, 'una dirección que el diseño no tiene');
  assert.equal(pageMotion(motionWorkspace(), { reduced: true })('/catalog', '/catalog/p-1'), null, 'movimiento reducido');
  assert.equal(pageMotion(motionWorkspace(), { typed: false })('/catalog', '/catalog/p-1'), null, 'un navegador sin tipos de transición');
});

test('la hoja solo mueve opacity y transform, dentro de la preferencia de movimiento y por debajo de 500 ms', () => {
  const css = file(motionWorkspace(), MOTION_CSS);
  assert.match(css, /\[data-feel-layout="app\/main"\] \[data-feel-region="body"\]/);
  assert.match(css, /\[data-feel-section="second"\]:not\(:empty\) \{\n    animation: feel-fade-in/);
  const frames = css.slice(css.indexOf('@keyframes'));
  assert.deepEqual([...new Set([...frames.matchAll(/^    ([a-z-]+):/gm)].map((m) => m[1]))].sort(), ['opacity', 'transform']);
  const media = css.slice(css.indexOf('@media (prefers-reduced-motion: no-preference)'), css.indexOf('@keyframes'));
  assert.equal([...css.matchAll(/^\s+(animation|view-transition-name)\b/gm)].length, [...media.matchAll(/^\s+(animation|view-transition-name)\b/gm)].length);
  assert.doesNotMatch(css, /infinite|will-change|transition-all/);
  for (const timing of Object.values(MOTION_TIMING)) {
    assert.ok(timing.exit < timing.enter && Math.max(timing.enter, timing.shared) < 500);
  }
});

test('lo que sobra se avisa: sin motivo, al abrir la página, de más o en un modal', () => {
  const enter = { enter: 'fade', why: 'x' };
  const visible = { when: 'query.q', empty: false };
  const list = {
    ...LIST,
    sections: [
      content('at-once', { motion: enter }),
      ...['a', 'b', 'c'].map((id) => content(id, { visible, motion: enter })),
      content('silent', { visible, motion: { enter: 'none' } }),
      content('no-reason', { visible, motion: { enter: 'fade' } })
    ],
    modals: [{ id: 'help', title: 'Ayuda', sections: [content('help-text', { motion: enter })] }]
  };
  const ws = motionWorkspace({ list });
  const excess = found(ws, 'CHK-MOTION-EXCESS').map((p) => p.message).join('\n');
  assert.match(excess, /sections\.at-once\.motion\.enter: .*se animaría dos veces/);
  assert.match(excess, /5 secciones entran animadas/);
  assert.match(excess, /help-text\.motion: está en un modal/);
  assert.deepEqual(found(ws, 'CHK-MOTION-WHY').map((p) => /sections\.([\w-]+)/.exec(p.message)?.[1]), ['no-reason']);
});

test('shared une dos páginas: repetido en una es un error y suelto, un aviso', () => {
  const summary = (id, shared) => content(id, { motion: { shared, why: 'Es el mismo bloque' } });
  const joined = motionWorkspace({ list: { ...LIST, sections: [summary('brief', 'product')] }, detail: { ...DETAIL, sections: [summary('sheet', 'product')] } });
  assert.deepEqual(found(joined, 'CHK-MOTION-SHARED'), []);
  const css = file(joined, MOTION_CSS);
  for (const id of ['brief', 'sheet']) assert.match(css, new RegExp(`:root:active-view-transition \\[data-feel-section="${id}"\\]:not\\(:empty\\) \\{\\n    view-transition-name: feel-product`));

  const twice = motionWorkspace({ list: { ...LIST, sections: [summary('one', 'product'), summary('two', 'product')] } });
  assert.deepEqual(found(twice, 'CHK-MOTION-SHARED').map((p) => p.level).sort(), ['error', 'warning']);
});

test('el mismo id con otro movimiento es un error: se aplica por el id', () => {
  const ws = motionWorkspace({ list: { ...LIST, sections: [content('second')] } });
  assert.match(found(ws, 'CHK-MOTION-ID')[0].message, /«second».*catalog\/product-list/);
  assert.equal(found(ws, 'CHK-MOTION-ID')[0].level, 'error');
});

test('motion en una app que declara 0.2 pide feel migrate', () => {
  const ws = motionWorkspace();
  editYaml(manifest(ws), (a) => {
    a.feel = '0.2';
  });
  assert.match(found(ws, 'CHK-DSL-VERSION').map((p) => p.message).join('\n'), /usa motion, del DSL 0\.3/);
});

test('el visor enseña qué se mueve, por qué y una muestra que se reproduce', () => {
  const show = (ws) => renderPreview(loadApp(appDir(ws)), { root: ws, report: report(ws) });
  const html = show(motionWorkspace());
  assert.match(html, /<b>subtle<\/b>.*entrar 200 ms · salir 100 ms/);
  assert.match(html, /catalog\/product-detail<\/a> al entrar<\/td><td><button[^>]*data-move="slide"/);
  assert.match(html, /second cuando aparece<\/td><td><button[^>]*data-move="fade".*Cambia la pestaña/);
  assert.match(show(motionWorkspace({ motion: { level: 'none', why: 'Se usa sin parar' } })), /no se añade ninguno: Se usa sin parar/);
  assert.doesNotMatch(show(motionWorkspace({ motion: null })), /MOVIMIENTO/);
});

test('cambiar el movimiento no deja trabajo al agente: las vistas no lo dibujan', () => {
  const still = structuredClone(DETAIL);
  delete still.motion;
  delete still.sections[0].tabs[1].sections[0].motion;
  assert.deepEqual(designSnapshot(model(motionWorkspace())), designSnapshot(model(motionWorkspace({ motion: null, detail: still }))));
});

test('la aceptación navega por el menú, con y sin movimiento reducido; sin un viaje posible, no se emite', () => {
  const ws = motionWorkspace();
  assert.equal(motionJourney(model(ws)), null, 'el layout no enseña el menú');
  writeYamlFile(path.join(appDir(ws), 'layouts', 'main.layout.feel.yaml'), { layout: 'main', status: 'ready', regions: [{ id: 'menu', type: 'sidebar', source: 'navigation' }, { id: 'body', type: 'outlet' }] });
  writeYamlFile(pageFile(ws, 'catalog', 'about'), { page: 'about', title: 'Acerca de', status: 'ready', route: '/about', sections: [content('who')] });
  editYaml(path.join(appDir(ws), 'modules', 'catalog', 'module.feel.yaml'), (m) => {
    m.access = 'public';
    m.navigation = { label: 'Catálogo', page: 'product-list' };
  });
  assert.deepEqual(motionJourney(model(ws)), { from: '/catalog/about', to: '/catalog', label: 'Catálogo', enter: 'fade' });
  const code = acceptanceFiles(model(ws)).find((f) => f.path === 'accept/motion.accept.gen.ts').content;
  assert.match(code, /toContain\('feel-fade-in'\)/);
  assert.match(code, /reducedMotion: 'reduce'/);
  // Entre dos documentos no hay startViewTransition: la transición llega en pagereveal.
  const served = acceptanceFiles(model(ws), { served: { api: '/api', origin: 'http://localhost:4317' } }).find((f) => f.path === 'accept/motion.accept.gen.ts').content;
  assert.match(served, /addEventListener\('pagereveal'/);
  assert.doesNotMatch(served, /startViewTransition/);
});
