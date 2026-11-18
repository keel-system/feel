import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { appDir, feel, pageFile, readYamlFile, workspace } from './helpers.js';

test('init siembra el payload y las skills en los dos harnesses', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'feel-'));
  assert.equal(feel(dir, 'init').status, 0);
  for (const file of [
    'AGENTS.md',
    'CLAUDE.md',
    '.gitignore',
    'schema/page.schema.json',
    'docs/dsl-reference.md',
    '.claude/skills/feel-design/SKILL.md',
    '.opencode/skills/feel-design/SKILL.md'
  ]) {
    assert.ok(fs.existsSync(path.join(dir, file)), `falta ${file}`);
  }
  const skill = fs.readFileSync(path.join(dir, '.claude/skills/feel-design/SKILL.md'), 'utf8');
  assert.doesNotMatch(skill, /\{\{feel:/, 'quedaron tokens sin sustituir');
});

test('init siembra .env.example y crea .env solo si no existe, sin sobrescribirlo nunca', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'feel-'));
  assert.equal(feel(dir, 'init').status, 0);
  const example = fs.readFileSync(path.join(dir, '.env.example'), 'utf8');
  assert.match(example, /^FIGMA_TOKEN=$/m);
  assert.equal(fs.readFileSync(path.join(dir, '.env'), 'utf8'), example, '.env nace del ejemplo');
  assert.match(fs.readFileSync(path.join(dir, '.gitignore'), 'utf8'), /^\.env$/m, '.env no va al repo');

  fs.writeFileSync(path.join(dir, '.env'), 'FIGMA_TOKEN=secreto\n');
  assert.equal(feel(dir, 'init', '--force').status, 0);
  assert.equal(fs.readFileSync(path.join(dir, '.env'), 'utf8'), 'FIGMA_TOKEN=secreto\n', '--force no toca el token');
  assert.equal(feel(dir, 'init', '--check').status, 0, '.env no es parte del payload');
});

test('init --check detecta una copia desfasada y respeta lo personalizable', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'feel-'));
  feel(dir, 'init');
  assert.equal(feel(dir, 'init', '--check').status, 0);

  fs.appendFileSync(path.join(dir, 'AGENTS.md'), '\nNotas del equipo.\n');
  assert.equal(feel(dir, 'init', '--check').status, 0, 'AGENTS.md es del workspace');

  fs.appendFileSync(path.join(dir, 'schema', 'page.schema.json'), ' ');
  const { status, out } = feel(dir, 'init', '--check');
  assert.equal(status, 1);
  assert.match(out, /schema\/page\.schema\.json/);
});

test('los comandos fuera de un workspace fallan con un mensaje claro', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'feel-'));
  const { status, out } = feel(dir, 'new', 'shop');
  assert.equal(status, 1);
  assert.match(out, /feel init/);
});

test('el flujo base deja una app válida, con el contrato registrado', () => {
  const ws = workspace();
  const app = readYamlFile(path.join(appDir(ws), 'app.feel.yaml'));
  assert.deepEqual(app.contracts, ['catalog']);
  assert.ok(fs.existsSync(path.join(ws, 'contracts', 'catalog', 'openapi.yaml')));

  const page = readYamlFile(pageFile(ws, 'catalog', 'product-list'));
  assert.equal(page.reference.figma, 'https://www.figma.com/design/x?node-id=1-2');

  const { status, out } = feel(ws, 'validate');
  assert.equal(status, 0, out);
  assert.match(out, /RDY-STATUS/);
});

test('add rechaza nombres que no son kebab-case y páginas de módulos inexistentes', () => {
  const ws = workspace();
  assert.equal(feel(ws, 'add', 'module', 'Catálogo').status, 1);
  const { status, out } = feel(ws, 'add', 'page', 'orders/order-list');
  assert.equal(status, 1);
  assert.match(out, /feel add module orders/);
});

test('add page --image copia la captura junto a la página', () => {
  const ws = workspace();
  const image = path.join(ws, 'captura.png');
  fs.writeFileSync(image, 'png');
  assert.equal(feel(ws, 'add', 'page', 'catalog/product-detail', '--route', '/:id', '--image', image).status, 0);
  const page = readYamlFile(pageFile(ws, 'catalog', 'product-detail'));
  assert.equal(page.reference.image, './product-detail.png');
  assert.ok(fs.existsSync(path.join(path.dirname(pageFile(ws, 'catalog', 'product-detail')), 'product-detail.png')));
});

test('contract add encuentra el openapi en un workspace keel y trae su INTEGRATION.md', () => {
  const ws = workspace();
  const keel = fs.mkdtempSync(path.join(os.tmpdir(), 'keel-'));
  fs.mkdirSync(path.join(keel, 'docs', 'orders'), { recursive: true });
  fs.writeFileSync(
    path.join(keel, 'docs', 'orders', 'openapi.yaml'),
    'openapi: 3.1.0\ninfo: { title: orders, version: 1.0.0 }\npaths:\n  /orders:\n    get: { operationId: listOrders }\n'
  );
  fs.writeFileSync(path.join(keel, 'docs', 'orders', 'INTEGRATION.md'), '# orders\n');

  const { status, out } = feel(ws, 'contract', 'add', 'orders', '--from', keel);
  assert.equal(status, 0, out);
  assert.ok(fs.existsSync(path.join(ws, 'contracts', 'orders', 'INTEGRATION.md')));
  assert.deepEqual(readYamlFile(path.join(appDir(ws), 'app.feel.yaml')).contracts, ['catalog', 'orders']);
  assert.match(feel(ws, 'contract', 'list').out, /orders\.listOrders/);
});

test('design add registra los archivos de una entrega y describe --frames dice qué frames ya están cubiertos', () => {
  const ws = workspace();
  const MAIN = 'https://www.figma.com/design/Main1/Tienda';
  const CHECKOUT = 'https://www.figma.com/design/Chk2/Checkout';
  const manifest = () => readYamlFile(path.join(appDir(ws), 'app.feel.yaml'));

  const frame = feel(ws, 'design', 'add', `${MAIN}?node-id=1-2`);
  assert.equal(frame.status, 1);
  assert.match(frame.out, /es la de un frame/);

  assert.equal(feel(ws, 'design', 'add', MAIN).status, 0);
  assert.equal(manifest().design.figma, MAIN, 'el primero es el principal');
  assert.equal(feel(ws, 'design', 'add', CHECKOUT, '--scope', 'módulo checkout').status, 0);
  assert.deepEqual(manifest().design.files, [{ figma: CHECKOUT, scope: 'módulo checkout' }]);
  assert.match(feel(ws, 'design', 'add', CHECKOUT).out, /ya es de la app/);
  assert.equal(manifest().design.files.length, 1);

  const { status, out } = feel(ws, 'describe', '--frames');
  assert.equal(status, 0, out);
  assert.match(out, /Main1 principal/);
  assert.match(out, /Chk2 módulo checkout[\s\S]*\(ningún frame todavía\)/);
  // La página del workspace base cita el archivo «x», que no se ha registrado.
  assert.match(out, /x no es de la app: regístralo con feel design add\n\s+página\s+1-2\s+catalog\/product-list/);
});
