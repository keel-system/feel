// Contrato provisional de punta a punta: una demanda se deriva con `feel contract fake`, el proyecto se
// genera contra él (y lo dice) y, cuando el real lo sustituye, el refresh lo anota en EVOLUTION.md.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import YAML from 'yaml';
import { feel, feelReact, projectDir, read, readyWorkspace } from './helpers.js';

const ws = readyWorkspace();
const pageYaml = path.join(ws, 'specs/shop/modules/catalog/pages/product-list.page.feel.yaml');
const contractYaml = path.join(ws, 'contracts/reviews/openapi.yaml');
const page = YAML.parse(fs.readFileSync(pageYaml, 'utf8'));
page.sections.push({
  id: 'review-list',
  type: 'list',
  title: 'Reseñas',
  needs: { service: 'reviews', description: 'Últimas reseñas' },
  item: { title: 'author', subtitle: 'comment' },
  empty: 'Sin reseñas'
});
fs.writeFileSync(pageYaml, YAML.stringify(page));

test('el front se genera contra un contrato provisional y lo dice', () => {
  const fake = feel(ws, 'contract', 'fake', 'reviews');
  assert.equal(fake.status, 0, fake.out);
  const build = feelReact(ws, 'build', 'shop', '--defaults');
  assert.equal(build.status, 0, build.out);

  assert.match(read(ws, 'README.md'), /\*\*Provisional contract: `reviews`\.\*\*/);
  assert.match(read(ws, 'CLAUDE.md'), /\*\*Provisional contract: `reviews`\.\*\*/);
  assert.match(read(ws, 'src/api/reviews/queries.gen.ts'), /listReview/);
  const manifest = JSON.parse(read(ws, 'feel-generated.json'));
  assert.equal(manifest.snapshot.contracts.reviews.provisional, true);
  assert.deepEqual(manifest.snapshot.contracts.reviews.operations.listReview.usedBy, ['catalog/product-list']);
  assert.ok(fs.existsSync(path.join(projectDir(ws), 'accept/catalog/product-list.accept.gen.ts')));
});

test('las imágenes de los ejemplos del contrato (media/) van a mocks/feel-media, fuera de public/, y los mocks las nombran por su URL', () => {
  // Lo que deja `feel contract examples`: el ejemplo con `media/<archivo>` y el archivo junto al contrato.
  const doc = YAML.parse(fs.readFileSync(contractYaml, 'utf8'));
  const media = doc.paths['/review'].get.responses['200'].content['application/json'];
  media.schema.properties.items.items.properties.avatarUrl = { type: 'string' };
  media.example = { items: [{ id: '1', author: 'Ada', comment: 'Muy bien', avatarUrl: 'media/listReview-1.jpg' }] };
  fs.writeFileSync(contractYaml, YAML.stringify(doc));
  fs.mkdirSync(path.join(ws, 'contracts/reviews/media'), { recursive: true });
  const jpg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 1, 2, 3]);
  fs.writeFileSync(path.join(ws, 'contracts/reviews/media/listReview-1.jpg'), jpg);

  const refresh = feelReact(ws, 'build', 'shop', '--refresh', '--defaults');
  assert.equal(refresh.status, 0, refresh.out);
  // Fuera de public/: un build contra el backend no las publica; las sirve el plugin de vite.feel-media.ts.
  assert.deepEqual(fs.readFileSync(path.join(projectDir(ws), 'mocks/feel-media/reviews/listReview-1.jpg')), jpg);
  assert.ok(!fs.existsSync(path.join(projectDir(ws), 'public/feel-media')));
  const viteConfig = read(ws, 'vite.config.ts');
  assert.ok(viteConfig.includes("import { feelMedia } from './vite.feel-media';"));
  assert.ok(viteConfig.includes('msw(), feelMedia()]'));
  assert.match(read(ws, 'vite.feel-media.ts'), /configurePreviewServer: serve/);
  assert.ok(JSON.parse(read(ws, 'tsconfig.node.json')).include.includes('vite.feel-media.ts'));
  assert.match(read(ws, 'src/api/reviews/mocks.gen.ts'), /avatarUrl: '\/feel-media\/reviews\/listReview-1\.jpg'/);
  assert.match(read(ws, 'accept/mocks.gen.json'), /"avatarUrl": "\/feel-media\/reviews\/listReview-1\.jpg"/);
  assert.equal(JSON.parse(read(ws, 'feel-generated.json')).files['mocks/feel-media/reviews/listReview-1.jpg']?.owner, 'generator');
});

test('al sustituirlo por el real, el refresh anota el cambio de contrato en EVOLUTION.md', () => {
  // El real conserva el operationId pero cambia la respuesta: el spec no cambia, el contrato sí.
  const doc = YAML.parse(fs.readFileSync(contractYaml, 'utf8'));
  const real = path.join(ws, 'real-reviews.yaml');
  delete doc.info['x-feel-provisional'];
  doc.info.version = '1.0.0';
  const row = doc.paths['/review'].get.responses['200'].content['application/json'].schema.properties.items.items;
  row.properties.rating = { type: 'integer' };
  fs.writeFileSync(real, YAML.stringify(doc));
  const add = feel(ws, 'contract', 'add', 'reviews', '--from', real);
  assert.equal(add.status, 0, add.out);
  assert.match(add.out, /≈ reviews\.listReview GET \/review → mismo operationId; cambian parámetros, cuerpo o respuesta · usada en catalog\/product-list/);

  const refresh = feelReact(ws, 'build', 'shop', '--refresh', '--defaults');
  assert.equal(refresh.status, 0, refresh.out);
  const evolution = read(ws, 'EVOLUTION.md');
  assert.match(evolution, /### Contracts/);
  assert.match(evolution, /The provisional contract was replaced by the backend's/);
  assert.match(evolution, /`reviews\.listReview` changed \(fields, types or response\): check `catalog\/product-list`/);
  assert.doesNotMatch(read(ws, 'README.md'), /Provisional contract/);
});
