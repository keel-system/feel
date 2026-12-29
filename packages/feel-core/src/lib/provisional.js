// Contratos provisionales: cuando el backend aún no tiene el endpoint, `feel contract fake <servicio>` deriva
// un openapi.yaml de las demandas (`needs`) de ese servicio para que el front se pueda generar y probar
// contra mocks. Se deriva, no se inventa: una operación por demanda, con los campos que la pantalla envía y
// muestra. Queda marcado (`info.x-feel-provisional`) y cada operación recuerda de qué demanda sale
// (`x-feel-need`): es también la propuesta exacta para el equipo de backend. `/feel-sync-contract` lo sustituye
// por el contrato real.

import { metaField, sectionActions, sourceOf } from './app.js';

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

/**
 * Secciones de una página con el archivo y la ruta de índices donde están escritas (para reescribirlas
 * conservando comentarios): la página o, si salen de un `use:`, el fragmento.
 */
function sectionsWithPath(page) {
  const found = [];
  const walk = (sections, at) => {
    (sections ?? []).forEach((section, i) => {
      if (!section || typeof section !== 'object') return;
      const here = [...at, i];
      found.push({ section, ...(sourceOf(section) ?? { file: page.file, path: here }) });
      (section.tabs ?? []).forEach((tab, j) => walk(tab.sections, [...here, 'tabs', j, 'sections']));
    });
  };
  walk(page.data.sections, ['sections']);
  (page.data.modals ?? []).forEach((modal, i) => walk(modal.sections, ['modals', i, 'sections']));
  return found;
}

/** Schema de una propiedad según cómo la usa la pantalla (formato de columna, tipo de campo, widget). */
function propertySchema(use) {
  // Los widgets compuestos envían su forma (dsl-reference, «Formularios avanzados»), no un texto.
  if (use?.widget === 'group' && Array.isArray(use.fields)) return fieldsSchema(use.fields);
  if (use?.widget === 'repeater' && Array.isArray(use.fields)) return { type: 'array', items: fieldsSchema(use.fields) };
  if (use?.widget === 'multiselect') return { type: 'array', items: { type: 'string' } };
  if (use?.widget === 'daterange') {
    const day = { type: 'string', format: 'date' };
    return { type: 'object', properties: { from: day, to: day } };
  }
  if (use?.widget === 'checkbox' || use?.widget === 'toggle') return { type: 'boolean' };
  if (use?.type === 'number' || use?.widget === 'range' || use?.widget === 'rating' || NUMERIC_FORMATS.has(use?.format)) return { type: 'number' };
  if (use?.format === 'date' || use?.type === 'date') return { type: 'string', format: 'date' };
  if (use?.format === 'datetime' || use?.type === 'datetime') return { type: 'string', format: 'date-time' };
  if (use?.type === 'email') return { type: 'string', format: 'email' };
  if (use?.type === 'url') return { type: 'string', format: 'uri' };
  return { type: 'string' };
}

/**
 * Objeto con las propiedades `names` (en orden, sin repetir), tipadas por su uso en la pantalla. Un nombre con
 * puntos es una ruta, como la envía el formulario (un fragmento con `prefix`: `shipping.street` →
 * `{ shipping: { street } }`); `required`, también por ruta.
 */
function objectSchema(names, uses, required = []) {
  const root = { type: 'object', properties: {} };
  // El objeto que contiene la ruta `segments` (lo crea si `create`); null si un tramo no es un objeto.
  const parentOf = (segments, create) => {
    let node = root;
    for (const segment of segments) {
      if (!node.properties[segment]) {
        if (!create) return null;
        node.properties[segment] = { type: 'object', properties: {} };
      }
      node = node.properties[segment];
      if (node.type !== 'object' || !node.properties) return null;
    }
    return node;
  };
  for (const name of names) {
    if (!name) continue;
    const segments = String(name).split('.');
    const parent = parentOf(segments.slice(0, -1), true);
    const leaf = segments.at(-1);
    if (parent && !parent.properties[leaf]) parent.properties[leaf] = propertySchema(uses.get(name));
  }
  for (const name of required) {
    const segments = String(name).split('.');
    const parent = parentOf(segments.slice(0, -1), false);
    const leaf = segments.at(-1);
    if (parent?.properties[leaf] && !parent.required?.includes(leaf)) (parent.required ??= []).push(leaf);
  }
  return root;
}

/** Lo que envía una lista de campos de un formulario: los visibles, y obligatorios los que lo son siempre. */
function fieldsSchema(fields) {
  const named = fields.filter((f) => f?.name);
  const uses = new Map(named.map((f) => [f.name, f]));
  // Un `required` condicional ({ when… }) no es siempre: el formulario no lo envía cuando no se cumple.
  return objectSchema(named.filter((f) => f.widget !== 'hidden').map((f) => f.name), uses, named.filter((f) => f.required === true).map((f) => f.name));
}

/** Lo que una sección muestra de cada registro (columnas, campos, tarjeta) y cómo lo usa. */
function shownFields(section) {
  const uses = new Map();
  for (const column of section.columns ?? []) uses.set(column.field, column);
  for (const field of section.fields ?? []) uses.set(field.name, field);
  for (const key of ['title', 'subtitle', 'badge', 'image']) if (section.item?.[key]) uses.set(section.item[key], { format: 'text' });
  for (const meta of section.item?.meta ?? []) uses.set(metaField(meta), typeof meta === 'string' ? {} : { format: meta.format });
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
  const seen = new Set();

  for (const module of model.modules) {
    for (const page of module.pages) {
      if (!page.data) continue;
      const routeId = routeParams(page.data.route ?? '/').includes('id');
      for (const { section, file, path: at } of sectionsWithPath(page)) {
        // Un fragmento usado en varias páginas es una sola demanda, escrita en un solo sitio.
        const key = `${file}#${at.join('/')}`;
        if (seen.has(key)) continue;
        seen.add(key);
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
            const required = (section.fields ?? []).filter((f) => f.required === true).map((f) => f.name);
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
          rewrites.push({ file, path: at, ref: `${service}.${op.operationId}`, params, where });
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
          rewrites.push({ file, path: [...at, list, index], ref: `${service}.${op.operationId}`, params, where: `${where} · ${action.label ?? verb}` });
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
      description: 'Contrato PROVISIONAL derivado por `feel contract fake` de las demandas del diseño. No es el contrato del backend: es la propuesta de lo que el front necesita. Se sustituye por el real con `/feel-sync-contract`.',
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

/** Copia del provisional que se guarda al sustituirlo por el real: `/feel-sync-contract` la usa para remapear. */
export const PROVISIONAL_COPY = 'provisional.openapi.yaml';
