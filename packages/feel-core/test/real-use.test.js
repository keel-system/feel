// El uso real de una app (P4): los casos que lo prueban, lo que el servidor de mocks sabe hacer para ellos y el envío único.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { stripTypeScriptTypes } from 'node:module';
import { acceptanceFiles, acceptancePlan, buildAppModel, createMockState, mockRespond } from '../src/gen/index.js';
import { onceLibFile } from '../src/gen/code/index.js';

const WORKSPACE = path.join(import.meta.dirname, '..', '..', 'feel-react', 'fixtures', 'workspace');
const modelOf = (app) => buildAppModel({ root: WORKSPACE, appDir: path.join(WORKSPACE, 'specs', app) });

test('servidor de mocks: un estado forzado unas veces, y un retraso por petición', () => {
  const state = createMockState({ operations: [{ method: 'GET', path: '/items', success: { status: 200, body: [{ id: 'i1' }] } }] });
  const ask = () => mockRespond(state, { method: 'GET', pathname: '/items' });
  state.scenarios.set('GET /items', { status: 401, times: 1, delay: 0 });
  assert.deepEqual([ask().status, ask().status, ask().status], [401, 200, 200]);
  state.scenarios.set('GET /items', { delay: [1500, 20] });
  assert.deepEqual([ask().delay, ask().delay, ask().delay], [1500, 20, 0]);
  state.scenarios.set('GET /items', { delay: 300 });
  assert.deepEqual([ask().delay, ask().status, ask().delay], [300, 200, 300]);
});

test('aceptación: carga lenta, recarga, atrás y adelante, doble envío, fuera de orden, sesión a mitad, teclado y foco', () => {
  const titles = acceptancePlan(modelOf('store')).flatMap((p) => p.cases.filter((c) => c.web).map((c) => c.title)).join('\n');
  for (const expected of [
    /mientras el servidor tarda dice que está cargando/,
    /recargar conserva la búsqueda «/,
    /una búsqueda lenta no pisa a la siguiente/,
    /atrás vuelve a la búsqueda que había/,
    /atrás y adelante entre esta página y «/,
    /«new-product» se envía una sola vez aunque se pulse dos/,
    /se envía con Intro/,
    /tras entrar, recargar conserva la sesión/,
    /con la sesión caducada lleva al login/,
    /sigue adelante si la sesión caduca y se renueva/,
    /se abre y se cierra con el teclado/
  ]) assert.match(titles, expected);
});

test('aceptación: una app servida no enseña su carga en el navegador, y otra plataforma no lleva los casos de la web', () => {
  const model = modelOf('store');
  const code = (options) => acceptanceFiles(model, options).filter((f) => /accept\.gen\.ts$/.test(f.path)).map((f) => f.content).join('\n');
  assert.match(code({}), /dice que está cargando/);
  const served = code({ served: { api: '/api', origin: 'http://localhost:4317' } });
  assert.doesNotMatch(served, /dice que está cargando/);
  assert.match(served, /aunque se pulse dos/);
  const other = code({ dialect: { step: () => undefined } });
  assert.doesNotMatch(other, /aunque se pulse dos|dblclick|toBeFocused/);
});

test('once: dos pulsaciones a la vez envían una; después, o si falla, se puede volver a enviar', async () => {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'feel-once-')), 'once.mjs');
  fs.writeFileSync(file, stripTypeScriptTypes(onceLibFile('').content));
  const { once } = await import(`file:///${file.replaceAll('\\', '/')}`);
  let sent = 0;
  const send = async () => {
    sent += 1;
    await new Promise((resolve) => setTimeout(resolve, 5));
  };
  await Promise.all([once('a', send), once('a', send), once('b', send)]);
  assert.equal(sent, 2);
  await assert.rejects(once('a', async () => { throw new Error('no'); }));
  await once('a', send);
  assert.equal(sent, 3);
});
