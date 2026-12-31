// Validación de una app en tres niveles, como en keel:
//
//   1. Schema      — cada archivo contra su JSON Schema (SCHEMA).
//   2. Referencias — lo que un archivo cita existe: layouts, páginas, modales, contratos,
//                    operaciones, fragmentos, expresiones, imágenes, rutas únicas (REF-*, CHK-*).
//   3. Cierre      — lo que el diseño no puede dejar sin decidir antes de generar
//                    (RDY-*, OBL-*). Solo es error con --ready; si no, son pendientes.
//
// Cada hallazgo lleva un id estable que se busca en docs/dsl-reference.md.

import fs from 'node:fs';
import path from 'node:path';
import Ajv from 'ajv';
import { schemaDir } from './assets.js';
import { effectiveLayout, fullRoute, metaField, nestedFields, sectionActions, walkSections } from './app.js';
import { deref, loadContract, requestBodyMedia, requestBodyShape, responseSchema, schemaHasPath } from './contracts.js';
import { SESSION_FIELDS, breadcrumbOf, childRoutes, collectionOf, collectionQuery, formFields, liveDataOf, optimisticOf, optionDefaultOf, paginationOf, parseExpression, pageRecord, parseSort, pathParams, remoteParam, rowLinkOf, templateParts, valueKind } from '../gen/model.js';
import { conditionComparisons, conditionExpressions, parseCondition } from '../gen/conditions.js';
import { STATE_ACTIONS, declaredStates, readState, stateChange, valueType } from '../gen/state.js';
import { errorPolicy } from '../gen/errors.js';
import { MAX_TABS, mobileNavigation, showsNavigation } from '../gen/mobile.js';
import { motionProblems } from '../gen/motion.js';
import { declaredFeatures, featureOf, trackOf } from '../gen/features.js';
import { successResponse } from '../gen/samples.js';
import { appTexts, translationGaps, usesCurrency, humanize } from '../gen/texts.js';
import { isProvisional } from './provisional.js';
import { COPY_LINK_HINT, parseFigmaUrl } from './figma.js';
import { unsavedSteps } from './design-states.js';

let validators;

function getValidators() {
  if (validators) return validators;
  const ajv = new Ajv({ allErrors: true, strict: false });
  const base = 'https://feel-system.dev/schema/';
  for (const file of fs.readdirSync(schemaDir).filter((f) => f.endsWith('.schema.json'))) {
    const schema = JSON.parse(fs.readFileSync(path.join(schemaDir, file), 'utf8'));
    ajv.addSchema({ ...schema, $id: base + file });
  }
  validators = Object.fromEntries(
    ['app', 'module', 'layout', 'page', 'fragment'].map((kind) => [kind, ajv.getSchema(`${base}${kind}.schema.json`)])
  );
  return validators;
}

function formatAjvError(error) {
  const where = error.instancePath ? error.instancePath.slice(1).replace(/\//g, '.') : '(raíz)';
  const extra =
    error.keyword === 'additionalProperties'
      ? ` (${error.params.additionalProperty})`
      : error.keyword === 'enum'
        ? `: ${error.params.allowedValues.join(', ')}`
        : '';
  return `${where}: ${error.message}${extra}`;
}

// Navegación declarada en la página: (where, action|outcome) → destinos a comprobar.
function* navigationTargets(page) {
  const fromOn = function* (on, where) {
    for (const key of ['success', 'error']) {
      if (on?.[key]?.navigate) yield { to: on[key].navigate, where: `${where}.on.${key}.navigate` };
    }
  };
  const results = [];
  walkSections(page, (section, where) => {
    for (const { action, list } of sectionActions(section)) {
      const at = `${where}.${list}.${action.id ?? action.label}`;
      if (action.kind === 'navigate') results.push({ to: action.to, where: `${at}.to` });
      results.push(...fromOn(action.on, at));
    }
    results.push(...fromOn(section.on, where));
    const link = rowLinkOf(section);
    if (link?.to) results.push({ to: link.to, where: `${where}.rowLink` });
  });
  yield* results;
}

const needMessage = (where, needs) =>
  `${where}: espera un contrato${needs.service ? ` de «${needs.service}»` : ''} — ${needs.description} (feel needs)`;

export function validateApp(model, { root, wip = false, ready = false } = {}) {
  const report = { errors: [], warnings: [], pending: [] };
  const rel = (file) => path.relative(root, file).split(path.sep).join('/');
  const add = (bucket, id, file, message) => report[bucket].push({ id, file: rel(file), message });
  // Una referencia rota es error, salvo en un diseño en progreso (--wip).
  const ref = (id, file, message) => add(wip ? 'warnings' : 'errors', id, file, message);

  // ── 1. Schema ────────────────────────────────────────────────────────────────
  const v = getValidators();
  const valid = new Set();
  for (const doc of model.docs) {
    if (doc.error) {
      add('errors', 'SCHEMA', doc.file, doc.error);
      continue;
    }
    // Una página se valida tal como está escrita (con sus `use:`), no expandida.
    if (!v[doc.kind](doc.raw ?? doc.data)) {
      const messages = new Set(v[doc.kind].errors.filter((e) => e.keyword !== 'if').map(formatAjvError));
      for (const message of messages) add('errors', 'SCHEMA', doc.file, message);
      continue;
    }
    valid.add(doc);
  }
  if (!valid.has(model.manifest)) return report; // sin manifiesto válido no hay contexto para lo demás

  const app = model.manifest.data;
  // El estado de cliente (D8): el de la app y el de cada módulo que se pudo leer.
  const states = declaredStates(app, model.modules.filter((m) => valid.has(m)));
  const appFigma = parseFigmaUrl(app.design?.figma);
  // Archivos de Figma de la app: el principal y los de las entregas (design.files).
  const appFiles = new Set([appFigma.fileKey, ...(app.design?.files ?? []).map((f) => parseFigmaUrl(f.figma).fileKey)].filter(Boolean));

  // ── 2. Identidad: cada nombre coincide con su carpeta o archivo ─────────────
  const named = { app: 'app.name', module: 'module', layout: 'layout', page: 'page', fragment: 'fragment' };
  for (const doc of valid) {
    const declared = doc.kind === 'app' ? doc.data.app.name : doc.data[named[doc.kind]];
    if (declared !== doc.name) {
      add('errors', 'CHK-NAME', doc.file, `${named[doc.kind]} es «${declared}» pero el archivo o carpeta dice «${doc.name}»`);
    }
  }

  // ── 3. Contratos y operaciones ──────────────────────────────────────────────
  const declaredServices = new Set(app.contracts ?? []);
  const contracts = new Map();
  for (const service of declaredServices) {
    const contract = loadContract(root, service);
    contracts.set(service, contract);
    if (contract.error) ref('REF-CONTRACT', model.manifest.file, `contracts.${service}: ${rel(contract.file)} ${contract.error}`);
    else if (isProvisional(contract.doc)) {
      add('warnings', 'CHK-CONTRACT-PROVISIONAL', contract.file, `contracts.${service} es provisional (feel contract fake): sustitúyelo por el del backend con /feel-sync-contract`);
    }
  }

  const resolveOperation = (opRef, file, where) => {
    const [service, operationId] = opRef.split('.');
    if (!declaredServices.has(service)) {
      ref('REF-CONTRACT', file, `${where}: el servicio «${service}» no está en contracts de ${rel(model.manifest.file)}`);
      return null;
    }
    const contract = contracts.get(service);
    if (contract.error) return null;
    const operation = contract.operations.get(operationId);
    if (!operation) {
      ref('REF-OPERATION', file, `${where}: ${rel(contract.file)} no tiene la operación «${operationId}»`);
      return null;
    }
    return { ...operation, doc: contract.doc };
  };

  // Qué falla en una expresión frente a lo que hay en su sitio (null si nada): la ruta de la página, la fila
  // (solo en rowActions), el formulario (al enviarlo, en sus condiciones y en las opciones de sus campos) o el
  // usuario de la sesión (con auth). `scope.only` limita las raíces; env aún no tiene de dónde leer.
  const expressionProblem = (expr, scope) => {
    if (expr.source === 'literal') return null;
    if (scope.only && !scope.only.includes(expr.source)) {
      const roots = scope.only.map((r) => `${r}.*`);
      return `aquí solo valen ${[roots.slice(0, -1).join(', '), roots.at(-1)].filter(Boolean).join(' y ')}`;
    }
    if (expr.source === 'route' && !scope.route.has(expr.name)) return `no está en la ruta ${scope.path}`;
    if (expr.source === 'item' && !scope.item) return 'solo vale en rowActions y rowLink (la fila de una colección)';
    if (expr.source === 'form' && !scope.form) return 'solo vale en un formulario: al enviarlo (su params y su on), en sus condiciones y en sus opciones';
    if (expr.source === 'form' && !scope.form.has(expr.path[0])) return 'no es un campo del formulario';
    if (expr.source === 'form' && scope.self === expr.name) return 'es el propio campo';
    if (expr.source === 'session' && !app.auth) return 'lee la sesión y la app no declara auth';
    if (expr.source === 'session' && (expr.path.length > 1 || !SESSION_FIELDS.includes(expr.name))) return `no es un campo de la sesión (${SESSION_FIELDS.join(', ')})`;
    if (expr.source === 'session' && expr.name === 'permissions' && !app.auth.user?.permissions) return 'lee los permisos y auth.user.permissions no dice dónde están';
    if (expr.source === 'selection' && !scope.selection) return 'solo vale en bulkActions (las filas seleccionadas de una tabla)';
    if (expr.source === 'selection' && expr.name !== 'ids') return 'no es de la selección (selection.ids)';
    if (expr.source === 'env') return 'usa la raíz env.*, reservada: aún no hay de dónde leerla';
    return null;
  };

  // Lo mismo con su id: REF-EXPR, o REF-STATE si lo que no existe es el estado de cliente (D8) que lee. El estado
  // es el que ve el módulo (`scope.module`) y no vale en los params de una lectura (`scope.reads`).
  const expressionIssue = (expr, scope) => {
    if (expr.source === 'state' && !(scope.only && !scope.only.includes('state'))) {
      if (scope.reads) return { id: 'REF-EXPR', why: 'una lectura no depende del estado de cliente: sus parámetros salen de la ruta, la query o la sesión' };
      const read = readState(states, scope.module ?? null, expr);
      return read.error ? { id: 'REF-STATE', why: read.error } : null;
    }
    const why = expressionProblem(expr, scope);
    return why ? { id: 'REF-EXPR', why } : null;
  };

  const checkExpressions = (params, scope, file, where, label = 'params') => {
    for (const [key, value] of Object.entries(params ?? {})) {
      const issue = expressionIssue(parseExpression(value), scope);
      if (issue) ref(issue.id, file, `${where}.${label}.${key}: «${value}» ${issue.why}`);
    }
  };

  // Flags y eventos (D10): la flag está declarada en la app (REF-FEATURE) y las props del evento leen lo que hay en
  // su sitio (como los params). Cada evento se anota con sus props para CHK-TRACK-DUP.
  const features = declaredFeatures(app);
  const usedFeatures = new Set();
  const tracked = new Map();
  const checkFeature = (node, file, where) => {
    const feature = featureOf(node);
    if (!feature) return;
    usedFeatures.add(feature.id);
    if (!features.some((f) => f.id === feature.id)) ref('REF-FEATURE', file, `${where ? `${where}.` : ''}feature: «${feature.id}» no está en features de la app`);
  };
  const checkTrack = (node, scope, file, where) => {
    const track = trackOf(node);
    if (!track) return;
    const at = `${where ? `${where}.` : ''}track`;
    checkExpressions(track.props, scope, file, at, 'props');
    const keys = Object.keys(track.props).sort().join(', ');
    if (!tracked.has(track.event)) tracked.set(track.event, []);
    tracked.get(track.event).push({ keys, file, at });
  };

  // Una condición (D2): cada expresión que lee, en su sitio.
  const checkCondition = (raw, scope, file, where) => {
    const condition = parseCondition(raw);
    for (const expr of conditionExpressions(condition)) {
      const issue = expressionIssue(expr, scope);
      const text = expr.source === 'literal' ? String(expr.value) : `${expr.source}.${expr.name}`;
      if (issue) ref(issue.id, file, `${where}: «${text}» ${issue.why}`);
    }
    return condition;
  };

  // Los valores que admite un campo del formulario: sus opciones fijas o el enum de su propiedad en el cuerpo.
  const allowedValues = (field, resolved) => {
    if (Array.isArray(field?.options)) return field.options.map((o) => o.value);
    if (!field || !resolved) return null;
    const media = deref(resolved.doc, resolved.operation.requestBody)?.content?.[requestBodyMedia(resolved.doc, resolved.operation)];
    const find = (schema, depth = 0) => {
      const s = deref(resolved.doc, schema);
      if (!s || typeof s !== 'object' || depth > 6) return null;
      if (s.properties?.[field.name]) return s.properties[field.name];
      for (const part of s.allOf ?? []) {
        const found = find(part, depth + 1);
        if (found) return found;
      }
      return null;
    };
    const property = find(media?.schema);
    return property ? valueKind(resolved.doc, property).enum : null;
  };

  // CHK-CONDITION: comparar un campo del formulario con un valor que no puede tomar.
  const checkComparisons = (condition, fields, resolved, file, where) => {
    for (const comparison of conditionComparisons(condition)) {
      if (comparison.expr.source !== 'form' || comparison.op === 'empty') continue;
      const field = fields.find((f) => f.name === comparison.expr.name);
      const allowed = allowedValues(field, resolved);
      if (!allowed?.length) continue;
      for (const value of [comparison.value].flat()) {
        if (!allowed.some((a) => String(a) === String(value))) {
          add('warnings', 'CHK-CONDITION', file, `${where}: «${value}» no es un valor de ${comparison.expr.name} (${allowed.join(', ')})`);
        }
      }
    }
  };

  // Los campos que una sección pinta frente a la respuesta de la operación que la carga (avisos).
  const checkResponseFields = (section, resolved, file, where) => {
    if (resolved.method !== 'GET') return;
    const schema = responseSchema(resolved.doc, resolved.operation);
    if (!schema) return;
    const missing = (segments) => schemaHasPath(resolved.doc, schema, segments) === false;
    const say = (id, at, field) => add('warnings', id, file, `${where}.${at}: «${field}» no está en la respuesta de ${section.operation}`);
    if (['table', 'list', 'cards'].includes(section.type)) {
      const collection = collectionOf(successResponse(resolved.doc, resolved.operation).body);
      if (!collection.found) return;
      const inRow = (field) => !missing([...(collection.path ? [collection.path] : []), ...String(field).split('.')]);
      for (const column of section.columns ?? []) if (!inRow(column.field)) say('CHK-COLUMN-FIELD', `columns.${column.field}`, column.field);
      for (const [slot, value] of Object.entries(section.item ?? {}).filter(([key]) => key !== 'titleHidden')) {
        for (const field of [value].flat().map(metaField)) if (!inRow(field)) say('CHK-ITEM-FIELD', `item.${slot}`, field);
      }
    } else if (['detail', 'stats'].includes(section.type)) {
      for (const field of section.fields ?? []) if (missing(String(field.name).split('.'))) say('CHK-DETAIL-FIELD', `fields.${field.name}`, field.name);
    }
  };

  // CHK-PATH-PARAM: lo que pide la ruta de una operación o de una página y nadie da. La regla es la de los generadores
  // (operationArgs, navigateTarget): los params declarados, el parámetro de la página con ese nombre o el campo de la fila.
  const checkPathParams = (names, given, known, file, at, target) => {
    for (const name of names) {
      if (given?.[name] !== undefined || known.has(name)) continue;
      add('warnings', 'CHK-PATH-PARAM', file, `${at}: ${target} pide «${name}» en su ruta y nada lo da: declara params.${name}`);
    }
  };
  const rowFields = (resolved) => {
    if (resolved?.method !== 'GET') return [];
    const { row } = collectionOf(successResponse(resolved.doc, resolved.operation).body);
    return row && typeof row === 'object' ? Object.keys(row) : [];
  };

  // CHK-SORT-PARAM y CHK-SEARCH-PARAM (D4): el orden y la búsqueda de una colección llegan a su lectura.
  /** options.set (DSL 0.3): rellena campos sencillos del mismo formulario con campos que la opción tiene. */
  const checkOptionSet = (field, section, file, where) => {
    if (['0.1', '0.2'].includes(app.feel)) {
      add('warnings', 'CHK-DSL-VERSION', file, `${where}: usa options.set, del DSL 0.3, y la app declara feel ${app.feel}: feel migrate`);
    }
    const leaves = section.type === 'form' ? formFields(section.fields) : [];
    const own = leaves.find((f) => f === field || (f.options && f.options === field.options));
    if (!own) return add('warnings', 'CHK-OPTIONS-SET', file, `${where}.options.set: solo vale en un campo de un formulario (no en un filtro ni en la fila de un repeater)`);
    if (field.widget === 'multiselect') return add('warnings', 'CHK-OPTIONS-SET', file, `${where}.options.set: un multiselect elige varias opciones; no hay una de la que tomar el valor`);
    // Si la operación no existe, ya lo dice options.
    const [service, operationId] = String(field.options.operation ?? field.options.search).split('.');
    const contract = contracts.get(service);
    const known = contract?.error ? null : contract?.operations.get(operationId);
    const found = known ? { ...known, doc: contract.doc } : null;
    const schema = found ? responseSchema(found.doc, found.operation) : null;
    const collection = found ? collectionOf(successResponse(found.doc, found.operation).body) : null;
    for (const [name, path] of Object.entries(field.options.set)) {
      const target = leaves.find((f) => f.name === name);
      if (!target || name === own.name) add('errors', 'CHK-OPTIONS-SET', file, `${where}.options.set: «${name}» no es otro campo del formulario`);
      else if (['repeater', 'multiselect', 'daterange', 'file'].includes(target.widget)) add('errors', 'CHK-OPTIONS-SET', file, `${where}.options.set: «${name}» es un ${target.widget}: solo se rellena un campo de un valor`);
      const segments = [...(collection?.path ? [collection.path] : []), ...String(path).split('.')];
      if (schema && collection?.found && schemaHasPath(found.doc, schema, segments) === false) {
        add('errors', 'CHK-OPTIONS-SET', file, `${where}.options.set.${name}: «${path}» no está en las opciones que devuelve ${field.options.operation ?? field.options.search}`);
      }
    }
  };

  const checkCollectionQuery = (section, resolved, file, where) => {
    const query = [...(resolved.doc.paths?.[resolved.path]?.parameters ?? []), ...(resolved.operation.parameters ?? [])]
      .map((p) => deref(resolved.doc, p))
      .filter((p) => p?.in === 'query')
      .map((p) => ({ name: p.name }));
    const { sort, search } = collectionQuery(section, { queryParams: query });
    const reads = resolved.method === 'GET';
    if (sort) {
      if (!reads) add('warnings', 'CHK-SORT-PARAM', file, `${where}.sort: ${section.operation} no es una lectura (${resolved.method})`);
      else if (!sort.param) {
        const why = sort.declared ? `no tiene el parámetro de query «${sort.declared}»` : 'no tiene un parámetro de query para el orden (declara sort.param)';
        add('warnings', 'CHK-SORT-PARAM', file, `${where}.sort: ${section.operation} ${why}`);
      }
      const first = parseSort(sort.default);
      if (first && reads) {
        const schema = responseSchema(resolved.doc, resolved.operation);
        const collection = collectionOf(successResponse(resolved.doc, resolved.operation).body);
        const segments = [...(collection.path ? [collection.path] : []), ...first.field.split('.')];
        if (schema && collection.found && schemaHasPath(resolved.doc, schema, segments) === false) {
          add('warnings', 'CHK-SORT-PARAM', file, `${where}.sort.default: «${first.field}» no está en las filas de la respuesta de ${section.operation}`);
        }
      }
      if (!sort.fields.length && !sort.default) add('warnings', 'CHK-SORT-PARAM', file, `${where}.sort: sin default ni columnas sortable, nada lo fija ni lo cambia`);
    }
    // CHK-PAGINATION: la página (o el cursor) llega a la lectura, y el siguiente cursor está en su respuesta.
    const paging = paginationOf(section, { queryParams: query, success: successResponse(resolved.doc, resolved.operation) });
    if (paging && reads) {
      const at = `${where}.pagination`;
      if (paging.cursor && paging.mode !== 'infinite') add('warnings', 'CHK-PAGINATION', file, `${at}.cursor: solo vale con mode: infinite (un cursor no sabe volver atrás)`);
      if (!paging.param) {
        const why = paging.declared ? `no tiene el parámetro de query «${paging.declared}»` : 'no tiene un parámetro de query para la página (declara pagination.param)';
        add('warnings', 'CHK-PAGINATION', file, `${at}: ${section.operation} ${why}`);
      }
      const declaredSize = typeof section.pagination === 'object' ? section.pagination.sizeParam : null;
      if (declaredSize && !paging.sizeParam) add('warnings', 'CHK-PAGINATION', file, `${at}.sizeParam: ${section.operation} no tiene el parámetro de query «${declaredSize}»`);
      if (paging.cursor) {
        const schema = responseSchema(resolved.doc, resolved.operation);
        if (schema && schemaHasPath(resolved.doc, schema, paging.cursor.next.split('.')) === false) {
          add('warnings', 'CHK-PAGINATION', file, `${at}.cursor.next: «${paging.cursor.next}» no está en la respuesta de ${section.operation}`);
        }
      }
    }
    if (search) {
      if (!reads) add('warnings', 'CHK-SEARCH-PARAM', file, `${where}.search: ${section.operation} no es una lectura (${resolved.method})`);
      else if (!search.found) add('warnings', 'CHK-SEARCH-PARAM', file, `${where}.search: ${section.operation} no tiene el parámetro de query «${search.param}»`);
      if ((section.filters ?? []).some((f) => f.name === search.param)) add('warnings', 'CHK-SEARCH-PARAM', file, `${where}.search: «${search.param}» ya es un filtro de la sección`);
    }
  };

  // CHK-OPTIONS-SEARCH: la búsqueda de un combobox es una lectura con el parámetro q.
  const checkSearch = (field, file, where) => {
    if (field.widget !== 'combobox') add('warnings', 'CHK-OPTIONS-SEARCH', file, `${where}: options.search solo vale en un combobox (es ${field.widget ?? 'input'})`);
    const found = resolveOperation(field.options.search, file, where);
    if (!found) return;
    const query = [...(found.doc.paths?.[found.path]?.parameters ?? []), ...(found.operation.parameters ?? [])].map((p) => deref(found.doc, p));
    if (found.method !== 'GET') add('warnings', 'CHK-OPTIONS-SEARCH', file, `${where}: ${field.options.search} no es una lectura (${found.method})`);
    else if (!query.some((p) => p?.in === 'query' && p.name === 'q')) add('warnings', 'CHK-OPTIONS-SEARCH', file, `${where}: ${field.options.search} no tiene el parámetro de query q (lo escrito)`);
  };

  /** Los parámetros de query de una operación resuelta. */
  const queryParamsOf = (found) =>
    [...(found.doc.paths?.[found.path]?.parameters ?? []), ...(found.operation.parameters ?? [])].map((p) => deref(found.doc, p)).filter((p) => p?.in === 'query');

  // Un archivo: sus límites (OBL-UPLOAD-LIMITS) y cómo viaja (CHK-UPLOAD): subido aparte por una operación
  // multipart que devuelve la referencia, o en el cuerpo multipart del propio formulario.
  const checkUpload = (field, resolved, file, at) => {
    const upload = field.upload ?? {};
    if (!upload.accept && !upload.maxSize) add('pending', 'OBL-UPLOAD-LIMITS', file, `${at}: qué archivos admite y de qué tamaño (upload.accept, upload.maxSize)`);
    if (!upload.operation) {
      if (resolved && requestBodyMedia(resolved.doc, resolved.operation) !== 'multipart/form-data') {
        add('warnings', 'CHK-UPLOAD', file, `${at}: sin upload.operation el archivo viaja en el cuerpo del formulario, y el de su operación no es multipart/form-data`);
      }
      return;
    }
    const found = resolveOperation(upload.operation, file, `${at}.upload.operation`);
    if (!found) return;
    const ref = upload.operation;
    const media = deref(found.doc, found.operation.requestBody)?.content?.['multipart/form-data'];
    const binary = Object.values(deref(found.doc, media?.schema)?.properties ?? {}).some((p) => deref(found.doc, p)?.format === 'binary');
    if (!['POST', 'PUT', 'PATCH'].includes(found.method) || !media || !binary) {
      add('warnings', 'CHK-UPLOAD', file, `${at}.upload: ${ref} no recibe un archivo (multipart/form-data con una propiedad format: binary)`);
    }
    if (/\{/.test(found.path)) add('warnings', 'CHK-UPLOAD', file, `${at}.upload: ${ref} lleva parámetros de ruta (${found.path}) y la subida no los rellena`);
    const schema = responseSchema(found.doc, found.operation);
    const value = upload.value ?? 'id';
    if (schema && schemaHasPath(found.doc, schema, value.split('.')) === false) {
      add('warnings', 'CHK-UPLOAD', file, `${at}.upload.value: «${value}» no está en la respuesta de ${ref}`);
    }
  };

  // CHK-REMOTE-VALIDATION: una lectura con un parámetro de query que lleve el valor.
  const checkRemote = (field, file, at) => {
    const remote = field.validation.remote;
    const found = resolveOperation(remote.operation, file, `${at}.validation.remote`);
    if (!found) return;
    if (found.method !== 'GET') {
      add('warnings', 'CHK-REMOTE-VALIDATION', file, `${at}.validation.remote: ${remote.operation} no es una lectura (${found.method})`);
      return;
    }
    if (!remoteParam(field, { queryParams: queryParamsOf(found) })) {
      add('warnings', 'CHK-REMOTE-VALIDATION', file, `${at}.validation.remote: ${remote.operation} no tiene un parámetro de query para el valor (${remote.param ? `«${remote.param}» no es uno suyo` : 'declara param'})`);
    }
  };

  // CHK-FORM-DEFAULTS: lo que prellena un formulario es una lectura y trae sus campos.
  const checkDefaults = (section, leaves, isForm, base, file, where) => {
    const at = `${where}.defaults`;
    if (!isForm) {
      add('warnings', 'CHK-FORM-DEFAULTS', file, `${at}: solo vale en un formulario`);
      return;
    }
    checkExpressions(section.defaults.params, { ...base, only: ['route', 'query', 'session'] }, file, at);
    const found = resolveOperation(section.defaults.operation, file, `${at}.operation`);
    if (!found) return;
    if (found.method !== 'GET') {
      add('warnings', 'CHK-FORM-DEFAULTS', file, `${at}: ${section.defaults.operation} no es una lectura (${found.method})`);
      return;
    }
    const schema = responseSchema(found.doc, found.operation);
    if (!schema) return;
    for (const field of leaves) {
      if (field.widget === 'hidden' || field.validation?.match) continue;
      if (schemaHasPath(found.doc, schema, String(field.name).split('.')) === false) {
        add('warnings', 'CHK-FORM-DEFAULTS', file, `${at}: «${field.name}» no está en la respuesta de ${section.defaults.operation}: empieza vacío`);
      }
    }
  };

  // ── Estado de cliente (D8) ──────────────────────────────────────────────────
  const typeName = (type) => ({ list: 'una lista', object: 'un objeto' })[type.type] ?? `un ${type.type}`;
  const stateText = (read) => `state.${[read.state.id, ...read.path].join('.')}`;

  // Un valor que va al estado: una expresión que existe aquí o un literal de su tipo.
  const checkStateValue = (value, type, scope, file, at) => {
    const expr = parseExpression(value);
    if (expr.source !== 'literal') {
      const issue = expressionIssue(expr, scope);
      if (issue) ref(issue.id, file, `${at}: «${value}» ${issue.why}`);
      return;
    }
    if (value !== null && typeof value !== type.type) add('warnings', 'CHK-STATE', file, `${at}: «${value}» no es ${typeName(type)}`);
  };

  // set, add y remove: el destino es un estado que ve el módulo, add y remove van a una lista y el valor tiene su forma.
  const checkStateChange = (action, scope, file, at) => {
    const change = stateChange(states, scope.module ?? null, action);
    if (!change) return;
    if (change.error) {
      ref('REF-STATE', file, `${at}.${change.error}`);
      return;
    }
    if (change.increment && ['0.1', '0.2'].includes(app.feel)) add('warnings', 'CHK-DSL-VERSION', file, `${at}: usa increment, del DSL 0.3, y la app declara feel ${app.feel}: feel migrate`);
    if (action.value === undefined) return; // set sin value: lo vacía
    const type = valueType(change);
    const target = stateText(change.target);
    const what = change.kind === 'set' ? target : change.key && change.kind === 'remove' ? `${target}[].${change.key}` : `los elementos de ${target}`;
    if (!action.value || typeof action.value !== 'object') {
      checkStateValue(action.value, type, scope, file, `${at}.value`);
      return;
    }
    if (type.type !== 'object') {
      ref('REF-STATE', file, `${at}.value: es un objeto y ${what} es ${typeName(type)}`);
      return;
    }
    for (const [field, value] of Object.entries(action.value)) {
      if (!type.fields[field]) ref('REF-STATE', file, `${at}.value.${field}: no es un campo de ${what}`);
      else checkStateValue(value, type.fields[field], scope, file, `${at}.value.${field}`);
    }
  };

  // Un badge cuenta: un número del estado (un campo number o el .length de una lista).
  const checkBadge = (text, module, file, at) => {
    const read = readState(states, module, text);
    if (read.error) ref('REF-STATE', file, `${at}: ${read.error}`);
    else if (read.type.type !== 'number') add('warnings', 'CHK-STATE', file, `${at}: ${stateText(read)} es ${typeName(read.type)}: un badge muestra un número (un campo number o el .length de una lista)`);
  };

  // Una colección que pinta una lista del estado (source): existe, es una lista y sus elementos tienen lo que se pinta.
  const checkSource = (section, module, file, where) => {
    const read = readState(states, module, section.source);
    if (read.error) {
      ref('REF-STATE', file, `${where}.source: ${read.error}`);
      return;
    }
    if (read.type.type !== 'list') {
      ref('REF-STATE', file, `${where}.source: ${read.length ? section.source : stateText(read)} es ${typeName(read.type)}, no una lista`);
      return;
    }
    const has = (field) => {
      let type = read.type.of;
      for (const segment of String(field).split('.')) {
        if (type.type !== 'object' || !type.fields[segment]) return false;
        type = type.fields[segment];
      }
      return true;
    };
    const say = (id, at, field) => add('warnings', id, file, `${where}.${at}: «${field}» no está en los elementos de ${stateText(read)}`);
    for (const column of section.columns ?? []) if (!has(column.field)) say('CHK-COLUMN-FIELD', `columns.${column.field}`, column.field);
    for (const [slot, value] of Object.entries(section.item ?? {}).filter(([key]) => key !== 'titleHidden')) {
      for (const field of [value].flat().map(metaField)) if (!has(field)) say('CHK-ITEM-FIELD', `item.${slot}`, field);
    }
  };

  // ── 4. Páginas, rutas, layouts y navegación ─────────────────────────────────
  const modules = model.modules.filter((m) => valid.has(m));
  const pages = new Map(); // "<módulo>/<página>" → { doc, module }
  for (const module of modules) {
    for (const page of module.pages.filter((p) => valid.has(p))) pages.set(`${module.name}/${page.name}`, { doc: page, module });
  }

  // reference.variants (DSL 0.3): la misma pieza a otros anchos. Un ancho se mide si la página lo dibuja: la variante
  // de una sección o de un modal a un ancho que su página no declara no la compara nadie.
  {
    const variantsIn = (node, at, found = []) => {
      if (Array.isArray(node)) node.forEach((item, i) => variantsIn(item, `${at}.${item?.id ?? item?.name ?? i}`, found));
      else if (node && typeof node === 'object') {
        if (Array.isArray(node.reference?.variants)) found.push({ at, variants: node.reference.variants, main: node.reference.figma });
        for (const [key, value] of Object.entries(node)) if (key !== 'reference' && key !== 'unsaved' && value && typeof value === 'object') variantsIn(value, Array.isArray(value) ? `${at ? `${at}.` : ''}${key}` : at, found);
      }
      return found;
    };
    const check = (doc, own) => {
      const found = variantsIn(doc.data, '');
      // Un ancho que solo dibuja la página se compara entero, por su parecido global: lo que mide de verdad (la caja,
      // el orden y los textos de cada pieza) necesita el nodo de cada sección a ese ancho.
      if (own?.size) {
        const drawn = (node, inner = false, count = 0) => {
          if (Array.isArray(node)) return node.reduce((sum, item) => sum + drawn(item, true), count);
          if (!node || typeof node !== 'object') return count;
          const here = inner && typeof node.id === 'string' && typeof node.type === 'string' && node.reference?.figma ? 1 : 0;
          return Object.entries(node).reduce((sum, [key, value]) => (key === 'reference' || key === 'modals' ? sum : sum + drawn(value, true)), count + here);
        };
        const sections = drawn(doc.data.sections ?? []);
        for (const width of own) {
          const pieces = found.filter(({ at, variants }) => at && !/(^|\.)modals\./.test(at) && variants.some((v) => v.width === width)).length;
          if (sections > 0 && pieces === 0) add('warnings', 'CHK-FIGMA-VARIANT', doc.file, `reference.variants: a ${width} px solo la página tiene frame, así que a ese ancho se compara el parecido global y no cada sección: cita en reference.variants de las secciones su nodo a ${width} px`);
        }
      }
      if (found.length && ['0.1', '0.2'].includes(app.feel)) add('warnings', 'CHK-DSL-VERSION', doc.file, `usa reference.variants, del DSL 0.3, y la app declara feel ${app.feel}: feel migrate`);
      for (const { at, variants, main } of found) {
        const where = at ? `${at}.` : '';
        const widths = variants.map((v) => v.width);
        const repeated = widths.filter((w, i) => widths.indexOf(w) !== i);
        if (repeated.length) add('warnings', 'CHK-FIGMA-VARIANT', doc.file, `${where}reference.variants: el ancho ${[...new Set(repeated)].join(', ')} está dos veces`);
        for (const v of variants) {
          if (main && parseFigmaUrl(v.figma).nodeId === parseFigmaUrl(main).nodeId) add('warnings', 'CHK-FIGMA-VARIANT', doc.file, `${where}reference.variants: el frame de ${v.width} px es el mismo que reference.figma: cita el dibujado a ese ancho`);
          if (own && at && !own.has(v.width)) add('warnings', 'CHK-FIGMA-VARIANT', doc.file, `${where}reference.variants: la página no declara un frame a ${v.width} px (reference.variants), así que nadie mide esta pieza a ese ancho`);
        }
      }
    };
    // reference.states (DSL 0.3): los estados de una sección con frame propio. Van en secciones (el estado de una
    // página entera es otra página o un modal), con ids únicos, y sus pasos nombran controles que la página tiene.
    const statesIn = (node, at, found = []) => {
      if (Array.isArray(node)) node.forEach((item, i) => statesIn(item, `${at}.${item?.id ?? item?.name ?? i}`, found));
      else if (node && typeof node === 'object') {
        if (Array.isArray(node.reference?.states)) found.push({ at, states: node.reference.states, section: typeof node.type === 'string' && typeof node.id === 'string' });
        for (const [key, value] of Object.entries(node)) if (key !== 'reference' && value && typeof value === 'object') statesIn(value, Array.isArray(value) ? `${at ? `${at}.` : ''}${key}` : at, found);
      }
      return found;
    };
    const labelsIn = (node, out = new Set()) => {
      if (Array.isArray(node)) node.forEach((item) => labelsIn(item, out));
      else if (node && typeof node === 'object') for (const [key, value] of Object.entries(node)) typeof value === 'string' && key === 'label' ? out.add(value) : labelsIn(value, out);
      return out;
    };
    // unsaved.reference (DSL 0.3): el frame de la pregunta de «salir con cambios». La puerta llega a ella con un cambio
    // y una salida de la sección, o con los pasos que declare `when`.
    const unsavedIn = (node, at, found = []) => {
      if (Array.isArray(node)) node.forEach((item, i) => unsavedIn(item, `${at}.${item?.id ?? item?.name ?? i}`, found));
      else if (node && typeof node === 'object') {
        if (node.unsaved?.reference) found.push({ at, section: node });
        for (const [key, value] of Object.entries(node)) if (key !== 'unsaved' && value && typeof value === 'object') unsavedIn(value, Array.isArray(value) ? `${at ? `${at}.` : ''}${key}` : at, found);
      }
      return found;
    };
    const checkUnsaved = (doc) => {
      const labels = labelsIn(doc.data);
      const own = new Set((doc.data.reference?.variants ?? []).map((v) => v.width));
      for (const { at, section } of unsavedIn(doc.data, '')) {
        const where = `${at ? `${at}.` : ''}unsaved.reference`;
        const reference = section.unsaved.reference;
        if (!reference.when && !unsavedSteps(section)) add('warnings', 'CHK-FIGMA-STATES', doc.file, `${where}: la sección no tiene un campo que cambiar y una acción que navegue, así que la puerta no sabe llegar a la pregunta: declara los pasos en when (el último, el que sale)`);
        for (const step of reference.when ?? []) {
          const named = step.open ?? step.press ?? step.fill;
          if (named !== undefined && !labels.has(named)) add('warnings', 'CHK-FIGMA-STATES', doc.file, `${where}.when: ningún campo ni acción de la página se llama «${named}»`);
        }
        for (const v of reference.variants ?? []) {
          if (!own.has(v.width)) add('warnings', 'CHK-FIGMA-STATES', doc.file, `${where}.variants: la página no declara un frame a ${v.width} px (reference.variants), así que nadie mide la pregunta a ese ancho`);
        }
      }
    };
    const checkStates = (doc) => {
      checkUnsaved(doc);
      const found = statesIn(doc.data, '');
      if (!found.length) return;
      if (['0.1', '0.2'].includes(app.feel)) add('warnings', 'CHK-DSL-VERSION', doc.file, `usa reference.states, del DSL 0.3, y la app declara feel ${app.feel}: feel migrate`);
      const labels = labelsIn(doc.data);
      for (const { at, states, section } of found) {
        const where = at ? `${at}.` : '';
        if (!section) add('warnings', 'CHK-FIGMA-STATES', doc.file, `${where}reference.states: solo vale en una sección: la puerta compara la sección en ese estado con su nodo`);
        const ids = states.map((s) => s.id);
        const repeated = ids.filter((id, i) => ids.indexOf(id) !== i);
        if (repeated.length) add('warnings', 'CHK-FIGMA-STATES', doc.file, `${where}reference.states: el estado «${[...new Set(repeated)].join('», «')}» está dos veces`);
        for (const state of states) {
          // Una casilla puede llevar la etiqueta de una opción que viene de los datos: esa no se puede comprobar aquí.
          for (const step of state.when ?? []) {
            const named = step.open ?? step.press ?? step.fill;
            if (named !== undefined && !labels.has(named)) add('warnings', 'CHK-FIGMA-STATES', doc.file, `${where}reference.states.${state.id}: ningún campo ni acción de la página se llama «${named}»: el paso no encontrará qué ${step.press !== undefined ? 'pulsar' : step.open !== undefined ? 'abrir' : 'rellenar'}`);
          }
          // El estado a otros anchos: solo se mide a los que la página dibuja, y con un nodo distinto del principal.
          const own = new Set((doc.data.reference?.variants ?? []).map((v) => v.width));
          const widths = (state.variants ?? []).map((v) => v.width);
          const twice = widths.filter((w, i) => widths.indexOf(w) !== i);
          if (twice.length) add('warnings', 'CHK-FIGMA-STATES', doc.file, `${where}reference.states.${state.id}.variants: el ancho ${[...new Set(twice)].join(', ')} está dos veces`);
          for (const v of state.variants ?? []) {
            if (parseFigmaUrl(v.figma).nodeId === parseFigmaUrl(state.figma).nodeId) add('warnings', 'CHK-FIGMA-STATES', doc.file, `${where}reference.states.${state.id}.variants: el nodo de ${v.width} px es el mismo que el del estado: cita el dibujado a ese ancho`);
            if (!own.has(v.width)) add('warnings', 'CHK-FIGMA-STATES', doc.file, `${where}reference.states.${state.id}.variants: la página no declara un frame a ${v.width} px (reference.variants), así que nadie mide el estado a ese ancho`);
          }
          const last = (state.when ?? []).at(-1);
          if (state.part === 'popup' && last && last.open === undefined && last.press === undefined) add('warnings', 'CHK-FIGMA-STATES', doc.file, `${where}reference.states.${state.id}: part: popup compara lo que abre el último paso, y ese paso no abre nada (open o press)`);
        }
      }
    };
    // Lo demás de 0.3 que una página puede declarar: su propia pregunta al salir con cambios, textos sueltos de una
    // sección y la segunda línea de una pestaña.
    const newer = (node, found = new Set()) => {
      if (Array.isArray(node)) node.forEach((item) => newer(item, found));
      else if (node && typeof node === 'object') {
        if (node.unsaved && typeof node.unsaved === 'object') found.add('unsaved con su propia pregunta');
        if (typeof node.type === 'string' && node.texts && typeof node.texts === 'object') found.add('texts');
        if (Array.isArray(node.tabs) && node.tabs.some((tab) => tab?.detail)) found.add('tabs[].detail');
        if (node.rowLink?.modal) found.add('rowLink.modal');
        if (node.titleHidden) found.add('item.titleHidden');
        if (Array.isArray(node.meta) && node.meta.some((meta) => meta?.format)) found.add('item.meta con formato');
        if (node.labelHidden) found.add('labelHidden');
        for (const value of Object.values(node)) if (value && typeof value === 'object') newer(value, found);
      }
      return found;
    };
    if (['0.1', '0.2'].includes(app.feel)) {
      for (const { doc: page } of pages.values()) {
        const used = [...newer(page.data)];
        if (used.length) add('warnings', 'CHK-DSL-VERSION', page.file, `usa ${used.join(', ')}, del DSL 0.3, y la app declara feel ${app.feel}: feel migrate`);
      }
    }
    for (const { doc: page } of pages.values()) checkStates(page);
    for (const layout of [...model.layouts, ...modules.flatMap((m) => m.layouts)].filter((l) => valid.has(l))) checkStates(layout);
    for (const { doc: page } of pages.values()) check(page, new Set((page.data.reference?.variants ?? []).map((v) => v.width)));
    for (const layout of [...model.layouts, ...modules.flatMap((m) => m.layouts)].filter((l) => valid.has(l))) check(layout, null);
  }

  // El movimiento (D19): lo que sobra, lo que se anularía y lo que no dice qué función cumple (gen/motion.js).
  {
    const files = new Map([...pages].map(([id, { doc: page }]) => [id, page]));
    for (const p of motionProblems(app.motion, [...files].map(([id, page]) => ({ id, spec: page.data })))) {
      add(p.level === 'error' ? 'errors' : 'warnings', p.id, p.page ? files.get(p.page).file : model.manifest.file, p.message);
    }
    if (app.motion && ['0.1', '0.2'].includes(app.feel)) add('warnings', 'CHK-DSL-VERSION', model.manifest.file, `usa motion, del DSL 0.3, y la app declara feel ${app.feel}: feel migrate`);
  }

  // Ejemplos por parámetros (x-feel-params): los mocks responden según lo que pide cada lectura. Dos lecturas de la
  // misma operación con valores fijos distintos, sin un ejemplo para alguno de ellos, reciben la misma respuesta.
  {
    const asked = new Map(); // operación → Map(JSON de sus parámetros fijos → dónde)
    const collect = (node, file) => {
      if (Array.isArray(node)) return node.forEach((item) => collect(item, file));
      if (!node || typeof node !== 'object') return;
      if (typeof node.operation === 'string' && node.params && typeof node.params === 'object') {
        const fixed = Object.entries(node.params)
          .filter(([, value]) => parseExpression(value).source === 'literal' && ['string', 'number', 'boolean'].includes(typeof value))
          .map(([name, value]) => [name, String(value)])
          .sort(([a], [b]) => a.localeCompare(b));
        if (fixed.length) {
          if (!asked.has(node.operation)) asked.set(node.operation, new Map());
          asked.get(node.operation).set(JSON.stringify(fixed), { params: Object.fromEntries(fixed), file });
        }
      }
      for (const value of Object.values(node)) collect(value, file);
    };
    for (const { doc: page } of pages.values()) collect(page.data, page.file);
    for (const [service, contract] of contracts) {
      if (contract.error) continue;
      for (const [operationId, found] of contract.operations) {
        const { variants = [] } = successResponse(contract.doc, found.operation);
        const declared = new Set([
          ...pathParams(found.path),
          ...[...(contract.doc.paths?.[found.path]?.parameters ?? []), ...(found.operation.parameters ?? [])].map((p) => deref(contract.doc, p)?.name)
        ]);
        for (const variant of variants) {
          const unknown = Object.keys(variant.params).filter((name) => !declared.has(name));
          if (unknown.length) add('warnings', 'CHK-EXAMPLE-PARAMS', contract.file, `${operationId}: un ejemplo responde a «${unknown.join('», «')}» (x-feel-params), que no es un parámetro de la operación: nunca se elegirá`);
        }
        const uses = [...(asked.get(`${service}.${operationId}`)?.values() ?? [])];
        if (uses.length < 2) continue;
        const answered = (use) => variants.some((v) => Object.entries(v.params).every(([name, value]) => use.params[name] === value));
        const same = uses.filter((use) => !answered(use));
        if (same.length >= 2) {
          const list = same.map((use) => Object.entries(use.params).map(([k, v]) => `${k}=${v}`).join('&')).join(' · ');
          add('warnings', 'CHK-EXAMPLE-PARAMS', same[0].file, `${service}.${operationId} se lee con parámetros distintos (${list}) y el contrato da un solo ejemplo: todas enseñarán lo mismo. Añade en ${rel(contract.file)} un ejemplo con x-feel-params por cada uno`);
        }
      }
    }
  }

  const layoutsOf = (moduleName) => {
    const module = modules.find((m) => m.name === moduleName);
    return [...(module?.layouts ?? []), ...model.layouts].filter((l) => valid.has(l));
  };

  // D20: el submenú de una entrada, la caja de búsqueda y el total, propios de la región de un layout.
  const LAYOUT_ONLY = (action) => [action.kind === 'search' ? 'kind: search' : null, action.menu ? 'menu' : null, action.total ? 'total' : null].filter(Boolean);
  const searchOf = (page) => {
    const names = new Set((page.data.params ?? []).filter((p) => p.in === 'query').map((p) => p.name));
    walkSections(page.data, (section) => {
      for (const filter of section.filters ?? []) names.add(filter.name);
      if (section.search) names.add(typeof section.search === 'object' && section.search.param ? section.search.param : 'q');
    });
    return names;
  };
  function checkLayoutKeys(action, region, module, file, at) {
    const used = LAYOUT_ONLY(action);
    if (!used.length) return;
    if (['0.1', '0.2'].includes(app.feel)) add('warnings', 'CHK-DSL-VERSION', file, `${at}: usa ${used.join(', ')}, del DSL 0.3, y la app declara feel ${app.feel}: feel migrate`);
    if (action.kind === 'search') {
      const target = pages.get(action.to);
      const param = action.param ?? 'q';
      if (!target) ref('REF-PAGE', file, `${at}: la página «${action.to}» no existe`);
      else if (!searchOf(target.doc).has(param)) add('errors', 'CHK-LAYOUT-SEARCH', file, `${at}: ${action.to} no lee «${param}» de su dirección: lo escrito se perdería (params con in: query, un filtro o search en esa página)`);
    }
    if (action.menu && action.kind !== 'navigate') add('errors', 'CHK-LAYOUT-MENU', file, `${at}.menu: un submenú cuelga de una acción navigate, y esta es ${action.kind}`);
    if (Array.isArray(action.menu)) {
      for (const id of action.menu) {
        const item = region.actions.find((a) => a.id === id);
        if (!item) add('errors', 'CHK-LAYOUT-MENU', file, `${at}.menu: «${id}» no es una acción de la región ${region.id}`);
        else if (item === action || item.menu || !['navigate', 'link'].includes(item.kind)) add('errors', 'CHK-LAYOUT-MENU', file, `${at}.menu: «${id}» tiene que ser otra acción navigate o link, sin submenú`);
      }
    } else if (action.menu) {
      if (!pages.has(action.menu.to)) ref('REF-PAGE', file, `${at}.menu: la página «${action.menu.to}» no existe`);
      resolveOperation(action.menu.operation, file, `${at}.menu`);
    }
    if (action.total) {
      const read = readState(states, module, action.total.list);
      if (read.error) ref('REF-STATE', file, `${at}.total.list: ${read.error}`);
      else if (read.type.type !== 'list' || read.type.of.type !== 'object') ref('REF-STATE', file, `${at}.total.list: ${stateText(read)} no es una lista de objetos`);
      else for (const name of action.total.sum) if (read.type.of.fields[name]?.type !== 'number') ref('REF-STATE', file, `${at}.total.sum: «${name}» no es un number de los elementos de ${stateText(read)}`);
    }
  }

  // collapse (DSL 0.3): lo que se pliega se tiene que poder abrir, y lo que se queda a la vista existe.
  function checkCollapse(region, layout) {
    const { collapse } = region;
    const at = `regions.${region.id}.collapse`;
    const { regions } = layout.data;
    const inMenus = new Set((region.actions ?? []).flatMap((a) => (Array.isArray(a.menu) ? a.menu : [])));
    if (!collapse) {
      const loose = (region.actions ?? []).filter((a) => !inMenus.has(a.id)).length;
      if (region.type === 'header' && loose > 4 && !['0.1', '0.2'].includes(app.feel)) add('warnings', 'CHK-LAYOUT-NARROW', layout.file, `regions.${region.id}: ${loose} entradas no caben en un móvil y nada dice cómo se pliegan: declara collapse`);
      return;
    }
    if (['0.1', '0.2'].includes(app.feel)) add('warnings', 'CHK-DSL-VERSION', layout.file, `${at}: es del DSL 0.3, y la app declara feel ${app.feel}: feel migrate`);
    const wrong = (message) => add('errors', 'CHK-LAYOUT-COLLAPSE', layout.file, `${at}${message}`);
    if (!region.actions?.length && region.source !== 'navigation' && !['header', 'sidebar'].includes(region.type)) wrong(': la región no tiene acciones ni navegación que plegar');
    for (const id of collapse.keep ?? []) if (!(region.actions ?? []).some((a) => a.id === id) || inMenus.has(id)) wrong(`.keep: «${id}» no es una acción suelta de la región`);
    const panel = collapse.into ? regions.find((r) => r.id === collapse.into) : region;
    if (collapse.into && (!panel || panel === region || panel.collapse || !panel.actions?.length || ['outlet', 'header'].includes(panel.type))) wrong(`.into: «${collapse.into}» tiene que ser otra región con acciones, que no sea outlet ni header ni se pliegue`);
    if (collapse.into && !region.actions?.length) wrong('.into: solo se llevan a otra región las acciones de esta');
    const opens = regions.filter((r) => r !== panel || panel === region).flatMap((r) => (r.actions ?? []).filter((a) => a.kind === 'open' && a.to === panel?.id).map((a) => ({ r, a })));
    if (panel && !opens.length) wrong(`: nada abre lo plegado: falta una acción open hacia «${panel.id}» en una región que se vea`);
  }

  const layoutModules = new Map(modules.flatMap((m) => m.layouts.map((l) => [l, m.name])));
  for (const layout of [...model.layouts, ...modules.flatMap((m) => m.layouts)].filter((l) => valid.has(l))) {
    const outlets = layout.data.regions.filter((r) => r.type === 'outlet').length;
    if (outlets !== 1) add('errors', 'CHK-OUTLET', layout.file, `debe tener exactamente una región outlet y tiene ${outlets}`);
    checkReference(layout.data.reference, layout.file, '');
    for (const region of layout.data.regions) {
      checkReference(region.reference, layout.file, `regions.${region.id}.`);
      for (const action of region.actions ?? []) {
        if (action.kind === 'navigate' && !pages.has(action.to)) {
          ref('REF-PAGE', layout.file, `regions.${region.id}: la página «${action.to}» no existe`);
        }
        if (action.operation) resolveOperation(action.operation, layout.file, `regions.${region.id}`);
        // D8: el estado que cambian o cuentan es el que ve el layout (el de la app y, si es de un módulo, el suyo).
        const at = `regions.${region.id}.actions.${action.id ?? action.label}`;
        const module = layoutModules.get(layout) ?? null;
        checkStateChange(action, { module, route: new Set(), path: '(layout)' }, layout.file, at);
        if (action.badge) checkBadge(action.badge, module, layout.file, `${at}.badge`);
        checkLayoutKeys(action, region, module, layout.file, at);
        if (action.kind === 'open') {
          const target = layout.data.regions.find((r) => r.id === action.to);
          if (!target || target.type === 'outlet') add('errors', 'CHK-LAYOUT-COLLAPSE', layout.file, `${at}: en un layout, open abre como panel otra de sus regiones, y «${action.to}» no lo es`);
          else if (target === region && !region.collapse) add('errors', 'CHK-LAYOUT-COLLAPSE', layout.file, `${at}: abre su propia región, que no se pliega: declara su collapse`);
          else if (['0.1', '0.2'].includes(app.feel)) add('warnings', 'CHK-DSL-VERSION', layout.file, `${at}: abre una región como panel, del DSL 0.3, y la app declara feel ${app.feel}: feel migrate`);
        }
      }
      checkCollapse(region, layout);
      if (region.texts) {
        if (region.type === 'outlet' || region.source === 'notifications') add('errors', 'CHK-LAYOUT-TEXTS', layout.file, `regions.${region.id}.texts: esta región la llena la app (${region.type === 'outlet' ? 'la página' : 'los avisos'}) y no enseñaría sus textos: decláralos en otra`);
        if (['0.1', '0.2'].includes(app.feel)) add('warnings', 'CHK-DSL-VERSION', layout.file, `regions.${region.id}: usa texts en una región, del DSL 0.3, y la app declara feel ${app.feel}: feel migrate`);
      }
    }
  }

  // La referencia de una pieza: la imagen existe y la URL de Figma apunta a un nodo de un archivo de la app.
  function checkReference(reference, file, where) {
    if (reference?.image && !fs.existsSync(path.resolve(path.dirname(file), reference.image))) {
      ref('REF-IMAGE', file, `${where}reference.image: no existe ${reference.image}`);
    }
    if (!reference?.figma) return;
    const figma = parseFigmaUrl(reference.figma);
    if (!figma.nodeId) {
      add('warnings', 'CHK-FIGMA-NODE', file, `${where}reference.figma es la URL del archivo, no la de un frame (${COPY_LINK_HINT})`);
    }
    if (appFiles.size && figma.fileKey && !appFiles.has(figma.fileKey)) {
      add('warnings', 'CHK-FIGMA-FILE', file, `${where}reference.figma apunta a un archivo que no es de la app (design.figma ni design.files: feel design add)`);
    }
  }

  for (const excluded of app.design?.excluded ?? []) checkReference({ figma: excluded.figma }, model.manifest.file, 'design.excluded: ');

  // Un frame es UNA página o UN layout: dos que lo comparten son la misma pantalla diseñada dos veces.
  const framesOf = new Map(); // "<tipo> <fileKey/nodeId>" → archivo que lo usa primero
  const claim = (kind, url, file) => {
    const ref = parseFigmaUrl(url);
    if (!ref.nodeId) return;
    const key = `${kind} ${ref.fileKey}/${ref.nodeId}`;
    if (framesOf.has(key)) add('warnings', 'CHK-FIGMA-DUP', file, `reference.figma es el mismo frame que el de ${rel(framesOf.get(key))}`);
    else framesOf.set(key, file);
  };
  for (const layout of [...model.layouts, ...modules.flatMap((m) => m.layouts)].filter((l) => valid.has(l))) claim('layout', layout.data.reference?.figma, layout.file);
  for (const { doc: page } of pages.values()) claim('page', page.data.reference?.figma, page.file);

  const routes = new Map();
  const childPaths = [];
  const usedLayouts = new Set();
  for (const [key, { doc: page, module }] of pages) {
    const data = page.data;
    const file = page.file;

    // Ruta única en toda la app.
    const route = fullRoute(module.data.basePath, data.route);
    const routeParams = new Set(pathParams(route));
    if (routes.has(route)) add('errors', 'CHK-ROUTE-DUP', file, `la ruta ${route} ya la usa ${routes.get(route)}`);
    else routes.set(route, key);

    // Fragmentos que no se pudieron expandir, y fragmentos en una app que aún declara el DSL 0.1.
    for (const message of page.fragmentErrors ?? []) ref('REF-FRAGMENT', file, message);
    if (page.fragmentsUsed?.length && app.feel === '0.1') {
      add('warnings', 'CHK-DSL-VERSION', file, `usa fragmentos (${page.fragmentsUsed.join(', ')}), del DSL 0.2, y la app declara feel 0.1: feel migrate`);
    }

    // Parámetros de ruta declarados.
    const declaredParams = new Set((data.params ?? []).map((p) => p.name));
    for (const [, param] of route.matchAll(/:([A-Za-z_]\w*)/g)) {
      if (!declaredParams.has(param)) add('warnings', 'CHK-ROUTE-PARAM', file, `la ruta usa :${param} y no está en params`);
    }

    // Layout efectivo: el del módulo tapa al de la app con el mismo nombre.
    const { name: layoutName } = effectiveLayout(data, module.data, app);
    if (layoutName && layoutName !== 'none') {
      const layout = layoutsOf(module.name).find((l) => l.name === layoutName);
      if (layout) usedLayouts.add(layout);
      else ref('REF-LAYOUT', file, `el layout «${layoutName}» no existe en el módulo ni en la app`);
    }

    checkReference(data.reference, file, '');
    checkFeature(data, file, '');
    checkTrack(data, { module: module.name, route: routeParams, path: route, only: ['route', 'query', 'session'] }, file, '');
    for (const modal of data.modals ?? []) checkReference(modal.reference, file, `modals.${modal.id}.`);

    // D5: las subrutas (modales con route, pestañas routed) no chocan con otra ruta; la de un modal da sus
    // parámetros a sus secciones.
    const children = childRoutes({ path: route, spec: data });
    childPaths.push(...children.map((child) => ({ child, file, page: key })));
    walkSections(data, (section, where) => {
      if (section.routed && !(data.sections ?? []).includes(section)) {
        add('warnings', 'CHK-MODAL-ROUTE', file, `${where}.routed: solo una sección tabs de primer nivel lleva sus pestañas en la ruta`);
      }
    });
    if ((data.sections ?? []).filter((s) => s.type === 'tabs' && s.routed).length > 1) {
      add('warnings', 'CHK-MODAL-ROUTE', file, 'dos secciones tabs con routed: solo una puede llevar sus pestañas en la ruta');
    }
    const modalParams = new Map(children.filter((c) => c.kind === 'modal').map((c) => [c.id, c.params]));

    // D5: el título del documento y la miga leen la ruta, la query o el registro de la página (item.*).
    const record = pageRecord(data);
    const headExpressions = [
      ...templateParts(data.document?.title).filter((p) => p.expr).map((p) => ({ expr: p.parsed, text: p.expr, at: 'document.title' })),
      ...(breadcrumbOf(data).from ? [{ expr: parseExpression(breadcrumbOf(data).from), text: breadcrumbOf(data).from, at: 'breadcrumb.from' }] : [])
    ];
    for (const { expr, text, at } of headExpressions) {
      if (!['route', 'query', 'item'].includes(expr.source)) {
        ref('REF-EXPR', file, `${at}: «${text}» aquí solo valen route.*, query.* e item.*`);
      } else if (expr.source === 'route' && !routeParams.has(expr.name)) {
        ref('REF-EXPR', file, `${at}: «${text}» no está en la ruta ${route}`);
      } else if (expr.source === 'item' && !record) {
        ref('REF-EXPR', file, `${at}: «${text}» lee el registro de la página y no carga ninguno (un detail, un stats o un formulario con defaults)`);
      } else if (expr.source === 'item') {
        const found = resolveOperation(record.read.operation, file, at);
        const schema = found && found.method === 'GET' ? responseSchema(found.doc, found.operation) : null;
        if (schema && schemaHasPath(found.doc, schema, expr.path) === false) {
          add('warnings', 'CHK-DETAIL-FIELD', file, `${at}: «${expr.name}» no está en la respuesta de ${record.read.operation}`);
        }
      }
    }

    // Ids de sección únicos y modales existentes.
    const modalIds = new Set((data.modals ?? []).map((m) => m.id));
    // CHK-MODAL-OPENER: un modal que ninguna acción abre, sin ruta propia y sin notes que digan qué lo dispara (un
    // temporizador, un evento) se queda montado sin abrirse, y la aceptación no lo puede abrir para medirlo.
    const opened = new Set();
    walkSections(data, (section) => {
      for (const { action } of sectionActions(section)) if (action.kind === 'open') opened.add(action.to);
      if (rowLinkOf(section)?.modal) opened.add(rowLinkOf(section).modal);
    });
    for (const modal of data.modals ?? []) {
      if (opened.has(modal.id) || modal.route || modal.notes) continue;
      add('warnings', 'CHK-MODAL-OPENER', file, `modals.${modal.id}: nada lo abre; declara la acción kind: open que lo abre o describe en notes qué lo dispara (un temporizador, un evento)`);
    }
    // CHK-MODAL-TITLE: el diálogo se anuncia con su título; sin él se usa el id, que está en inglés.
    for (const modal of data.modals ?? []) {
      if (!modal.title) add('warnings', 'CHK-MODAL-TITLE', file, `modals.${modal.id}: sin title, el diálogo se llama «${humanize(modal.id)}» para un lector de pantalla; declara su título, aunque el diseño no lo dibuje`);
    }
    const sectionIds = new Set();
    walkSections(data, (section, where) => {
      if (sectionIds.has(section.id)) add('errors', 'CHK-SECTION-ID', file, `${where}: id de sección repetido`);
      sectionIds.add(section.id);
      checkReference(section.reference, file, `${where}.`);
      for (const { action, list } of sectionActions(section)) {
        checkReference(action.reference, file, `${where}.${list}.${action.id ?? action.label}.`);
      }
      if (section.needs) add('pending', 'OBL-DATA-NEED', file, needMessage(where, section.needs));

      let resolved = null;
      if (section.operation) resolved = resolveOperation(section.operation, file, `${where}.operation`);
      // La segunda línea de una pestaña que sale de una lectura (DSL 0.3): la operación existe, es una lectura y da ese campo.
      for (const tab of section.tabs ?? []) {
        if (!tab?.detail?.operation) continue;
        const at = `${where}.tabs.${tab.id}.detail`;
        const read = resolveOperation(tab.detail.operation, file, `${at}.operation`);
        if (!read) continue;
        if (read.method !== 'GET') add('warnings', 'CHK-DETAIL-FIELD', file, `${at}: ${tab.detail.operation} no es una lectura (GET), así que la pestaña no puede enseñar su dato`);
        else {
          const schema = responseSchema(read.doc, read.operation);
          if (schema && schemaHasPath(read.doc, schema, String(tab.detail.field).split('.')) === false) add('warnings', 'CHK-DETAIL-FIELD', file, `${at}.field: «${tab.detail.field}» no está en la respuesta de ${tab.detail.operation}`);
        }
      }
      for (const field of nestedFields([...(section.fields ?? []), ...(section.filters ?? [])])) {
        if (field.options?.operation) resolveOperation(field.options.operation, file, `${where}.fields.${field.name}.options`);
        if (field.options?.search) checkSearch(field, file, `${where}.fields.${field.name}.options.search`);
        if (field.options?.default && ['0.1', '0.2'].includes(app.feel)) {
          add('warnings', 'CHK-DSL-VERSION', file, `${where}.fields.${field.name}: usa options.default, del DSL 0.3, y la app declara feel ${app.feel}: feel migrate`);
        }
        if (field.options?.default && !optionDefaultOf(field)) {
          add('warnings', 'CHK-OPTIONS-DEFAULT', file, `${where}.fields.${field.name}.options.default: solo vale con opciones de una operación (operation) cuyos parámetros no dependen de otro campo: esas llegan después que el formulario y no pueden darle su valor inicial`);
        } else if (field.options?.default && field.widget === 'multiselect') {
          add('warnings', 'CHK-OPTIONS-DEFAULT', file, `${where}.fields.${field.name}.options.default: marca una sola opción; un multiselect no la toma`);
        }
        if (field.options?.set) checkOptionSet(field, section, file, `${where}.fields.${field.name}`);
      }
      if (resolved) checkResponseFields(section, resolved, file, where);
      if (resolved && ['table', 'list', 'cards'].includes(section.type)) checkCollectionQuery(section, resolved, file, where);

      // Expresiones: el formulario se ve en lo que se envía, en su on, en sus condiciones y en las opciones de
      // sus campos; la fila, en las rowActions. En un modal con route, sus parámetros también son route.*.
      const inModal = /^modals\.([^.]+)\./.exec(where)?.[1];
      const ownParams = inModal && modalParams.get(inModal);
      const base = {
        module: module.name,
        ...(ownParams?.length ? { route: new Set([...routeParams, ...ownParams]), path: `${route}/${children.find((c) => c.id === inModal).segment}` } : { route: routeParams, path: route })
      };
      const isForm = section.type === 'form';
      // Los campos como se envían: los de un group con su nombre completo (address.street).
      const leaves = isForm ? formFields(section.fields) : (section.fields ?? []);
      const formFieldList = isForm ? leaves : [];
      const sending = isForm ? { ...base, form: new Set(formFieldList.map((f) => String(f.name).split('.')[0])) } : base;
      // Los params de una lectura (lo que no es un formulario) no leen el estado de cliente.
      checkExpressions(section.params, isForm ? sending : { ...base, reads: true }, file, where);
      if (section.source) checkSource(section, module.name, file, where);
      for (const outcome of ['success', 'error']) checkExpressions(section.on?.[outcome]?.params, sending, file, `${where}.on.${outcome}`);
      if (section.defaults) checkDefaults(section, leaves, isForm, base, file, where);
      if (isForm && section.steps) {
        // CHK-FORM-STEP: cada campo de primer nivel (no oculto) en un paso, y solo en uno.
        const placed = new Map();
        for (const step of section.steps) {
          for (const name of step.fields) {
            if (!(section.fields ?? []).some((f) => f.name === name)) add('warnings', 'CHK-FORM-STEP', file, `${where}.steps.${step.id}: «${name}» no es un campo del formulario`);
            else if (placed.has(name)) add('warnings', 'CHK-FORM-STEP', file, `${where}.steps.${step.id}: «${name}» ya está en el paso «${placed.get(name)}»`);
            else placed.set(name, step.id);
          }
        }
        for (const field of section.fields ?? []) {
          if (field.widget !== 'hidden' && !placed.has(field.name)) add('warnings', 'CHK-FORM-STEP', file, `${where}.fields.${field.name}: no está en ningún paso (steps): no se verá`);
        }
      }
      // OBL-FIELD-OPTIONS: un campo de elegir sin nada que elegir; si además es obligatorio, el formulario no se puede enviar.
      const choices = [...(isForm ? leaves.flatMap((f) => [f, ...(f.widget === 'repeater' ? formFields(f.fields) : [])]) : []), ...(section.filters ?? [])];
      const without = choices.filter((f) => ['select', 'radio', 'multiselect', 'combobox'].includes(f.widget) && f.disabled !== true && f.readonly !== true && !(Array.isArray(f.options) ? f.options.length : f.options));
      if (without.length) {
        add('pending', 'OBL-FIELD-OPTIONS', file, `${where}: sin opciones que elegir en ${without.map((f) => f.name).join(', ')}: declara options (una lista, o la operación que las da)`);
      }
      for (const field of leaves.filter((f) => f.widget === 'repeater')) {
        // Las filas de un repeater no se generan con condiciones, opciones que dependen del formulario ni reset.
        for (const row of formFields(field.fields)) {
          const at = `${where}.fields.${field.name}.fields.${row.name}`;
          for (const key of ['visible', 'disabled', 'readonly', 'required']) {
            if (row[key] !== undefined && typeof row[key] !== 'boolean') add('warnings', 'CHK-CONDITION', file, `${at}.${key}: una condición no vale en la fila de un repeater`);
          }
          if (row.reset?.length || Object.values(row.options?.params ?? {}).some((v) => parseExpression(v).source === 'form')) {
            add('warnings', 'CHK-CONDITION', file, `${at}: reset y opciones que dependen del formulario no valen en la fila de un repeater`);
          }
        }
      }
      for (const field of leaves) {
        const at = `${where}.fields.${field.name}`;
        const own = isForm ? { ...sending, self: String(field.name) } : base;
        checkExpressions(field.options?.params, { ...own, reads: true }, file, `${at}.options`);
        for (const key of ['visible', 'disabled', 'readonly', 'required']) {
          if (field[key] === undefined || typeof field[key] === 'boolean') continue;
          const scope = key === 'required' ? { ...own, only: ['form', 'session'] } : own;
          checkComparisons(checkCondition(field[key], scope, file, `${at}.${key}`), formFieldList, resolved, file, `${at}.${key}`);
        }
        if (!isForm) {
          for (const key of ['disabled', 'readonly', 'required']) {
            if (field[key] !== undefined && typeof field[key] !== 'boolean') add('warnings', 'CHK-CONDITION', file, `${at}.${key}: una condición solo vale en un formulario`);
          }
        }
        if (field.widget === 'file' && isForm) checkUpload(field, resolved, file, at);
        else if (field.upload) add('warnings', 'CHK-UPLOAD', file, `${at}.upload: solo vale en un campo file de un formulario`);
        if (field.validation?.remote) checkRemote(field, file, at);
        for (const name of field.reset ?? []) {
          if (!isForm) add('warnings', 'CHK-CONDITION', file, `${at}.reset: solo vale en un formulario`);
          else if (!formFieldList.some((f) => f.name === name) || name === field.name) ref('REF-EXPR', file, `${at}.reset: «${name}» no es otro campo del formulario`);
        }
      }
      for (const field of section.filters ?? []) {
        checkExpressions(field.options?.params, { ...base, reads: true }, file, `${where}.filters.${field.name}.options`);
        // Un filtro es siempre visible y editable: sus condiciones no se generan.
        for (const key of ['visible', 'disabled', 'readonly', 'required', 'reset']) {
          if (field[key] !== undefined && typeof field[key] !== 'boolean') add('warnings', 'CHK-CONDITION', file, `${where}.filters.${field.name}.${key}: un filtro no admite condiciones ni reset`);
        }
      }
      if (section.visible !== undefined) checkCondition(section.visible, { ...base, only: ['session', 'route', 'query', 'state'] }, file, `${where}.visible`);
      checkFeature(section, file, where);
      checkTrack(section, { ...base, only: ['session', 'route', 'query', 'state'] }, file, where);
      for (const column of section.columns ?? []) {
        if (column.visible !== undefined) checkCondition(column.visible, { ...base, only: ['session', 'route', 'query', 'state'] }, file, `${where}.columns.${column.field}.visible`);
      }
      const link = rowLinkOf(section);
      if (link) checkExpressions(link.params, { ...base, item: true }, file, `${where}.rowLink`);
      if (link?.modal) {
        // Un elemento entero abre un modal con un enlace: el modal necesita dirección, y el elemento, un nombre.
        if (!modalIds.has(link.modal)) ref('REF-MODAL', file, `${where}.rowLink: el modal «${link.modal}» no existe en modals`);
        else if (!modalParams.has(link.modal)) add('errors', 'CHK-MODAL-ROUTE', file, `${where}.rowLink: el modal «${link.modal}» no tiene route: un elemento entero solo abre un modal con su propia dirección`);
      }
      if ((link || section.item?.titleHidden) && ['list', 'cards'].includes(section.type) && !section.item?.title) {
        add('warnings', 'CHK-ITEM-NAME', file, `${where}.item: sin title, ${link ? 'el enlace de cada elemento no tiene nombre' : 'titleHidden no esconde nada'}; di qué campo lo nombra y, si el diseño no lo dibuja, titleHidden: true`);
      }
      for (const field of section.fields ?? []) {
        if (field.labelHidden && !['detail', 'stats'].includes(section.type)) add('warnings', 'CHK-ITEM-NAME', file, `${where}.fields.${field.name}.labelHidden: solo vale en detail y stats`);
      }
      for (const tab of section.tabs ?? []) {
        if (tab.visible !== undefined) checkCondition(tab.visible, { ...base, only: ['session', 'route', 'query', 'state'] }, file, `${where}.tabs.${tab.id}.visible`);
      }
      for (const { action, list } of sectionActions(section)) {
        const scope = list === 'rowActions' ? { ...base, item: true } : list === 'bulkActions' ? { ...base, selection: true } : base;
        const at = `${where}.${list}.${action.id ?? action.label}`;
        checkExpressions(action.params, scope, file, at);
        for (const outcome of ['success', 'error']) checkExpressions(action.on?.[outcome]?.params, scope, file, `${at}.on.${outcome}`);
        const conditionScope = list === 'actions' && isForm ? { ...sending } : scope;
        for (const key of ['visible', 'disabled']) {
          if (action[key] === undefined) continue;
          checkComparisons(checkCondition(action[key], conditionScope, file, `${at}.${key}`), formFieldList, resolved, file, `${at}.${key}`);
        }
        // D8: lo que cambian en el estado de cliente y lo que cuentan en su badge.
        if (LAYOUT_ONLY(action).length) add('errors', 'CHK-LAYOUT-ONLY', file, `${at}: ${LAYOUT_ONLY(action).join(', ')} solo vale en las acciones de una región de un layout`);
        checkStateChange(action, conditionScope, file, at);
        checkFeature(action, file, at);
        checkTrack(action, conditionScope, file, at);
        if (action.badge) checkBadge(action.badge, module.name, file, `${at}.badge`);
      }

      // Los campos de un formulario frente al cuerpo de la operación que lo envía: los de un group por su ruta
      // (address.street) y los de las filas de un repeater dentro de los elementos de la lista.
      if (section.type === 'form' && resolved) {
        const shape = requestBodyShape(resolved.doc, resolved.operation);
        if (shape) {
          const names = new Set(leaves.map((f) => f.name.split('.')[0]));
          for (const name of names) {
            const field = leaves.find((f) => f.name.split('.')[0] === name);
            if (!shape.properties.has(name) && !field.validation?.match) {
              add('warnings', 'CHK-FORM-FIELD', file, `${where}.fields.${name}: no está en el cuerpo de ${section.operation}`);
            }
          }
          for (const name of shape.required) {
            if (!names.has(name)) {
              add('warnings', 'CHK-FORM-FIELD', file, `${where}: falta el campo obligatorio «${name}» de ${section.operation}`);
              continue;
            }
            // Obligatorio en el contrato y condicional en el formulario (required o visible con una condición): el envío
            // no siempre cumple el contrato y el generador deja un TODO(feel). Sin condición, el campo se hace
            // obligatorio por el contrato (gen/model.js, fieldRules).
            const field = leaves.find((f) => f.name === name);
            const conditional = field && ((field.visible !== undefined && field.visible !== true) || (field.required && typeof field.required === 'object'));
            if (conditional) {
              add('warnings', 'CHK-FORM-FIELD', file, `${where}.fields.${name}: es obligatorio en el cuerpo de ${section.operation} y el formulario solo lo envía a veces (required o visible con condición)`);
            }
          }
          const body = deref(resolved.doc, resolved.operation.requestBody)?.content?.[requestBodyMedia(resolved.doc, resolved.operation)]?.schema;
          const nested = leaves.flatMap((f) => [
            ...(f.name.includes('.') && !f.validation?.match ? [f.name] : []),
            ...(f.widget === 'repeater' ? formFields(f.fields).map((row) => `${f.name}.${row.name}`) : []),
            ...(f.widget === 'daterange' ? [`${f.name}.from`, `${f.name}.to`] : [])
          ]);
          for (const name of nested) {
            if (shape.properties.has(name.split('.')[0]) && schemaHasPath(resolved.doc, body, name.split('.')) === false) {
              add('warnings', 'CHK-FORM-FIELD', file, `${where}.fields.${name}: no está en el cuerpo de ${section.operation}`);
            }
          }
        }
      }

      for (const { action, list } of sectionActions(section)) {
        const at = `${where}.${list}.${action.id ?? action.label}`;
        if (action.operation) {
          const op = resolveOperation(action.operation, file, at);
          if (op?.method === 'DELETE' && !action.confirm) {
            if (list === 'bulkActions') add('pending', 'OBL-BULK-CONFIRM', file, `${at}: borra las filas seleccionadas (${action.operation}) sin pedir confirmación`);
            else add('pending', 'OBL-DELETE-CONFIRM', file, `${at}: borra (${action.operation}) sin pedir confirmación`);
          }
          if (action.kind === 'download') {
            if (op && op.method !== 'GET') add('warnings', 'CHK-DOWNLOAD', file, `${at}: ${action.operation} no es una lectura (${op.method}): una descarga lee`);
          } else if (!action.on?.success) add('pending', 'OBL-ACTION-OUTCOME', file, `${at}: falta on.success`);
        }
        if (action.needs) add('pending', 'OBL-DATA-NEED', file, needMessage(at, action.needs));
        if (action.kind === 'open' && !modalIds.has(action.to)) {
          ref('REF-MODAL', file, `${at}: el modal «${action.to}» no existe en modals`);
        }
        for (const name of action.kind === 'open' ? (modalParams.get(action.to) ?? []) : []) {
          if (action.params?.[name] === undefined && !routeParams.has(name) && list !== 'rowActions') {
            add('warnings', 'CHK-MODAL-ROUTE', file, `${at}.params.${name}: el modal «${action.to}» lo pide en su ruta y nada lo da`);
          }
        }
      }

      // Obligaciones de cierre por tipo de sección.
      if (section.type === 'form') {
        const submits = (section.actions ?? []).some((a) => a.kind === 'submit');
        const sends = section.operation || section.needs;
        // Un formulario que solo cambia el estado de cliente (elegir talla y agregar al carrito) no envía nada.
        const changesState = (section.actions ?? []).some((a) => STATE_ACTIONS.includes(a.kind));
        if (!sends && !submits && !changesState) add('pending', 'OBL-FORM-OPERATION', file, `${where}: el formulario no declara qué operación envía`);
        if (sends && (!section.on?.success || !section.on?.error)) {
          add('pending', 'OBL-FORM-OUTCOME', file, `${where}: declara on.success y on.error (qué ve el usuario)`);
        }
      }
      // CHK-FORM-RESET (D24): solo se vacía un formulario que se envía y sigue en la página.
      const resets = [
        ...(section.on?.success?.reset && !(section.type === 'form' && section.operation) ? [`${where}.on.success`] : []),
        ...(section.on?.error?.reset ? [`${where}.on.error`] : []),
        ...sectionActions(section).flatMap(({ action, list }) => ['success', 'error'].filter((key) => action.on?.[key]?.reset).map((key) => `${where}.${list}.${action.id ?? action.label}.on.${key}`))
      ];
      for (const at of resets) add('errors', 'CHK-FORM-RESET', file, `${at}.reset: solo vale en el on.success de un formulario con operación`);
      if (section.on?.success?.reset) {
        if (section.on.success.navigate || section.on.success.close) add('warnings', 'CHK-FORM-RESET', file, `${where}.on.success: con navigate o close, reset no se ve`);
        if (section.steps?.length) add('warnings', 'CHK-FORM-RESET', file, `${where}.on.success.reset: vacía los campos, pero el formulario se queda en su último paso`);
        if (['0.1', '0.2'].includes(app.feel)) add('warnings', 'CHK-DSL-VERSION', file, `${where}: usa on.success.reset, del DSL 0.3, y la app declara feel ${app.feel}: feel migrate`);
      }
      // CHK-SELECTION: seleccionar filas sirve a las acciones masivas, y estas necesitan filas seleccionadas.
      const selects = section.selection && section.selection !== 'none';
      if (section.bulkActions?.length && !selects) add('warnings', 'CHK-SELECTION', file, `${where}.bulkActions: la tabla no declara selection: no hay filas que elegir`);
      if (selects && !section.bulkActions?.length) add('warnings', 'CHK-SELECTION', file, `${where}.selection: sin bulkActions, seleccionar no sirve para nada`);
      for (const action of section.bulkActions ?? []) {
        if (!['operation', 'download', 'custom'].includes(action.kind)) add('warnings', 'CHK-SELECTION', file, `${where}.bulkActions.${action.id ?? action.label}: una acción masiva es operation, download o custom (es ${action.kind})`);
      }
      // Los parámetros que da la dirección a lo que pide la sección: los de la página y los de su modal.
      const given = new Set([...routeParams, ...(ownParams ?? [])]);
      // CHK-DATA-SOURCE: una sección de datos dice de dónde salen; si no, la app se genera sin nada que enseñar.
      if (['table', 'list', 'cards', 'detail', 'stats', 'chart'].includes(section.type) && !section.needs && !section.source) {
        if (!section.operation) add('warnings', 'CHK-DATA-SOURCE', file, `${where}: no dice de dónde salen sus datos (operation, o needs si aún no hay contrato)`);
        else if (resolved && resolved.method !== 'GET') add('warnings', 'CHK-DATA-SOURCE', file, `${where}: ${section.operation} no es una lectura (${resolved.method}): no trae datos que enseñar`);
      }
      for (const field of nestedFields([...(section.fields ?? []), ...(section.filters ?? [])])) {
        const [service, id] = String(field.options?.operation ?? '').split('.');
        const found = contracts.get(service)?.operations?.get(id);
        if (found?.method === 'GET') checkPathParams(pathParams(found.path), field.options.params, given, file, `${where}.fields.${field.name}.options`, field.options.operation);
        else if (found) add('warnings', 'CHK-DATA-SOURCE', file, `${where}.fields.${field.name}.options: ${field.options.operation} no es una lectura (${found.method}): no trae opciones`);
      }

      // CHK-PATH-PARAM: la lectura de la sección, sus acciones y las páginas a las que lleva.
      if (resolved) checkPathParams(pathParams(resolved.path), section.params, given, file, where, section.operation);
      for (const { action, list } of sectionActions(section)) {
        const at = `${where}.${list}.${action.id ?? action.label}`;
        const known = list === 'rowActions' ? new Set([...given, ...rowFields(resolved)]) : given;
        const [service, id] = String(action.operation ?? '').split('.');
        const op = contracts.get(service)?.operations?.get(id);
        if (op) checkPathParams(pathParams(op.path), action.params, known, file, at, action.operation);
        const target = action.kind === 'navigate' ? pages.get(action.to) : null;
        if (target) checkPathParams(pathParams(fullRoute(target.module.data.basePath, target.doc.data.route)), action.params, known, file, at, `la página ${action.to}`);
      }
      const rowTarget = rowLinkOf(section);
      if (rowTarget) {
        const known = new Set([...given, ...rowFields(resolved)]);
        const page = pages.get(rowTarget.to);
        if (page) checkPathParams(pathParams(fullRoute(page.module.data.basePath, page.doc.data.route)), rowTarget.params, known, file, `${where}.rowLink`, `la página ${rowTarget.to}`);
        if (rowTarget.modal) checkPathParams(modalParams.get(rowTarget.modal) ?? [], rowTarget.params, known, file, `${where}.rowLink`, `el modal ${rowTarget.modal}`);
      }
      // CHK-LIVE-DATA (D6): refrescar, cachear o escuchar al servidor es de una sección que lee.
      const live = liveDataOf(section);
      if (live) {
        if (!section.operation && !section.needs) add('warnings', 'CHK-LIVE-DATA', file, `${where}: refresh, cache y realtime son de una sección que carga datos (no tiene operation)`);
        else if (resolved && resolved.method !== 'GET') add('warnings', 'CHK-LIVE-DATA', file, `${where}: ${section.operation} no es una lectura (${resolved.method}): no hay nada que refrescar`);
        if (section.refresh && !live.every && !live.onFocus) add('warnings', 'CHK-LIVE-DATA', file, `${where}.refresh: sin every ni onFocus, no refresca nunca`);
        for (const ref of live.realtime?.invalidates ?? []) {
          const op = resolveOperation(ref, file, `${where}.realtime.invalidates`);
          if (op && op.method !== 'GET') add('warnings', 'CHK-LIVE-DATA', file, `${where}.realtime.invalidates: ${ref} no es una lectura (${op.method})`);
        }
      }
      // CHK-OPTIMISTIC (D6): un cambio al momento es de una fila que la sección ya pinta, y debe saberse cuál.
      for (const { action, list } of sectionActions(section)) {
        if (!action.optimistic) continue;
        const at = `${where}.${list}.${action.id ?? action.label}.optimistic`;
        if (list !== 'rowActions' || !['table', 'list', 'cards'].includes(section.type)) {
          add('warnings', 'CHK-OPTIMISTIC', file, `${at}: solo vale en las rowActions de una colección (la fila que cambia)`);
          continue;
        }
        if (action.kind !== 'operation') {
          add('warnings', 'CHK-OPTIMISTIC', file, `${at}: solo vale en una acción operation (es ${action.kind})`);
          continue;
        }
        if (resolved && resolved.method !== 'GET') add('warnings', 'CHK-OPTIMISTIC', file, `${at}: la sección no carga filas que actualizar (${section.operation} es ${resolved.method})`);
        // Ya resuelta (y avisada si no existe) en las acciones de la sección.
        const [service, operationId] = String(action.operation ?? '').split('.');
        const found = contracts.get(service)?.operations?.get(operationId);
        const op = found ? { ...found, doc: contracts.get(service).doc } : null;
        if (!op) continue;
        const shape = requestBodyShape(op.doc, op.operation);
        if (optimisticOf(action, { method: op.method, body: shape ? { properties: [...shape.properties] } : null })?.undecided) {
          add('warnings', 'CHK-OPTIMISTIC', file, `${at}: ${action.operation} ni borra ni envía campos de la fila: declara optimistic.remove u optimistic.set`);
        }
      }
      if (['table', 'list', 'cards'].includes(section.type) && (section.operation || section.needs || section.source) && !section.empty) {
        add('pending', 'OBL-COLLECTION-EMPTY', file, `${where}: falta el texto del estado vacío (empty)`);
      }
    });

    for (const target of navigationTargets(data)) {
      if (!pages.has(target.to)) ref('REF-PAGE', file, `${target.where}: la página «${target.to}» no existe`);
    }

    // Cierre de la página.
    if (data.status !== 'ready') add('pending', 'RDY-STATUS', file, `status es «${data.status ?? 'draft'}», no ready`);
    if (!data.reference?.figma && !data.reference?.image) {
      add('pending', 'RDY-REFERENCE', file, 'sin referencia de diseño (reference.figma o reference.image)');
    }
  }

  // ── 5. Módulos y enrutado global ────────────────────────────────────────────
  for (const module of modules) {
    const target = module.data.navigation?.page;
    if (target && !pages.has(`${module.name}/${target}`)) {
      ref('REF-PAGE', module.file, `navigation.page: «${target}» no es una página del módulo`);
    }
    if (module.data.layout && !layoutsOf(module.name).some((l) => l.name === module.data.layout)) {
      ref('REF-LAYOUT', module.file, `el layout «${module.data.layout}» no existe en el módulo ni en la app`);
    }
  }

  const routing = app.routing ?? {};
  for (const key of ['home', 'login', 'notFound', 'forbidden', 'error']) {
    if (routing[key] && !pages.has(routing[key])) ref('REF-PAGE', model.manifest.file, `routing.${key}: la página «${routing[key]}» no existe`);
  }
  // D5: una subruta no tapa otra ruta (los parámetros cuentan como cualquier tramo).
  const routeShape = (p) => p.replace(/:[A-Za-z_]\w*/g, ':');
  const shapes = new Map([...routes.entries()].map(([r, page]) => [routeShape(r), page]));
  for (const { child, file, page } of childPaths) {
    const taken = shapes.get(routeShape(child.path));
    if (taken) add('errors', 'CHK-MODAL-ROUTE', file, `${child.kind === 'modal' ? `modals.${child.id}.route` : `tabs.${child.id}`}: ${child.path} choca con ${taken}`);
    else shapes.set(routeShape(child.path), `${page} (${child.kind === 'modal' ? 'modal' : 'pestaña'} ${child.id})`);
  }

  // D5: una redirección lleva a una página y no tapa la ruta de otra.
  const redirected = new Set();
  for (const [i, redirect] of (routing.redirects ?? []).entries()) {
    const at = `routing.redirects.${i}`;
    if (!pages.has(redirect.to)) ref('REF-PAGE', model.manifest.file, `${at}.to: la página «${redirect.to}» no existe`);
    const from = redirect.from.replace(/\/+$/, '') || '/';
    if (routes.has(from)) add('errors', 'CHK-ROUTE-DUP', model.manifest.file, `${at}.from: la ruta ${from} ya la usa ${routes.get(from)}`);
    else if (redirected.has(from)) add('errors', 'CHK-ROUTE-DUP', model.manifest.file, `${at}.from: ${from} ya se redirige`);
    if (/[:{]/.test(from)) add('errors', 'CHK-ROUTE-DUP', model.manifest.file, `${at}.from: una redirección no lleva parámetros (${from})`);
    redirected.add(from);
  }
  for (const part of templateParts(app.document?.title).filter((p) => p.expr)) {
    ref('REF-EXPR', model.manifest.file, `document.title: «${part.expr}» la plantilla de la app solo admite {page}`);
  }
  if (routing.layout && !model.layouts.some((l) => l.name === routing.layout)) {
    ref('REF-LAYOUT', model.manifest.file, `routing.layout: «${routing.layout}» no existe en layouts/`);
  }
  if (!routing.home) add('pending', 'OBL-HOME', model.manifest.file, 'routing.home: qué página se ve en /');

  const needsLogin = [...pages.values()].some(
    ({ doc, module }) => (doc.data.access ?? module.data.access) === 'authenticated'
  );
  if (needsLogin && !routing.login) {
    add('pending', 'OBL-AUTH-LOGIN', model.manifest.file, 'hay páginas authenticated: declara routing.login');
  }
  // Solo desde 0.2: un diseño 0.1 no tiene cómo declararlo y sigue pasando como antes (aditivo).
  if (needsLogin && routing.login && !app.auth && app.feel !== '0.1') {
    add('pending', 'OBL-AUTH-SIGNIN', model.manifest.file, 'hay páginas authenticated y routing.login: declara auth.signIn (la operación del formulario de login)');
  }
  checkAuth();
  checkI18n();
  checkStates();
  checkErrors();
  checkFeatures();
  checkMobile();
  checkPush();
  if (pages.size === 0) add('pending', 'RDY-PAGES', model.manifest.file, 'la app no tiene páginas');

  for (const layout of [...model.layouts, ...modules.flatMap((m) => m.layouts)].filter((l) => valid.has(l))) {
    if (layout.data.status !== 'ready') add('pending', 'RDY-STATUS', layout.file, `status es «${layout.data.status ?? 'draft'}», no ready`);
    // Sin páginas todavía, un layout sin uso es lo normal: no se avisa.
    if (pages.size > 0 && !usedLayouts.has(layout)) {
      add('warnings', 'CHK-LAYOUT-UNUSED', layout.file, 'ninguna página usa este layout (ni por página, ni por módulo, ni por routing.layout)');
    }
  }

  // La autenticación: sus operaciones existen, el token y el usuario están en sus respuestas, los permisos que
  // se exigen tienen de dónde leerse y el login envía auth.signIn.
  function checkAuth() {
    const file = model.manifest.file;
    const usesPermissions = [...pages.values()].some(({ doc, module }) => {
      if ((doc.data.permissions ?? module.data.permissions ?? []).length) return true;
      let found = false;
      walkSections(doc.data, (section) => {
        if (sectionActions(section).some(({ action }) => action.permissions?.length)) found = true;
      });
      return found;
    });
    const auth = app.auth;
    if (!auth) {
      if (usesPermissions) ref('REF-AUTH-FIELD', file, 'hay páginas, módulos o acciones con permissions y la app no declara auth (auth.user.permissions)');
      return;
    }
    const resolved = {};
    for (const key of ['signIn', 'signOut', 'me', 'refresh']) {
      if (auth[key]) resolved[key] = resolveOperation(auth[key], file, `auth.${key}`);
    }
    // La sesión no sabe de identificadores: lo que pida la ruta de estas operaciones no lo da nadie.
    for (const key of ['signOut', 'me', 'refresh']) if (resolved[key]) checkPathParams(pathParams(resolved[key].path), null, new Set(), file, `auth.${key}`, auth[key]);
    // Un campo frente a la respuesta de una operación: solo se avisa de lo que el schema dice que no está.
    const missingIn = (op, field) => {
      if (!op) return false;
      const schema = responseSchema(op.doc, op.operation);
      return Boolean(schema) && schemaHasPath(op.doc, schema, String(field).split('.')) === false;
    };
    const storage = auth.token?.storage ?? 'session';
    if (storage !== 'cookie' && !auth.token?.from) {
      ref('REF-AUTH-FIELD', file, `auth.token.from: con storage ${storage} hace falta el campo del token en la respuesta de ${auth.signIn}`);
    }
    if (storage !== 'cookie' && auth.token?.from) {
      for (const key of ['signIn', 'refresh']) {
        if (missingIn(resolved[key], auth.token.from)) ref('REF-AUTH-FIELD', file, `auth.token.from: «${auth.token.from}» no está en la respuesta de ${auth[key]}`);
      }
    }
    const userFrom = auth.me ? 'me' : 'signIn';
    const rolesUsed = [...pages.values()].some(({ doc, module }) => (doc.data.roles ?? module.data.roles ?? []).length);
    const user = { id: 'id', name: 'name', ...auth.user };
    for (const [key, field] of Object.entries(user)) {
      if (missingIn(resolved[userFrom], field)) {
        ref('REF-AUTH-FIELD', file, `auth.user.${key}: «${field}»${auth.user?.[key] ? '' : ' (por defecto)'} no está en la respuesta de ${auth[userFrom]}`);
      }
    }
    if (rolesUsed && !auth.user?.roles && missingIn(resolved[userFrom], 'roles')) {
      ref('REF-AUTH-FIELD', file, `auth.user.roles: hay páginas con roles y «roles» (por defecto) no está en la respuesta de ${auth[userFrom]}`);
    }
    if (usesPermissions && !auth.user?.permissions) {
      ref('REF-AUTH-FIELD', file, 'hay páginas, módulos o acciones con permissions: declara auth.user.permissions (dónde están en la respuesta)');
    }
    const login = routing.login ? pages.get(routing.login) : null;
    if (login) {
      let sends = false;
      walkSections(login.doc.data, (section) => {
        if (section.type === 'form' && section.operation === auth.signIn) sends = true;
      });
      if (!sends) add('warnings', 'CHK-AUTH-FORM', login.doc.file, `es routing.login y ningún formulario suyo envía ${auth.signIn} (auth.signIn): nadie abrirá la sesión`);
    }
  }

  // Los estados de cliente (D8): un id por estado a la vista de cada página (CHK-STATE) y lo que da el servidor no
  // se copia al cliente (CHK-STATE-SERVER: una forma cuyos campos son los de la respuesta de una lectura).
  function checkStates() {
    const fileOf = (state) => (state.module ? (modules.find((m) => m.name === state.module)?.file ?? model.manifest.file) : model.manifest.file);
    const seen = [];
    for (const state of states) {
      const clash = seen.find((s) => s.id === state.id && (s.scope === 'app' || state.scope === 'app' || s.module === state.module));
      if (clash) add('errors', 'CHK-STATE', fileOf(state), `state.${state.id}: ya lo declara ${clash.module ? `el módulo «${clash.module}»` : 'la app'}`);
      else seen.push(state);
    }
    if (states.length && app.feel === '0.1') add('warnings', 'CHK-DSL-VERSION', model.manifest.file, 'declara estado de cliente (state), del DSL 0.2, y la app declara feel 0.1: feel migrate');
    const responses = [];
    for (const [service, contract] of contracts) {
      if (contract.error) continue;
      for (const [operationId, found] of contract.operations) {
        if (found.method !== 'GET') continue;
        const body = successResponse(contract.doc, found.operation).body;
        const collection = collectionOf(body);
        const row = collection.found ? collection.row : body;
        if (row && typeof row === 'object' && !Array.isArray(row)) responses.push({ ref: `${service}.${operationId}`, keys: new Set(Object.keys(row)) });
      }
    }
    for (const state of seen) {
      const walk = (type, at) => {
        if (type.type === 'list') return walk(type.of, `${at}[]`);
        if (type.type !== 'object') return;
        const names = Object.keys(type.fields);
        const copied = names.length > 1 && responses.find((r) => names.every((n) => r.keys.has(n)));
        if (copied) {
          add('warnings', 'CHK-STATE-SERVER', fileOf(state), `${at}: sus campos (${names.join(', ')}) son los de la respuesta de ${copied.ref}: lo que da el servidor es de su lectura (la caché), no del estado de cliente`);
          return;
        }
        for (const [name, field] of Object.entries(type.fields)) walk(field, `${at}.${name}`);
      };
      walk(state.shape, `state.${state.id}`);
    }
  }

  // Las flags (D10): una por id, cada una usada en algún sitio (CHK-FEATURE), y un evento con las mismas props en
  // todos los sitios que lo registran (CHK-TRACK-DUP: si no, el mismo nombre mide dos cosas).
  function checkFeatures() {
    const file = model.manifest.file;
    const seen = new Set();
    for (const feature of features) {
      if (seen.has(feature.id)) add('errors', 'CHK-FEATURE', file, `features: «${feature.id}» está dos veces`);
      seen.add(feature.id);
      if (!usedFeatures.has(feature.id)) add('warnings', 'CHK-FEATURE', file, `features: «${feature.id}» no la usa ninguna página, sección ni acción`);
    }
    if ((features.length || tracked.size) && app.feel === '0.1') add('warnings', 'CHK-DSL-VERSION', file, 'declara features o track, del DSL 0.2, y la app declara feel 0.1: feel migrate');
    for (const [event, uses] of tracked) {
      const shapes = [...new Set(uses.map((u) => u.keys))];
      if (shapes.length < 2) continue;
      for (const use of uses.filter((u) => u.keys !== uses[0].keys)) {
        add('warnings', 'CHK-TRACK-DUP', use.file, `${use.at}: «${event}» lleva props (${use.keys || 'ninguna'}) y en ${uses[0].at} (${uses[0].keys || 'ninguna'}): un evento, una forma`);
      }
    }
  }

  // La política global de errores (D9): sus destinos son páginas sin parámetros, los atajos tienen su página en
  // routing, el 401 tiene una sesión que cerrar y el aviso sin conexión tiene dónde verse (CHK-ERRORS).
  function checkErrors() {
    const file = model.manifest.file;
    const errors = app.errors;
    const regions = (layout) => layout.data.regions.filter((r) => r.source === 'notifications');
    const layouts = [...model.layouts, ...modules.flatMap((m) => m.layouts)].filter((l) => valid.has(l));
    for (const layout of layouts) {
      if (regions(layout).length > 1) add('errors', 'CHK-ERRORS', layout.file, 'tiene más de una región notifications: el aviso sin conexión va en una');
    }
    if (!errors) {
      for (const layout of layouts.filter((l) => regions(l).length)) {
        add('warnings', 'CHK-ERRORS', layout.file, `regions.${regions(layout)[0].id}: la app no declara errors.offline: banner y la región notifications queda vacía`);
      }
      return;
    }
    if (app.feel === '0.1') add('warnings', 'CHK-DSL-VERSION', file, 'declara errors, del DSL 0.2, y la app declara feel 0.1: feel migrate');
    const policy = errorPolicy(errors, routing);
    const routeOf = new Map([...routes.entries()].map(([route, key]) => [key, route]));
    const shorthand = { forbidden: ['403', 'forbidden'], server: ['5xx', 'error'] };
    for (const key of ['forbidden', 'server']) {
      const [at, name] = shorthand[key];
      const outcome = policy[key];
      if (!outcome || !('navigate' in outcome)) continue;
      if (outcome.navigate === null) {
        add('errors', 'CHK-ERRORS', file, `errors.${at}: ${name} lleva a routing.${name} y la app no lo declara`);
        continue;
      }
      if (!pages.has(outcome.navigate)) {
        ref('REF-PAGE', file, `errors.${at}.navigate: la página «${outcome.navigate}» no existe`);
        continue;
      }
      const params = pathParams(routeOf.get(outcome.navigate) ?? '');
      if (params.length) add('errors', 'CHK-ERRORS', file, `errors.${at}: «${outcome.navigate}» pide parámetros de ruta (${params.join(', ')}) y un fallo no los tiene`);
    }
    if (policy.unauthorized && !app.auth) add('warnings', 'CHK-ERRORS', file, 'errors.401: la app no declara auth y no hay sesión que cerrar');
    if (policy.unauthorized && !routing.login) add('warnings', 'CHK-ERRORS', file, 'errors.401: sin routing.login, cerrar la sesión no lleva a ninguna parte');
    const banner = Boolean(policy.offline && 'banner' in policy.offline);
    for (const layout of layouts.filter((l) => regions(l).length && !banner)) {
      add('warnings', 'CHK-ERRORS', layout.file, `regions.${regions(layout)[0].id}: la región notifications queda vacía sin errors.offline: banner`);
    }
    // Con alguna región notifications, el aviso va en ellas: las páginas de un layout sin ella no lo ven.
    if (banner && layouts.some((l) => regions(l).length)) {
      for (const layout of layouts.filter((l) => usedLayouts.has(l) && !regions(l).length)) {
        add('warnings', 'CHK-ERRORS', layout.file, 'otros layouts tienen la región notifications y este no: sus páginas no verán el aviso sin conexión');
      }
    }
  }

  // La navegación móvil (D11): pestañas y drawer necesitan entradas de la navegación (CHK-MOBILE-NAV); una barra
  // de pestañas solo cambia entre páginas de su layout, caben MAX_TABS y cada una lleva su icono (CHK-MOBILE-TABS).
  function checkMobile() {
    const file = model.manifest.file;
    const all = [...model.layouts.map((l) => ({ doc: l, scope: 'app' })), ...modules.flatMap((m) => m.layouts.map((l) => ({ doc: l, scope: m.name })))].filter((l) => valid.has(l.doc));
    const declared = Boolean(app.mobile) || all.some((l) => l.doc.data.mobile);
    if (!declared) return;
    if (app.feel === '0.1') add('warnings', 'CHK-DSL-VERSION', file, 'declara mobile, del DSL 0.2, y la app declara feel 0.1: feel migrate');
    // El layout de una página: el del módulo tapa al de la app con el mismo nombre.
    const layoutOfPage = (key) => {
      const entry = pages.get(key);
      if (!entry) return null;
      const { name } = effectiveLayout(entry.doc.data, entry.module.data, app);
      if (!name || name === 'none') return null;
      return entry.module.layouts.some((l) => l.name === name) ? `${entry.module.name}:${name}` : `app:${name}`;
    };
    const entries = modules
      .filter((m) => m.data.navigation && !m.data.navigation.hidden)
      .map((m) => {
        const target = m.data.navigation.page ? `${m.name}/${m.data.navigation.page}` : [...pages.keys()].find((k) => k.startsWith(`${m.name}/`) && pages.get(k).doc.data.route === '/') ?? [...pages.keys()].find((k) => k.startsWith(`${m.name}/`));
        return { module: m.name, icon: m.data.navigation.icon ?? null, order: m.data.navigation.order ?? Number.MAX_SAFE_INTEGER, layout: layoutOfPage(target), file: m.file };
      })
      .sort((a, b) => a.order - b.order || a.module.localeCompare(b.module));
    if (app.mobile?.navigation && app.mobile.navigation !== 'stack' && !all.some((l) => showsNavigation(l.doc.data.regions))) {
      add('warnings', 'CHK-MOBILE-NAV', file, `mobile.navigation: ${app.mobile.navigation} vale para los layouts con una región source: navigation y no hay ninguno`);
    }
    for (const { doc, scope } of all) {
      const nav = mobileNavigation({ layout: { key: `${scope}:${doc.name}`, regions: doc.data.regions, mobile: doc.data.mobile }, appMobile: app.mobile, entries });
      if (nav.source !== 'layout' && nav.source !== 'app') continue;
      const where = nav.source === 'layout' ? doc.file : file;
      const at = nav.source === 'layout' ? 'mobile.navigation' : `mobile.navigation (en ${doc.name})`;
      const declared = nav.source === 'layout' ? doc.data.mobile.navigation : app.mobile.navigation;
      if (declared !== 'stack' && !showsNavigation(doc.data.regions)) {
        const what = declared === 'tabs' ? 'no tiene entradas que poner en la barra: queda en stack' : 'su menú llevará la navegación de la app, que la web no pinta en este layout';
        add('warnings', 'CHK-MOBILE-NAV', where, `${at}: ${declared} sin una región source: navigation; ${what}`);
        continue;
      }
      if (nav.kind === 'stack') continue;
      if (!nav.tabs.length && !nav.outside.length) add('warnings', 'CHK-MOBILE-NAV', where, `${at}: ${nav.kind} y ningún módulo declara navigation`);
      if (nav.kind !== 'tabs') continue;
      if (nav.tabs.length > MAX_TABS) add('errors', 'CHK-MOBILE-TABS', where, `${at}: ${nav.tabs.length} pestañas y caben ${MAX_TABS}: usa drawer u oculta entradas (navigation.hidden)`);
      else if (nav.tabs.length < 2) add('warnings', 'CHK-MOBILE-TABS', where, `${at}: tabs con ${nav.tabs.length} pestaña: una barra de una sola no navega; usa stack`);
      for (const entry of nav.outside) add('warnings', 'CHK-MOBILE-TABS', where, `${at}: la entrada de «${entry.module}» lleva a una página de otro layout y no será una pestaña: usa drawer, o pon sus páginas en este layout`);
      for (const entry of nav.tabs.filter((e) => !e.icon)) add('warnings', 'CHK-MOBILE-TABS', entry.file, `navigation.icon: «${entry.module}» es una pestaña en el móvil y no tiene icono (nombre de Material Symbols)`);
    }
  }

  // Las notificaciones push (D11): el registro es una escritura que recibe el token del dispositivo en su cuerpo
  // JSON; el borrado lo recibe en la ruta o en el cuerpo (CHK-MOBILE-PUSH).
  function checkPush() {
    const push = app.mobile?.push;
    if (!push) return;
    const file = model.manifest.file;
    const bodyHas = (op, field) => {
      const schema = deref(op.doc, op.operation.requestBody)?.content?.['application/json']?.schema;
      return schema ? schemaHasPath(op.doc, schema, [field]) !== false : false;
    };
    const register = resolveOperation(push.register, file, 'mobile.push.register');
    if (register) {
      if (!['POST', 'PUT', 'PATCH'].includes(register.method)) {
        add('errors', 'CHK-MOBILE-PUSH', file, `mobile.push.register: ${push.register} no es una escritura (${register.method})`);
      } else if (!bodyHas(register, 'token')) {
        add('errors', 'CHK-MOBILE-PUSH', file, `mobile.push.register: el cuerpo JSON de ${push.register} no tiene «token» (el token del dispositivo)`);
      }
    }
    if (push.unregister) {
      const unregister = resolveOperation(push.unregister, file, 'mobile.push.unregister');
      const inPath = unregister?.path.includes('{token}');
      if (unregister && !inPath && !bodyHas(unregister, 'token')) {
        add('errors', 'CHK-MOBILE-PUSH', file, `mobile.push.unregister: ${push.unregister} no recibe el token ni en la ruta ({token}) ni en el cuerpo JSON`);
      }
    }
    if (push.ask === 'signIn' && !app.auth) add('warnings', 'CHK-MOBILE-PUSH', file, 'mobile.push.ask: signIn y la app no declara auth: se pide al arrancar');
    if (push.unregister && !app.auth) add('warnings', 'CHK-MOBILE-PUSH', file, 'mobile.push.unregister: la app no declara auth y no hay sesión que cerrar: nadie lo llama');
  }

  // Los idiomas (D7): el de por defecto es uno de los que se ofrecen; cada otro tiene su traducción completa
  // (OBL-I18N-MISSING), sin claves que el diseño ya no tiene ni marcadores que su original no lleva (CHK-I18N).
  function checkI18n() {
    const file = model.manifest.file;
    const i18n = app.i18n;
    const translations = model.translations ?? [];
    if (!i18n) {
      for (const t of translations) add('warnings', 'CHK-I18N', t.file, 'la app no declara i18n: nadie usa esta traducción');
      // Los textos que pone la herramienta («Required», «Close») salen en inglés: si los del diseño no lo están, se mezclan (F158).
      const leaves = (node) => (node && typeof node === 'object' ? Object.values(node).flatMap(leaves) : [node]);
      const foreign = leaves(appTexts(model)).filter((text) => /[áéíóúñ¿¡ãõçàèêôûäöüß]/i.test(String(text)));
      if (foreign.length > 1) add('warnings', 'CHK-I18N-DEFAULT', file, `la app no declara su idioma y sus textos no están en inglés («${String(foreign[0]).slice(0, 40)}»): los que pone la herramienta («Required», «Close») saldrán en inglés. Declara i18n.default (es, pt-BR…)`);
      return;
    }
    const locales = i18n.locales ?? [i18n.default];
    if (!locales.includes(i18n.default)) add('errors', 'CHK-I18N', file, `i18n.default: «${i18n.default}» no está en i18n.locales`);
    if (!i18n.currency && usesCurrency(model)) {
      add('pending', 'OBL-I18N-CURRENCY', file, 'hay valores con format: currency: declara i18n.currency (la moneda en que se muestran)');
    }
    // «es» a secas escribe «30.500 COP» donde el país escribe «$ 30.500»: con la moneda de un solo país, el idioma lo lleva.
    const region = i18n.currency && !/^(USD|EUR|X)/.test(i18n.currency) ? i18n.currency.slice(0, 2) : null;
    for (const locale of region ? [i18n.default] : []) {
      if (!/^[a-z]{2,3}$/.test(locale)) continue;
      const amount = (tag) => new Intl.NumberFormat(tag, { style: 'currency', currency: i18n.currency }).format(35400).replace(/\s/g, ' ');
      const own = `${locale}-${region}`;
      if (amount(locale) !== amount(own)) add('warnings', 'CHK-I18N-REGION', file, `i18n.default: con «${locale}» los importes salen «${amount(locale)}»; en su país se escriben «${amount(own)}»: si el diseño los dibuja así, declara ${own}`);
    }
    const texts = appTexts(model);
    const byLocale = new Map(translations.map((t) => [t.locale, t]));
    const sample = (paths) => `${paths.slice(0, 3).join(', ')}${paths.length > 3 ? ', …' : ''}`;
    for (const t of translations) {
      if (t.locale === i18n.default) add('warnings', 'CHK-I18N', t.file, `«${t.locale}» es el idioma por defecto: sus textos son los del spec y esta traducción no se usa`);
      else if (!locales.includes(t.locale)) add('warnings', 'CHK-I18N', t.file, `«${t.locale}» no está en i18n.locales: nadie usa esta traducción`);
    }
    for (const locale of locales.filter((l) => l !== i18n.default)) {
      const t = byLocale.get(locale);
      const where = `specs/${model.name}/i18n/${locale}.yaml`;
      if (!t) {
        add('pending', 'OBL-I18N-MISSING', file, `«${locale}» no tiene traducción: crea ${where} con \`feel i18n extract\` y tradúcelo`);
        continue;
      }
      if (t.error) {
        add('errors', 'CHK-I18N', t.file, t.error);
        continue;
      }
      const gaps = translationGaps(texts, t.data);
      if (gaps.missing.length) add('pending', 'OBL-I18N-MISSING', t.file, `faltan ${gaps.missing.length} textos por traducir (${sample(gaps.missing)})`);
      if (gaps.extra.length) add('warnings', 'CHK-I18N', t.file, `${gaps.extra.length} claves que el diseño ya no tiene (${sample(gaps.extra)}): \`feel i18n extract\` las quita`);
      for (const at of gaps.placeholders) add('errors', 'CHK-I18N', t.file, `${at}: usa un {marcador} que el texto original no tiene`);
    }
  }

  // Con --ready, lo pendiente bloquea.
  if (ready) {
    report.errors.push(...report.pending);
    report.pending = [];
  }
  return report;
}
