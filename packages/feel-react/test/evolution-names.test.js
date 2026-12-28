// EVOLUTION.md lo nombra todo: cada cambio del diseño de una app terminada, en React y en Angular (el mismo diff, dos targets).
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import YAML from 'yaml';
import { buildAppModel, designSnapshot, diffDesign } from '@feel-system/feel-core/gen';
import { evolutionEntry } from '@feel-system/feel-core/gen/code';
import { REACT_TARGET } from '../src/lib/evolution.js';
import { ANGULAR_TARGET } from '../../feel-angular/src/lib/evolution.js';
import { fixtureWorkspace } from './helpers.js';

const root = fixtureWorkspace({ app: 'store' });
const appDir = path.join(root, 'specs/store');
const at = (relative) => path.join(appDir, relative);
const original = fs.mkdtempSync(path.join(path.dirname(root), 'feel-evolution-'));
fs.cpSync(appDir, original, { recursive: true });
after(() => [root, original].forEach((dir) => fs.rmSync(dir, { recursive: true, force: true })));

const snapshot = () => designSnapshot(buildAppModel({ root, appDir }));
const before = snapshot();
const edit = (relative, fn) => {
  const data = YAML.parse(fs.readFileSync(at(relative), 'utf8'));
  fn(data);
  fs.writeFileSync(at(relative), YAML.stringify(data));
};
/** La entrada de un cambio, con el diseño de vuelta a su sitio después. */
function entryOf(change, { target = REACT_TARGET, orphans = [], previous = before } = {}) {
  try {
    change();
    return evolutionEntry({ diff: diffDesign(previous, snapshot()), plan: { reseeded: [], conflicts: [], modifiedOrphans: orphans }, version: '0', target });
  } finally {
    fs.rmSync(appDir, { recursive: true, force: true });
    fs.cpSync(original, appDir, { recursive: true });
  }
}

const HOME = 'modules/storefront/pages/home.page.feel.yaml';
const CART = 'modules/storefront/pages/cart.page.feel.yaml';
const LIST = 'modules/catalog/pages/product-list.page.feel.yaml';
const DETAIL = 'modules/catalog/pages/product-detail.page.feel.yaml';
const renameCart = () => {
  fs.renameSync(at(CART), at('modules/storefront/pages/basket.page.feel.yaml'));
  edit('modules/storefront/pages/basket.page.feel.yaml', (p) => {
    p.page = 'basket';
  });
  const list = fs.readFileSync(at(LIST), 'utf8');
  fs.writeFileSync(at(LIST), list.replaceAll('storefront/cart', 'storefront/basket'));
};

test('una página renombrada no se da por borrada: dice dónde sigue el trabajo y adónde va', () => {
  const entry = entryOf(renameCart, { orphans: ['src/modules/storefront/pages/cart/cart-page.tsx'] });
  assert.match(entry, /### Renamed pages\n\n- `storefront\/cart` looks renamed to `storefront\/basket`: your work is still in `[^`]+cart-page\.tsx`/);
  assert.doesNotMatch(entry, /### (Removed|New) pages/);
  assert.doesNotMatch(entry, /The page spec changed/);
  assert.match(entry, /cart-page\.tsx`: something renamed \(above\): move your work before deleting it/);

  const angular = entryOf(renameCart, { target: ANGULAR_TARGET, orphans: ['src/modules/storefront/pages/cart/cart-page.ts', 'src/modules/storefront/pages/cart/cart-page.html', 'src/modules/storefront/pages/cart/sections/lines.html'] });
  assert.equal(angular.match(/move your work before deleting it/g).length, 3, 'también las plantillas');
});

test('una página nueva con otra ruta y otras secciones no es la borrada', () => {
  const entry = entryOf(() => {
    renameCart();
    edit('modules/storefront/pages/basket.page.feel.yaml', (p) => {
      p.route = '/help';
      p.sections = [{ id: 'faq', type: 'content', content: 'Ayuda' }];
    });
  });
  assert.match(entry, /### New pages\n\n- `storefront\/basket`/);
  assert.match(entry, /### Removed pages\n\n- `storefront\/cart`/);
  assert.doesNotMatch(entry, /looks renamed/);
});

test('una sección renombrada conserva su marcado, y una a medida lleva su componente', () => {
  const section = entryOf(() => edit(HOME, (p) => { p.sections[2].id = 'showcase'; }));
  assert.match(section, /Section `featured` \(cards, `sections\.featured`\) looks renamed to `showcase`[^\n]+`useFeaturedSection` to `useShowcaseSection`/);
  assert.doesNotMatch(section, /New section|Removed section/);

  const custom = entryOf(() => edit(DETAIL, (p) => { p.sections[1].id = 'model-viewer'; }), { orphans: ['src/modules/catalog/components/viewer/viewer.tsx'] });
  assert.match(custom, /Its component moves too: from `[^`]+viewer\/viewer\.tsx` to `[^`]+model-viewer\/model-viewer\.tsx`/);
  assert.match(custom, /viewer\.tsx`: something renamed/);
});

test('dos candidatas del mismo tipo: no se adivina cuál es', () => {
  const entry = entryOf(() => edit(HOME, (p) => {
    p.sections[2].id = 'showcase';
    p.sections.push({ ...p.sections[2], id: 'more' });
  }));
  assert.doesNotMatch(entry, /looks renamed/);
  assert.match(entry, /New section `more`[\s\S]*New section `showcase`[\s\S]*Removed section `featured`/);
});

test('un layout renombrado dice de dónde a dónde va su trabajo', () => {
  const entry = entryOf(() => {
    fs.renameSync(at('layouts/main.layout.feel.yaml'), at('layouts/shell.layout.feel.yaml'));
    edit('layouts/shell.layout.feel.yaml', (l) => { l.layout = 'shell'; });
    edit('app.feel.yaml', (a) => { a.routing.layout = 'shell'; });
  }, { orphans: ['src/common/layouts/main-layout.tsx'] });
  assert.match(entry, /`app\/main` looks renamed to `app\/shell`: your work is still in `src\/common\/layouts\/main-layout\.tsx`/);
  assert.match(entry, /main-layout\.tsx`: something renamed/);
});

test('orden, título, frame y modales, cada uno por su nombre aunque cambie algo más', () => {
  const page = entryOf(() => edit(HOME, (p) => {
    p.sections.reverse();
    p.sections[0].content = 'Otra tienda';
    p.title = 'Hola';
    p.track = 'home_seen';
    p.reference.figma = p.reference.figma.replace('2-1', '2-9');
  }));
  for (const line of [/Changed section `about`/, /The order of its sections changed/, /Its title changed/, /Other settings of the page changed/, /Its Figma reference changed/]) assert.match(page, line);

  const modals = entryOf(() => edit(LIST, (p) => {
    p.modals[0].title = 'Alta exprés';
    p.modals.pop();
    p.modals.push({ id: 'help', title: 'Ayuda', sections: [{ id: 'help-text', type: 'content', content: 'x' }] });
    p.sections[0].rowActions.splice(1, 1);
    p.sections[0].actions.push({ label: 'Ayuda', kind: 'open', to: 'help' });
  }));
  for (const line of [/New modal `help`/, /Removed modal `preview`/, /Changed modal `quick-create`/]) assert.match(modals, line);
});

test('una foto de antes de este cambio no ve cambios donde no los hay', () => {
  const old = structuredClone(before);
  delete old.layoutShapes;
  for (const page of Object.values(old.pages)) delete page.facets;
  assert.equal(entryOf(() => {}, { previous: old }), null);
  const title = entryOf(() => edit(CART, (p) => { p.title = 'Cesta'; }), { previous: old });
  assert.match(title, /The page spec changed/);
});
