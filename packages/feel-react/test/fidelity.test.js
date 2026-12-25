// La puerta de fidelidad en el proyecto: las vistas y layouts sembrados llevan el ancla de cada sección o región
// con nodo propio en Figma, el proyecto trae su proyecto de Playwright y feel:check exige anclas y motivos.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import YAML from 'yaml';
import { feelReact, projectDir, read, readyWorkspace } from './helpers.js';

const node = (url) => `https://www.figma.com/design/x?node-id=${url}`;

test('las secciones y regiones con nodo en Figma nacen con su ancla y feel:check la exige', () => {
  const ws = readyWorkspace();
  const app = path.join(ws, 'specs', 'shop');
  const layoutFile = path.join(app, 'layouts', 'main.layout.feel.yaml');
  const layout = YAML.parse(fs.readFileSync(layoutFile, 'utf8'));
  layout.regions[0].reference = { figma: node('1-3') };
  fs.writeFileSync(layoutFile, YAML.stringify(layout));
  const pageYaml = path.join(app, 'modules', 'catalog', 'pages', 'product-list.page.feel.yaml');
  const page = YAML.parse(fs.readFileSync(pageYaml, 'utf8'));
  page.sections[0].reference = { figma: node('1-4') };
  // También las secciones de una pestaña: se miden con su pestaña activa.
  page.sections.push({ id: 'more', type: 'tabs', tabs: [{ id: 'notes-tab', label: 'Notas', sections: [{ id: 'notes', type: 'content', content: 'Notas', reference: { figma: node('1-5') } }] }] });
  fs.writeFileSync(pageYaml, YAML.stringify(page));
  const id = page.sections[0].id;

  const build = feelReact(ws, 'build', 'shop', '--defaults');
  assert.equal(build.status, 0, build.out);
  // Sin token ni caché, lo dice y genera igual: la puerta saltará la página.
  assert.match(build.out, /Sin frame de Figma para .*catalog\/product-list.*: la puerta de fidelidad no podrá medirlas/);

  const view = read(ws, 'src/modules/catalog/pages/product-list/product-list-page.tsx');
  assert.match(view, new RegExp(`<div className="contents" data-feel-section="${id}">`));
  assert.match(view, /<div className="contents" data-feel-section="notes">/);
  assert.match(read(ws, 'src/common/layouts/main-layout.tsx'), /<header data-feel-region="header" className=/);
  assert.match(read(ws, 'playwright.config.ts'), /name: 'design-fidelity'/);
  assert.equal(JSON.parse(read(ws, 'package.json')).scripts['design:fidelity'], 'playwright test --project design-fidelity');
  assert.deepEqual(JSON.parse(read(ws, 'accept/design-fidelity.exceptions.json')), { exceptions: [] });

  // feel:check: con las anclas pasa; sin la de la sección, o con una excepción sin motivo, falla.
  const dir = projectDir(ws);
  const check = () => spawnSync(process.execPath, ['scripts/feel-check.js'], { cwd: dir, encoding: 'utf8' });
  // Sin frame no hay anclas que exigir: se simula el plan de una build con Figma.
  const planFile = path.join(dir, 'accept/design-fidelity.gen.json');
  const plan = JSON.parse(fs.readFileSync(planFile, 'utf8'));
  plan.pages.find((p) => p.id === 'catalog/product-list').anchors = [
    { kind: 'region', id: 'header', box: { x: 0, y: 0, w: 1440, h: 80 }, images: 0 },
    { kind: 'section', id, box: { x: 0, y: 100, w: 1440, h: 600 }, images: 0 }
  ];
  fs.writeFileSync(planFile, JSON.stringify(plan));
  let result = check();
  assert.doesNotMatch(`${result.stdout}${result.stderr}`, /\[fidelity\]/);

  // Un estado declarado (reference.states) no pide ancla propia: se mide en la de su sección o en lo que abren sus pasos.
  plan.pages.find((p) => p.id === 'catalog/product-list').states = [
    { kind: 'state', id: `${id}@chosen`, steps: [], frame: 'x.png', anchors: [{ kind: 'section', id: `${id}@chosen`, selector: `[data-feel-section="${id}"]`, box: { x: 0, y: 0, w: 10, h: 10 }, images: 0, texts: [] }] },
    { kind: 'state', id: `${id}@menu`, part: 'popup', steps: [], frame: 'y.png', anchors: [{ kind: 'section', id: `${id}@menu`, selector: `[data-feel-state="${id}@menu"]`, box: { x: 0, y: 0, w: 10, h: 10 }, images: 0, texts: [] }] }
  ];
  fs.writeFileSync(planFile, JSON.stringify(plan));
  result = check();
  assert.doesNotMatch(`${result.stdout}${result.stderr}`, /\[fidelity\]/);

  const viewFile = path.join(dir, 'src/modules/catalog/pages/product-list/product-list-page.tsx');
  fs.writeFileSync(viewFile, view.replace(` data-feel-section="${id}"`, ''));
  fs.writeFileSync(path.join(dir, 'accept/design-fidelity.exceptions.json'), JSON.stringify({ exceptions: [{ page: 'catalog/product-list', metric: 'height', reason: ' ' }] }));
  result = check();
  assert.equal(result.status, 1);
  assert.match(result.stderr, new RegExp(`\\[fidelity\\] catalog/product-list: section "${id}" has a Figma node but no element carries`));
  assert.match(result.stderr, /\[fidelity\] accept\/design-fidelity\.exceptions\.json #1: an exception needs page, metric/);

  // Un texto escondido a todos (sr-only y aria-hidden) solo sirve para aprobar un test: hidden-text.
  fs.writeFileSync(viewFile, view.replace('</h1>', '</h1>\n      <p className="sr-only" aria-hidden="true">{messages.pages.productList.title}</p>'));
  result = check();
  assert.match(result.stderr, /\[hidden-text\] src\/modules\/catalog\/pages\/product-list\/product-list-page\.tsx:\d+: sr-only and aria-hidden on the same element/);
});

test('un filtro contra un query param con enum: el texto de la URL se acota a sus valores antes de llamar', () => {
  const ws = readyWorkspace();
  const contract = path.join(ws, 'contracts', 'catalog', 'openapi.yaml');
  const doc = YAML.parse(fs.readFileSync(contract, 'utf8'));
  doc.paths['/products'].get.parameters[0].schema = { type: 'string', enum: ['lamp', 'desk'] };
  fs.writeFileSync(contract, YAML.stringify(doc));
  const build = feelReact(ws, 'build', 'shop', '--defaults');
  assert.equal(build.status, 0, build.out);
  // La URL sigue admitiendo texto (lo escribe la vista); la petición solo lleva un valor del contrato.
  const narrowed = "q: (['lamp', 'desk'] as const).find((value) => value === search.q)";
  assert.ok(read(ws, 'src/app/router.gen.tsx').includes(narrowed));
  assert.ok(read(ws, 'src/modules/catalog/pages/product-list/use-product-list.gen.ts').includes(narrowed));
});
