// La puerta de estructura (V4): el proyecto está armado como el plano del visor. Aquí, la parte estática (`feel:check`)
// con un sabotaje por regla, sobre las cuatro apps de la fixture; la del navegador la pasa react-check.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { appDir, feelReact, fixtureWorkspace } from './helpers.js';

const structureErrors = (dir) => {
  const { stdout, stderr } = spawnSync(process.execPath, ['scripts/feel-check.js'], { cwd: dir, encoding: 'utf8' });
  assert.match(`${stdout}${stderr}`, /feel:check/);
  return stderr.split('\n').filter((line) => line.includes('[structure]'));
};
const generate = (app) => {
  const ws = fixtureWorkspace({ app });
  const built = feelReact(ws, 'build', app, '--defaults');
  assert.equal(built.status, 0, built.out);
  return appDir(ws, app);
};

for (const app of ['store', 'contract-edge', 'forms-edge', 'shell-edge', 'live-edge']) {
  test(`${app}: lo sembrado cumple el plano, y cada página comprueba el suyo en el navegador`, () => {
    const dir = generate(app);
    assert.deepEqual(structureErrors(dir), []);
    const plan = JSON.parse(fs.readFileSync(path.join(dir, 'accept/structure.gen.json'), 'utf8'));
    for (const page of plan.pages) {
      const [module, name] = page.id.split('/');
      assert.match(fs.readFileSync(path.join(dir, `accept/${module}/${name}.accept.gen.ts`), 'utf8'), /await pageAsPlanned\(page, \{"layout":/);
    }
  });
}

test('cada desviación del plano tiene su error', () => {
  const dir = generate('store');
  const plan = JSON.parse(fs.readFileSync(path.join(dir, 'accept/structure.gen.json'), 'utf8'));
  const page = plan.pages.find((p) => p.sections.some((s) => s.hook));
  const section = page.sections.find((s) => s.hook);
  const custom = plan.pages.flatMap((p) => p.sections).find((s) => s.file);
  const [layout] = plan.layouts;
  /** Cambia un archivo (o lo quita, o lo crea), mira los errores y lo deja como estaba. */
  const sabotage = (file, change, expected) => {
    const full = path.join(dir, file);
    const before = fs.existsSync(full) ? fs.readFileSync(full, 'utf8') : null;
    const after = change(before);
    assert.notEqual(after, before, `el sabotaje de ${file} no cambia nada`);
    if (after === null) fs.rmSync(full);
    else {
      fs.mkdirSync(path.dirname(full), { recursive: true });
      fs.writeFileSync(full, after);
    }
    const errors = structureErrors(dir);
    if (before === null) fs.rmSync(full);
    else fs.writeFileSync(full, before);
    assert.ok(errors.some((line) => line.includes(expected)), `${file}: falta «${expected}» en\n${errors.join('\n')}`);
  };
  sabotage(page.view, () => null, `page ${page.id}: its view is missing`);
  sabotage(page.view, (text) => text.replace(`data-feel-section="${section.id}"`, ''), `section "${section.id}" of the plan`);
  sabotage(page.view, (text) => text.replaceAll(section.hook, 'useOther'), `does not use its hook ${section.hook}`);
  sabotage(layout.file, (text) => text.replace('data-feel-layout', 'data-x'), `data-feel-layout="${layout.id}"`);
  sabotage(layout.file, (text) => text.replace(`data-feel-region="${layout.regions[0]}"`, ''), `region "${layout.regions[0]}" of the plan`);
  if (custom) sabotage(custom.file, () => null, `the component of section "${custom.id}" is missing`);
  sabotage('src/modules/extra/thing.ts', () => 'export const x = 1;\n', 'src/modules/extra: not in the plan');
  sabotage(`src/modules/${plan.modules[0]}/pages/extra/extra-page.tsx`, () => 'export const x = 1;\n', 'pages/extra: not in the plan');
  sabotage('src/common/layouts/extra-layout.tsx', () => 'export const x = 1;\n', 'extra-layout.tsx: not in the plan');
  // El ancla puede vivir en un componente que la vista importa.
  const full = path.join(dir, page.view);
  const view = fs.readFileSync(full, 'utf8');
  fs.writeFileSync(full, `import './part';\n${view.replace(`data-feel-section="${section.id}"`, '')}`);
  fs.writeFileSync(path.join(path.dirname(full), 'part.tsx'), `export const part = <div data-feel-section="${section.id}" />;\n`);
  assert.deepEqual(structureErrors(dir), []);
});

test('spec-texts: un texto del diseño que la vista no enseña avisa y, con --complete, falla', () => {
  const dir = generate('forms-edge');
  const check = (...args) => {
    const { status, stdout, stderr } = spawnSync(process.execPath, ['scripts/feel-check.js', ...args], { cwd: dir, encoding: 'utf8' });
    return { status, out: `${stdout}${stderr}` };
  };
  const plan = JSON.parse(fs.readFileSync(path.join(dir, 'accept/structure.gen.json'), 'utf8'));
  const page = plan.pages.find((p) => p.sections.some((s) => s.texts));
  const { texts } = page.sections.find((s) => s.texts);
  assert.deepEqual(texts, ['plansLegend', 'requiredNote']);
  const plain = check();
  assert.equal(plain.status, 0, plain.out);
  assert.match(plain.out, /! texts of the design not shown yet \(1\): .*plansLegend, requiredNote/);
  assert.match(check('--complete').out, /\[spec-texts\] .*does not show "plansLegend", "requiredNote"/);
  const view = path.join(dir, page.view);
  fs.appendFileSync(view, '\nexport const shown = (texts: { plansLegend: string; requiredNote: string }) => texts.plansLegend + texts.requiredNote;\n');
  assert.doesNotMatch(check('--complete').out, /spec-texts|not shown yet/);
});

test('links: un modal con dirección que nada abre avisa y, con --complete, falla hasta que la vista lo enlaza (F129)', () => {
  const dir = generate('forms-edge');
  const check = (...args) => {
    const { stdout, stderr } = spawnSync(process.execPath, ['scripts/feel-check.js', ...args], { cwd: dir, encoding: 'utf8' });
    return `${stdout}${stderr}`;
  };
  assert.doesNotMatch(check('--complete'), /\[links\]/);
  const file = path.join(dir, 'accept/structure.gen.json');
  const plan = JSON.parse(fs.readFileSync(file, 'utf8'));
  plan.pages[0].links = [{ id: 'help', path: '/help/:topicId' }];
  fs.writeFileSync(file, JSON.stringify(plan));
  assert.match(check(), /! modals that nothing links to yet \(1\): help/);
  assert.match(check('--complete'), /\[links\] .*nothing links to the modal "help"/);
  const view = path.join(dir, plan.pages[0].view);
  const before = fs.readFileSync(view, 'utf8');
  for (const link of ['export const to = "/help/$topicId";', 'export const to = (id: string) => `/help/${id}?tab=a`;', '// feel-unlinked: help — it opens from an email']) {
    fs.writeFileSync(view, `${before}\n${link}\n`);
    assert.doesNotMatch(check('--complete'), /\[links\]/, link);
  }
});
