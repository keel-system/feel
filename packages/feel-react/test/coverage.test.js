// Ningún rasgo del DSL ni ningún TODO(feel) sin una sonda que lo ejerza, salvo los exentos con su motivo (scripts/coverage.js). Lo que se
// emite de verdad por tipo lo fija probes.test.js; aquí, que cada tipo esté en alguna de sus listas.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { EXEMPT, EXEMPT_TODOS, coverage, exemption } from '../scripts/coverage.js';
import { KINDS } from '../src/lib/todos.js';

test('todo rasgo del DSL tiene sonda o motivo, y ningún motivo sobra', () => {
  const { features } = coverage(undefined, { build: false });
  const alone = features.filter((f) => f.apps.length === 0).map((f) => f.id);
  assert.deepEqual(alone.filter((id) => !exemption(id)), [], 'rasgos sin sonda: amplía una de fixtures/probes o anota el motivo en EXEMPT');
  for (const { match } of EXEMPT) assert.ok(alone.some((id) => match.test(id)), `${match}: ya no exime nada`);
});

test('todo tipo de TODO(feel) está en el inventario de una sonda o exento', () => {
  const inventory = fs.readFileSync(new URL('./probes.test.js', import.meta.url), 'utf8').split('const EXPECTED = {')[1].split('\n};')[0];
  const probed = (id) => new RegExp(`(^|[ {'])${id}'?: \\d`, 'm').test(inventory);
  assert.deepEqual(KINDS.map((k) => k.id).filter((id) => !probed(id) && !EXEMPT_TODOS[id]), []);
  assert.deepEqual(Object.keys(EXEMPT_TODOS).filter((id) => probed(id) || !KINDS.some((k) => k.id === id)), []);
});
