// --ui: de dónde obtiene el proyecto generado @feel-system/ui (registry, vendor o link), recordado en
// feel-stack.json. vendor necesita la librería compilada: sin ella, estos tests se saltan.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { locateUi } from '../src/lib/ui-source.js';
import { feelReact, projectDir, read, readyWorkspace } from './helpers.js';

const ui = locateUi();
const compiled = fs.existsSync(path.join(ui.dir, 'feel.css')) && fs.existsSync(path.join(ui.dir, 'theme', 'object.js'));
const ws = readyWorkspace();
const app = projectDir(ws);
const dependency = () => JSON.parse(read(ws, 'package.json')).dependencies['@feel-system/ui'];
const stack = () => JSON.parse(read(ws, 'feel-stack.json'));

test('--ui vendor empaqueta la librería en vendor/ y package.json apunta a ella', { skip: !compiled && '@feel-system/ui sin compilar' }, () => {
  const built = feelReact(ws, 'build', 'shop', '--defaults', '--ui', 'vendor');
  assert.equal(built.status, 0, built.out);
  assert.equal(dependency(), `file:vendor/${ui.tgz}`);
  assert.ok(fs.existsSync(path.join(app, 'vendor', ui.tgz)));
  assert.equal(stack().ui, 'vendor');
  assert.match(built.out, /empaquetado en vendor\/feel-system-ui-.+\.tgz/);

  // Un --refresh sin --ui lo recuerda, no da conflicto con package.json y retira los .tgz de otras versiones.
  fs.writeFileSync(path.join(app, 'vendor', 'feel-system-ui-0.0.1.tgz'), 'viejo');
  const refresh = feelReact(ws, 'build', 'shop', '--refresh', '--defaults');
  assert.equal(refresh.status, 0, refresh.out);
  assert.doesNotMatch(refresh.out, /Conflictos/);
  assert.equal(dependency(), `file:vendor/${ui.tgz}`);
  assert.deepEqual(fs.readdirSync(path.join(app, 'vendor')), [ui.tgz]);
});

test('--ui registry y --ui link escriben su dependencia; un modo desconocido falla', { skip: !compiled && '@feel-system/ui sin compilar' }, () => {
  const registry = feelReact(ws, 'build', 'shop', '--refresh', '--defaults', '--ui', 'registry');
  assert.equal(registry.status, 0, registry.out);
  assert.equal(dependency(), `^${ui.version}`);
  assert.equal(stack().ui, 'registry');

  const link = feelReact(ws, 'build', 'shop', '--refresh', '--defaults', '--ui', 'link');
  assert.equal(link.status, 0, link.out);
  assert.equal(dependency(), `file:${path.relative(app, ui.dir).split(path.sep).join('/')}`);
  assert.match(link.out, /enlazado a/);

  const bad = feelReact(ws, 'build', 'shop', '--refresh', '--defaults', '--ui', 'cdn');
  assert.notEqual(bad.status, 0);
  assert.match(bad.out, /--ui cdn: usa registry, vendor, link/);
});

test('check informa de lo que se empaquetaría sin escribir nada', { skip: !compiled && '@feel-system/ui sin compilar' }, () => {
  const fresh = readyWorkspace();
  const result = feelReact(fresh, 'check', 'shop', '--ui', 'vendor');
  assert.equal(result.status, 0, result.out);
  assert.match(result.out, /se empaquetaría en vendor\/feel-system-ui-/);
  assert.ok(!fs.existsSync(projectDir(fresh)));
});
