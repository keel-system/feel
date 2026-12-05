// La fixture `store` (la de feel-react, con su bloque `mobile`) contra su golden: test/golden/store-expo/ es lo que
// feel-expo emite para ella. Un cambio en el generador cambia el golden y se revisa en el diff como cualquier código.
//
//   UPDATE_GOLDEN=1 npm test -w @feel-system/feel-expo     regenera el golden

import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { fixtureWorkspace } from '../../feel-react/test/helpers.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const GOLDEN = path.join(here, 'golden', 'store-expo');
const CLI = path.join(here, '..', 'src', 'cli.js');

// Fuera del golden: el payload del agente (assets estáticos, cubiertos en agent.test.js), las imágenes (PNG que
// pinta zlib: sus bytes pueden cambiar con la versión de Node; los cubre store.test.js) y el manifiesto (hashes).
const EXCLUDED = /^(\.claude|\.opencode|docs\/feel)\/|^(CLAUDE|AGENTS)\.md$|^assets\/images\/|^feel-generated\.json$/;

const ws = fixtureWorkspace();
const built = spawnSync(process.execPath, [CLI, 'build', 'specs/store', '--defaults', '--app-id', 'com.example.store'], {
  cwd: ws,
  encoding: 'utf8',
  env: { ...process.env, NO_COLOR: '1' }
});
const app = path.join(ws, 'apps', 'store-expo');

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
  assert.equal(built.status, 0, `${built.stdout}${built.stderr}`);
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

test('store: el bloque mobile del diseño llega al proyecto', () => {
  // mobile.navigation: drawer en la app; la vista rápida (modal con route) como hoja.
  assert.match(read('src/app/(main)/_layout.tsx'), /import \{ Drawer \} from 'expo-router\/drawer';/);
  assert.match(read('src/app/(main)/(catalog)/catalog/preview/[id]/index.tsx'), /presentation: 'formSheet'/);
});

test('store: cada tipo de sección tiene su renderer en alguna pantalla', () => {
  const screens = tree(path.join(app, 'src/modules')).filter((f) => f.endsWith('-screen.tsx')).map((f) => read(`src/modules/${f}`)).join('\n');
  for (const type of ['form', 'table', 'list', 'cards', 'detail', 'stats', 'chart', 'hero', 'content', 'tabs']) {
    assert.match(screens, new RegExp(`from '[./]*common/sections/${type}-section'`), `ninguna pantalla usa ${type}-section`);
  }
});

test('store: feel:check en verde', () => {
  const result = spawnSync(process.execPath, ['scripts/feel-check.mjs'], { cwd: app, encoding: 'utf8' });
  assert.equal(result.status, 0, `${result.stdout}${result.stderr}`);
});
