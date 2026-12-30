// Las reglas de `feel:check`, cada una con su sabotaje, y la puerta de estructura sobre las cuatro apps de la fixture.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { appDir, changing, feelAngularAsync, feelCheck, fixtureWorkspace } from './helpers.js';

const APPS = ['store', 'contract-edge', 'forms-edge', 'shell-edge', 'live-edge'];
let ws;
before(async () => {
  ws = fixtureWorkspace();
  const results = await Promise.all(APPS.map((app) => feelAngularAsync(ws, 'build', app, '--defaults')));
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
  const html = page.view.replace(/\.ts$/, '.html');
  const section = page.sections.find((s) => s.hook);
  const sectionFile = `${page.dir}/sections/${section.id}.ts`;
  const [layout] = plan.layouts;
  const fails = (file, change, expected) => {
    const { errors } = changing(dir, file, change, () => feelCheck(dir));
    assert.ok(errors.some((line) => line.includes(expected)), `${file}: falta «${expected}» en\n${errors.join('\n')}`);
  };
  const add = (markup) => (text) => `${text}\n${markup}\n`;
  fails(html, () => null, `[structure] ${page.view}: section "${section.id}"`);
  fails(page.view, () => null, `[structure] page ${page.id}: its view is missing`);
  fails(html, (text) => text.replace(`data-feel-section="${section.id}"`, ''), `section "${section.id}" of the plan`);
  fails(sectionFile, (text) => text.replaceAll(section.hook, 'injectOther'), `does not use its logic ${section.hook}`);
  fails(layout.file, (text) => text.replace('data-feel-layout', 'data-x'), `data-feel-layout="${layout.id}"`);
  fails(layout.file, (text) => text.replace(`data-feel-region="${layout.regions[0]}"`, ''), `region "${layout.regions[0]}" of the plan`);
  fails('src/modules/extra/thing.ts', () => 'export const x = 1;\n', 'src/modules/extra: not in the plan');
  fails('src/common/layouts/extra-layout.ts', () => 'export const x = 1;\n', 'extra-layout.ts: not in the plan');
  fails(html, add('<p class="bg-[#fff]">x</p>'), '[theme]');
  fails(html, add('<p style="color: red">x</p>'), 'inline style');
  fails(html, add('<p [ngStyle]="x">x</p>'), 'inline style');
  fails(html, add('<p class="btn-{{ tone }}">x</p>'), '[classes]');
  fails(sectionFile, add('const c = `btn-${tone}`;'), '[classes]');
  fails(html, add('<p class="p-4 transition-all">x</p>'), '[motion]');
  fails(html, add('<p class="hover:animate-bounce">x</p>'), '[motion]');
  fails(html, add('<p class="transition-opacity duration-700">x</p>'), '[motion]');
  fails('src/modules/catalog/promo.css', () => '@keyframes promo { to { width: 10px } }\n', '[motion]');
  fails(html, add('<p class="sr-only" aria-hidden="true">x</p>'), '[hidden-text]');
  fails(sectionFile, add("import '../../../../admin/messages.gen';"), '[modules]');
  fails('src/common/lib/cn.ts', add("import '../../app/app';"), '[modules]');
  fails('src/modules/catalog/components/button/button.ts', () => 'export class Button {}\n', '[promotion]');
  fails('src/app/guards.ts', add('// a mano'), '[generated]');
  fails('src/common/components/button/button.variants.ts', (text) => text.replace("primary: 'btn-primary'", "brand: 'btn-primary'"), '[catalog]');
  fails('EVOLUTION.md', () => '# pending\n', '[evolution]');
  // Lo comentado no cuenta, el ancho que dibuja un dato tampoco, y un texto literal solo avisa.
  const fine = changing(dir, html, add('<!-- <p style="color: red"> --><i [style.width.%]="value"></i><h2>Pedidos</h2>'), () => feelCheck(dir));
  assert.equal(fine.status, 0, fine.out);
  // Mientras una corrida resuelve EVOLUTION.md, `--evolving` lo deja en aviso.
  const evolving = changing(dir, 'EVOLUTION.md', () => '# pending\n', () => feelCheck(dir, '--evolving'));
  assert.equal(evolving.status, 0, evolving.out);
  assert.match(evolving.out, /! EVOLUTION\.md: pending design changes/);
  // Un comentario sobre una clave (con su coma, su llave y su apóstrofo) no esconde las variantes al catálogo.
  const commented = changing(dir, 'src/common/components/button/button.variants.ts', (text) => text.replace('    variant: {', "    /** The tone, e.g. { primary }, it's one of them. */\n    variant: {"), () => feelCheck(dir));
  assert.equal(commented.status, 0, commented.out);
  assert.match(fine.out, /literal text in templates \(1\).*"Pedidos"/);
});

test('spec-texts: un texto del diseño que la vista no enseña avisa y, con --complete, falla', () => {
  const dir = appDir(ws, 'forms-edge');
  assert.match(feelCheck(dir).out, /! texts of the design not shown yet \(1\): .*plansLegend, requiredNote/);
  assert.match(feelCheck(dir, '--complete').out, /\[spec-texts\] .*does not show "plansLegend", "requiredNote"/);
  const page = planOf(dir).pages.find((p) => p.sections.some((s) => s.texts));
  const after = changing(dir, page.view, (text) => `${text}\n// eslint-disable-next-line\nconst shown = (texts: any) => [texts.plansLegend, texts.requiredNote];\n`, () => feelCheck(dir, '--complete'));
  assert.doesNotMatch(after.out, /spec-texts/);
});

test('links: un modal con dirección que nada abre avisa y, con --complete, falla hasta que la vista lo enlaza (F129)', () => {
  const dir = appDir(ws, 'forms-edge');
  const [page] = planOf(dir).pages;
  const linked = (text) => JSON.stringify({ ...JSON.parse(text), pages: JSON.parse(text).pages.map((p, i) => (i ? p : { ...p, links: [{ id: 'help', path: '/help/:topicId' }] })) });
  changing(dir, 'accept/structure.gen.json', linked, () => {
    assert.match(feelCheck(dir).out, /! modals that nothing links to yet \(1\): help/);
    assert.match(feelCheck(dir, '--complete').out, /\[links\] .*nothing links to the modal "help"/);
    const after = changing(dir, page.view, (text) => `${text}\nexport const to = '/help/:topicId';\n`, () => feelCheck(dir, '--complete'));
    assert.doesNotMatch(after.out, /\[links\]/);
  });
});
