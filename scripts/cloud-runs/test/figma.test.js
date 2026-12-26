// El login de Figma asistido de las corridas en la nube (lib/figma.js y los pasos de cloud-runs.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { CALLBACK_PORT, FIGMA_NETWORK, REDACT_SCRIPT, missingNetwork, parseAuthorizeUrl, parseCallback, parsePolicy, runNetwork, waitForCallback } from '../lib/figma.js';
import { CLOUD_RUNS_DIR } from '../lib/sandbox.js';
import { STATE, assertStep, finishSteps, nextStep, packResults } from '../cloud-runs.js';

const CODE = 'codigo-secreto';
const back = (query, port = CALLBACK_PORT) => `http://localhost:${port}/callback?${query}`;

test('la red de la corrida conserva los dominios de la cuenta y añade los de Figma', () => {
  const policy = parsePolicy('  Default:  deny-all\nDECISION   NETWORK\nallow      registry.npmjs.org:443\r\nallow      api.figma.com:443\ndeny       malo.test\n');
  assert.deepEqual(policy, { allow: ['registry.npmjs.org:443', 'api.figma.com:443'], deny: ['malo.test'] });
  const network = runNetwork(policy.allow);
  assert.equal(network[0], 'registry.npmjs.org:443');
  assert.deepEqual(missingNetwork(FIGMA_NETWORK, network), []);
  assert.equal(new Set(network).size, network.length);
  assert.deepEqual(missingNetwork(network, FIGMA_NETWORK), ['registry.npmjs.org:443'], 'si la regla sustituyera a las de la cuenta, se nota');
});

test('parseAuthorizeUrl: exige la vuelta al puerto fijo y el state', () => {
  const url = (redirect, state = '&state=s1') => `https://www.figma.com/oauth/mcp?response_type=code&redirect_uri=${encodeURIComponent(redirect)}${state}`;
  assert.equal(parseAuthorizeUrl(url(`http://localhost:${CALLBACK_PORT}/callback`)).state, 's1');
  assert.throws(() => parseAuthorizeUrl(url('http://localhost:1/callback')), /no vuelve/);
  assert.throws(() => parseAuthorizeUrl(url('https://otro.test/callback')), /no vuelve/);
  assert.throws(() => parseAuthorizeUrl(url(`http://localhost:${CALLBACK_PORT}/callback`, '')), /state/);
  assert.throws(() => parseAuthorizeUrl('nada'), /no dio una URL/);
});

test('parseCallback: entrega la URL entera y ningún error lleva el código', () => {
  const good = back(`code=${CODE}&state=s1&iss=https%3A%2F%2Fapi.figma.com`);
  assert.deepEqual(parseCallback(`  ${good}\n`, { state: 's1' }), { answer: good });
  const wrong = [
    CODE,
    back(`code=${CODE}&state=otro`),
    back(`code=${CODE}`),
    back('state=s1'),
    back(`code=${CODE}&state=s1`, 9),
    `https://www.figma.com/callback?code=${CODE}&state=s1`
  ];
  for (const text of wrong) {
    const result = parseCallback(text, { state: 's1' });
    assert.ok(result.error && !result.answer && !result.denied, text);
    assert.ok(!result.error.includes(CODE), result.error);
  }
  assert.equal(parseCallback(back('error=access_denied&state=s1'), { state: 's1' }).denied, true);
});

const freePort = () => new Promise((resolve) => {
  const server = net.createServer().listen(0, '127.0.0.1', () => {
    const { port } = server.address();
    server.close(() => resolve(port));
  });
});

test('waitForCallback: ignora la vuelta de otra autorización y recoge la suya', async () => {
  const port = await freePort();
  const waiting = waitForCallback({ state: 's1', port, timeoutMs: 5000, input: {} });
  const visit = async (query) => (await fetch(`http://127.0.0.1:${port}/callback?${query}`)).status;
  assert.equal(await visit(`code=${CODE}&state=otro`), 400);
  assert.equal(await visit(`code=${CODE}&state=s1`), 200);
  assert.equal(await waiting, back(`code=${CODE}&state=s1`, port));
});

test('waitForCallback: el rechazo y la espera agotada terminan', async () => {
  const port = await freePort();
  const waiting = assert.rejects(waitForCallback({ state: 's1', port, timeoutMs: 5000, input: {} }), /no la concedió \(access_denied\)/);
  await fetch(`http://127.0.0.1:${port}/callback?error=access_denied&state=s1`);
  await waiting;
  await assert.rejects(waitForCallback({ state: 's1', port: await freePort(), timeoutMs: 20, input: {} }), /a tiempo/);
});

test('el orden de los pasos: autorizar, lanzar, esperar', () => {
  assert.equal(nextStep({ state: STATE.awaitingFigma }), 'authorize');
  assert.equal(nextStep({ state: STATE.figmaReady }), 'start');
  assert.equal(nextStep({ state: STATE.ready }), 'start');
  assert.equal(nextStep({ state: STATE.running }), 'watch');
  assert.equal(nextStep({ state: STATE.done }), null);
  assert.throws(() => assertStep({ state: STATE.awaitingFigma }, 'start'), /siguiente paso es authorize/);
  assert.throws(() => assertStep({ state: STATE.running }, 'start'), /no toca/);
  assert.throws(() => assertStep({ state: STATE.setupFailed }, 'authorize'), /no toca/);
  assert.doesNotThrow(() => assertStep({ state: STATE.figmaReady }, 'authorize'), 'se puede repetir');
});

test('al terminar con Figma: traer, medir, cerrar la sesión y borrar; sin Figma, detener', () => {
  assert.deepEqual(finishSteps({ figma: true }), ['fetch', 'score', 'close-figma', 'delete']);
  assert.deepEqual(finishSteps({ figma: false }), ['fetch', 'score', 'stop']);
});

test('lo que se trae: nunca ~/.claude, y se tapan los secretos antes de empaquetar', () => {
  const script = packResults('store-react');
  assert.doesNotMatch(script, /\.claude|credentials|~|\$HOME/);
  assert.match(script, /^set -e\n/);
  assert.ok(script.indexOf(REDACT_SCRIPT) > script.indexOf('design/apps/store-react'));
  assert.ok(script.indexOf(REDACT_SCRIPT) < script.indexOf('tar -czf /tmp/results.tgz'));
});

const python = ['python3', 'python'].find((name) => spawnSync(name, ['-c', 'print(1)']).status === 0);

test('redact-results.py tapa los tokens copiados y no toca lo demás', { skip: !python }, () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'feel-redact-'));
  try {
    const credentials = path.join(dir, 'credentials.json');
    fs.writeFileSync(credentials, JSON.stringify({ mcpOAuth: { figma: { accessToken: 'acceso-0123456789', refreshToken: 'acceso-0123456789-refresco', serverUrl: 'https://mcp.figma.com/mcp' } } }));
    const results = path.join(dir, 'results');
    fs.mkdirSync(path.join(results, 'project'), { recursive: true });
    fs.writeFileSync(path.join(results, 'agent.jsonl'), '{"a":"acceso-0123456789-refresco","b":"https://mcp.figma.com/mcp"}\n');
    fs.writeFileSync(path.join(results, 'project', 'a.txt'), 'acceso-0123456789');
    fs.writeFileSync(path.join(results, 'project', 'b.txt'), 'limpio\r\n');
    const { stdout } = spawnSync(python, [path.join(CLOUD_RUNS_DIR, REDACT_SCRIPT), results, credentials], { encoding: 'utf8' });
    assert.equal(stdout.trim(), 'redacted=2');
    assert.equal(fs.readFileSync(path.join(results, 'agent.jsonl'), 'utf8'), '{"a":"[oculto]","b":"https://mcp.figma.com/mcp"}\n');
    assert.equal(fs.readFileSync(path.join(results, 'project', 'a.txt'), 'utf8'), '[oculto]');
    assert.equal(fs.readFileSync(path.join(results, 'project', 'b.txt'), 'utf8'), 'limpio\r\n');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
