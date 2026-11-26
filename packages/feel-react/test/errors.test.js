// Política global de errores (D9) en el código emitido. La fixture store cubre 401 con toast, 403 a
// routing.forbidden, 5xx con su toast y el aviso sin conexión en la región notifications de sus layouts; aquí, un 5xx
// que navega, un 403 con el texto común, el toast sin conexión, el aviso en los providers (ningún layout tiene la
// región) y una app sin errors, que no cambia.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import YAML from 'yaml';
import { feelReact, read, readyWorkspace } from './helpers.js';

const edit = (file, fn) => {
  const data = YAML.parse(fs.readFileSync(file, 'utf8'));
  fn(data);
  fs.writeFileSync(file, YAML.stringify(data));
};

function build(errors) {
  const ws = readyWorkspace();
  edit(path.join(ws, 'specs', 'shop', 'app.feel.yaml'), (app) => {
    // La app de prueba sigue en 0.1 (sin auth): errors solo avisa (CHK-DSL-VERSION).
    if (errors) app.errors = errors;
  });
  const built = feelReact(ws, 'build', 'shop', '--defaults');
  assert.equal(built.status, 0, built.out);
  return ws;
}

test('5xx que navega, 403 con el texto común y toast sin conexión', () => {
  const ws = build({ 403: 'toast', '5xx': { navigate: 'admin/product-new' }, offline: 'toast' });
  const lib = read(ws, 'src/common/lib/errors.gen.ts');
  assert.match(lib, /const SERVER_ERROR_PATH = '\/admin\/products\/new';/);
  assert.match(lib, /const FORBIDDEN_TEXT = common\.forbidden;/);
  assert.match(lib, /if \(status === 403\) \{\n {4}if \(read && !background\) return false;/);
  assert.match(lib, /navigateTo\(SERVER_ERROR_PATH\);/);
  assert.match(lib, /globalThis\.addEventListener\?\.\('offline', \(\) => useToastStore\.getState\(\)\.show\(OFFLINE_TEXT, 'warning'\)\);/);
  assert.doesNotMatch(lib, /onSessionExpired/);
  assert.equal(fs.existsSync(path.join(ws, 'src/common/components/offline-banner/offline-banner.tsx')), false);
  assert.match(read(ws, 'src/app/query-client.ts'), /onError: \(error, query\) => reportReadError\(error, query\.state\.data !== undefined\),/);
  assert.match(read(ws, 'src/app/router.gen.tsx'), /routeErrorsWith\(\{\n {2}navigate: \(href\) => router\.navigate\(\{ href, replace: true \}\),/);
  assert.doesNotMatch(read(ws, 'src/common/lib/http.ts'), /onSessionExpired/);
});

test('el aviso sin conexión va en los providers si ningún layout tiene la región notifications', () => {
  const ws = build({ offline: { banner: 'Sin red' } });
  assert.match(read(ws, 'src/common/lib/errors.gen.ts'), /export const OFFLINE_TEXT = 'Sin red';/);
  assert.doesNotMatch(read(ws, 'src/common/lib/errors.gen.ts'), /reportError/);
  const providers = read(ws, 'src/app/providers.tsx');
  assert.match(providers, /import \{ OfflineBanner \} from '\.\.\/common\/components\/offline-banner\/offline-banner';/);
  assert.match(providers, /<QueryClientProvider client=\{queryClient\}>\n {6}<OfflineBanner \/>/);
  assert.doesNotMatch(read(ws, 'src/app/query-client.ts'), /QueryCache/);
});

test('sin errors no se emite nada de la política', () => {
  const ws = build(null);
  assert.equal(fs.existsSync(path.join(ws, 'src/common/lib/errors.gen.ts')), false);
  assert.doesNotMatch(read(ws, 'src/app/router.gen.tsx'), /routeErrorsWith/);
  assert.doesNotMatch(read(ws, 'src/app/providers.tsx'), /OfflineBanner/);
  assert.doesNotMatch(read(ws, 'src/modules/catalog/pages/product-list/use-product-list.gen.ts'), /reportError/);
});
