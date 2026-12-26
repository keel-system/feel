// La fixture `store` (la de feel-react) contra su golden: test/golden/store-angular/ es lo que feel-angular emite para ella.
// Un cambio en el generador cambia el golden y se revisa en el diff como cualquier código.
//
//   UPDATE_GOLDEN=1 npm test -w @feel-system/feel-angular     regenera el golden

import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { appDir, changing, feelAngular, feelCheck, fixtureWorkspace, tree } from './helpers.js';

const GOLDEN = path.join(path.dirname(fileURLToPath(import.meta.url)), 'golden', 'store-angular');

// Fuera del golden: el payload del agente (agent.test.js), el tema (sus tokens dependen de que @feel-system/ui esté
// compilado) y el manifiesto (hashes de todo lo anterior).
const EXCLUDED = /^(\.claude|\.opencode|docs)\/|^(CLAUDE|AGENTS)\.md$|^src\/app\/theme\/(?!motion\.gen\.css$)|^src\/common\/lib\/themes\.gen\.ts$|^feel-generated\.json$/;

const ws = fixtureWorkspace();
const built = feelAngular(ws, 'build', 'store', '--defaults');
const app = appDir(ws, 'store');
const read = (relative) => fs.readFileSync(path.join(app, relative), 'utf8');
after(() => fs.rmSync(ws, { recursive: true, force: true }));

test('store: se genera', () => {
  assert.equal(built.status, 0, built.out);
});

test('store: lo emitido coincide con el golden', () => {
  const files = tree(app).filter((f) => !EXCLUDED.test(f)).sort();
  if (process.env.UPDATE_GOLDEN) {
    fs.rmSync(GOLDEN, { recursive: true, force: true });
    for (const f of files) {
      fs.mkdirSync(path.dirname(path.join(GOLDEN, f)), { recursive: true });
      fs.copyFileSync(path.join(app, f), path.join(GOLDEN, f));
    }
  }
  assert.deepEqual(files, tree(GOLDEN).sort(), 'archivos emitidos ≠ golden (UPDATE_GOLDEN=1 para regenerarlo)');
  const different = files.filter((f) => read(f) !== fs.readFileSync(path.join(GOLDEN, f), 'utf8'));
  assert.deepEqual(different, [], 'contenido emitido ≠ golden (UPDATE_GOLDEN=1 para regenerarlo y revisar el diff)');
});

test('store: cada tipo de sección tiene su componente en alguna vista', () => {
  const views = tree(path.join(app, 'src/modules')).filter((f) => /\/pages\/.*\.ts$/.test(f) && !f.endsWith('.gen.ts')).map((f) => read(`src/modules/${f}`)).join('\n');
  for (const type of ['form', 'table', 'list', 'cards', 'detail', 'stats', 'chart', 'hero', 'content', 'tabs']) {
    assert.match(views, new RegExp(`from '[./]*common/sections/${type}-section'`), `ninguna vista usa ${type}-section`);
  }
});

test('store: Angular moderno, sin nada de antes', () => {
  const old = /\bNgModule\b|@Input\(|@Output\(|\*ngIf|\*ngFor|\bngClass\b|\bngStyle\b|provideZoneChangeDetection|zone\.js|ChangeDetectorRef|FormGroup\b|formControlName|\[\(ngModel\)\]|BehaviorSubject|standalone: true|angular-query-experimental/;
  for (const file of tree(path.join(app, 'src'))) {
    const text = read(`src/${file}`);
    assert.doesNotMatch(text, old, file);
    if (/@Component\(/.test(text)) assert.match(text, /changeDetection: ChangeDetectionStrategy\.OnPush/, file);
  }
  assert.doesNotMatch(read('package.json') + read('angular.json'), /zone\.js|rxjs-compat|karma|jasmine|webpack/);
});

test('store: cada página en su chunk, y la de «/» se prueba antes que los grupos sin ella', () => {
  const routes = read('src/app/app.routes.gen.ts');
  assert.doesNotMatch(routes, /^import .*modules\//m);
  // Una ruta sin path casa con «/» aunque ninguna de sus hijas lo haga.
  assert.ok(routes.indexOf("data: { page: 'storefront/home' }") < routes.indexOf('AdminShellLayout'));
});

test('feel:check en verde; un custom sin dibujar solo falla con --complete', () => {
  const plain = feelCheck(app);
  assert.equal(plain.status, 0, plain.out);
  const pending = /! custom sections not drawn yet \(1\): (\S+)/.exec(plain.out);
  assert.ok(pending, plain.out);
  const file = pending[1];
  assert.match(feelCheck(app, '--complete').out, /\[custom\] .*custom section not drawn yet/);
  assert.equal(feelCheck(app, '--complete', 'admin').status, 0, 'el módulo que se cierra no responde por los demás');
  assert.match(feelCheck(app, '--complete', 'catalogo').out, /there is no such module/);
  changing(app, file, (text) => text.replace(/<!-- TODO\(feel\)[\s\S]*?-->/, '<p class="bg-base-200">{{ 1 }}</p>'), () => {
    const drawn = feelCheck(app, '--complete');
    assert.equal(drawn.status, 0, drawn.out);
  });
});

test('store: el catálogo de componentes y variantes es el de feel-react', () => {
  const react = path.join(path.dirname(GOLDEN), '../../../feel-react/test/golden/store-react/src/common/components/catalog.json');
  const ofJson = (text) => JSON.parse(text).components.map(({ name, variants, defaults }) => ({ name, variants, defaults }));
  assert.deepEqual(ofJson(read('src/common/components/catalog.json')), ofJson(fs.readFileSync(react, 'utf8')));
});
