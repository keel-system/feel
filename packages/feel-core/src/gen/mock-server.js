// Servidor HTTP de mocks con estado para las pruebas de aceptación. Neutral y autocontenido (solo
// módulos de Node): los generadores lo copian tal cual al proyecto (accept/mock-server.mjs) junto a
// sus datos (accept/mocks.gen.json, de `mockData` en acceptance.js). Atiende igual al navegador y al
// servidor de la app (SSR, islas): por eso las mismas pruebas valen para cualquier framework.
//
// Estado: cada GET de una colección (/products) siembra sus filas; POST a la colección añade, PUT/PATCH
// a /products/{id} cambia, DELETE quita y GET /products/{id} devuelve la fila (sobre el ejemplo). El
// resto de operaciones responde su ejemplo. Control, solo para las pruebas:
//   POST /__feel/reset                                → estado inicial
//   POST /__feel/scenario { operation, status|empty } → fuerza un estado ('GET /products/{id}')
//
//   node mock-server.mjs [puerto]       (o FEEL_MOCKS_PORT; por defecto 4318)

import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const clone = (value) => (value === undefined ? undefined : JSON.parse(JSON.stringify(value)));
const segments = (template) => template.split('/').filter(Boolean);
const isParam = (segment) => segment.startsWith('{');

/** Un segmento literal gana a un parámetro en la misma posición: /products/search antes que /products/{id}. */
function byMatchPrecedence(a, b) {
  const [ka, kb] = [segments(a.path).map(isParam), segments(b.path).map(isParam)];
  for (let i = 0; i < Math.min(ka.length, kb.length); i++) if (ka[i] !== kb[i]) return ka[i] ? 1 : -1;
  return 0;
}

function match(template, pathname) {
  const want = segments(template);
  const got = pathname.split('/').filter(Boolean).map(decodeURIComponent);
  if (want.length !== got.length) return null;
  const params = {};
  for (let i = 0; i < want.length; i++) {
    if (isParam(want[i])) params[want[i].slice(1, -1)] = got[i];
    else if (want[i] !== got[i]) return null;
  }
  return params;
}

/** La colección de un cuerpo de ejemplo: el array entero o la propiedad array de un sobre. */
function collectionPath(body) {
  if (Array.isArray(body)) return { found: true, path: null };
  if (body && typeof body === 'object') {
    const arrays = Object.keys(body).filter((k) => Array.isArray(body[k]));
    const key = ['items', 'data', 'results', 'content', 'records', 'rows'].find((k) => arrays.includes(k)) ?? arrays[0];
    if (key) return { found: true, path: key };
  }
  return { found: false, path: null };
}

function recordKey(row) {
  if (!row || typeof row !== 'object' || Array.isArray(row)) return null;
  const keys = Object.keys(row);
  return ['id', 'uuid', 'key', 'slug', 'code'].find((k) => keys.includes(k)) ?? keys.find((k) => /Id$|_id$/.test(k)) ?? null;
}

/**
 * Estado inicial a partir de los datos: `{ operations: [{ method, path, success: { status, body } }] }`.
 * Una colección es el path de un GET que devuelve filas y no acaba en parámetro.
 */
export function createMockState(data) {
  const operations = [...data.operations].sort(byMatchPrecedence);
  const collections = new Map();
  for (const op of operations) {
    const last = segments(op.path).at(-1);
    if (op.method !== 'GET' || !last || isParam(last)) continue;
    const { found, path: at } = collectionPath(op.success.body);
    if (!found || collections.has(op.path)) continue;
    const rows = clone(at ? op.success.body[at] : op.success.body);
    collections.set(op.path, { rows, key: recordKey(rows[0]) ?? 'id', created: 0 });
  }
  return { operations, collections, scenarios: new Map() };
}

const json = (status, body) => ({ status, body });

/** Respuesta a una petición, sin red: la usan el servidor y el generador de las pruebas (sus expectativas). */
export function mockRespond(state, { method, pathname, body = null }) {
  const verb = method.toUpperCase();
  let op = null;
  let params = null;
  for (const candidate of state.operations) {
    if (candidate.method !== verb) continue;
    params = match(candidate.path, pathname);
    if (params) {
      op = candidate;
      break;
    }
  }
  if (!op) return json(404, { title: `Sin mock para ${verb} ${pathname}` });

  const scenario = state.scenarios.get(`${op.method} ${op.path}`);
  if (scenario?.status) return json(scenario.status, { title: 'Error forzado por la prueba', status: scenario.status });

  const sample = clone(op.success.body);
  const status = op.success.status;
  const own = state.collections.get(op.path);
  const parent = state.collections.get(`/${segments(op.path).slice(0, -1).join('/')}`);
  const last = segments(op.path).at(-1);
  const id = last && isParam(last) ? params[last.slice(1, -1)] : null;

  if (verb === 'GET' && own) {
    const rows = scenario?.empty ? [] : clone(own.rows);
    const { path: at } = collectionPath(sample);
    if (at === null) return json(status, rows);
    return json(status, { ...sample, [at]: rows });
  }
  if (verb === 'GET' && scenario?.empty) {
    const { found, path: at } = collectionPath(sample);
    if (found) return json(status, at === null ? [] : { ...sample, [at]: [] });
  }
  if (verb === 'POST' && own) {
    own.created += 1;
    const row = { ...clone(own.rows[0] ?? {}), ...(body ?? {}), [own.key]: `new-${own.created}` };
    own.rows.push(row);
    return json(status, sample && typeof sample === 'object' && !Array.isArray(sample) ? { ...sample, ...row } : sample);
  }
  if (parent && id !== null) {
    const index = parent.rows.findIndex((row) => String(row?.[parent.key]) === String(id));
    if (verb === 'DELETE') {
      if (index >= 0) parent.rows.splice(index, 1);
      return json(status, sample);
    }
    if (verb === 'PUT' || verb === 'PATCH') {
      if (index >= 0) parent.rows[index] = { ...parent.rows[index], ...(body ?? {}) };
      const row = index >= 0 ? parent.rows[index] : { ...(body ?? {}), [parent.key]: id };
      return json(status, sample && typeof sample === 'object' && !Array.isArray(sample) ? { ...sample, ...row } : sample);
    }
    if (verb === 'GET') {
      const row = index >= 0 ? parent.rows[index] : { [parent.key]: id };
      return json(status, sample && typeof sample === 'object' && !Array.isArray(sample) ? { ...sample, ...row } : sample);
    }
  }
  return json(status, sample);
}

/** Servidor HTTP sobre `data`, con CORS abierto (la app vive en otro puerto). */
export function startMockServer(data, port) {
  let state = createMockState(data);
  const cors = {
    'access-control-allow-origin': '*',
    'access-control-allow-methods': 'GET,POST,PUT,PATCH,DELETE,OPTIONS',
    'access-control-allow-headers': '*',
    'access-control-expose-headers': '*'
  };
  const send = (res, { status, body }) => {
    if (body === null || body === undefined || status === 204) {
      res.writeHead(status, cors).end();
      return;
    }
    res.writeHead(status, { ...cors, 'content-type': 'application/json' }).end(JSON.stringify(body));
  };
  const server = http.createServer(async (req, res) => {
    if (req.method === 'OPTIONS') {
      res.writeHead(204, cors).end();
      return;
    }
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const raw = Buffer.concat(chunks).toString('utf8');
    let body = null;
    try {
      body = raw ? JSON.parse(raw) : null;
    } catch {
      body = null; // multipart u otro medio: el mock no lo interpreta
    }
    const { pathname } = new URL(req.url, 'http://mock');
    if (req.method === 'POST' && pathname === '/__feel/reset') {
      state = createMockState(data);
      send(res, json(204, null));
      return;
    }
    if (req.method === 'POST' && pathname === '/__feel/scenario') {
      state.scenarios.set(body.operation, { status: body.status ?? null, empty: Boolean(body.empty) });
      send(res, json(204, null));
      return;
    }
    send(res, mockRespond(state, { method: req.method, pathname, body }));
  });
  return new Promise((resolve) => server.listen(port, () => resolve(server)));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const dir = path.dirname(fileURLToPath(import.meta.url));
  const data = JSON.parse(fs.readFileSync(path.join(dir, 'mocks.gen.json'), 'utf8'));
  const port = Number(process.argv[2] ?? process.env.FEEL_MOCKS_PORT ?? 4318);
  await startMockServer(data, port);
  console.log(`mocks de feel en http://localhost:${port}`);
}
