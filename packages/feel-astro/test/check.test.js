// Las reglas de `feel:check`, cada una con su sabotaje, y la puerta de estructura sobre las cuatro apps de la fixture.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { appDir, changing, feelAstroAsync, feelCheck, fixtureWorkspace } from './helpers.js';

const APPS = ['store', 'contract-edge', 'forms-edge', 'shell-edge', 'live-edge'];
let ws;
before(async () => {
  ws = fixtureWorkspace();
  const results = await Promise.all(APPS.map((app) => feelAstroAsync(ws, 'build', app, '--defaults')));
  results.forEach(({ status, out }, i) => assert.equal(status, 0, `${APPS[i]}: ${out}`));
});
after(() => fs.rmSync(ws, { recursive: true, force: true }));

const planOf = (dir) => JSON.parse(fs.readFileSync(path.join(dir, 'accept/structure.gen.json'), 'utf8'));

for (const app of APPS) {
  test(`${app}: lo sembrado pasa feel:check, y cada página comprueba su plano en el navegador`, () => {
    const dir = appDir(ws, app);
    const { status, out } = feelCheck(dir);
    assert.equal(status, 0, out);
    for (const page of planOf(dir).pages) {
      const [module, name] = page.id.split('/');
      assert.match(fs.readFileSync(path.join(dir, `accept/${module}/${name}.accept.gen.ts`), 'utf8'), /await pageAsPlanned\(page, \{"layout":/);
    }
  });
}

test('cada regla tiene su error', () => {
  const dir = appDir(ws, 'store');
  const plan = planOf(dir);
  const page = plan.pages.find((p) => p.id === 'catalog/product-list');
  const blocks = page.view.replace(/-page\.astro$/, '-blocks.tsx');
  const section = page.sections.find((s) => s.hook);
  const [layout] = plan.layouts;
  const fails = (file, change, expected) => {
    const { errors } = changing(dir, file, change, () => feelCheck(dir));
    assert.ok(errors.some((line) => line.includes(expected)), `${file}: falta «${expected}» en\n${errors.join('\n')}`);
  };
  const add = (markup) => (text) => `${text}\n${markup}\n`;
  const inFrontmatter = (line) => (text) => text.replace(/^---\n/, `---\n${line}\n`);
  // structure
  fails(page.view, () => null, `[structure] page ${page.id}: its view is missing`);
  fails(blocks, (text) => text.replace(`data-feel-section="${section.id}"`, ''), `section "${section.id}" of the plan`);
  fails(blocks, (text) => text.replaceAll(section.hook, 'useOther'), `does not use its hook ${section.hook}`);
  fails(page.view, (text) => text.replace(/^import .*-blocks';\n/m, ''), `section "${section.id}" of the plan`);
  fails(layout.file, (text) => text.replace('data-feel-layout', 'data-x'), `data-feel-layout="${layout.id}"`);
  fails(layout.file, (text) => text.replace(`data-feel-region="${layout.regions[0]}"`, ''), `region "${layout.regions[0]}" of the plan`);
  fails('src/modules/extra/thing.ts', () => 'export const x = 1;\n', 'src/modules/extra: not in the plan');
  fails('src/common/layouts/extra-layout.astro', () => '<slot />\n', 'extra-layout.astro: not in the plan');
  fails('src/pages/promo.astro', () => '<p></p>\n', 'src/pages/promo.astro: not in the plan');
  // theme, classes y motion, en los dos tipos de archivo
  for (const [file, attribute] of [[page.view, 'class'], [blocks, 'className']]) {
    fails(file, add(`<p ${attribute}="bg-[#fff]">x</p>`), '[theme]');
    fails(file, add(`<p ${attribute}="p-4 transition-all">x</p>`), '[motion]');
    fails(file, add(`<p ${attribute}="transition-opacity duration-700">x</p>`), '[motion]');
    fails(file, add(`<p ${attribute}={\`btn-\${tone}\`}>x</p>`), '[classes]');
    fails(file, add(`<p ${attribute}="sr-only" aria-hidden="true">x</p>`), '[hidden-text]');
  }
  fails(page.view, add('<p style="color: red">x</p>'), 'inline style');
  fails(blocks, add("const x = <p style={{ color: 'red' }} />;"), 'inline style');
  fails(page.view, add('<style>\n@keyframes promo { to { width: 10px } }\n</style>'), '[motion]');
  // módulos y capas
  fails(blocks, add("import '../../../admin/messages.gen';"), '[modules]');
  fails(page.view, inFrontmatter("import '../../../admin/messages.gen';"), '[modules]');
  fails('src/common/lib/cn.ts', add("import '../../server/guards';"), 'src/common imports src/server');
  fails('src/common/lib/cn.ts', add("import '../../app/other';"), 'src/common imports src/app');
  fails('src/modules/catalog/components/button/button.tsx', () => 'export const Button = () => null;\n', '[promotion]');
  // lo propio de una app servida
  fails(blocks, add('let last = 0;'), 'module variable "last"');
  fails('src/common/messages.ts', add('export let visitor: string;'), 'module variable "visitor"');
  fails(page.view, (text) => text.replace('client:load', 'client:visible'), '[islands]');
  fails(page.view, (text) => text.replace('client:load', 'client:only="react"'), '[islands]');
  fails('accept/javascript-budget.exceptions.json', () => '{ "exceptions": [{ "page": "catalog/product-list", "kb": 300 }] }\n', '[budget]');
  fails('accept/design-fidelity.exceptions.json', () => '{ "exceptions": [{ "page": "catalog/product-list", "metric": "height" }] }\n', '[fidelity]');
  // generado, catálogo y evolución
  fails('src/server/guards.ts', add('// a mano'), '[generated]');
  fails('src/pages/catalog/index.astro', add('<!-- a mano -->'), '[generated]');
  fails('src/common/components/button/button.variants.ts', (text) => text.replace("primary: 'btn-primary'", "brand: 'btn-primary'"), '[catalog]');
  fails('EVOLUTION.md', () => '# pending\n', '[evolution]');
  // Lo comentado no cuenta, `let` dentro de una función o del marco tampoco, y un texto literal solo avisa.
  const fine = changing(dir, page.view, (text) => `${text.replace(/^---\n/, '---\nlet count = 0;\ncount += 1;\n')}\n<!-- <p style="color: red"> --><h2>Pedidos</h2>\n`, () => feelCheck(dir));
  assert.equal(fine.status, 0, fine.out);
  assert.match(fine.out, /literal text in JSX \(1\).*"Pedidos"/);
  const evolving = changing(dir, 'EVOLUTION.md', () => '# pending\n', () => feelCheck(dir, '--evolving'));
  assert.equal(evolving.status, 0, evolving.out);
});

test('spec-texts y custom: avisan y, con --complete, fallan', () => {
  assert.match(feelCheck(appDir(ws, 'forms-edge')).out, /! texts of the design not shown yet \(1\): .*plansLegend, requiredNote/);
  assert.match(feelCheck(appDir(ws, 'forms-edge'), '--complete').out, /\[spec-texts\] .*does not show "plansLegend", "requiredNote"/);
  assert.match(feelCheck(appDir(ws, 'contract-edge')).out, /! custom sections not drawn yet/);
  assert.match(feelCheck(appDir(ws, 'contract-edge'), '--complete').out, /\[custom\]/);
});

test('el límite de JavaScript mide cada página del diseño, con su sesión y sus flags', () => {
  for (const app of APPS) {
    const dir = appDir(ws, app);
    const text = fs.readFileSync(path.join(dir, 'accept/javascript-budget.gen.ts'), 'utf8');
    for (const page of planOf(dir).pages) assert.ok(text.includes(`{"id":"${page.id}"`), `${app}: ${page.id}`);
  }
  assert.match(fs.readFileSync(path.join(appDir(ws, 'shell-edge'), 'accept/javascript-budget.gen.ts'), 'utf8'), /await features\(page, entry\.features\)/);
});

test('la puerta de fidelidad enciende las flags donde las lee el servidor: en una cookie', () => {
  const runner = fs.readFileSync(path.join(appDir(ws, 'shell-edge'), 'accept/design-fidelity.gen.ts'), 'utf8');
  assert.match(runner, /addCookies\(\[\{ name: entry\.features\.key, value: entry\.features\.ids\.join\('\.'\)/);
  assert.doesNotMatch(runner, /localStorage\.setItem/);
});
