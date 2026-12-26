// Las partes puras de las redes en la nube (scripts/cloud-runs): nombres, catálogo y tandas vivas. Lo que habla con
// `sbx` se prueba lanzando una tanda (CORRIDAS-EN-LA-NUBE.md).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { catalog, fixtureApps, netSlug, selectNets, sizeFor } from '../lib/net-catalog.js';
import { parseArgs, stampedName } from '../lib/sandbox.js';
import { liveNetBatches, netSandboxName, playwrightVersion } from '../nets.js';

test('el catálogo sale del repo: una suite por paquete, un react-check, un angular-check y una paridad por app de la fixture, y expo-check', () => {
  const nets = catalog();
  const ids = nets.map((n) => n.id);
  for (const pkg of ['feel-core', 'feel-react', 'feel-angular', 'feel-astro', 'feel-expo']) assert.ok(ids.includes(`${pkg}:test`), pkg);
  for (const app of fixtureApps()) {
    for (const check of ['feel-react:react-check', 'feel-angular:angular-check', 'feel-angular:parity-check']) assert.ok(ids.includes(`${check} --app ${app}`), `${check} ${app}`);
  }
  assert.ok(fixtureApps().includes('store') && fixtureApps().length >= 4, 'store y las sondas');
  assert.ok(ids.includes('feel-expo:expo-check'));
  assert.deepEqual(nets.find((n) => n.id === 'feel-react:react-check --app store').command,
    ['npm', 'run', 'react-check', '--workspace', 'packages/feel-react', '--', '--app', 'store']);
  assert.deepEqual([...new Set(nets.map((n) => n.group))], ['unit', 'react', 'angular', 'parity', 'expo'], 'ordenado por grupo');
});

test('selectNets: por grupo o por spec, sin repetir; lo desconocido es un error', () => {
  assert.deepEqual(selectNets({ groups: ['unit'] }).map((n) => n.id).sort(), ['feel-angular:test', 'feel-astro:test', 'feel-core:test', 'feel-expo:test', 'feel-react:test']);
  assert.equal(selectNets({ groups: ['all'] }).length, catalog().length);
  assert.equal(selectNets({ groups: ['unit'], specs: ['feel-core:test'] }).length, 5);
  assert.throws(() => selectNets({ specs: ['feel-core:nope'] }), /red desconocida/);
  assert.throws(() => selectNets({ groups: ['nope'] }), /grupo sin redes/);
  assert.throws(() => selectNets({}), /di qué redes/);
});

test('cada red tiene su slug y su sandbox, sin chocar entre paquetes', () => {
  const slugs = catalog().map((n) => netSlug(n.id));
  assert.equal(new Set(slugs).size, slugs.length);
  assert.equal(netSlug('feel-react:react-check --app forms-edge'), 'react-react-check-forms-edge');
  assert.equal(netSlug('feel-core:test'), 'core-test');
  assert.equal(netSandboxName('core-test', '20261217-0930'), 'feel-net-core-test-0930');
  const long = stampedName('feel-net', 'x'.repeat(80), '20261217-0930');
  assert.ok(long.length <= 63 && long.endsWith('-0930'));
  assert.equal(sizeFor('feel-expo:expo-check'), 'large');
  assert.equal(sizeFor('feel-core:test'), 'medium');
});

test('liveNetBatches solo cuenta los sandboxes de feel, no los de keel-system', () => {
  const ls = [
    'SANDBOX   AGENT   ID   STATUS',
    'claude/keel-net-keel-nest-test-0930   claude   sbx_1   running',
    'claude/keel-recover-shop-api-0939     claude   sbx_2   stopped',
    'claude/feel-net-core-test-1015        claude   sbx_3   running',
    'feel-net-react-react-check-store-1015 claude   sbx_4   running'
  ].join('\n');
  assert.deepEqual([...liveNetBatches(ls)], [['1015', ['claude/feel-net-core-test-1015', 'feel-net-react-react-check-store-1015']]]);
});

test('parseArgs y la versión de Playwright del catálogo de feel-react', () => {
  assert.deepEqual(parseArgs(['run', '--group', 'unit', '--detach']), { _: ['run'], group: 'unit', detach: true });
  assert.match(playwrightVersion(), /^\d+\.\d+\.\d+$/);
});
