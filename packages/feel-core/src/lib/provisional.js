// Contratos provisionales: cuando el backend aún no tiene el endpoint, `feel contract fake <servicio>` deriva
// un openapi.yaml de las demandas (`needs`) de ese servicio para que el front se pueda generar y probar
// contra mocks. Se deriva, no se inventa: una operación por demanda, con los campos que la pantalla envía y
// muestra. Queda marcado (`info.x-feel-provisional`) y cada operación recuerda de qué demanda sale
// (`x-feel-need`): es también la propuesta exacta para el equipo de backend. `/feel-consume` lo sustituye
// por el contrato real.

import { sectionActions } from './app.js';

export const PROVISIONAL_FLAG = 'x-feel-provisional';

/** Parámetros de una ruta del DSL (/products/:id → [id]); sin importar gen/, que ya importa este módulo. */
const routeParams = (route) => [...String(route).matchAll(/:([A-Za-z_][A-Za-z0-9_]*)/g)].map((m) => m[1]);

/** ¿Es provisional este documento OpenAPI? */
export const isProvisional = (doc) => Boolean(doc?.info?.[PROVISIONAL_FLAG]);

const COLLECTIONS = new Set(['table', 'list', 'cards']);
const NUMERIC_FORMATS = new Set(['number', 'currency', 'percent']);
const DELETE_LABEL = /borrar|eliminar|quitar|delete|remove/i;

const words = (text) => String(text).replace(/([a-z0-9])([A-Z])/g, '$1 $2').split(/[^A-Za-z0-9]+/).filter(Boolean);
const pascal = (text) => words(text).map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()).join('');
const kebab = (text) => words(text).map((w) => w.toLowerCase()).join('-');
/** Recurso de una sección: su id sin el sufijo de su forma (review-list → reviews se queda en review). */
const resourceOf = (id) => kebab(String(id).replace(/[-_](list|table|cards|grid|form|detail|stats|chart|panel|section)$/i, '')) || 'items';

/** Secciones de una página con su ruta de índices en el YAML (para reescribirlas conservando comentarios). */
function sectionsWithPath(page) {
  const found = [];
  const walk = (sections, at) => {
    (sections ?? []).forEach((section, i) => {
      if (!section || typeof section !== 'object') return;
      const here = [...at, i];
      found.push({ section, path: here });
      (section.tabs ?? []).forEach((tab, j) => walk(tab.sections, [...here, 'tabs', j, 'sections']));
    });
  };
  walk(page.sections, ['sections']);
  (page.modals ?? []).forEach((modal, i) => walk(modal.sections, ['modals', i, 'sections']));
  return found;
}

/** Schema de una propiedad según cómo la usa la pantalla (formato de columna, tipo de campo, widget). */
function propertySchema(use) {
  if (use?.widget === 'checkbox' || use?.widget === 'toggle') return { type: 'boolean' };
  if (use?.type === 'number' || use?.widget === 'range' || use?.widget === 'rating' || NUMERIC_FORMATS.has(use?.format)) return { type: 'number' };
  if (use?.format === 'date' || use?.type === 'date') return { type: 'string', format: 'date' };
  if (use?.format === 'datetime' || use?.type === 'datetime') return { type: 'string', format: 'date-time' };
  if (use?.type === 'email') return { type: 'string', format: 'email' };
  if (use?.type === 'url') return { type: 'string', format: 'uri' };
  return { type: 'string' };
}

/** Objeto con las propiedades `names` (en orden, sin repetir), tipadas por su uso en la pantalla. */
function objectSchema(names, uses, required = []) {
  const properties = {};
  for (const name of names) if (name && !properties[name]) properties[name] = propertySchema(uses.get(name));
  const schema = { type: 'object', properties };
  const req = required.filter((name) => properties[name]);
  if (req.length) schema.required = req;
  return schema;
}

/** Lo que una sección muestra de cada registro (columnas, campos, tarjeta) y cómo lo usa. */
function shownFields(section) {
  const uses = new Map();
  for (const column of section.columns ?? []) uses.set(column.field, column);
  for (const field of section.fields ?? []) uses.set(field.name, field);
  for (const key of ['title', 'subtitle', 'badge', 'image']) if (section.item?.[key]) uses.set(section.item[key], { format: 'text' });
  for (const meta of section.item?.meta ?? []) uses.set(meta, {});
  return uses;
}

/**
 * Deriva las operaciones de las demandas de `service` en la app. Devuelve `{ operations, rewrites }`:
 * `operations` = [{ operationId, method, path, operation }] y `rewrites` = por archivo de página, qué nodo
 * del YAML pasa de `needs` a `operation` (con sus `params`).
 */
export function deriveProvisional(model, service, { includeUnassigned = false } = {}) {
  const operations = [];
  const rewrites = [];
  const taken = new Set();
  const ids = new Set();

  const claim = (method, path, fallback) => {
    let p = path;
    if (taken.has(`${method} ${p}`)) p = `${path.replace(/\/\{id\}$/, '')}/${fallback}${path.endsWith('{id}') ? '/{id}' : ''}`;
    taken.add(`${method} ${p}`);
    return p;
  };
  const uniqueId = (id) => {
    let candidate = id;
    for (let n = 2; ids.has(candidate); n++) candidate = `${id}${n}`;
    ids.add(candidate);
    return candidate;
  };
  const wanted = (needs) => needs && (needs.service === service || (includeUnassigned && !needs.service));

  for (const module of model.modules) {
    for (const page of module.pages) {
      if (!page.data) continue;
      const routeId = routeParams(page.data.route ?? '/').includes('id');
      for (const { section, path: at } of sectionsWithPath(page.data)) {
        const where = `${module.name}/${page.name} · ${section.id}`;

        if (wanted(section.needs)) {
          const need = section.needs;
          const resource = resourceOf(section.id);
          const uses = shownFields(section);
          const output = [...(need.output ?? []), ...uses.keys()];
          let op;
          if (COLLECTIONS.has(section.type) || section.type === 'chart') {
            const row = objectSchema(['id', ...output], uses);
            op = {
              operationId: uniqueId(`list${pascal(resource)}`),
              method: 'GET',
              path: claim('GET', `/${resource}`, kebab(section.id)),
              response: { status: '200', schema: { type: 'object', properties: { items: { type: 'array', items: row } }, required: ['items'] } }
            };
          } else if (section.type === 'form') {
            const input = [...(need.input ?? []), ...(section.fields ?? []).filter((f) => f.widget !== 'hidden').map((f) => f.name)];
            const required = (section.fields ?? []).filter((f) => f.required).map((f) => f.name);
            const update = routeId;
            op = {
              operationId: uniqueId(`${update ? 'update' : 'create'}${pascal(resource)}`),
              method: update ? 'PUT' : 'POST',
              path: claim(update ? 'PUT' : 'POST', update ? `/${resource}/{id}` : `/${resource}`, kebab(section.id)),
              body: objectSchema(input, uses, required),
              response: { status: update ? '200' : '201', schema: objectSchema(['id', ...(need.output ?? [])], uses) }
            };
          } else {
            const byId = section.type === 'detail' && routeId;
            op = {
              operationId: uniqueId(`get${pascal(resource)}`),
              method: 'GET',
              path: claim('GET', byId ? `/${resource}/{id}` : `/${resource}`, kebab(section.id)),
              response: { status: '200', schema: objectSchema(byId ? ['id', ...output] : output, uses) }
            };
          }
          const params = op.path.includes('{id}') ? { id: 'route.id' } : null;
          operations.push(toOperation(op, need, where));
          rewrites.push({ file: page.file, path: at, ref: `${service}.${op.operationId}`, params, where });
        }

        sectionActions(section).forEach(({ action, list }) => {
          if (!wanted(action.needs)) return;
          const need = action.needs;
          const index = (section[list] ?? []).indexOf(action);
          const resource = resourceOf(section.id);
          const onRow = list === 'rowActions';
          const remove = Boolean(action.confirm) && DELETE_LABEL.test(action.label ?? '');
          const verb = kebab(action.id ?? action.label ?? 'run');
          const op = remove
            ? { operationId: uniqueId(`delete${pascal(resource)}`), method: 'DELETE', path: claim('DELETE', `/${resource}/{id}`, verb), response: { status: '204' } }
            : {
                operationId: uniqueId(`${words(verb)[0] ?? 'run'}${pascal(resource)}`),
                method: 'POST',
                path: claim('POST', onRow || routeId ? `/${resource}/{id}/${verb}` : `/${resource}/${verb}`, verb),
                body: need.input?.length ? objectSchema(need.input, new Map()) : null,
                response: { status: '200', schema: objectSchema(['id', ...(need.output ?? [])], new Map()) }
              };
          const params = op.path.includes('{id}') ? { id: onRow ? 'item.id' : 'route.id' } : null;
          operations.push(toOperation(op, need, `${where} · ${action.label ?? verb}`));
          rewrites.push({ file: page.file, path: [...at, list, index], ref: `${service}.${op.operationId}`, params, where: `${where} · ${action.label ?? verb}` });
        });
      }
    }
  }
  return { operations, rewrites };
}

function toOperation(op, need, where) {
  const operation = {
    operationId: op.operationId,
    summary: need.description,
    'x-feel-need': { where, description: need.description, ...(need.notes ? { notes: need.notes } : {}) }
  };
  if (op.path.includes('{id}')) operation.parameters = [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }];
  if (op.body) operation.requestBody = { required: true, content: { 'application/json': { schema: op.body } } };
  operation.responses = op.response.schema
    ? { [op.response.status]: { description: 'ok', content: { 'application/json': { schema: op.response.schema } } } }
    : { [op.response.status]: { description: 'ok' } };
  return { operationId: op.operationId, method: op.method, path: op.path, operation };
}

/**
 * Documento OpenAPI provisional del servicio: el que ya hubiera (si era provisional) más las operaciones
 * nuevas. Una operación ya presente (mismo operationId) no se duplica.
 */
export function provisionalDocument(service, operations, existing = null) {
  const doc = existing ?? {
    openapi: '3.1.0',
    info: {
      title: `${service} (provisional)`,
      version: '0.0.0-provisional',
      description: 'Contrato PROVISIONAL derivado por `feel contract fake` de las demandas del diseño. No es el contrato del backend: es la propuesta de lo que el front necesita. Se sustituye por el real con `/feel-consume`.',
      [PROVISIONAL_FLAG]: true
    },
    paths: {}
  };
  const present = new Set(Object.values(doc.paths ?? {}).flatMap((item) => Object.values(item ?? {}).map((o) => o?.operationId)));
  for (const { method, path, operation } of operations) {
    if (present.has(operation.operationId)) continue;
    doc.paths[path] ??= {};
    doc.paths[path][method.toLowerCase()] = operation;
  }
  return doc;
}

/** Copia del provisional que se guarda al sustituirlo por el real: `/feel-consume` la usa para remapear. */
export const PROVISIONAL_COPY = 'provisional.openapi.yaml';

/**
 * Qué fue de cada operación del provisional en el contrato real: `same` (mismo operationId), `moved`
 * (mismo método y ruta con otro operationId) o `missing` (el real no tiene nada parecido). Las páginas que
 * las usan quedan con REF-OPERATION hasta remapearlas.
 */
export function compareWithReal(provisional, real) {
  const byRoute = new Map([...real].map(([id, op]) => [`${op.method} ${op.path}`, id]));
  return [...provisional].map(([id, op]) => {
    const route = `${op.method} ${op.path}`;
    if (real.has(id)) return { id, route, status: 'same', match: id };
    if (byRoute.has(route)) return { id, route, status: 'moved', match: byRoute.get(route) };
    return { id, route, status: 'missing', match: null };
  });
}
