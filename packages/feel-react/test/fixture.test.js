// La fixture `store` (fixtures/workspace) contra su golden: test/golden/store-react/ es lo que feel-react emite
// para ella. Un cambio en el generador cambia el golden y se revisa en el diff como cualquier código.
//
//   UPDATE_GOLDEN=1 npm test -w @feel-system/feel-react     regenera el golden

import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { feelReact, fixtureWorkspace, storeDir } from './helpers.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const GOLDEN = path.join(here, 'golden', 'store-react');

// Fuera del golden: el payload del agente (assets estáticos, cubiertos en agent.test.js), el tema (sus
// tokens dependen de que @feel-system/ui esté compilado) y el manifiesto (hashes de todo lo anterior).
const EXCLUDED = /^(\.claude|\.opencode|docs)\/|^(CLAUDE|AGENTS)\.md$|^src\/app\/theme\/(?!motion\.gen\.css$)|^src\/common\/lib\/themes\.gen\.ts$|^feel-generated\.json$/;

const ws = fixtureWorkspace();
const built = feelReact(ws, 'build', 'store', '--defaults');
const app = storeDir(ws);

function tree(dir, base = dir) {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const full = path.join(dir, e.name);
    return e.isDirectory() ? tree(full, base) : [path.relative(base, full).split(path.sep).join('/')];
  });
}
const read = (relative) => fs.readFileSync(path.join(app, relative), 'utf8');
const emitted = () => tree(app).filter((f) => !EXCLUDED.test(f)).sort();

test('store: se genera', () => {
  assert.equal(built.status, 0, built.out);
});

test('store: lo emitido coincide con el golden', () => {
  const files = emitted();
  if (process.env.UPDATE_GOLDEN) {
    fs.rmSync(GOLDEN, { recursive: true, force: true });
    for (const f of files) {
      fs.mkdirSync(path.dirname(path.join(GOLDEN, f)), { recursive: true });
      fs.copyFileSync(path.join(app, f), path.join(GOLDEN, f));
    }
  }
  const golden = tree(GOLDEN).sort();
  assert.deepEqual(files, golden, 'archivos emitidos ≠ golden (UPDATE_GOLDEN=1 para regenerarlo)');
  const different = files.filter((f) => read(f) !== fs.readFileSync(path.join(GOLDEN, f), 'utf8'));
  assert.deepEqual(different, [], 'contenido emitido ≠ golden (UPDATE_GOLDEN=1 para regenerarlo y revisar el diff)');
});

test('store: cada tipo de sección tiene su renderer en alguna vista', () => {
  const views = tree(path.join(app, 'src/modules')).filter((f) => f.endsWith('-page.tsx')).map((f) => read(`src/modules/${f}`)).join('\n');
  for (const type of ['form', 'table', 'list', 'cards', 'detail', 'stats', 'chart', 'hero', 'content', 'tabs']) {
    assert.match(views, new RegExp(`from '[./]*common/sections/${type}-section'`), `ninguna vista usa ${type}-section`);
  }
  assert.ok(fs.existsSync(path.join(app, 'src/modules/catalog/components/viewer/viewer.tsx')), 'stub de la sección custom');
});

test('store: modal, paginación por sobre, opciones de select y layout de módulo', () => {
  const list = read('src/modules/catalog/pages/product-list/use-product-list.gen.ts');
  assert.match(list, /close/, 'el formulario del modal cierra al terminar');
  const home = read('src/modules/storefront/pages/home/use-home.gen.ts');
  assert.match(home, /searchProductsQuery\(\{ query: \{[^}]*page: search\.featuredPage/, 'la página de cards va a la query');
  assert.match(read('src/app/router.gen.tsx'), /featuredPage: z\.number\(\)\.int\(\)\.positive\(\)\.optional\(\)\.catch\(undefined\)/);
  assert.match(read('src/modules/admin/pages/product-edit/use-product-edit.gen.ts'), /listCategoriesQuery/);
  assert.match(
    read('src/app/router.gen.tsx'),
    /lazyRouteComponent\(\(\) => import\('\.\.\/modules\/admin\/layouts\/admin-shell-layout'\), 'AdminShellLayout'\)/,
    'el layout de un módulo viaja en su chunk, no en el shell'
  );
});

test('store: feel:check en verde', () => {
  const result = spawnSync(process.execPath, ['scripts/feel-check.js'], { cwd: app, encoding: 'utf8' });
  assert.equal(result.status, 0, `${result.stdout}${result.stderr}`);
});

test('feel:check: un custom sin dibujar avisa; con --complete, falla hasta que se dibuja', () => {
  const file = path.join(app, 'src/modules/catalog/components/viewer/viewer.tsx');
  const seeded = fs.readFileSync(file, 'utf8');
  const check = (...args) => {
    const { status, stdout, stderr } = spawnSync(process.execPath, ['scripts/feel-check.js', ...args], { cwd: app, encoding: 'utf8' });
    return { status, out: `${stdout}${stderr}` };
  };
  const undrawn = /\[custom\] src\/modules\/catalog\/components\/viewer\/viewer\.tsx: custom section not drawn yet/;
  try {
    const plain = check();
    assert.equal(plain.status, 0, plain.out);
    assert.match(plain.out, /! custom sections not drawn yet \(1\): src\/modules\/catalog/);
    assert.equal(check('--complete').status, 1);
    assert.match(check('--complete', 'catalog').out, undrawn);
    assert.equal(check('--complete', 'admin').status, 0, 'el módulo que se cierra no responde por los demás');
    assert.match(check('--complete', 'catalogo').out, /there is no such module/);
    fs.writeFileSync(file, seeded.replace(/^.*TODO\(feel\).*\n/m, ''));
    assert.match(check('--complete').out, undrawn, 'quitar el TODO no lo dibuja');
    fs.writeFileSync(file, 'export function Viewer() {\n  return <div className="bg-base-200" />;\n}\n');
    const drawn = check('--complete');
    assert.equal(drawn.status, 0, drawn.out);
    assert.doesNotMatch(drawn.out, /custom sections/);
  } finally {
    fs.writeFileSync(file, seeded);
  }
});
