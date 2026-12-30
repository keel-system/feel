// Las sondas de robustez de feel-react (fixtures/workspace): qué deja feel-angular sin resolver, por tipo. El inventario es el
// mismo que el de React, porque sale del mismo diseño: una diferencia es algo que un generador resuelve y el otro no.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { appDir, feelAngularAsync, fixtureWorkspace } from './helpers.js';
import { todoInventory } from '../src/lib/todos.js';

const EXPECTED = {
  store: null,
  'forms-edge': { 'custom-action': 1, 'section-notes': 1 },
  'contract-edge': {
    'action-is-read': 1,
    'body-required': 1,
    'button-style': 1,
    'button-unwired': 1,
    'chart-fields': 1,
    'custom-section': 3,
    'form-no-submit': 1,
    optimistic: 1,
    'options-no-collection': 1,
    'options-not-query': 1,
    'page-no-count': 1,
    'page-no-param': 1,
    'points-no-operation': 1,
    'record-no-operation': 1,
    'record-not-single': 1,
    'region-custom': 1,
    'rows-no-collection': 1,
    'rows-no-operation': 1,
    'search-no-param': 1,
    'sort-no-param': 1,
    'unresolved-args': 1,
    'upload-path-params': 1
  },
  'shell-edge': { 'custom-action': 2, 'i18n-untranslated': 1, 'region-notifications': 1 },
  'live-edge': { 'auth-operation-args': 1, 'region-custom': 1 }
};

let ws;
before(async () => {
  ws = fixtureWorkspace();
  const apps = Object.keys(EXPECTED);
  const results = await Promise.all(apps.map((app) => feelAngularAsync(ws, 'build', app, '--defaults')));
  results.forEach(({ status, out }, i) => assert.equal(status, 0, `${apps[i]}: ${out}`));
});
after(() => fs.rmSync(ws, { recursive: true, force: true }));

for (const [app, expected] of Object.entries(EXPECTED).filter(([, e]) => e)) {
  test(`sonda ${app}: los mismos TODO(feel) que en React`, () => {
    const { byKind, items } = todoInventory(appDir(ws, app));
    assert.deepEqual(byKind, expected, items.map((i) => `${i.kind} ${i.file}:${i.line} ${i.text}`).join('\n'));
  });
}

test('options.set (F113): lo elegido en un campo rellena otro, con la fila de su opción', () => {
  const logic = fs.readFileSync(path.join(appDir(ws, 'forms-edge'), 'src/modules/people/pages/sign-up/sign-up.logic.gen.ts'), 'utf8');
  assert.match(logic, /form\.fillFrom\(\s*'personalPlan',[\s\S]*?\(chosen\) => \(\{ 'planName': valueOr\(chosen, 'name', ''\) \}\)/);
});
