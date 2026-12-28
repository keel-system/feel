// Servidor HTTP de mocks con estado para las pruebas de aceptación. Neutral y autocontenido (solo
// módulos de Node): los generadores lo copian tal cual al proyecto (accept/mock-server.mjs) junto a
// sus datos (accept/mocks.gen.json, de `mockData` en acceptance.js). Atiende igual al navegador y al
// servidor de la app (SSR, islas): por eso las mismas pruebas valen para cualquier framework.
//
// Estado: cada GET de una colección (/products) siembra sus filas; POST a la colección añade, PUT/PATCH
// a /products/{id} cambia, DELETE quita y GET /products/{id} devuelve la fila (sobre el ejemplo). El
// resto de operaciones responde su ejemplo: el que el contrato da para los parámetros de la petición (`variants`,
// de sus ejemplos con `x-feel-params`) o, si ninguno casa, el general. Si los datos dicen con qué parámetros de query busca, ordena y
// pagina una colección (`query`), el GET filtra las filas por lo buscado, las ordena y devuelve una página: por
// número (y el total de páginas, si el ejemplo lo trae) o por cursor (el siguiente, en su campo de la respuesta).
//
// Sesión (si los datos traen `auth`): el login la abre y devuelve un token; `me` y `refresh` responden 401 sin
// ella; el logout la cierra. El usuario es el del ejemplo con los roles y permisos que fije la prueba.
//
// Eventos del servidor (si los datos traen `events`, rutas SSE): un GET a una de ellas recibe los eventos que la
// prueba emitió desde la última conexión y se cierra con `retry`, así el navegador vuelve a conectar al poco. Una
// conexión que no se cierra nunca no deja a la página quedarse en reposo (la prueba espera a la red quieta).
//
// Control, solo para las pruebas:
//   POST /__feel/reset                                  → estado inicial
//   POST /__feel/scenario { operation, status|empty, times, delay } → fuerza un estado ('GET /products/{id}'), solo en las
//                                                          próximas `times` peticiones si se dice; delay (ms) retrasa la
//                                                          respuesta: un número, o uno por petición ([1500, 0])
//   POST /__feel/emit { path, event }                    → un evento en el flujo SSE de path
//   POST /__feel/session { roles, permissions, signedIn } → el usuario de la sesión (y si ya está abierta)
//   GET  /__feel/requests                               → lo pedido desde el último reset: ["POST /offers", …]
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
  return ka.length - kb.length; // sin desempate la comparación no es transitiva
}

/** Un valor que nadie puso (`/items/{id}`, `/items/undefined`): un TODO(feel) sin resolver no puede pasar por una petición buena. */
const unset = (value) => /^(\{.*\}|undefined)$/.test(value);

function match(template, pathname) {
  const want = segments(template);
  const got = pathname.split('/').filter(Boolean).map(decodeURIComponent);
  if (want.length !== got.length) return null;
  const params = {};
  for (let i = 0; i < want.length; i++) {
    if (isParam(want[i])) {
      if (unset(got[i])) return null;
      params[want[i].slice(1, -1)] = got[i];
    } else if (want[i] !== got[i]) return null;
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
  // requests: lo que la app pidió desde el último reset (`MÉTODO /ruta`), para comprobar un envío cuyo resultado no se ve.
  return { operations, collections, scenarios: new Map(), auth: data.auth ?? null, session: { signedIn: false, user: {} }, events: new Map((data.events ?? []).map((p) => [p, []])), requests: [] };
}

/** Escribe un valor en una ruta con puntos (profile.roles), creando los objetos que falten. */
function setPath(target, field, value) {
  const keys = String(field).split('.');
  let at = target;
  for (const key of keys.slice(0, -1)) {
    if (!at[key] || typeof at[key] !== 'object') at[key] = {};
    at = at[key];
  }
  at[keys.at(-1)] = value;
}

/** El cuerpo de una operación de la sesión: con el token y el usuario que fijó la prueba. */
function withSession(state, body, { token = false, user = false }) {
  const out = body && typeof body === 'object' && !Array.isArray(body) ? body : {};
  const { auth, session } = state;
  if (token && auth.token) setPath(out, auth.token, 'mock-token');
  if (user) {
    for (const key of ['roles', 'permissions']) {
      if (session.user[key] && auth.user?.[key]) setPath(out, auth.user[key], clone(session.user[key]));
    }
  }
  return out;
}

const json = (status, body) => ({ status, body });

/** Un valor de una fila por su ruta con puntos (category.name). */
const valueAt = (row, field) => String(field).split('.').reduce((value, key) => (value == null ? undefined : value[key]), row);

/** El orden que recibe la operación (`-price`, `price:desc`, `price,desc`) como { field, direction }. */
function readSort(text, format) {
  if (!text) return null;
  if (!format || format === 'signed') return text.startsWith('-') ? { field: text.slice(1), direction: 'desc' } : { field: text, direction: 'asc' };
  const [field, direction] = text.split(format === 'colon' ? ':' : ',');
  return field ? { field, direction: direction === 'desc' ? 'desc' : 'asc' } : null;
}

/** Las filas de una colección con la búsqueda y el orden de la petición (`query` de la operación en los datos). */
function queried(rows, rules, query) {
  if (!rules) return rows;
  let out = rows;
  for (const param of rules.search ?? []) {
    const term = String(query[param] ?? '').trim().toLowerCase();
    if (!term) continue;
    out = out.filter((row) => Object.values(row ?? {}).some((value) => ['string', 'number'].includes(typeof value) && String(value).toLowerCase().includes(term)));
  }
  const sort = rules.sort ? readSort(query[rules.sort.param], rules.sort.format) : null;
  if (sort) {
    const sign = sort.direction === 'desc' ? -1 : 1;
    const compare = (a, b) => {
      const [x, y] = [valueAt(a, sort.field), valueAt(b, sort.field)];
      if (x == null || y == null) return x == null ? (y == null ? 0 : 1) : -1;
      return typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y));
    };
    out = [...out].sort((a, b) => sign * compare(a, b));
  }
  return out;
}

/** Una página de las filas (`rules.page`): las filas, el cursor siguiente (o null) y cuántas páginas hay. */
function paged(rows, paging, query) {
  if (!paging) return { rows, next: null, pages: 1 };
  const size = Number(query[paging.sizeParam]) || paging.pageSize;
  const start = paging.cursor ? Number(query[paging.param]) || 0 : (Math.max(1, Number(query[paging.param]) || 1) - 1) * size;
  return { rows: rows.slice(start, start + size), next: start + size < rows.length ? String(start + size) : null, pages: Math.max(1, Math.ceil(rows.length / size)) };
}

const TOTAL_KEYS = ['total', 'totalItems', 'totalElements', 'totalCount', 'count'];

/** Cuántos registros dice tener el ejemplo de una colección en un sobre; 0 si no lo dice. */
const declaredTotal = (sample, at) => (at === null ? 0 : TOTAL_KEYS.map((key) => sample?.[key]).find((value) => typeof value === 'number') ?? 0);

/** Respuesta a una petición, sin red: la usan el servidor y el generador de las pruebas (sus expectativas). */
export function mockRespond(state, { method, pathname, query = {}, body = null }) {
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
  const delay = Array.isArray(scenario?.delay) ? (scenario.delay.shift() ?? 0) : (scenario?.delay ?? 0);
  return { ...answerOf(state, { op, params, scenario, verb, query, body }), delay };
}

/** La respuesta de una operación ya encontrada, con el estado que la prueba le haya forzado. */
function answerOf(state, { op, params, scenario, verb, query, body }) {
  if (scenario?.status && scenario.times !== 0) {
    if (scenario.times) scenario.times -= 1;
    return json(scenario.status, { title: 'Error forzado por la prueba', status: scenario.status });
  }

  // El ejemplo de estos parámetros (ruta y query), si el contrato lo da; si no, el general.
  const variant = (op.success.variants ?? []).find((v) => Object.entries(v.params).every(([name, value]) => String({ ...query, ...params }[name]) === value)) ?? null;
  const sample = clone((variant ?? op.success).body);
  const status = op.success.status;

  const auth = state.auth;
  if (auth) {
    const key = `${op.method} ${op.path}`;
    if (key === auth.signIn) {
      state.session.signedIn = true;
      return json(status, withSession(state, sample, { token: true, user: !auth.me }));
    }
    if ((key === auth.me || key === auth.refresh) && !state.session.signedIn) return json(401, { title: 'Sin sesión', status: 401 });
    if (key === auth.me) return json(status, withSession(state, sample, { user: true }));
    if (key === auth.refresh) return json(status, withSession(state, sample, { token: true }));
    if (key === auth.signOut) state.session.signedIn = false;
  }
  const own = state.collections.get(op.path);
  const parent = state.collections.get(`/${segments(op.path).slice(0, -1).join('/')}`);
  const last = segments(op.path).at(-1);
  const id = last && isParam(last) ? params[last.slice(1, -1)] : null;

  if (verb === 'GET' && own) {
    const { path: at } = collectionPath(sample);
    // Con un ejemplo para estos parámetros, sus filas; si no, las de la colección (con lo creado y lo borrado).
    const rows = variant ? ((at ? sample?.[at] : sample) ?? []) : clone(own.rows);
    const found = scenario?.empty ? [] : queried(rows, op.query, query);
    const shown = ((at ? sample?.[at] : sample) ?? []).length;
    // Sin filtros ni cambios, tantas páginas como dice el ejemplo (35 registros aunque traiga 12): sus filas se repiten.
    const declared = found.length === shown && !op.query?.page?.cursor ? declaredTotal(sample, at) : 0;
    const page = paged(declared > shown && shown ? Array.from({ length: declared }, (_, i) => found[i % shown]) : found, op.query?.page, query);
    if (at === null) return json(status, page.rows);
    const out = { ...sample, [at]: page.rows };
    if (op.query?.page?.cursor) setPath(out, op.query.page.cursor, page.next);
    else if (op.query?.page) for (const key of ['totalPages', 'pageCount', 'pages']) if (typeof out[key] === 'number') out[key] = page.pages;
    // Cuántos registros hay: lo que dice el ejemplo (35, aunque traiga 12) hasta que un filtro, un alta o una baja lo cambia.
    if (found.length !== shown) {
      for (const key of TOTAL_KEYS) if (typeof out[key] === 'number') out[key] = found.length;
    }
    return json(status, out);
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
  // Con credenciales (sesión por cookie) el navegador no acepta comodines: se devuelve el origen y las cabeceras pedidas.
  const corsOf = (req) => ({
    'access-control-allow-origin': req.headers.origin ?? '*',
    'access-control-allow-credentials': 'true',
    'access-control-allow-methods': 'GET,POST,PUT,PATCH,DELETE,OPTIONS',
    'access-control-allow-headers': req.headers['access-control-request-headers'] ?? '*',
    'access-control-expose-headers': '*',
    vary: 'Origin'
  });
  const server = http.createServer(async (req, res) => {
    const cors = corsOf(req);
    const send = (res, { status, body }) => {
      if (body === null || body === undefined || status === 204) {
        res.writeHead(status, cors).end();
        return;
      }
      res.writeHead(status, { ...cors, 'content-type': 'application/json' }).end(JSON.stringify(body));
    };
    if (req.method === 'OPTIONS') {
      res.writeHead(204, cors).end();
      return;
    }
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const raw = Buffer.concat(chunks).toString('utf8');
    let body;
    try {
      body = raw ? JSON.parse(raw) : null;
    } catch {
      body = null; // multipart u otro medio: el mock no lo interpreta
    }
    const { pathname, searchParams } = new URL(req.url, 'http://mock');
    if (req.method === 'GET' && state.events.has(pathname)) {
      // Los eventos pendientes y fuera: el navegador reconecta tras retry.
      const pending = state.events.get(pathname).splice(0);
      const frames = pending.map((e) => `${e.event && e.event !== 'message' ? `event: ${e.event}
` : ''}data: ${JSON.stringify(e.data ?? {})}

`);
      res.writeHead(200, { ...cors, 'content-type': 'text/event-stream', 'cache-control': 'no-cache' }).end(`retry: 1000

${frames.join('')}`);
      return;
    }
    if (req.method === 'POST' && pathname === '/__feel/emit') {
      if (!state.events.has(body?.path)) state.events.set(body?.path, []);
      state.events.get(body.path).push({ event: body.event ?? 'message', data: body.data ?? {} });
      send(res, json(204, null));
      return;
    }
    if (req.method === 'POST' && pathname === '/__feel/reset') {
      state = createMockState(data);
      send(res, json(204, null));
      return;
    }
    if (req.method === 'POST' && pathname === '/__feel/scenario') {
      state.scenarios.set(body.operation, { status: body.status ?? null, empty: Boolean(body.empty), times: body.times ?? null, delay: Array.isArray(body.delay) ? body.delay.map(Number) : Number(body.delay) || 0 });
      send(res, json(204, null));
      return;
    }
    if (req.method === 'POST' && pathname === '/__feel/session') {
      state.session = { signedIn: Boolean(body?.signedIn), user: { roles: body?.roles ?? null, permissions: body?.permissions ?? null } };
      send(res, json(204, null));
      return;
    }
    if (req.method === 'GET' && pathname === '/__feel/requests') {
      send(res, json(200, state.requests));
      return;
    }
    state.requests.push(`${req.method} ${pathname}`);
    const answer = mockRespond(state, { method: req.method, pathname, query: Object.fromEntries(searchParams), body });
    const delay = answer.delay ?? 0;
    if (delay) await new Promise((resolve) => setTimeout(resolve, delay));
    send(res, answer);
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
