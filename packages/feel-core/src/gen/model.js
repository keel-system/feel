// Modelo neutral de una app para los generadores (uno por framework): lo que se deduce del
// diseño sin saber en qué framework se escribirá. Dos generadores del mismo diseño nacen de las
// mismas decisiones: rutas, guardas, layouts efectivos, operaciones resueltas contra el contrato,
// reglas de validación de cada campo y qué piezas de interfaz comparten varios módulos.
//
// Regla: nada de este directorio nombra un framework ni una librería de interfaz
// (test/gen-neutral.test.js).

import fs from 'node:fs';
import path from 'node:path';
import { effectiveLayout, fullRoute, loadApp, nestedFields, sectionActions, walkSections } from '../lib/app.js';
import { deref, loadContract, requestBodyMedia, requestBodyShape } from '../lib/contracts.js';
import { isProvisional } from '../lib/provisional.js';
import { errorPolicy } from './errors.js';
import { declaredFeatures } from './features.js';
import { layoutKey, mobileNavigation, pushOf } from './mobile.js';
import { camelCase } from './naming.js';
import { successResponse } from './samples.js';
import { declaredStates, readState, stateReferences } from './state.js';
import { appTexts, localizeTexts } from './texts.js';

const QUERY_METHODS = new Set(['GET', 'HEAD']);

/**
 * Ruta desde la que el front sirve las imágenes de los ejemplos de un contrato: un ejemplo que vale
 * `media/<archivo>` (feel contract examples) apunta a contracts/<servicio>/media/<archivo>, y el generador lo
 * copia a donde su servidor publique `${MEDIA_URL}/<servicio>/<archivo>`.
 */
export const MEDIA_URL = '/feel-media';
const MEDIA_REF = /^media\/([A-Za-z0-9][A-Za-z0-9._-]*)$/;

/** El cuerpo de ejemplo con sus `media/<archivo>` (los que existen) cambiados por su URL; `found` recoge los archivos. */
function withMedia(value, service, dir, found) {
  if (typeof value === 'string') {
    const match = value.match(MEDIA_REF);
    const source = match ? path.join(dir, match[1]) : null;
    if (!source || !fs.existsSync(source)) return value;
    found.push({ service, file: match[1], source, url: `${MEDIA_URL}/${service}/${match[1]}` });
    return `${MEDIA_URL}/${service}/${match[1]}`;
  }
  if (Array.isArray(value)) return value.map((v) => withMedia(v, service, dir, found));
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, withMedia(v, service, dir, found)]));
  return value;
}

/**
 * Raíces de la gramática de expresiones del DSL. Las cuatro primeras son de 0.1; `session` lee el usuario de
 * la sesión (D1), `selection` las filas seleccionadas de una tabla (D4), `state` el estado de cliente declarado
 * (D8) y `env` la reserva 0.2 para la configuración.
 */
export const EXPRESSION_ROOTS = Object.freeze(['route', 'query', 'item', 'form', 'session', 'selection', 'state', 'env']);
const EXPRESSION = new RegExp(`^(${EXPRESSION_ROOTS.join('|')})\\.([A-Za-z_][A-Za-z0-9_]*(?:\\.[A-Za-z_][A-Za-z0-9_]*)*)$`);

/**
 * Una expresión del DSL: `<raíz>.<nombre>` (route.id, item.category.name, form.email…) o un literal.
 * `name` es lo que sigue a la raíz y `path` sus segmentos.
 */
export function parseExpression(value) {
  if (typeof value === 'string') {
    const match = EXPRESSION.exec(value);
    if (match) return { source: match[1], name: match[2], path: match[2].split('.') };
  }
  return { source: 'literal', value };
}

/**
 * El campo de cada opción que la marca como la elegida de entrada (`options.default`, DSL 0.3), o null. Solo con
 * opciones de una operación que no dependen de otro campo ni de lo que se escribe: esas llegan después que el formulario.
 */
export function optionDefaultOf(field) {
  const source = field?.options;
  if (!source || Array.isArray(source) || typeof source.default !== 'string' || !source.operation) return null;
  return Object.values(source.params ?? {}).some((value) => parseExpression(value).source === 'form') ? null : source.default;
}

/**
 * Los campos del formulario que se rellenan con la opción elegida (`options.set`, DSL 0.3): `[campo, campo de la opción]`.
 * Solo con opciones de una operación (o de una búsqueda) y una elegida: un multiselect elige varias.
 */
export function optionSetOf(field) {
  const source = field?.options;
  if (!source || Array.isArray(source) || !source.set || field.widget === 'multiselect') return [];
  return Object.entries(source.set);
}

/** Lo que `session.*` puede leer: los campos del usuario de la sesión (auth.user). */
export const SESSION_FIELDS = Object.freeze(['id', 'name', 'roles', 'permissions']);

/** Expresión de un valor de `params` (el nombre de 0.1). */
export const parseParam = parseExpression;

/** Parámetros de ruta de un path: /products/:id/edit → [id] · /products/{id} → [id]. */
export function pathParams(route) {
  return [...String(route).matchAll(/[:{]([A-Za-z_][A-Za-z0-9_]*)\}?/g)].map((m) => m[1]);
}

function operationParameters(doc, pathItem, operation, where) {
  const all = [...(pathItem?.parameters ?? []), ...(operation.parameters ?? [])]
    .map((p) => deref(doc, p))
    .filter((p) => p && p.in === where);
  const byName = new Map(all.map((p) => [p.name, { name: p.name, required: Boolean(p.required), schema: deref(doc, p.schema) ?? null }]));
  return [...byName.values()];
}

function resolveOperations(root, services) {
  const contracts = new Map();
  for (const service of services) contracts.set(service, loadContract(root, service));
  const resolve = (ref) => {
    const [service, operationId] = ref.split('.');
    const contract = contracts.get(service);
    const found = contract?.operations.get(operationId);
    if (!found) return null;
    const { method, path: opPath, operation } = found;
    const pathItem = contract.doc.paths?.[opPath];
    const body = requestBodyShape(contract.doc, operation);
    const declaredPath = operationParameters(contract.doc, pathItem, operation, 'path');
    const declaredPathParams = declaredPath.map((p) => p.name);
    const queryParams = operationParameters(contract.doc, pathItem, operation, 'query');
    const media = [];
    const { required: responseRequired, ...success } = successResponse(contract.doc, operation);
    return {
      ref,
      service,
      operationId,
      method,
      path: opPath,
      kind: QUERY_METHODS.has(method) ? 'query' : 'mutation',
      pathParams: declaredPathParams.length ? declaredPathParams : pathParams(opPath),
      queryParams,
      body: body ? { properties: [...body.properties], required: [...body.required] } : null,
      kinds: {
        path: Object.fromEntries(declaredPath.map((p) => [p.name, valueKind(contract.doc, p.schema)])),
        query: Object.fromEntries(queryParams.map((p) => [p.name, valueKind(contract.doc, p.schema)])),
        body: bodyKinds(contract.doc, operation)
      },
      request: requestBodyOf(contract.doc, operation),
      success: {
        ...success,
        body: withMedia(success.body, service, path.join(path.dirname(contract.file), 'media'), media),
        ...(success.variants
          ? { variants: success.variants.map((v) => ({ ...v, body: withMedia(v.body, service, path.join(path.dirname(contract.file), 'media'), media) })) }
          : {})
      },
      // Las propiedades de primer nivel que la respuesta garantiza (null si su esquema no las declara).
      responseRequired,
      // Las imágenes de su ejemplo (contracts/<servicio>/media/): { service, file, source, url }.
      media,
      responseMedia: responseMedia(contract.doc, operation),
      summary: operation.summary ?? null,
      usedBy: []
    };
  };
  return { contracts, resolve };
}

/**
 * Tipo de un valor del contrato como DATO: lo que un generador necesita para convertir el texto de
 * una ruta, una query o un input al tipo que espera la API (string, integer, number, boolean…).
 */
export function valueKind(doc, schema) {
  const s = deref(doc, schema);
  if (!s || typeof s !== 'object') return { type: 'unknown', enum: null, format: null };
  const declared = Array.isArray(s.type) ? s.type.find((t) => t !== 'null') : s.type;
  const enumValues = Array.isArray(s.enum) ? s.enum.filter((v) => v !== null) : null;
  const type = declared ?? (enumValues?.length ? typeof enumValues[0] : s.properties ? 'object' : s.items ? 'array' : 'unknown');
  // Una lista de valores cerrados (tags: [new, sale]) lleva el tipo de sus elementos: un multiselect los valida.
  const items = type === 'array' && s.items ? valueKind(doc, s.items) : null;
  return { type, enum: enumValues?.length ? enumValues : null, format: s.format ?? null, ...(items?.enum ? { items } : {}) };
}

/** Tipo de cada propiedad de primer nivel del cuerpo (allOf aplanado), o {} si no se puede saber. */
function bodyKinds(doc, operation) {
  const media = deref(doc, operation.requestBody)?.content?.[requestBodyMedia(doc, operation)];
  const kinds = {};
  const walk = (schema, depth = 0) => {
    const s = deref(doc, schema);
    if (!s || typeof s !== 'object' || depth > 6) return;
    for (const part of s.allOf ?? []) walk(part, depth + 1);
    for (const [name, value] of Object.entries(s.properties ?? {})) kinds[name] = valueKind(doc, value);
  };
  walk(media?.schema);
  return kinds;
}

/** El tipo de medio de la respuesta de éxito (el primer 2xx), o null si no tiene cuerpo. */
function responseMedia(doc, operation) {
  const status = Object.keys(operation?.responses ?? {}).filter((code) => /^2\d\d$/.test(code)).sort()[0];
  const content = deref(doc, operation?.responses?.[status])?.content;
  return content ? (Object.keys(content)[0] ?? null) : null;
}

/** Extensión de un archivo por su tipo de medio. */
const EXTENSIONS = { 'text/csv': 'csv', 'application/pdf': 'pdf', 'application/json': 'json', 'text/plain': 'txt', 'application/zip': 'zip', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'xlsx' };

/**
 * El nombre del archivo de una acción `download` (D4): `filename` (o el id de la sección) y `format` (o la extensión
 * del tipo de la respuesta). Si el servidor manda Content-Disposition, la app usa el suyo.
 */
export function downloadName(action, section, op = null) {
  const ext = action.format ?? EXTENSIONS[String(op?.responseMedia ?? '').split(';')[0]] ?? 'bin';
  return `${action.filename ?? section.id}.${ext}`;
}

/** Cuerpo de la petición: tipo de medio y si es obligatorio (aunque su forma no se pueda deducir). */
function requestBodyOf(doc, operation) {
  const media = requestBodyMedia(doc, operation);
  return media ? { media, required: Boolean(deref(doc, operation.requestBody)?.required) } : null;
}

/** Une la condición de un grupo con la de un campo suyo: `visible` se cumplen las dos; `disabled` y `readonly`, una. */
function inherit(group, own, combine) {
  if (group === undefined || group === (combine === 'all' ? true : false)) return own;
  if (own === undefined) return group;
  return { [combine]: [group, own] };
}

/**
 * Los campos de un formulario como los ve el valor que se envía (DSL 0.2): los de un `group` llevan delante
 * el nombre del grupo (address → address.street) y heredan su `visible`, `disabled` y `readonly`; el grupo no
 * cuenta. Un `repeater` es un campo (una lista) cuyos `fields` van por fila, con su nombre relativo.
 */
export function formFields(fields, prefix = '', group = {}) {
  const out = [];
  for (const field of fields ?? []) {
    if (!field || typeof field !== 'object') continue;
    const name = prefix ? `${prefix}.${field.name}` : field.name;
    const own = {
      visible: inherit(group.visible, field.visible, 'all'),
      disabled: inherit(group.disabled, field.disabled, 'any'),
      readonly: inherit(group.readonly, field.readonly, 'any')
    };
    if (field.widget === 'group') out.push(...formFields(field.fields, name, own));
    else out.push(prefix ? { ...field, name, ...Object.fromEntries(Object.entries(own).filter(([, v]) => v !== undefined)) } : field);
  }
  return out;
}

/** Todos los campos declarados, también los de grupos y filas (para contar widgets y operaciones). */
export const allFields = nestedFields;

const UNITS = { B: 1, KB: 1024, MB: 1024 ** 2, GB: 1024 ** 3 };

/** `2MB` → bytes. */
export function byteSize(text) {
  const match = /^([0-9]+(?:\.[0-9]+)?)(B|KB|MB|GB)$/.exec(String(text));
  return match ? Math.round(Number(match[1]) * UNITS[match[2]]) : null;
}

/**
 * El parámetro de query que lleva el valor de un campo a su validación remota: el declarado (`param`), el que se
 * llama como el campo o el único que tenga la operación; null si no hay ninguno.
 */
export function remoteParam(field, op) {
  const names = (op?.queryParams ?? []).map((p) => p.name);
  const own = String(field.name).split('.').at(-1);
  const declared = field.validation?.remote?.param;
  if (declared) return names.includes(declared) ? declared : null;
  return names.includes(own) ? own : names.length === 1 ? names[0] : null;
}

/** Parámetros de query con los que un contrato suele recibir el orden de una colección. */
const SORT_PARAMS = ['sort', 'sortBy', 'orderBy', 'order_by', 'ordering'];

/** Un orden escrito como en la URL: `price` ascendente, `-price` descendente. */
export function parseSort(text) {
  const value = String(text ?? '');
  if (!value || value === '-') return null;
  return value.startsWith('-') ? { field: value.slice(1), direction: 'desc' } : { field: value, direction: 'asc' };
}

/** Un orden de la URL (`-price`) como lo espera el contrato: signed (`-price`), colon (`price:desc`) o comma (`price,desc`). */
export function encodeSort(text, format = 'signed') {
  const sort = parseSort(text);
  if (!sort || format === 'signed') return sort ? String(text) : null;
  return `${sort.field}${format === 'colon' ? ':' : ','}${sort.direction}`;
}

/** Lo contrario de encodeSort: el orden que recibe la operación, escrito como en la URL. */
export function decodeSort(text, format = 'signed') {
  if (format === 'signed') return parseSort(text);
  const [field, direction] = String(text ?? '').split(format === 'colon' ? ':' : ',');
  return field ? { field, direction: direction === 'desc' ? 'desc' : 'asc' } : null;
}

/**
 * El orden y la búsqueda de una colección (D4) como datos. `sort` existe si la sección lo declara o tiene
 * columnas `sortable`: `param` es el parámetro de query del contrato que lo recibe (el declarado o uno de
 * SORT_PARAMS; null si no lo tiene) y `fields`, las columnas que lo cambian. `search.param` es el search param
 * de la URL y, si `found`, también el parámetro de query de la operación.
 */
export function collectionQuery(section, op) {
  const names = (op?.queryParams ?? []).map((p) => p.name);
  const fields = (section.columns ?? []).filter((c) => c.sortable).map((c) => c.field);
  let sort = null;
  if (section.sort || fields.length) {
    const declared = section.sort?.param ?? null;
    const param = declared ? (names.includes(declared) ? declared : null) : (SORT_PARAMS.find((name) => names.includes(name)) ?? null);
    sort = { param, declared, default: section.sort?.default ?? null, format: section.sort?.format ?? 'signed', fields };
  }
  const search = section.search
    ? { param: section.search.param ?? 'q', found: names.includes(section.search.param ?? 'q'), live: Boolean(section.search.live) }
    : null;
  return { sort, search };
}

/**
 * Los search params de la URL con el estado de una colección: su página y su orden (`productsPage`,
 * `productsSort`). La URL es parte del diseño: la comparten los generadores y la prueba la comprueba.
 */
export function collectionKeys(section) {
  const base = camelCase(section.id);
  return { page: `${base}Page`, sort: `${base}Sort` };
}

/**
 * El search param de un filtro: su nombre o, si otra sección de la página tiene uno que se llama igual, el suyo propio
 * (`newArrivalsCategory`), para que filtrar una no filtre la otra. Lo comparten si el diseño usa ese nombre como dato de
 * la página: un `params` con `in: query`, un `query.<nombre>` o un enlace desde otra página.
 */
export const filterKey = (page, section, filter) => page.filterKeys?.[`${section.id}/${filter.name}`] ?? filter.name;

/** Los nombres que otras piezas del diseño dan a una página en su dirección: los `params` de sus enlaces y el de un buscador. */
function givenNames(node, id, names = new Set()) {
  if (Array.isArray(node)) for (const item of node) givenNames(item, id, names);
  else if (node && typeof node === 'object') {
    if (node.to === id || node.navigate === id) {
      for (const name of Object.keys(node.params ?? {})) names.add(name);
      if (node.param) names.add(node.param);
    }
    for (const value of Object.values(node)) givenNames(value, id, names);
  }
  return names;
}

/** Los filtros de una página con search param propio: `{ '<sección>/<filtro>': clave }` (`filterKey`). */
function ownFilterKeys(page, pieces) {
  const owners = new Map();
  walkSections(page.spec, (section) => {
    for (const filter of section.filters ?? []) owners.set(filter.name, [...(owners.get(filter.name) ?? []), section]);
  });
  const repeated = [...owners].filter(([name, sections]) => sections.length > 1 && !page.queryParams.includes(name));
  if (!repeated.length) return {};
  const given = givenNames(pieces, page.id);
  const text = JSON.stringify(page.spec);
  const own = repeated.filter(([name]) => !given.has(name) && !new RegExp(`\\bquery\\.${name}\\b`).test(text));
  return Object.fromEntries(own.flatMap(([name, sections]) => sections.map((section) => [`${section.id}/${name}`, camelCase(`${section.id}-${name}`)])));
}

/** Parámetros de query con los que un contrato suele recibir la página y su tamaño. */
const PAGE_PARAMS = ['page', 'pageNumber', 'page_number'];
const SIZE_PARAMS = ['size', 'pageSize', 'page_size', 'limit', 'perPage', 'per_page'];

/**
 * La paginación de una colección como datos (D4), o null si no pagina. `mode` es pages o infinite; `param`, el
 * parámetro de query del contrato que lleva la página (o el cursor), null si no lo tiene; `sizeParam`, el del
 * tamaño (null si no hay), y `pageSize` el tamaño declarado. Con `cursor`, la respuesta trae el siguiente en
 * `cursor.next`; sin él, `total` es la propiedad de la respuesta con el número de páginas (si la tiene) e `items`
 * dónde están las filas (null: la respuesta es la lista).
 */
export function paginationOf(section, op = null) {
  const raw = section.pagination;
  const spec = typeof raw === 'string' ? { mode: raw } : raw;
  if (!spec?.mode || spec.mode === 'none') return null;
  const names = (op?.queryParams ?? []).map((p) => p.name);
  const pick = (declared, candidates) => (declared ? (names.includes(declared) ? declared : null) : (candidates.find((name) => names.includes(name)) ?? null));
  const cursor = spec.cursor ? { param: spec.cursor.param ?? 'cursor', next: spec.cursor.next } : null;
  const collection = collectionOf(op?.success?.body);
  return {
    mode: spec.mode,
    pageSize: spec.pageSize ?? null,
    declared: cursor ? cursor.param : (spec.param ?? null),
    param: cursor ? (names.includes(cursor.param) ? cursor.param : null) : pick(spec.param, PAGE_PARAMS),
    sizeParam: pick(spec.sizeParam, SIZE_PARAMS),
    cursor,
    total: cursor ? null : collection.total,
    items: collection.path
  };
}

/**
 * Una plantilla de texto del DSL (D5: `document.title`, `breadcrumb.from`): «Pedido {item.number}» → partes de
 * texto y de expresión. `{page}` (en la plantilla de la app) es el título de la página.
 */
export function templateParts(text) {
  const parts = [];
  const re = /\{([^{}]+)\}/g;
  let at = 0;
  for (const match of String(text ?? '').matchAll(re)) {
    if (match.index > at) parts.push({ text: text.slice(at, match.index) });
    const raw = match[1].trim();
    parts.push(raw === 'page' ? { page: true } : { expr: raw, parsed: parseExpression(raw) });
    at = match.index + match[0].length;
  }
  if (at < String(text ?? '').length) parts.push({ text: String(text).slice(at) });
  return parts;
}

/** La miga de una página: `breadcrumb` como texto o `{ label, from }`; sin declarar, su título. */
export function breadcrumbOf(spec) {
  const raw = spec?.breadcrumb;
  if (typeof raw === 'string') return { label: raw, from: null };
  return { label: raw?.label ?? spec?.title ?? spec?.page ?? '', from: raw?.from ?? null };
}

/**
 * El registro de una página (lo que leen `item.*` en su `document.title` y en su `breadcrumb.from`, D5): la lectura
 * del primer `detail` o `stats` que se ve al entrar o, si no hay, la de `defaults` del primer formulario. Null si no
 * carga ninguno. `section` es la sección y `read`, `{ operation, params }`.
 */
export function pageRecord(spec) {
  // Lo que se ve al entrar: las secciones de primer nivel y las de la primera pestaña de cada `tabs`.
  const sections = (spec?.sections ?? []).flatMap((s) => (s.type === 'tabs' ? [s, ...(s.tabs?.[0]?.sections ?? [])] : [s]));
  const record = sections.find((s) => ['detail', 'stats'].includes(s.type) && s.operation);
  if (record) return { section: record, read: { operation: record.operation, params: record.params ?? {} } };
  const form = sections.find((s) => s.type === 'form' && s.defaults?.operation);
  return form ? { section: form, read: { operation: form.defaults.operation, params: form.defaults.params ?? {} } } : null;
}

/**
 * Las migas de una página (D5): las páginas cuya ruta es un prefijo de la suya (por segmentos), de la más corta a
 * ella misma. Cada una con su texto (`breadcrumbOf`).
 */
export function breadcrumbTrail(model, page) {
  const segments = (p) => p.path.split('/').filter(Boolean);
  const mine = segments(page);
  return model.pages
    .filter((other) => {
      const theirs = segments(other);
      return theirs.length <= mine.length && theirs.every((segment, i) => segment === mine[i]);
    })
    .sort((a, b) => segments(a).length - segments(b).length)
    .map((other) => ({ page: other, label: breadcrumbOf(other.spec).label }));
}

/** Un path con un tramo más: /catalog + preview/:id → /catalog/preview/:id. */
const joinPath = (base, segment) => `${String(base).replace(/\/+$/, '')}/${String(segment).replace(/^\/+/, '')}`;

/**
 * Las subrutas de una página (D5): cada modal con `route` y cada pestaña, salvo la primera (que es la página), de
 * una sección `tabs` de primer nivel con `routed`. Con su tramo, su path completo y sus parámetros propios.
 * `page` es `{ path, spec }`.
 */
export function childRoutes(page) {
  const out = [];
  for (const modal of page.spec?.modals ?? []) {
    if (modal.route) out.push({ kind: 'modal', id: modal.id, segment: modal.route, path: joinPath(page.path, modal.route), params: pathParams(modal.route), modal });
  }
  for (const section of page.spec?.sections ?? []) {
    if (section.type !== 'tabs' || !section.routed) continue;
    for (const tab of (section.tabs ?? []).slice(1)) {
      out.push({ kind: 'tab', id: tab.id, segment: tab.id, path: joinPath(page.path, tab.id), params: [], section, tab });
    }
  }
  return out;
}

/** ¿Guarda una pestaña lo que se escribe en ella? Con un formulario, sigue montada al pasar a otra (F119). */
export const keepsTab = (tab) => (tab.sections ?? []).some((section) => section.type === 'form');

/**
 * Las direcciones de una página: la suya y las de sus modales y pestañas con ruta (D5), como fuente de una expresión
 * regular cuyo primer grupo es la de la página (con su registro). null si solo tiene la suya. Abrir uno de esos modales
 * no es salir de la página (F118); otra página que caiga en el patrón de uno queda fuera.
 */
export function pageAddresses(model, page) {
  const children = childRoutes(page);
  if (!children.length) return null;
  const source = (path) => path.split('/').map((part) => (/^[:{]/.test(part) ? '[^/]+' : part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))).join('/');
  const own = source(page.path === '/' ? '' : page.path);
  const inside = children.map((child) => source(`/${child.segment}`)).join('|');
  const taken = new RegExp(`^${own}(?:${inside})$`);
  const others = model.pages.filter((p) => p.path !== page.path && taken.test(p.path.replace(/[:{][^/]+/g, 'x'))).map((p) => source(p.path));
  return `^${others.length ? `(?!(?:${others.join('|')})/?$)` : ''}(${own})(?:${inside})?/?$`;
}

/** A dónde lleva un clic en un elemento de una colección (`rowLink`, D4): `{ to, modal, params }` (una página o un modal) o null. */
export function rowLinkOf(section) {
  if (!section.rowLink) return null;
  return typeof section.rowLink === 'string' ? { to: section.rowLink, modal: null, params: {} } : { to: section.rowLink.to ?? null, modal: section.rowLink.modal ?? null, params: section.rowLink.params ?? {} };
}

const DURATIONS = { ms: 1, s: 1000, m: 60_000, h: 3_600_000 };

/** `30s` → milisegundos (también `500ms`, `1m`, `2h`), o null si no es una duración. */
export function durationMs(text) {
  const match = /^([0-9]+)(ms|s|m|h)$/.exec(String(text ?? ''));
  return match ? Number(match[1]) * DURATIONS[match[2]] : null;
}

/**
 * La política de datos de una sección (D6) como datos, o null si no declara ninguna: cada cuánto se vuelve a pedir
 * (`every`, ms), si se pide al volver a la pestaña (`onFocus`, cuando ya no está fresca), cuánto tiempo está fresca
 * (`fresh`, ms) y qué eventos del servidor la invalidan (`realtime`: la ruta SSE, el tipo de evento y las otras
 * lecturas que invalida además de la suya).
 */
export function liveDataOf(section) {
  if (!section.refresh && !section.cache && !section.realtime) return null;
  const realtime = section.realtime
    ? { sse: section.realtime.sse, event: section.realtime.event ?? 'message', invalidates: [...(section.realtime.invalidates ?? [])] }
    : null;
  return {
    every: durationMs(section.refresh?.every),
    onFocus: Boolean(section.refresh?.onFocus),
    fresh: durationMs(section.cache?.fresh),
    realtime
  };
}

/**
 * Qué cambia al momento una acción optimista (D6) en las filas que ya se ven, o null si no lo es: `remove` quita la
 * fila; `set`, los campos que se ponen en ella (el `set` declarado o, con `optimistic: true`, los del cuerpo que la
 * acción envía). Con `true`, un DELETE quita la fila. `undecided`: es optimista pero no se sabe qué cambiar.
 */
export function optimisticOf(action, op = null) {
  const raw = action.optimistic;
  if (!raw) return null;
  if (raw.remove) return { remove: true, set: null, body: [] };
  if (raw.set) return { remove: false, set: { ...raw.set }, body: [] };
  if (op?.method === 'DELETE') return { remove: true, set: null, body: [] };
  const body = Object.keys(action.params ?? {}).filter((name) => op?.body?.properties.includes(name));
  if (body.length) return { remove: false, set: null, body };
  return { undecided: true, remove: false, set: null, body: [] };
}

/** Tipo del valor de los widgets que no dependen de `type`. */
const WIDGET_VALUES = { checkbox: 'boolean', toggle: 'boolean', file: 'file', multiselect: 'list', repeater: 'rows', daterange: 'daterange' };

const INPUT_TYPES = {
  number: 'number',
  date: 'date',
  datetime: 'datetime',
  time: 'time',
  email: 'email',
  url: 'url',
  color: 'color'
};

/**
 * Reglas de validación de un campo como DATOS: lo declarado en `validation`, `required`, el tipo
 * del input y lo que el contrato exige (`body.required`). Cada generador las escribe con su
 * librería de validación. Un `required` condicional (D2) no es `required`: va en `requiredWhen` (la
 * condición, sin normalizar), y entonces manda sobre lo que diga el contrato.
 *
 * DSL 0.2: `list` (multiselect) y `rows` (repeater) son listas, y su min/max cuentan elementos; un repeater
 * lleva las reglas de los campos de cada fila en `rows`. `daterange` es `{ from, to }`.
 */
export function fieldRules(field, body = null) {
  const widget = field.widget ?? 'input';
  const valueType =
    WIDGET_VALUES[widget] ?? (widget === 'range' || widget === 'rating' ? 'number' : (INPUT_TYPES[field.type] ?? 'string'));
  const v = field.validation ?? {};
  return {
    valueType,
    ...(widget === 'repeater' ? { rows: formFields(field.fields).map((f) => ({ name: f.name, ...fieldRules(f) })) } : {}),
    // Un archivo: sus límites y, con operation, la subida aparte (el formulario lleva la referencia que devuelve).
    ...(widget === 'file'
      ? {
          upload: {
            operation: field.upload?.operation ?? null,
            value: field.upload?.value ?? 'id',
            accept: field.upload?.accept ?? null,
            maxSize: field.upload?.maxSize ? byteSize(field.upload.maxSize) : null,
            multiple: Boolean(field.upload?.multiple)
          }
        }
      : {}),
    remote: v.remote ? { operation: v.remote.operation, param: v.remote.param ?? null, message: v.remote.message } : null,
    required: field.required === true || (typeof field.required !== 'object' && Boolean(body?.required.includes(field.name))),
    requiredWhen: field.required && typeof field.required === 'object' ? field.required : null,
    min: v.min ?? null,
    max: v.max ?? null,
    minLength: v.minLength ?? null,
    maxLength: v.maxLength ?? null,
    pattern: v.pattern ?? null,
    match: v.match ?? null,
    message: v.message ?? null
  };
}

function resolveLayout(name, moduleModel, appLayouts) {
  if (!name || name === 'none') return null;
  const own = moduleModel?.layouts.find((l) => l.name === name);
  if (own) return { name, scope: moduleModel.name };
  if (appLayouts.some((l) => l.name === name)) return { name, scope: 'app' };
  return null;
}

/**
 * Construye el modelo de la app en `appDir` (specs/<app>) dentro del workspace `root`.
 * Supone un diseño validado: lo que no se puede resolver queda en null, sin lanzar.
 */
export function buildAppModel({ root, appDir }) {
  const loaded = loadApp(appDir);
  const manifest = loaded.manifest.data ?? {};
  const services = manifest.contracts ?? [];
  const { contracts, resolve } = resolveOperations(root, services);
  const operations = new Map();
  const useOperation = (ref, pageId) => {
    if (!ref) return null;
    if (!operations.has(ref)) {
      const resolved = resolve(ref);
      if (!resolved) return null;
      operations.set(ref, resolved);
    }
    const op = operations.get(ref);
    if (pageId && !op.usedBy.includes(pageId)) op.usedBy.push(pageId);
    return ref;
  };

  const layouts = loaded.layouts.map((l) => ({ name: l.name, scope: 'app', file: l.file, ...pickLayout(l.data) }));
  // El estado de cliente (D8): el de la app y el de cada módulo.
  const states = declaredStates(manifest, loaded.modules);
  const usage = new Map(); // pieza de interfaz → Set de módulos que la usan
  const use = (key, module) => {
    if (!usage.has(key)) usage.set(key, new Set());
    usage.get(key).add(module);
  };

  const modules = loaded.modules
    .filter((m) => m.data)
    .map((m) => {
      const data = m.data;
      const moduleLayouts = m.layouts.map((l) => ({ name: l.name, scope: m.name, file: l.file, ...pickLayout(l.data) }));
      layouts.push(...moduleLayouts);
      const pages = m.pages
        .filter((p) => p.data)
        .map((p) => {
          const page = p.data;
          const id = `${m.name}/${p.name}`;
          const layoutRef = effectiveLayout(page, data, manifest);
          const sections = [];
          walkSections(page, (section, where) => {
            use(`section:${section.type}`, m.name);
            if (section.component) use(`component:${section.component}`, m.name);
            const op = useOperation(section.operation, id);
            const body = op && operations.get(op).body;
            useOperation(section.defaults?.operation, id);
            for (const tab of section.tabs ?? []) if (tab.detail?.operation) useOperation(tab.detail.operation, id);
            for (const field of allFields(section.fields)) {
              use(`widget:${field.widget ?? 'input'}`, m.name);
              if (field.options?.operation) useOperation(field.options.operation, id);
              if (field.options?.search) useOperation(field.options.search, id);
              if (field.upload?.operation) useOperation(field.upload.operation, id);
              if (field.validation?.remote?.operation) useOperation(field.validation.remote.operation, id);
            }
            for (const filter of section.filters ?? []) {
              use(`widget:${filter.widget ?? 'input'}`, m.name);
              if (filter.options?.operation) useOperation(filter.options.operation, id);
            }
            for (const column of section.columns ?? []) use(`format:${column.format ?? 'text'}`, m.name);
            const paging = paginationOf(section);
            if (paging) use(`pagination:${paging.mode}`, m.name);
            // Las lecturas que invalida un evento del servidor (D6) también son de la página.
            for (const ref of section.realtime?.invalidates ?? []) useOperation(ref, id);
            for (const { action } of sectionActions(section)) {
              use(`action:${action.kind}`, m.name);
              if (action.confirm) use('confirm', m.name);
              useOperation(action.operation, id);
            }
            sections.push({
              where,
              id: section.id,
              type: section.type,
              operation: op,
              rules: formFields(section.fields).map((f) => ({ name: f.name, ...fieldRules(f, body) }))
            });
          });
          for (const modal of page.modals ?? []) use('modal', m.name);
          const params = (page.params ?? []).map((pp) => ({ name: pp.name, in: pp.in ?? 'route' }));
          const route = page.route ?? '/';
          return {
            id,
            module: m.name,
            name: p.name,
            file: p.file,
            // Los fragmentos que usa: su spec también está en esos archivos.
            fragments: (p.fragmentsUsed ?? []).map((name) => loaded.fragments.find((f) => f.name === name)?.file).filter(Boolean),
            title: page.title ?? null,
            route,
            path: fullRoute(data.basePath, route),
            params,
            routeParams: pathParams(fullRoute(data.basePath, route)),
            queryParams: params.filter((pp) => pp.in === 'query').map((pp) => pp.name),
            access: page.access ?? data.access ?? 'public',
            roles: page.roles ?? data.roles ?? [],
            permissions: page.permissions ?? data.permissions ?? [],
            // La página de routing.login: el formulario de auth.signIn vuelve a ?redirect.
            login: Boolean(manifest.auth) && manifest.routing?.login === id,
            layout: resolveLayout(layoutRef.name, { name: m.name, layouts: m.layouts }, loaded.layouts),
            layoutSource: layoutRef.source,
            sections,
            // Los estados de cliente que lee o cambia (D8), por su id.
            states: [...new Set(stateReferences(page).map((r) => readState(states, m.name, r.text).state?.id).filter(Boolean))].sort(),
            spec: page
          };
        });
      return {
        name: m.name,
        title: data.title ?? null,
        basePath: data.basePath,
        access: data.access ?? 'public',
        roles: data.roles ?? [],
        permissions: data.permissions ?? [],
        navigation: data.navigation ?? null,
        layouts: moduleLayouts.map((l) => l.name),
        pages,
        spec: data
      };
    });

  const pages = modules.flatMap((m) => m.pages);
  const pageById = new Map(pages.map((p) => [p.id, p]));
  const pieces = [manifest, loaded.layouts, loaded.modules].map((piece) => JSON.parse(JSON.stringify(piece)));
  for (const page of pages) page.filterKeys = ownFilterKeys(page, pieces);
  const navigation = modules
    .filter((m) => m.navigation && !m.navigation.hidden)
    .map((m) => {
      const target = pageById.get(`${m.name}/${m.navigation.page}`) ?? m.pages.find((p) => p.route === '/') ?? m.pages[0];
      return {
        module: m.name,
        label: m.navigation.label ?? m.title ?? m.name,
        icon: m.navigation.icon ?? null,
        order: m.navigation.order ?? Number.MAX_SAFE_INTEGER,
        page: target?.id ?? null,
        path: target?.path ?? m.basePath,
        access: m.access,
        roles: m.roles,
        permissions: m.permissions
      };
    })
    .sort((a, b) => a.order - b.order || a.module.localeCompare(b.module));

  // La navegación móvil de cada layout (D11, gen/mobile.js): con las entradas y el layout de su página destino.
  const entries = navigation.map((n) => ({ ...n, layout: layoutKey(pageById.get(n.page)?.layout ?? null) }));
  for (const layout of layouts) {
    layout.mobile = mobileNavigation({ layout: { key: layoutKey(layout), regions: layout.regions, mobile: layout.spec?.mobile }, appMobile: manifest.mobile ?? null, entries });
  }

  // Las operaciones que ejecutan las acciones de los layouts: no son de ninguna página.
  for (const region of layouts.flatMap((l) => l.regions)) for (const action of region.actions ?? []) {
    useOperation(action.operation, null);
    useOperation(Array.isArray(action.menu) ? null : action.menu?.operation, null);
  }

  const auth = authModel(manifest, useOperation);
  const push = pushModel(manifest, Boolean(auth), useOperation);
  const i18n = i18nModel(manifest, loaded);
  const texts = appTexts(loaded);
  const shared = [...usage.entries()].filter(([, set]) => set.size > 1).map(([key]) => key).sort();

  return {
    root,
    dir: appDir,
    name: loaded.name,
    app: {
      name: manifest.app?.name ?? loaded.name,
      title: manifest.app?.title ?? loaded.name,
      description: manifest.app?.description ?? null,
      version: manifest.app?.version ?? '0.1.0'
    },
    dsl: manifest.feel ?? null,
    design: { figma: manifest.design?.figma ?? null },
    theme: { default: manifest.theme?.default ?? 'feel-light', dark: manifest.theme?.dark ?? null },
    // El movimiento declarado (D19), tal cual; lo resuelve gen/motion.js. null: la app no añade ninguno.
    motion: manifest.motion ?? null,
    routing: {
      layout: manifest.routing?.layout ?? null,
      home: manifest.routing?.home ?? null,
      login: manifest.routing?.login ?? null,
      notFound: manifest.routing?.notFound ?? null,
      forbidden: manifest.routing?.forbidden ?? null,
      error: manifest.routing?.error ?? null,
      redirects: (manifest.routing?.redirects ?? []).map((r) => ({ from: r.from, to: r.to }))
    },
    // La plantilla del título del documento (D5): «{page} · Tienda».
    document: manifest.document?.title ? { title: manifest.document.title } : null,
    // La exigencia de la puerta de fidelidad visual (gen/fidelity.js): nivel y umbrales del diseñador, o null.
    fidelity: manifest.fidelity ?? null,
    // La política global de errores (D9, gen/errors.js): null si no se declara.
    errors: errorPolicy(manifest.errors, manifest.routing),
    // Las feature flags (D10, gen/features.js): `{ id, description, default }`.
    features: declaredFeatures(manifest),
    auth,
    // El estado de cliente declarado (D8): `{ id, scope, module, persist, shape }` (gen/state.js).
    state: states,
    // Idiomas (D7): el de los textos del spec, los que se ofrecen, la moneda y la zona horaria; null si no se declaran.
    i18n,
    // Los textos visibles (gen/texts.js) en el idioma por defecto y, con `textsIn(locale)`, en otro.
    texts,
    textsIn: (locale) => (i18n && locale !== i18n.default ? localizeTexts(texts, i18n.translations[locale]) : texts),
    services,
    contracts,
    // Servicios cuyo contrato es provisional (feel contract fake): el front se genera, pero contra una propuesta.
    provisionalServices: services.filter((s) => isProvisional(contracts.get(s)?.doc)),
    operations,
    // Las imágenes de los ejemplos de las operaciones usadas, sin repetir: cada generador las publica en su url.
    media: [...new Map([...operations.values()].flatMap((op) => op.media).map((m) => [m.url, m])).values()].sort((a, b) => a.url.localeCompare(b.url)),
    layouts,
    modules,
    pages,
    page: (id) => pageById.get(id) ?? null,
    navigation,
    // La navegación móvil por defecto de la app (D11): la de cada layout está en layouts[].mobile. Y las
    // notificaciones push (`{ register, unregister, ask }`, sus operaciones resueltas), o null.
    mobile: { navigation: manifest.mobile?.navigation ?? null, push },
    usage: Object.fromEntries([...usage.entries()].sort().map(([k, set]) => [k, [...set].sort()])),
    shared,
    // El app.feel.yaml tal cual: el plano (gen/blueprint.js) enseña también lo que nadie interpreta.
    spec: manifest,
    relative: (file) => path.relative(root, file).split(path.sep).join('/')
  };
}

/**
 * Los idiomas declarados (`i18n`), o null: el de los textos del spec (`default`), los que se ofrecen (con él
 * primero), la moneda y la zona horaria de los valores con formato, y la traducción de cada otro idioma
 * (`i18n/<locale>.yaml`; null si no existe o no se puede leer).
 */
function i18nModel(manifest, loaded) {
  const i18n = manifest.i18n;
  if (!i18n?.default) return null;
  const locales = [i18n.default, ...(i18n.locales ?? []).filter((l) => l !== i18n.default)];
  const files = new Map((loaded.translations ?? []).map((t) => [t.locale, t]));
  return {
    default: i18n.default,
    locales,
    currency: i18n.currency ?? null,
    timeZone: i18n.timeZone ?? null,
    translations: Object.fromEntries(locales.slice(1).map((l) => [l, files.get(l)?.data ?? null]))
  };
}

/**
 * La autenticación declarada (`auth`), o null: sus operaciones resueltas (cuentan como usadas por la página de
 * login, para la evolución), el campo del token y dónde se guarda, y los campos del usuario con sus valores por
 * defecto (id, name, roles; permissions solo si se declara).
 */
function authModel(manifest, useOperation) {
  const auth = manifest.auth;
  if (!auth?.signIn) return null;
  const login = manifest.routing?.login ?? null;
  const op = (ref) => (ref ? useOperation(ref, login) : null);
  const storage = auth.token?.storage ?? 'session';
  return {
    signIn: op(auth.signIn),
    signOut: op(auth.signOut),
    me: op(auth.me),
    refresh: op(auth.refresh),
    token: { from: storage === 'cookie' ? null : (auth.token?.from ?? null), storage },
    user: {
      id: auth.user?.id ?? 'id',
      name: auth.user?.name ?? 'name',
      roles: auth.user?.roles ?? 'roles',
      permissions: auth.user?.permissions ?? null
    }
  };
}

/**
 * Las notificaciones push (`mobile.push`, gen/mobile.js), o null si no se declaran o su operación de registro no
 * existe (la validación lo dice). Sus operaciones no las usa ninguna página.
 */
function pushModel(manifest, auth, useOperation) {
  const push = pushOf(manifest.mobile, { auth });
  if (!push) return null;
  const register = useOperation(push.register, null);
  if (!register) return null;
  return { ...push, register, unregister: useOperation(push.unregister, null) };
}

function pickLayout(data) {
  return {
    spec: data ?? null,
    title: data?.title ?? null,
    reference: data?.reference ?? null,
    regions: (data?.regions ?? []).map((r) => ({ ...r }))
  };
}

/** Cómo se llama en un sobre paginado el número de registros de todas las páginas (no el de páginas). */
export const TOTAL_KEYS = Object.freeze(['total', 'totalItems', 'totalElements', 'totalCount', 'count']);

const COLLECTION_KEYS = ['items', 'data', 'results', 'content', 'records', 'rows'];

/**
 * Dónde está la colección en la respuesta de ejemplo de una operación: el cuerpo entero si es un
 * array (`path: null`) o la propiedad array de un sobre paginado (`{ items, total }` → 'items').
 * `total` es la propiedad que dice cuántas páginas hay y `count`, la que dice cuántos registros.
 * `row` es un elemento de ejemplo; `found` es false si la respuesta no trae ninguna colección. `envelope` dice
 * si es una colección seguro (un array o un sobre con items, data…): un registro con una lista dentro
 * (tags, variants) también tiene una propiedad array, y para quien espera un registro sigue siéndolo.
 */
export function collectionOf(body) {
  if (Array.isArray(body)) return { found: true, path: null, row: body[0] ?? null, total: null, count: null, envelope: true };
  if (body && typeof body === 'object') {
    const arrays = Object.keys(body).filter((k) => Array.isArray(body[k]));
    const key = COLLECTION_KEYS.find((k) => arrays.includes(k)) ?? arrays[0];
    if (key) {
      const total = ['totalPages', 'pageCount', 'pages'].find((k) => typeof body[k] === 'number') ?? null;
      const count = TOTAL_KEYS.find((k) => typeof body[k] === 'number') ?? null;
      return { found: true, path: key, row: body[key][0] ?? null, total, count, envelope: COLLECTION_KEYS.includes(key) };
    }
  }
  return { found: false, path: null, row: null, total: null, count: null, envelope: false };
}

/**
 * Qué lee una sección `custom`, igual para cualquier generador: `{ op, collection, rows }`, o null si no declara
 * una operación de lectura. Su lógica se genera (datos, textos, acciones); su aspecto, no. Siempre recibe la respuesta
 * entera; con `rows`, además sus filas: la respuesta es una colección, o el diseño le da un estado vacío.
 */
export function customReadOf(operations, section) {
  if (section?.type !== 'custom' || !section.operation) return null;
  const op = operations.get(section.operation);
  if (op?.kind !== 'query') return null;
  const collection = collectionOf(op.success.body);
  return { op, collection, rows: collection.envelope || Boolean(section.empty && collection.found) };
}

/** Campo que identifica un registro de ejemplo (id, uuid, key, …Id), o null. */
export function recordKey(row) {
  if (!row || typeof row !== 'object' || Array.isArray(row)) return null;
  const keys = Object.keys(row);
  return ['id', 'uuid', 'key', 'slug', 'code'].find((k) => keys.includes(k)) ?? keys.find((k) => /Id$|_id$/.test(k)) ?? null;
}
