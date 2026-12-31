// Pruebas de aceptación derivadas del spec: el oráculo de la funcionalidad de cada página, que no
// escribe el agente que compone las vistas. Dos capas:
//
//   · `acceptancePlan(model)`: los casos de cada página como DATOS (pasos y expectativas). Las
//     expectativas de datos se calculan con el mismo servidor de mocks que sirve la prueba
//     (mock-server.js), así que prueba y mock no pueden discrepar.
//   · `acceptanceFiles(model)`: esos casos como pruebas de Playwright que tratan la app como una caja
//     negra: solo rol accesible, etiqueta, texto del spec y URL. Valen igual para cualquier framework;
//     cada generador aporta `accept/adapter.ts` (`ready`, `signIn`, `labels`) y la configuración que
//     construye y sirve su app contra el servidor de mocks.
//
// Contrato de accesibilidad que deben cumplir las vistas de cualquier generador: el título de la
// página es el h1; un modal es role=dialog con nombre; un toast es role=status (éxito) o role=alert
// (error); una tabla expone columnheader y cell; las pestañas son role=tab; un campo tiene label y,
// si es inválido, aria-invalid="true"; acciones y navegación son button o link con su texto.
// DSL 0.2: un group o un repeater es role=group con su etiqueta como nombre, y cada fila de un repeater
// otro role=group «<etiqueta> <n>» con un botón `labels.remove`; el repeater añade filas con `labels.add`;
// un combobox es role=combobox que ofrece role=option; un daterange son dos campos, el segundo
// «<etiqueta> <labels.until>». `labels` los da el adaptador de cada generador (acceptanceLabels).
// Colecciones (D4): una columna que ordena es un button dentro de su columnheader, que lleva aria-sort cuando
// ordena; la caja de búsqueda es role=searchbox con su etiqueta (o `labels.search`); el texto del título de un
// elemento con `rowLink` lleva a su página al pulsarlo. Una fila seleccionable lleva un checkbox; el botón
// `labels.columns` abre la lista de columnas que se muestran u ocultan, una casilla por columna con su etiqueta.
// Documento (D5): el título de la pestaña es el de `document.title`; las migas son role=navigation con nombre
// `labels.breadcrumbs`, un enlace por página antecesora y la actual como texto. Un modal con `route` o una pestaña
// `routed` cambian la dirección; el botón atrás del navegador cierra el modal.
// Idiomas (D7): el adaptador cambia de idioma con `chooseLocale` (el selector del layout); la app vuelve a cargar en
// él, `<html lang>` lo dice y la elección se recuerda al recargar. El resto de pruebas, en el idioma por defecto.
// Estado de cliente (D8): una acción con `badge` es un button o link cuyo nombre es su etiqueta seguida del número
// (si no es 0); una colección con `source` empieza vacía.
// Flags y analítica (D10): las flags encendidas se fijan antes de cargar (localStorage['<app>.features']); cada evento
// registrado es un CustomEvent `feel:track` en window con `{ event, props }`.
// Errores (D9): el diálogo de confirmar se llama como su `title` (si lo tiene) y su botón es `confirmLabel` (o
// `labels.confirm`); el aviso sin conexión es role=alert con su texto (o `labels.offline`), y se va al volver la red.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { sectionActions, walkSections } from '../lib/app.js';
import { evaluateCondition, parseCondition } from './conditions.js';
import { storedLists } from './stored.js';
import { allFields, breadcrumbOf, breadcrumbTrail, childRoutes, collectionKeys, collectionOf, collectionQuery, downloadName, encodeSort, filterKey, formFields, liveDataOf, optimisticOf, optionDefaultOf, optionSetOf, pageRecord, paginationOf, parseExpression, parseParam, parseSort, pathParams, rowLinkOf, templateParts } from './model.js';
import { layoutTests, responseRows } from './layout-acceptance.js';
import { fidelityFiles, frameImageOf, nodeOf } from './fidelity.js';
import { motionJourney } from './motion.js';
import { STRUCTURE_SUPPORT, pageStructure, structureModals } from './structure.js';
import { confirmOf, failurePolicy, unsavedOf } from './errors.js';
import { TRACK_EVENT, defaultFeatures, featureOf, featureShows, featuresStorageKey, trackOf, withFeatures } from './features.js';
import { createMockState, mockRespond } from './mock-server.js';
import { emptyValue, readsFormValue, readState, stateChange, stateValue, statesIn } from './state.js';

const here = path.dirname(fileURLToPath(import.meta.url));

export const ACCEPT_DIR = 'accept';
export const MOCKS_PORT = 4318;

/**
 * Lo que necesita el servidor de mocks: cada operación usada con su respuesta de ejemplo y, si la app declara
 * auth, qué operaciones abren, consultan, renuevan y cierran la sesión (el servidor la guarda).
 */
export function mockData(model) {
  const key = (ref) => {
    const op = ref ? model.operations.get(ref) : null;
    return op ? opKey(op) : null;
  };
  const auth = model.auth?.signIn
    ? {
        signIn: key(model.auth.signIn),
        signOut: key(model.auth.signOut),
        me: key(model.auth.me),
        refresh: key(model.auth.refresh),
        token: model.auth.token.from,
        user: model.auth.user
      }
    : null;
  // Con qué parámetros de query buscan, ordenan y paginan las colecciones que lee cada operación (D4). Paginar
  // pide saber el tamaño de la página (pageSize).
  const query = new Map();
  // Los flujos de eventos del servidor que escuchan las secciones (D6).
  const events = new Set();
  for (const page of model.pages) {
    walkSections(page.spec, (section) => {
      if (section.realtime?.sse) events.add(section.realtime.sse);
      const op = section.operation ? model.operations.get(section.operation) : null;
      if (!op || op.kind !== 'query') return;
      const { sort, search } = collectionQuery(section, op);
      const rules = query.get(op.ref) ?? {};
      if (sort?.param) rules.sort = { param: sort.param, format: sort.format };
      if (search?.found) rules.search = [...new Set([...(rules.search ?? []), search.param])];
      const paging = paginationOf(section, op);
      if (paging?.param && paging.pageSize && !rules.page) {
        rules.page = { param: paging.param, pageSize: paging.pageSize, sizeParam: paging.sizeParam, cursor: paging.cursor?.next ?? null };
      }
      if (Object.keys(rules).length) query.set(op.ref, rules);
    });
  }
  return {
    operations: [...model.operations.values()]
      .map((op) => ({ method: op.method, path: op.path, success: op.success, ...(query.has(op.ref) ? { query: query.get(op.ref) } : {}) }))
      .sort((a, b) => a.path.localeCompare(b.path) || a.method.localeCompare(b.method)),
    ...(auth ? { auth } : {}),
    ...(events.size ? { events: [...events].sort() } : {})
  };
}

const get = (row, field) => String(field).split('.').reduce((value, key) => (value == null ? undefined : value[key]), row);
/** Un valor que se ve tal cual en pantalla: texto no vacío (un número o una fecha dependen del formato). */
const plain = (value) => (typeof value === 'string' && value.trim() !== '' ? value : null);
const fill = (route, values) => route.replace(/[:{]([A-Za-z_][A-Za-z0-9_]*)\}?/g, (_, name) => encodeURIComponent(values[name] ?? '1'));
const opKey = (op) => `${op.method} ${op.path}`;

/** Valores de muestra de los parámetros de la ruta de una página: de quien navega hasta ella con `item.<x>`. */
function routeValues(model, state, target) {
  const values = {};
  for (const page of model.pages) {
    walkTop(page.spec, (section) => {
      const link = rowLinkOf(section);
      const navigations = [...sectionActions(section).map(({ action }) => action), ...(link?.to ? [{ kind: 'navigate', to: link.to, params: rowLinkParams(model, link, section) }] : [])];
      for (const action of navigations) {
        if (action.kind !== 'navigate' || action.to !== target.id) continue;
        const row = firstRow(model, state, section, {});
        for (const [name, expr] of Object.entries(action.params ?? {})) {
          const p = parseParam(expr);
          if (values[name] === undefined && p.source === 'item' && row?.[p.name] != null) values[name] = String(row[p.name]);
        }
      }
    });
  }
  for (const name of target.routeParams) values[name] ??= '1';
  return values;
}

/**
 * Los params de un `rowLink`: los declarados y, para cada parámetro de la ruta de destino que falte, el campo de la
 * fila que se llama igual (como hace el generador).
 */
function rowLinkParams(model, link, section) {
  const target = model.page(link.to);
  const op = section.operation ? model.operations.get(section.operation) : null;
  const row = op?.kind === 'query' ? collectionOf(op.success.body).row : null;
  const params = { ...link.params };
  for (const name of target?.routeParams ?? []) {
    if (params[name] === undefined && row && typeof row === 'object' && name in row) params[name] = `item.${name}`;
  }
  return params;
}

/** Las filas que devuelve el mock a la lectura de una colección con esta query. */
function collectionRows(model, state, section, values, query) {
  const body = sectionBody(model, state, section, values, query);
  const collection = collectionOf(body);
  if (!collection.found) return [];
  return (collection.path ? body[collection.path] : body) ?? [];
}

/** La query con la que una colección carga al entrar: su orden por defecto. */
function initialQuery(section, op) {
  const { sort } = collectionQuery(section, op);
  return sort?.param && sort.default ? { [sort.param]: encodeSort(sort.default, sort.format) } : {};
}

/** Secciones de una página o de un modal, entrando en las pestañas. */
function walkTop(container, visit, { tabs = 'all' } = {}) {
  const walk = (sections, tab) => {
    for (const section of sections ?? []) {
      visit(section, tab);
      const list = section.tabs ?? [];
      for (const [i, t] of list.entries()) if (tabs === 'all' || i === 0) walk(t.sections, i === 0 ? tab : t);
    }
  };
  walk(container.sections, null);
}

/**
 * Respuesta de la operación de lectura de una sección (o de lo que prellena un formulario: `defaults`), con los
 * parámetros de ruta resueltos.
 */
function sectionBody(model, state, section, values, query = {}) {
  const op = section.operation ? model.operations.get(section.operation) : null;
  if (!op || op.kind !== 'query') return null;
  const params = {};
  for (const name of op.pathParams) {
    const p = parseParam(section.params?.[name] ?? `route.${name}`);
    params[name] = p.source === 'literal' ? String(p.value) : (values[p.name] ?? '1');
  }
  const response = mockRespond(state, { method: op.method, pathname: fill(op.path, params), query });
  return response.status < 400 ? response.body : null;
}

/** Lo que prellena un formulario (`defaults`), o null. */
const prefillOf = (model, state, section, values) => (section.defaults ? sectionBody(model, state, section.defaults, values) : null);

/** ¿Pinta migas el layout de una página? */
const layoutHas = (model, page, type) =>
  Boolean(page.layout) && (model.layouts.find((l) => l.name === page.layout.name && l.scope === page.layout.scope)?.regions ?? []).some((r) => r.type === type);
const hasBreadcrumbs = (model, page) => layoutHas(model, page, 'breadcrumbs');

/**
 * Dónde se prueba el cambio de idioma (D7): la portada o, si no, la primera página con título cuyo layout tiene
 * cabecera (donde va el selector), en el primer idioma que no es el de por defecto. Null si solo hay uno.
 */
function localeCheck(model) {
  const other = model.i18n?.locales[1];
  if (!other) return null;
  const home = model.routing.home ? model.page(model.routing.home) : null;
  const candidates = [home, ...model.pages].filter(Boolean);
  const page = candidates.find((p) => p.spec.title && layoutHas(model, p, 'header'));
  if (!page) return null;
  return { page: page.id, locale: other, heading: model.textsIn(other).modules[page.module].pages[page.name].title };
}

/** El texto de una plantilla con lo que sabe la prueba: la ruta, el registro de la página (del mock) y la query vacía. */
function fillTemplate(template, { values, record, title }) {
  return templateParts(template)
    .map((part) => {
      if (part.text !== undefined) return part.text;
      if (part.page) return title;
      const expr = part.parsed;
      if (expr.source === 'route') return values[expr.name] ?? '';
      if (expr.source === 'item') return String(get(record, expr.name) ?? '');
      return '';
    })
    .join('');
}

/** El registro de una página según el mock (lo que leen sus item.*), o null. */
function recordOf(model, state, spec, values) {
  const record = pageRecord(spec);
  return record ? sectionBody(model, state, record.read, values) : null;
}

/** Los textos de los componentes compartidos que pulsan o leen las pruebas: el adaptador debe darlos. */
export function acceptanceLabels(model) {
  const widgets = new Set(model.pages.flatMap((page) => page.sections.flatMap((s) => s.rules.map((r) => r.valueType))));
  let next = false; // un asistente o una paginación por páginas: el botón «siguiente»
  for (const page of model.pages) walkSections(page.spec, (section) => (next ||= Boolean(section.steps?.length)));
  let search = false;
  let columns = false;
  for (const page of model.pages) {
    walkSections(page.spec, (section) => {
      search ||= Boolean((section.search && !section.search.label) || section.filters?.some((f) => ['select', 'multiselect', 'radio'].includes(f.widget) && Array.isArray(f.options)));
      columns ||= (section.columns ?? []).some((c) => c.toggleable);
      next ||= paginationOf(section)?.mode === 'pages';
    });
  }
  const breadcrumbs = model.pages.some((page) => hasBreadcrumbs(model, page));
  const offline = model.errors?.offline && !model.errors.offline.banner && !model.errors.offline.toast;
  return ['confirm', ...(offline ? ['offline'] : []), ...(breadcrumbs ? ['breadcrumbs'] : []), ...(widgets.has('rows') ? ['add', 'remove'] : []), ...(widgets.has('daterange') ? ['until'] : []), ...(next ? ['next'] : []), ...(search ? ['search'] : []), ...(columns ? ['columns'] : [])];
}

/**
 * En qué paso está cada campo de un asistente (`steps`, D3): índice del paso por nombre de primer nivel, o null si
 * el formulario no tiene pasos. Un campo de un group va en el paso del group.
 */
function stepIndex(section) {
  if (!section.steps?.length) return null;
  const index = new Map();
  section.steps.forEach((step, i) => step.fields.forEach((name) => index.set(name, i)));
  return (field) => index.get(String(field.name).split('.')[0]) ?? -1;
}

/** La primera fila que enseña una colección al entrar: la del ejemplo o, con orden por defecto, la que queda arriba (F63). */
function firstRow(model, state, section, values) {
  const op = section.operation ? model.operations.get(section.operation) : null;
  const query = op?.kind === 'query' ? initialQuery(section, op) : {};
  if (Object.keys(query).length) return collectionRows(model, state, section, values, query)[0] ?? null;
  const body = sectionBody(model, state, section, values);
  const collection = collectionOf(body);
  return collection.found ? collection.row : null;
}

/** Texto que identifica una fila en pantalla: la primera columna (o el título) con texto tal cual. */
function rowLabel(section, row) {
  if (!row) return null;
  if (section.type === 'table') {
    for (const column of section.columns ?? []) {
      if (column.format && column.format !== 'text') continue;
      const value = plain(get(row, column.field));
      if (value) return value;
    }
    return null;
  }
  return section.item?.title ? plain(get(row, section.item.title)) : null;
}

// ── Condiciones (D2): qué se ve con lo que sabe la prueba ──────────────────────────────────

/**
 * Lector de expresiones para evaluar condiciones: la sesión con la que se entra (null: anónimo), los
 * parámetros de la ruta, la fila (rowActions) y los valores del formulario (`{ known, value }` por campo).
 * Lo que la prueba no sabe (el id del usuario, una opción remota elegida) es desconocido.
 */
function reader({ session = null, route = {}, row = null, form = null, state = null } = {}) {
  return (expr) => {
    switch (expr.source) {
      case 'state': {
        // El estado de cliente (D8) con el que empieza la página: vacío.
        const read = state ? readState(state.states, state.module, expr) : { error: true };
        return read.error ? { known: false } : { known: true, value: stateValue(state.values, read) };
      }
      case 'session':
        if (expr.name === 'roles' || expr.name === 'permissions') return { known: true, value: session?.[expr.name] ?? [] };
        return session ? { known: false } : { known: true, value: undefined };
      case 'route':
        return { known: true, value: route[expr.name] };
      case 'query':
        return { known: true, value: undefined };
      case 'item':
        return row ? { known: true, value: get(row, expr.name) } : { known: false };
      case 'form':
        return form?.[expr.name] ?? { known: false };
      default:
        return { known: false };
    }
  };
}

/** Se cumple seguro: `visible` sin declarar se cumple. */
const shows = (raw, read) => evaluateCondition(parseCondition(raw), read) === true;
/** Puede cumplirse: `disabled`/`readonly` sin declarar no se cumplen. */
const mayHold = (raw, read) => raw !== undefined && evaluateCondition(parseCondition(raw), read) !== false;

const BOOLEAN_WIDGETS = new Set(['checkbox', 'toggle']);
const LIST_WIDGETS = new Set(['multiselect', 'repeater']);
/** Widgets en los que la prueba escribe: los que se pueden vaciar. */
const TEXT_WIDGETS = new Set(['input', 'textarea']);

/** El valor vacío de un campo: false en las casillas, [] en las listas, { from, to } en un rango y '' en el resto. */
const emptyOf = (field) => (BOOLEAN_WIDGETS.has(field.widget) ? false : LIST_WIDGETS.has(field.widget) ? [] : field.widget === 'daterange' ? { from: '', to: '' } : '');

/**
 * Valores iniciales de un formulario, como los ve el lector: lo que lo prellena (`defaults`), si trae el campo;
 * si no, su `default` o su valor vacío. Los campos de un group, por su nombre completo.
 */
function formDefaults(section, prefill = null) {
  return Object.fromEntries(
    formFields(section.fields).map((f) => {
      const filled = prefill ? get(prefill, f.name) : undefined;
      return [f.name, { known: true, value: filled ?? f.default ?? emptyOf(f) }];
    })
  );
}

/** Cuántas filas tiene al empezar un repeater. */
const rowsAt = (form, field) => (Array.isArray(form[field.name]?.value) ? form[field.name].value.length : 0);

/** ¿Tiene valor un campo al empezar? */
const filledAt = (form, field) => {
  const value = form[field.name]?.value;
  if (Array.isArray(value)) return value.length > 0;
  if (field.widget === 'daterange') return Boolean(value?.from || value?.to);
  return value !== '' && value !== undefined && value !== null && value !== false;
};

/** Campos del formulario de los que dependen las opciones de un campo (`options.params` con form.*). */
const dependsOn = (field) =>
  Object.values(field.options?.params ?? {})
    .map((value) => parseExpression(value))
    .filter((expr) => expr.source === 'form')
    .map((expr) => expr.name);

/**
 * Las opciones que ofrece un select que las lee con parámetros fijos, cuando el contrato da un ejemplo para ellos
 * (`x-feel-params`): las etiquetas que se ven tal cual (hasta 3), o null. Dos selects de la misma operación con
 * parámetros distintos enseñan cada uno lo suyo.
 */
function fixedOptions(model, state, field) {
  const read = optionRows(model, state, field);
  if (!read?.answered || !field.options.label) return null;
  const labels = read.rows.map((row) => plain(get(row, field.options.label))).filter(Boolean);
  return labels.length ? [...new Set(labels)].slice(0, 3) : null;
}

/**
 * Las filas que los mocks dan como opciones de un campo que las lee con parámetros fijos (o sin ninguno), o null si
 * dependen de algo que solo se sabe al usar la app. `answered`: el contrato da un ejemplo para esos parámetros.
 */
function optionRows(model, state, field, at = () => undefined) {
  const source = field.options;
  const op = source?.operation ? model.operations.get(source.operation) : null;
  if (!op || op.kind !== 'query') return null;
  const fixed = Object.entries(source.params ?? {}).map(([name, value]) => [name, parseParam(value)]);
  const known = fixed.map(([name, p]) => [name, p.source === 'literal' ? p.value : at(p)]);
  if (known.some(([, value]) => value === undefined || value === null || value === '')) return null;
  const sent = Object.fromEntries(known.map(([name, value]) => [name, String(value)]));
  const answered = fixed.length > 0 && (op.success.variants ?? []).some((v) => Object.entries(v.params).every(([name, value]) => sent[name] === value));
  const params = Object.fromEntries(op.pathParams.map((name) => [name, sent[name] ?? '1']));
  const response = mockRespond(state, { method: op.method, pathname: fill(op.path, params), query: sent });
  if (response.status >= 400) return null;
  const collection = collectionOf(response.body);
  const rows = collection.found ? (collection.path ? get(response.body, collection.path) : response.body) : [];
  return { rows: rows ?? [], answered };
}

/** La opción con la que empieza un select cuyas opciones marcan la elegida (`options.default`): `{ value, label }`, o null. */
function markedOption(model, state, field, prefilled) {
  const flag = optionDefaultOf(field);
  if (!flag || prefilled) return null;
  const row = optionRows(model, state, field)?.rows.find((option) => get(option, flag) === true);
  const value = row ? get(row, field.options.value) : undefined;
  return value === undefined || value === null ? null : { value: String(value), label: plain(get(row, field.options.label)) };
}

/**
 * Los textos que deja en una lista lo elegido en un formulario que añade (color y talla, al carrito): los de las columnas
 * sin formato de la sección que la enseña. Sale de los pasos con los que se rellenó: un select o un radio, su primera
 * opción; uno sin tocar, la que los datos marcan; y con ella, los campos que rellena (options.set). Lo que no se puede
 * saber de antemano no se comprueba.
 */
function addedTexts(model, state, form, steps, action, shown, { values, prefill }) {
  const now = Object.fromEntries(Object.entries(formDefaults(form, prefill)).map(([name, { value }]) => [name, value]));
  const at = (p) => (p.source === 'route' ? values[p.name] : p.source === 'form' ? now[p.name] : undefined);
  for (const field of formFields(form.fields)) {
    const step = steps.find((s) => s.fill === (field.label ?? field.name));
    if (step?.kind === 'text') now[field.name] = step.value;
    if (!field.options || (step && step.kind !== 'select')) continue;
    const fixed = Array.isArray(field.options);
    const rows = fixed ? field.options : (optionRows(model, state, field, at)?.rows ?? []);
    const [value, flag] = fixed ? ['value', null] : [field.options.value, now[field.name] ? null : optionDefaultOf(field)];
    const row = step ? rows.find((r) => plain(get(r, value))) : flag ? rows.find((r) => get(r, flag) === true) : rows.find((r) => now[field.name] && String(get(r, value)) === String(now[field.name]));
    if (step || row) now[field.name] = row ? get(row, value) : undefined;
    for (const [target, path] of optionSetOf(field)) now[target] = row ? get(row, path) : undefined;
  }
  const columns = shown.type === 'table' ? (shown.columns ?? []).filter((c) => !c.hidden && c.visible === undefined && (!c.format || c.format === 'text')).map((c) => c.field) : [];
  const texts = columns.map((name) => {
    const p = parseExpression(action.value?.[name]);
    return p.source === 'form' ? plain(now[p.name]) : null;
  });
  return [...new Set(texts.filter(Boolean))].map((text) => ({ text, scope: 'page' }));
}

/** Lo que una sección muestra al cargar. */
function sectionSteps(model, state, section, values, scope, ctx = {}) {
  const steps = [];
  const read = reader({ ...ctx, route: values });
  if (section.type === 'custom' || !shows(section.visible, read)) return steps;
  if (section.title && section.type !== 'tabs') steps.push({ text: section.title, scope });
  // Una lista del estado de cliente (D8) empieza vacía.
  if (section.source && section.empty) steps.push({ text: section.empty, scope });
  switch (section.source ? null : section.type) {
    case 'hero':
    case 'content':
      if (section.content) steps.push({ text: section.content, scope });
      break;
    case 'stats':
    case 'detail': {
      const body = sectionBody(model, state, section, values);
      for (const field of section.fields ?? []) {
        if (!shows(field.visible, read)) continue;
        steps.push({ text: field.label ?? field.name, scope });
        const value = !field.format || field.format === 'text' ? plain(get(body, field.name)) : null;
        if (value) steps.push({ text: value, scope });
      }
      break;
    }
    case 'table': {
      for (const column of section.columns ?? []) if (!column.hidden && shows(column.visible, read)) steps.push({ columnheader: column.label ?? column.field });
      const label = rowLabel(section, firstRow(model, state, section, values));
      if (label) steps.push({ cell: label });
      break;
    }
    case 'cards':
    case 'list': {
      const label = rowLabel(section, firstRow(model, state, section, values));
      if (label) steps.push({ text: label, scope });
      break;
    }
    case 'form': {
      const form = reader({ ...ctx, route: values, form: formDefaults(section, prefillOf(model, state, section, values)) });
      // Un asistente enseña solo los campos de su primer paso.
      const stepOf = stepIndex(section);
      const shown = (f) => !stepOf || stepOf(f) === 0;
      for (const group of (section.fields ?? []).filter((f) => f.widget === 'group')) {
        if (shown(group) && shows(group.visible, form)) steps.push({ group: group.label ?? group.name, scope });
      }
      for (const field of formFields(section.fields)) {
        if (field.widget === 'hidden' || !shown(field) || !shows(field.visible, form)) continue;
        steps.push(field.widget === 'repeater' ? { group: field.label ?? field.name, scope } : { field: field.label ?? field.name, scope });
        // Lo que ofrece un select con parámetros fijos y, con options.default, la opción con la que llega (la que los
        // datos marcan, salvo que algo prellene el formulario). Un solo paso: el control se abre una vez.
        const offered = field.widget === 'select' ? fixedOptions(model, state, field) : null;
        const marked = field.widget === 'select' ? markedOption(model, state, field, Boolean(section.defaults)) : null;
        if (offered || marked) steps.push({ offers: field.label ?? field.name, options: offered ?? [], chosen: marked, scope });
      }
      break;
    }
    case 'tabs':
      for (const tab of section.tabs ?? []) if (shows(tab.visible, read)) steps.push({ tab: tab.label ?? tab.id });
      break;
    default:
      break;
  }
  const actionRead = section.type === 'form' ? reader({ ...ctx, route: values, form: formDefaults(section, prefillOf(model, state, section, values)) }) : read;
  for (const { action, list } of sectionActions(section)) {
    if (list === 'actions' && action.kind !== 'submit' && !gated(action, actionRead)) steps.push({ action: action.label, scope });
  }
  return steps;
}

/**
 * Una acción que la prueba no pulsa: solo la ven algunos roles o permisos, o su `visible` no se cumple seguro
 * (o su `disabled` puede cumplirse) con lo que sabe la prueba.
 */
const gated = (action, read) =>
  Boolean(action.access?.length || action.permissions?.length) || !shows(action.visible, read) || mayHold(action.disabled, read);

/** Con qué sesión se entra en una página: null si es pública; si no, un rol suyo y todos sus permisos. */
const sessionFor = (page) => (page.access === 'public' ? null : { roles: page.roles.length ? [page.roles[0]] : [], permissions: page.permissions });

// ── Estado de cliente (D8) ─────────────────────────────────────────────────────────────────

/** El estado de cliente que ve una página al cargar, para el lector: todo vacío. */
const clientState = (model, page) => {
  const states = statesIn(model.state ?? [], page.module);
  return { states, module: page.module, values: Object.fromEntries(states.map((s) => [s.id, emptyValue(s.shape)])) };
};

/** ¿Apuntan dos lecturas del estado a la misma lista? */
const sameList = (a, b) => a.state === b.state && a.path.join('.') === b.path.join('.');

/** Los valores del estado con un elemento en una lista. */
function withElement(values, list, element) {
  const out = structuredClone(values);
  let node = out[list.state.id];
  for (const segment of list.path.slice(0, -1)) node = node[segment];
  node[list.path.at(-1)] = [element];
  return out;
}

/** El elemento que añade una acción add con lo que sabe la prueba: sus literales y los campos de la fila (item.*). */
function elementOf(action, row) {
  const valueOf = (raw) => {
    const expr = parseExpression(raw);
    if (expr.source === 'literal') return expr.value;
    return expr.source === 'item' && row ? get(row, expr.name) : undefined;
  };
  return action.value && typeof action.value === 'object' ? Object.fromEntries(Object.entries(action.value).map(([k, v]) => [k, valueOf(v)])) : valueOf(action.value);
}

/**
 * Dónde se añade a una lista del estado algo que se ve después en `target`: la primera página con la misma sesión
 * que tiene una acción add a esa lista que se puede pulsar, y cómo se llega luego a `target` (una navegación de la
 * página o, si el estado sobrevive a recargar, su dirección). `{ page, url, steps, via, element, increment }` o null.
 */
function adderOf(model, list, target) {
  for (const page of model.pages) {
    if (JSON.stringify(sessionFor(page)) !== JSON.stringify(sessionFor(target))) continue;
    const state = createMockState(mockData(model));
    const values = routeValues(model, state, page);
    const ctx = { session: sessionFor(page), route: values, state: clientState(model, page) };
    let found = null;
    let via = null;
    walkTop(page.spec, (section, tab) => {
      if (tab) return;
      const row = firstRow(model, state, section, values);
      for (const { action, list: where } of sectionActions(section)) {
        const onRow = where === 'rowActions';
        if (!via && where === 'actions' && action.kind === 'navigate' && action.to === target.id && !gated(action, reader(ctx))) via = action;
        if (found || action.kind !== 'add' || readsFormValue(action) || where === 'bulkActions' || (onRow && !row)) continue;
        const change = stateChange(model.state, page.module, action);
        if (change && !change.error && sameList(change.target, list) && !gated(action, reader({ ...ctx, row: onRow ? row : null }))) found = { action, onRow, row };
      }
    }, { tabs: 'first' });
    if (!found || (!via && list.state.persist === 'none')) continue;
    const confirm = confirmSteps(found.action);
    const element = elementOf(found.action, found.onRow ? found.row : null);
    return {
      page,
      url: fill(page.path, values),
      steps: [{ press: found.action.label, scope: 'page', row: found.onRow }, ...confirm],
      via,
      element,
      // Repetirla suma en ese campo (`increment`), si tras la primera vez se sigue en la página y se puede pulsar.
      increment: found.action.increment && !found.action.on?.success?.navigate && !gated(found.action, reader({ ...ctx, row: found.onRow ? found.row : null, state: { ...ctx.state, values: withElement(ctx.state.values, list, element) } })) ? found.action.increment : null
    };
  }
  return null;
}

/** La página que pinta una lista del estado que sobrevive a cambiar de página, con su texto de vacía: `{ url, section }` o null. */
function listPage(model, list, from) {
  if (list.state.persist === 'none') return null;
  for (const page of model.pages) {
    if (JSON.stringify(sessionFor(page)) !== JSON.stringify(sessionFor(from))) continue;
    let found = null;
    walkTop(page.spec, (section, tab) => {
      const read = section.source && !tab ? readState(model.state, page.module, section.source) : null;
      if (!found && read && !read.error && sameList(read, list) && section.empty && section.visible === undefined) found = section;
    });
    if (found) return { url: fill(page.path, routeValues(model, createMockState(mockData(model)), page)), section: found };
  }
  return null;
}

/** El archivo de prueba de un campo file, según lo que admite (`upload.accept`): su nombre y su tipo. */
function sampleFile(accept) {
  const first = String(accept ?? '').split(',')[0].trim();
  if (first.startsWith('image/')) return first === 'image/*' || first === 'image/png' ? 'prueba.png' : `prueba.${first.slice(6).replace('jpeg', 'jpg')}`;
  if (first === 'application/pdf' || first === '.pdf') return 'prueba.pdf';
  if (first.startsWith('.')) return `prueba${first}`;
  return 'prueba.txt';
}

const MIME = { png: 'image/png', jpg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', pdf: 'application/pdf', txt: 'text/plain' };
const mimeOf = (name) => MIME[name.split('.').pop()] ?? 'application/octet-stream';

/** Un valor válido para un campo según sus reglas, o null si no se puede inventar uno. */
function validValue(field, rules) {
  if (rules.valueType === 'file') return { kind: 'file', value: sampleFile(rules.upload?.accept) };
  if (rules.pattern || rules.valueType === 'rows') return null;
  const widget = field.widget ?? 'input';
  if (widget === 'select' || widget === 'radio' || widget === 'multiselect') return { kind: 'select' };
  if (widget === 'combobox') return { kind: 'search' };
  if (widget === 'daterange') return { kind: 'range', value: '2026-01-15', to: '2026-01-20' };
  if (rules.valueType === 'boolean') return { kind: 'check' };
  if (widget === 'rating' || widget === 'range') return null;
  switch (rules.valueType) {
    case 'number': {
      const min = rules.min ?? 0;
      const value = rules.max !== null ? Math.min(min + 1, rules.max) : min + 1;
      return { kind: 'text', value: String(value) };
    }
    case 'email':
      return { kind: 'text', value: 'prueba@example.com' };
    case 'url':
      return { kind: 'text', value: 'https://example.com' };
    case 'date':
      return { kind: 'text', value: '2026-01-15' };
    case 'datetime':
      return { kind: 'text', value: '2026-01-15T10:00' };
    case 'time':
      return { kind: 'text', value: '10:00' };
    case 'color':
      // Un input de color solo admite un hex de 6 cifras: un texto cualquiera no se puede escribir.
      return { kind: 'text', value: '#336699' };
    default: {
      const text = `Prueba ${field.name}`;
      const min = rules.minLength ?? 0;
      const padded = text.length < min ? text.padEnd(min, 'x') : text;
      return { kind: 'text', value: rules.maxLength ? padded.slice(0, rules.maxLength) : padded };
    }
  }
}

/** La primera opción fija con valor de un select (la que elige chooseFirst), o undefined. */
const firstOption = (field) => (Array.isArray(field.options) ? field.options.find((o) => o.value !== '' && o.value !== null)?.value : undefined);

/**
 * Rellenar un formulario con valores válidos: pasos y valores, o null si un campo obligatorio no se puede
 * rellenar. Sigue las condiciones con los valores que va poniendo: salta lo oculto, lo desactivado y lo que
 * espera a otro campo vacío, y un `required` condicional cuenta si puede cumplirse.
 */
function fillForm(section, rulesOf, scope, ctx = {}, initial = formDefaults(section)) {
  const steps = [];
  const values = {};
  const form = { ...initial };
  const read = reader({ ...ctx, form });
  // Un asistente se rellena paso a paso: los campos de cada paso y «siguiente» hasta el último.
  const stepOf = stepIndex(section);
  let at = 0;
  const reach = (index) => {
    for (; at < index; at++) steps.push({ nextStep: true, scope });
  };
  const leaves = formFields(section.fields);
  const ordered = stepOf ? leaves.filter((f) => stepOf(f) >= 0).sort((a, b) => stepOf(a) - stepOf(b)) : leaves;
  for (const field of ordered) {
    if (stepOf) reach(stepOf(field));
    if (field.widget === 'hidden' || !shows(field.visible, read)) continue;
    if (mayHold(field.disabled, read) || mayHold(field.readonly, read)) continue;
    if (dependsOn(field).some((name) => form[name]?.known && (form[name].value === '' || form[name].value === undefined))) continue;
    const rules = rulesOf(field.name);
    const required = rules.required || mayHold(rules.requiredWhen ?? undefined, read);
    if (field.widget === 'repeater') {
      // Las filas que falten hasta el mínimo (una si es obligatorio), cada una con sus campos.
      const rows = rowsAt(form, field);
      const wanted = Math.max(rules.min ?? 0, required ? 1 : 0);
      for (let n = rows + 1; n <= wanted; n++) {
        const row = fillRow(field, rules, `${field.label ?? field.name} ${n}`, scope);
        if (!row) return null;
        steps.push({ addRow: field.label ?? field.name, scope }, ...row);
      }
      continue;
    }
    const value = rules.match ? { kind: 'text', value: values[rules.match] } : validValue(field, rules);
    if (!value || (rules.match && value.value === undefined)) {
      if (required) return null;
      continue;
    }
    if (['select', 'search', 'range', 'file'].includes(value.kind) && (!required || filledAt(form, field))) continue;
    if (value.kind === 'text') values[field.name] = value.value;
    form[field.name] =
      value.kind === 'text' ? { known: true, value: value.value } : value.kind === 'check' ? { known: true, value: true } : firstOption(field) !== undefined ? { known: true, value: firstOption(field) } : { known: false };
    for (const name of field.reset ?? []) form[name] = initial[name];
    steps.push({ fill: field.label ?? field.name, kind: value.kind, value: value.value ?? null, ...(value.to ? { to: value.to } : {}), scope });
  }
  if (stepOf) reach(section.steps.length - 1);
  return { steps, values };
}

/** Rellenar la fila nueva de un repeater (el grupo «<etiqueta> <n>»): sus pasos, o null si un campo obligatorio no se puede. */
function fillRow(field, rules, within, scope) {
  const steps = [];
  for (const child of formFields(field.fields)) {
    if (child.widget === 'hidden' || child.visible === false) continue;
    const childRules = rules.rows.find((r) => r.name === child.name);
    const value = validValue(child, childRules);
    if (!value) {
      if (childRules.required) return null;
      continue;
    }
    if (value.kind === 'select' && !childRules.required) continue;
    steps.push({ fill: child.label ?? child.name, kind: value.kind, value: value.value ?? null, within, scope });
  }
  return steps;
}

/**
 * Comportamiento de un formulario (D2), con los valores iniciales: «al elegir X aparece Y» (un `visible` con
 * `when: form.X, eq`), «Y espera a X» (opciones que dependen de X) y «Y se vacía al cambiar X» (`reset`).
 * Cada caso es [título, pasos].
 */
function behaviorCases(section, rulesOf, scope, ctx = {}, initial = formDefaults(section)) {
  // En un asistente, lo que se ve al entrar: el primer paso.
  const stepOf = stepIndex(section);
  const fields = formFields(section.fields).filter((f) => !stepOf || stepOf(f) === 0);
  const byName = new Map(fields.map((f) => [f.name, f]));
  const read = reader({ ...ctx, form: initial });
  const label = (f) => f.label ?? f.name;
  const visible = (f) => f.widget !== 'hidden' && shows(f.visible, read);
  const usable = (f) => f && visible(f) && !mayHold(f.disabled, read) && !mayHold(f.readonly, read) && dependsOn(f).length === 0;
  // Poner un valor en un campo: el pedido, si se puede; si no, uno válido cualquiera.
  const set = (field, value) => {
    const at = { fill: label(field), scope };
    if (field.widget === 'select') {
      if (value === undefined) return { ...at, kind: 'select', value: null };
      // `option`: su texto, para las plataformas que eligen por lo que se ve (una hoja de opciones, no un <select>).
      const option = Array.isArray(field.options) ? field.options.find((o) => String(o.value) === String(value)) : null;
      return option ? { ...at, kind: 'option', value: String(value), option: String(option.label ?? option.value) } : null;
    }
    if (BOOLEAN_WIDGETS.has(field.widget)) return value === undefined || value === true ? { ...at, kind: 'check', value: null } : null;
    if ((field.widget ?? 'input') !== 'input') return null;
    if (value !== undefined) return { ...at, kind: 'text', value: String(value) };
    const valid = validValue(field, rulesOf(field.name));
    return valid?.kind === 'text' ? { ...at, kind: 'text', value: valid.value } : null;
  };
  const cases = [];

  for (const target of fields) {
    const condition = parseCondition(target.visible);
    if (condition?.op !== 'eq' || condition.expr.source !== 'form' || visible(target)) continue;
    const source = byName.get(condition.expr.name);
    const step = usable(source) ? set(source, condition.value) : null;
    if (step) cases.push([`al elegir «${label(source)}» aparece «${label(target)}»`, [{ hiddenField: label(target), scope }, step, { field: label(target), scope }]]);
  }

  for (const target of fields) {
    const [first, ...rest] = dependsOn(target);
    const source = byName.get(first);
    if (!first || rest.length || !visible(target) || !usable(source) || filledAt(initial, source)) continue;
    const step = set(source);
    if (step) cases.push([`«${label(target)}» espera a «${label(source)}»`, [{ disabledField: label(target), scope }, step, { enabledField: label(target), scope }]]);
  }

  for (const source of fields) {
    if (!source.reset?.length || !usable(source)) continue;
    for (const name of source.reset) {
      const target = byName.get(name);
      if (!target || !visible(target)) continue;
      const deps = dependsOn(target);
      if (deps.some((d) => d !== source.name)) continue;
      const prepare = deps.length ? [set(source)] : [];
      const fillTarget = set(target);
      const change =
        source.widget === 'select'
          ? { fill: label(source), kind: 'next', value: null, scope }
          : BOOLEAN_WIDGETS.has(source.widget) && !deps.length
            ? set(source)
            : (source.widget ?? 'input') === 'input'
              ? { fill: label(source), kind: 'text', value: 'Otro valor', scope }
              : null;
      if (prepare.includes(null) || !fillTarget || !['select', 'text'].includes(fillTarget.kind) || !change) continue;
      cases.push([`«${label(target)}» se vacía al cambiar «${label(source)}»`, [...prepare, fillTarget, change, { emptyField: label(target), scope }]]);
    }
  }

  // Un repeater (D3) añade una fila y la quita.
  for (const field of fields) {
    if (field.widget !== 'repeater' || !visible(field) || mayHold(field.disabled, read) || mayHold(field.readonly, read)) continue;
    const rows = rowsAt(initial, field);
    const max = rulesOf(field.name).max;
    if (max !== null && max !== undefined && rows >= max) continue;
    const row = `${label(field)} ${rows + 1}`;
    cases.push([
      `«${label(field)}» añade y quita filas`,
      [{ addRow: label(field), scope }, { group: row, scope }, { removeRow: row, scope }, { noGroup: row, scope }]
    ]);
  }
  return cases;
}

/** Lo que el usuario ve tras una acción, según `on.success` / `on.error`. */
/** Pulsar «confirmar» en el diálogo de una acción con `confirm`: su mensaje, su título y su botón (D9). */
function confirmSteps(action) {
  const confirm = confirmOf(action);
  if (!confirm) return [];
  return [{ confirm: confirm.message, ...(confirm.title ? { dialogTitle: confirm.title } : {}), ...(confirm.confirmLabel ? { button: confirm.confirmLabel } : {}) }];
}

/**
 * Lo que se ve cuando falla (con este estado) una operación que no dice qué hacer (sin `on.error`): lo de la política
 * global (D9) o, sin ella, un aviso de error.
 */
function failureSteps(model, status, scope) {
  const policy = failurePolicy(model.errors, status);
  if (policy?.outcome.navigate) {
    const target = model.page(policy.outcome.navigate);
    if (target) return [{ path: target.path }];
  }
  if (policy?.outcome.toast) return [{ toast: policy.outcome.toast }];
  return [{ alert: null, scope }];
}

/**
 * Lo que se comprueba de un éxito que no deja nada a la vista (`on.success: {}`, o un `reload` sin colección que
 * mirar): que la operación llegó al servidor. Antes se esperaba un aviso genérico que ningún generador emite, y el
 * diseño no tenía forma de cumplirlo (offering, 2026-12-17).
 */
const unseenOutcome = (op) => [{ sent: { method: op.method, path: op.path } }];

function outcomeSteps(model, outcome, { scope, values, rowGone, created }) {
  const steps = [];
  if (!outcome) return steps;
  if (outcome.toast) steps.push({ toast: outcome.toast });
  if (outcome.alert) steps.push({ alert: outcome.alert, scope });
  if (outcome.close) steps.push({ dialogClosed: true });
  if (outcome.navigate) {
    const target = model.page(outcome.navigate);
    if (target) steps.push({ path: fill(target.path, values) });
  }
  if (outcome.reload && rowGone) steps.push({ gone: rowGone });
  if (outcome.reload && created) steps.push({ text: created, scope: 'page' });
  return steps;
}

/**
 * Los parámetros de la dirección de un modal con `route` abierto por una acción, con los de su página: salen de los `params` de la acción, de la
 * ruta de la página o del campo de la fila que se llama igual. Null si falta alguno.
 */
function modalValues(child, action, row, values) {
  const params = { ...values };
  for (const name of child.params) {
    const raw = action?.params?.[name];
    const p = raw === undefined ? null : parseParam(raw);
    if (p?.source === 'item') params[name] = row?.[p.name] != null ? String(row[p.name]) : undefined;
    else if (p?.source === 'route') params[name] = values[p.name];
    else if (p?.source === 'literal') params[name] = String(p.value);
    else if (values[name] === undefined && row?.[name] != null) params[name] = String(row[name]);
  }
  return pathParams(child.path).some((name) => params[name] === undefined) ? null : params;
}

/** La dirección de ese modal, o null si falta algún parámetro. */
function modalPath(child, action, row, values) {
  const params = modalValues(child, action, row, values);
  return params && fill(child.path, params);
}

/** Dirección a la que lleva una acción `navigate`, con sus parámetros resueltos. */
function navigatePath(model, action, row, values) {
  const target = model.page(action.to);
  if (!target) return null;
  const params = { ...values };
  for (const [name, expr] of Object.entries(action.params ?? {})) {
    const p = parseParam(expr);
    if (p.source === 'item') params[name] = row?.[p.name] != null ? String(row[p.name]) : undefined;
    else if (p.source === 'route') params[name] = values[p.name];
    else if (p.source === 'literal') params[name] = String(p.value);
  }
  if (pathParams(target.path).some((name) => params[name] === undefined)) return null;
  return fill(target.path, params);
}

/**
 * Casos de aceptación de cada página, como datos. Un caso: `{ title, signIn, mocks, session, steps }`;
 * `signIn` es la sesión con la que entrar (`{ roles, permissions }`; null: anónimo), `mocks` los escenarios
 * forzados en el servidor y `session` el usuario que devolverá el login (null: el del ejemplo).
 */
export function acceptancePlan(model) {
  const plans = [];
  const login = model.routing.login ? model.page(model.routing.login) : null;
  const forbidden = model.routing.forbidden ? model.page(model.routing.forbidden) : null;
  // Tras cerrar la sesión se vuelve al login (o a la portada, si no hay).
  const signedOut = login?.path ?? (model.routing.home ? model.page(model.routing.home)?.path : null) ?? '/';
  const locale = localeCheck(model);
  // Errores (D9): a dónde lleva un fallo de lectura (403, 5xx) según la política, y los casos de una vez por app.
  const failedPage = (status) => {
    const outcome = failurePolicy(model.errors, status)?.outcome;
    return outcome?.navigate ? model.page(outcome.navigate) : null;
  };
  const errorPage = failedPage(500);
  const deniedPage = failedPage(403);
  const expired = model.errors?.unauthorized && model.auth?.signIn && login ? model.errors.unauthorized : null;
  let expiredDone = false;
  let expiredMidway = false;
  const offline = model.errors?.offline ?? null;
  const offlinePage = offline ? (model.routing.home ? model.page(model.routing.home) : null) ?? model.pages[0] : null;
  // Flags (D10): cada página se prueba como se ve con las de por defecto y, si la suya está apagada, encendiéndola.
  const defaults = defaultFeatures(model.features);
  const sameSet = (a, b) => a.size === b.size && [...a].every((x) => b.has(x));
  for (const declared of model.pages) {
    const own = featureOf(declared.spec);
    const enabled = new Set(defaults);
    if (own) {
      if (own.on) enabled.add(own.id);
      else enabled.delete(own.id);
    }
    const pageFeatures = sameSet(enabled, defaults) ? null : [...enabled].sort();
    const page = { ...declared, spec: withFeatures(declared.spec, enabled) };
    const state = createMockState(mockData(model));
    const values = routeValues(model, state, page);
    const url = fill(page.path, values);
    const signIn = sessionFor(page);
    const cases = [];
    const add = (title, steps, extra = {}) => cases.push({ title, signIn, mocks: [], ...extra, steps: [{ goto: url }, ...steps] });
    // Lo que el spec declara y se queda sin caso, con su motivo: el visor lo dice antes de generar (gen/checks.js).
    const gaps = [];
    const gap = (what, why) => {
      if (!gaps.some((g) => g.what === what && g.why === why)) gaps.push({ what, why });
    };
    const opened = new Set();
    const rulesFor = (section) => {
      const model_ = page.sections.find((s) => s.id === section.id);
      return (name) => model_?.rules.find((r) => r.name === name) ?? { valueType: 'string', required: false, min: null, max: null, minLength: null, maxLength: null, pattern: null, match: null };
    };
    const collectionSections = [];

    // Lo que sabe la prueba para evaluar condiciones: la sesión con la que entra.
    const ctx = { session: signIn, state: clientState(model, page) };

    // Carga: título, secciones visibles (la primera pestaña de cada grupo) con sus datos.
    const load = page.spec.title ? [{ heading: page.spec.title }] : [];
    walkTop(page.spec, (section, tab) => {
      if (tab) return;
      load.push(...sectionSteps(model, state, section, values, 'page', ctx));
      if (section.operation && collectionOf(sectionBody(model, state, section, values)).found) collectionSections.push(section);
    }, { tabs: 'first' });
    // El título del documento (D5): el de la página (o su document.title) en la plantilla de la app.
    if (model.document || page.spec.document?.title) {
      const record = recordOf(model, state, page.spec, values);
      const title = fillTemplate(page.spec.document?.title ?? page.spec.title ?? '', { values, record, title: '' });
      load.push({ title: model.document ? fillTemplate(model.document.title, { values, record, title }) : title });
    }
    add('muestra sus secciones con los datos', load);

    // Idiomas (D7): elegido otro, la página se ve en él y lo recuerda al recargar.
    if (locale?.page === page.id) {
      add(`en «${locale.locale}» se ve traducida y lo recuerda`, [
        { chooseLocale: locale.locale },
        { lang: locale.locale },
        { heading: locale.heading },
        { reload: true },
        { heading: locale.heading }
      ]);
    }

    // Migas (D5): las de su ruta, y la primera lleva a su página.
    const trail = hasBreadcrumbs(model, page) ? breadcrumbTrail(model, page) : [];
    if (trail.length > 1) {
      const from = breadcrumbOf(page.spec).from;
      const current = from ? fillTemplate(`{${from}}`, { values, record: recordOf(model, state, page.spec, values), title: '' }) : '';
      const labels = trail.map((crumb, i) => (i === trail.length - 1 && current ? current : crumb.label));
      add(`las migas llevan a «${labels[0]}»`, [...labels.map((label) => ({ crumb: label })), { openCrumb: labels[0] }, { path: fill(trail[0].page.path, values) }]);
    }

    // Redirecciones (D5): una dirección antigua lleva a esta página.
    for (const redirect of model.routing.redirects ?? []) {
      if (redirect.to !== page.id || page.routeParams.length) continue;
      cases.push({ title: `${redirect.from} lleva aquí`, signIn, mocks: [], steps: [{ goto: redirect.from }, { path: page.path }] });
    }

    // Acceso: un anónimo no entra en una página autenticada (va al login, con la vuelta en ?redirect); sin el rol
    // o el permiso, va a routing.forbidden.
    if (page.access !== 'public') {
      cases.push({
        title: 'un anónimo no entra',
        signIn: null,
        mocks: [],
        steps: [{ goto: url }, ...(login ? [{ path: login.path }, ...(model.auth ? [{ query: 'redirect' }] : [])] : [{ notPath: url }])]
      });
      if (forbidden && (page.roles.length || page.permissions.length)) {
        cases.push({
          title: `sin ${page.roles.length ? 'el rol' : 'el permiso'} va a «${forbidden.id}»`,
          signIn: { roles: [], permissions: [] },
          mocks: [],
          steps: [{ goto: url }, { path: forbidden.path }]
        });
      }
    }

    // Pestañas: cada pestaña que no es la primera muestra lo suyo al seleccionarla.
    walkTop(page.spec, (section, tab) => {
      if (tab || section.type !== 'tabs') return;
      const children = childRoutes({ path: page.path, spec: page.spec });
      // F148: con el teclado, cada flecha pasa a la siguiente (y no se queda en la segunda).
      const seen = (section.tabs ?? []).filter((t) => shows(t.visible, reader({ ...ctx, route: values })));
      if (seen.length > 1) {
        const routed = children.some((c) => c.kind === 'tab' && c.section === section);
        add(`las flechas recorren las pestañas de «${section.id}»`, [{ arrowTabs: seen.map((t) => t.label ?? t.id) }], { web: routed ? 'client' : true });
      }
      for (const t of (section.tabs ?? []).slice(1)) {
        if (!shows(t.visible, reader({ ...ctx, route: values }))) continue;
        const inside = [];
        walkTop(t, (inner) => inside.push(...sectionSteps(model, state, inner, values, 'page', ctx)), { tabs: 'first' });
        const child = children.find((c) => c.kind === 'tab' && c.section === section && c.id === t.id);
        const address = child ? fill(child.path, values) : null;
        add(`la pestaña «${t.label ?? t.id}» muestra lo suyo`, [{ selectTab: t.label ?? t.id }, ...(address ? [{ path: address }] : []), ...inside]);
        if (address) {
          cases.push({ title: `la pestaña «${t.label ?? t.id}» se abre desde su dirección`, signIn, mocks: [], steps: [{ goto: address }, { tabSelected: t.label ?? t.id }, ...inside] });
        }
      }
    }, { tabs: 'first' });

    // Vacío y error de cada colección y de cada lectura.
    walkTop(page.spec, (section, tab) => {
      const op = section.operation ? model.operations.get(section.operation) : null;
      if (!op || op.kind !== 'query' || section.type === 'form') return;
      const reach = tab ? [{ selectTab: tab.label ?? tab.id }] : [];
      if (section.empty && collectionOf(op.success.body).found) {
        add(`«${section.id}» vacía muestra su estado vacío`, [...reach, { text: section.empty, scope: 'page' }], { mocks: [{ operation: opKey(op), empty: true }] });
      }
      const failed = errorPage && errorPage.id !== page.id ? { path: errorPage.path } : { alert: null, scope: 'page' };
      add(`«${section.id}» con error del servidor lo avisa`, [...reach, failed], { mocks: [{ operation: opKey(op), status: 500 }] });
    });

    // Errores (D9): una lectura que el servidor no deja hacer (403) lleva a la página de la política; una sesión que
    // caduca y no se renueva (401) lleva al login con la vuelta. Con la primera lectura visible de la página.
    let firstRead = null;
    walkTop(page.spec, (section, tab) => {
      const op = section.operation ? model.operations.get(section.operation) : null;
      if (firstRead || tab || !op || op.kind !== 'query' || section.type === 'form' || !shows(section.visible, reader({ ...ctx, route: values }))) return;
      firstRead = op;
    });
    if (firstRead && deniedPage && deniedPage.id !== page.id) {
      add(`una lectura sin permiso (403) lleva a «${deniedPage.id}»`, [{ path: deniedPage.path }], { mocks: [{ operation: opKey(firstRead), status: 403 }] });
    }
    if (firstRead && expired && !expiredDone && signIn) {
      expiredDone = true;
      const refresh = model.auth.refresh ? model.operations.get(model.auth.refresh) : null;
      add('una sesión caducada (401) vuelve al login', [{ path: login.path }, { query: 'redirect' }, ...(expired.toast ? [{ toast: expired.toast }] : [])], {
        mocks: [{ operation: opKey(firstRead), status: 401 }, ...(refresh ? [{ operation: opKey(refresh), status: 401 }] : [])]
      });
    }

    // Uso real (P4): mientras la lectura tarda la página dice que está cargando, y después enseña lo suyo.
    if (firstRead) {
      cases.push({ title: 'mientras el servidor tarda dice que está cargando', signIn, mocks: [{ operation: opKey(firstRead), delay: 3000 }], web: 'client', steps: [{ enter: url }, { loading: true }, ...load] });
    }

    // Sin conexión (D9): el aviso (banner) aparece al perder la red y se va al volver; un toast, al perderla.
    if (offlinePage?.id === page.id) {
      const notice = { offlineNotice: offline.banner ?? offline.toast ?? null };
      add(offline.banner !== undefined ? 'sin conexión lo avisa hasta que vuelve' : 'sin conexión lo avisa', [
        { offline: true },
        notice,
        ...(offline.banner !== undefined ? [{ online: true }, { ...notice, gone: true }] : [])
      ]);
    }

    // Datos vivos (D6): la lectura se vuelve a pedir pasado su intervalo (con el reloj de la prueba) y cuando el
    // servidor emite un evento en su flujo.
    walkTop(page.spec, (section, tab) => {
      const op = section.operation ? model.operations.get(section.operation) : null;
      const live = liveDataOf(section);
      if (tab || !live || !op || op.kind !== 'query' || !shows(section.visible, reader({ ...ctx, route: values }))) return;
      if (live.every) {
        cases.push({
          title: `«${section.id}» se vuelve a pedir cada ${section.refresh.every}`,
          signIn,
          mocks: [],
          steps: [{ clock: true }, { goto: url }, { refetch: op.path, tick: live.every }]
        });
      }
      if (live.realtime) {
        add(`un evento de ${live.realtime.sse} vuelve a pedir «${section.id}»`, [{ refetch: op.path, emit: live.realtime.sse, event: live.realtime.event }]);
      }
    });

    // Filtros: aplicarlos los lleva a la URL.
    walkTop(page.spec, (section, tab) => {
      if (tab) return;
      for (const filter of section.filters ?? []) {
        // Con search param propio (otra sección tiene un filtro que se llama igual), se busca dentro de su sección.
        const key = filterKey(page, section, filter);
        const own = key !== filter.name;
        const others = own ? Object.entries(page.filterKeys).filter(([at, other]) => other !== key && at.endsWith(`/${filter.name}`)).map(([, other]) => other) : [];
        // Uno de opciones se elige y se aplica como lo pinte su vista: un select, casillas, un menú.
        const option = Array.isArray(filter.options) ? filter.options.find((o) => String(o.value) !== String(filter.default ?? '')) : null;
        if (['select', 'multiselect', 'radio'].includes(filter.widget) && option) {
          const label = filter.label ?? filter.name;
          add(`el filtro «${label}» ${own ? `de «${section.id}» ` : ''}va a la URL${others.length ? ' y no filtra las demás secciones' : ''}`, [{ pickFilter: label, option: String(option.label ?? option.value), query: key, value: String(option.value), ...(own ? { section: section.id, others } : {}) }], { web: true });
        }
        if ((filter.widget ?? 'input') !== 'input') continue;
        add(`el filtro «${filter.label ?? filter.name}» ${own ? `de «${section.id}» ` : ''}va a la URL`, [
          { fill: filter.label ?? filter.name, kind: 'text', value: 'prueba', scope: 'page', ...(own ? { section: section.id } : {}), submit: true },
          { query: key }
        ]);
      }
    }, { tabs: 'first' });

    // Colecciones (D4): ordenar por una columna, buscar y entrar en un elemento. Las filas esperadas salen del
    // servidor de mocks con la misma query que enviará la app.
    walkTop(page.spec, (section, tab) => {
      if (tab || !['table', 'list', 'cards'].includes(section.type) || !shows(section.visible, reader({ ...ctx, route: values }))) return;
      const op = section.operation ? model.operations.get(section.operation) : null;
      if (!op || op.kind !== 'query') return;
      const { sort, search } = collectionQuery(section, op);
      const rowsWith = (query) => collectionRows(model, state, section, values, query);
      const initial = initialQuery(section, op);
      if (sort && section.type === 'table') {
        const current = parseSort(sort.default);
        const columns = (section.columns ?? []).filter((c) => c.sortable && shows(c.visible, reader({ ...ctx, route: values })));
        const before = rowLabel(section, rowsWith(initial)[0]);
        const candidates = columns.map((column) => {
          const direction = current?.field === column.field && current.direction === 'asc' ? 'desc' : 'asc';
          const text = `${direction === 'desc' ? '-' : ''}${column.field}`;
          const first = sort.param ? rowLabel(section, rowsWith({ [sort.param]: encodeSort(text, sort.format) })[0]) : null;
          return { column, direction, first };
        });
        const pick = candidates.find((c) => c.first && c.first !== before) ?? candidates[0];
        if (pick) {
          const label = pick.column.label ?? pick.column.field;
          const reorders = Boolean(pick.first && pick.first !== before);
          add(`ordenar por «${label}» va a la URL${reorders ? ' y ordena las filas' : ''}`, [
            { sortBy: label },
            { sorted: label, direction: pick.direction },
            { query: collectionKeys(section).sort },
            ...(reorders ? [{ firstRow: pick.first }] : [])
          ]);
        }
      }
      if (search) {
        const labels = rowsWith(initial).map((row) => rowLabel(section, row)).filter(Boolean);
        const term = labels.length > 1 ? labels[1] : (labels[0] ?? 'prueba');
        const found = search.found ? rowsWith({ ...initial, [search.param]: term }).map((row) => rowLabel(section, row)) : [];
        const gone = search.found ? labels.find((l) => !found.includes(l)) : null;
        const shown = found.find(Boolean);
        add(`buscar «${term}» va a la URL${gone ? ' y filtra' : ''}`, [
          { search: term, label: section.search.label ?? null, submit: !search.live },
          { query: search.param },
          ...(shown ? [{ text: shown, scope: 'page' }] : []),
          ...(gone ? [{ gone }] : [])
        ]);
        if (gone && shown) {
          const box = { term, label: section.search.label ?? null };
          const searched = [{ search: term, label: box.label, submit: !search.live }, { query: search.param }, { text: shown, scope: 'page' }, { gone }];
          const kept = [{ searched: term, label: box.label }, { text: shown, scope: 'page' }, { gone }];
          add(`recargar conserva la búsqueda «${term}»`, [...searched, { reload: true }, ...kept], { web: true });
          // Fuera de orden: la primera búsqueda tarda más que la segunda, y manda la segunda.
          const slow = { search: gone, label: box.label, submit: !search.live };
          add('una búsqueda lenta no pisa a la siguiente', [{ mock: { operation: opKey(op), delay: [1500, 0] } }, { asks: op.path, during: slow }, ...searched, { wait: 1800 }, ...kept], { web: true });
          const into = rowLinkOf(section);
          const row = search.found ? rowsWith({ ...initial, [search.param]: term })[0] : null;
          const target = into?.to && row ? navigatePath(model, { to: into.to, params: rowLinkParams(model, into, section) }, row, values) : null;
          if (target && !section.item?.titleHidden) add('atrás vuelve a la búsqueda que había', [...searched, { openRow: shown }, { path: target }, { back: true }, { path: url.split('?')[0] }, ...kept], { web: true });
        }
      }
      const link = rowLinkOf(section);
      if (link) {
        const row = rowsWith(initial)[0];
        const label = rowLabel(section, row);
        const target = link.to && row && label ? navigatePath(model, { to: link.to, params: rowLinkParams(model, link, section) }, row, values) : null;
        if (target) add(`un clic en «${label}» lleva a su página`, [{ openRow: label, ...(section.item?.titleHidden ? { hidden: true } : {}) }, { path: target }]);
      }
    }, { tabs: 'first' });

    // Selección y acciones masivas (D4): se marca la primera fila y se pulsa la acción; columnas que se muestran u
    // ocultan desde su lista.
    walkTop(page.spec, (section, tab) => {
      if (tab || section.type !== 'table' || !shows(section.visible, reader({ ...ctx, route: values }))) return;
      const label = rowLabel(section, firstRow(model, state, section, values));
      if (label && section.selection && section.selection !== 'none') {
        for (const action of section.bulkActions ?? []) {
          if (gated(action, reader({ ...ctx, route: values }))) continue;
          const op = action.operation ? model.operations.get(action.operation) : null;
          if (!op) continue;
          const select = [{ selectRow: label }];
          if (action.kind === 'download') {
            add(`«${action.label}» descarga lo seleccionado`, [...select, { download: action.label, file: downloadName(action, section, op) }]);
            continue;
          }
          if (action.kind !== 'operation') continue;
          const press = { press: action.label, scope: 'page' };
          const confirm = confirmSteps(action);
          const success = outcomeSteps(model, action.on?.success, { scope: 'page', values });
          add(`«${action.label}» se ejecuta sobre lo seleccionado`, [...select, press, ...confirm, ...(success.length ? success : unseenOutcome(op))]);
          const error = action.on?.error ? outcomeSteps(model, action.on.error, { scope: 'page', values }) : failureSteps(model, 500, 'page');
          add(`«${action.label}» sobre lo seleccionado con error del servidor lo avisa`, [...select, press, ...confirm, ...error], { mocks: [{ operation: opKey(op), status: 500 }] });
        }
      }
      for (const column of (section.columns ?? []).filter((c) => c.toggleable && shows(c.visible, reader({ ...ctx, route: values })))) {
        const name = column.label ?? column.field;
        add(column.hidden ? `la columna «${name}» se puede mostrar` : `la columna «${name}» se puede ocultar`, [
          column.hidden ? { noColumnheader: name } : { columnheader: name },
          { columnsMenu: true },
          { toggleColumn: name },
          column.hidden ? { columnheader: name } : { noColumnheader: name }
        ]);
      }
    });

    // Paginación (D4): con el tamaño de la página, la siguiente trae otras filas. Por páginas, «siguiente» cambia la
    // URL y las filas; en scroll infinito, al llegar al final se añaden a las que había. También en una pestaña.
    walkTop(page.spec, (section, tab) => {
      if (!['table', 'list', 'cards'].includes(section.type) || !shows(section.visible, reader({ ...ctx, route: values }))) return;
      const op = section.operation ? model.operations.get(section.operation) : null;
      const paging = op?.kind === 'query' ? paginationOf(section, op) : null;
      if (!paging?.param || !paging.pageSize) return;
      const initial = initialQuery(section, op);
      const labelsOf = (query) => collectionRows(model, state, section, values, query).map((row) => rowLabel(section, row)).filter(Boolean);
      const first = labelsOf(initial);
      const next = labelsOf({ ...initial, [paging.param]: paging.cursor ? String(paging.pageSize) : '2' }).find((label) => !first.includes(label));
      if (!first.length || !next) return;
      const reach = tab ? [{ selectTab: tab.label ?? tab.id }] : [];
      if (paging.mode === 'pages') {
        add(`«${section.id}» pasa a la página siguiente`, [...reach, { nextPage: true }, { query: collectionKeys(section).page }, { text: next, scope: 'page' }, { gone: first[0] }]);
      } else {
        add(`«${section.id}» carga más al llegar al final`, [...reach, { scrollEnd: true }, { text: next, scope: 'page' }, { text: first[0], scope: 'page' }]);
      }
    });

    // Acciones de la página y de sus filas.
    // La sesión que caduca a mitad (P4), con la página ya cargada: si se renueva, lo que se hacía sigue; si no, al login.
    const midway = (name, op, before, press, success) => {
      if (!signIn || !expired || expiredMidway) return;
      expiredMidway = true;
      const refresh = model.auth.refresh ? model.operations.get(model.auth.refresh) : null;
      if (refresh) {
        add(`${name} sigue adelante si la sesión caduca y se renueva`, [...before, { mock: { operation: opKey(op), status: 401, times: 1 } }, ...press, ...(success.length ? success : unseenOutcome(op))], { web: true });
      }
      add(`${name} con la sesión caducada lleva al login`, [
        ...before,
        ...[op, ...(refresh ? [refresh] : [])].map((o) => ({ mock: { operation: opKey(o), status: 401 } })),
        ...press,
        { path: login.path },
        { query: 'redirect' }
      ], { web: true });
    };

    // Lo escrito en un formulario de la página sigue ahí tras abrir uno de sus modales con dirección propia (que no es
    // salir: no pregunta, F118) y tras pasar a otra pestaña y volver (F119).
    const keptCases = (section, prefix, values, initial) => {
      const read = reader({ ...ctx, route: values, form: initial });
      const stepOf = stepIndex(section);
      const field = formFields(section.fields).find(
        (f) => TEXT_WIDGETS.has(f.widget ?? 'input') && !['date', 'time', 'datetime', 'number'].includes(f.type) && (!stepOf || stepOf(f) === 0) && shows(f.visible, read) && !mayHold(f.disabled, read) && !mayHold(f.readonly, read)
      );
      const holder = (page.spec.sections ?? []).find((s) => s.type === 'tabs' && s.tabs?.some((t) => t.sections?.includes(section)));
      const own = holder?.tabs.find((t) => t.sections?.includes(section));
      let opener = null;
      walkTop(page.spec, (s, tab) => {
        if (opener || (tab && tab !== own)) return;
        for (const action of (s.actions ?? []).filter((a) => a.kind === 'open' && !gated(a, s === section ? read : reader({ ...ctx, route: values })))) {
          const child = childRoutes({ path: page.path, spec: page.spec }).find((c) => c.kind === 'modal' && c.id === action.to);
          const address = child ? modalPath(child, action, null, values) : null;
          if (address) opener ??= { action, modal: child.modal, address };
        }
      });
      const other = holder?.tabs.find((t) => t !== own && t.visible === undefined);
      if (!field) {
        if (opener || other) gap(`lo escrito en «${section.id}» se conserva`, 'no tiene un campo de texto a la vista que cambiar');
        return;
      }
      const label = field.label ?? field.name;
      const type = { fill: label, kind: 'text', value: 'Sin guardar', scope: 'page' };
      const kept = { kept: label, value: 'Sin guardar', scope: 'page' };
      if (opener) {
        add(`«${opener.action.label}» no pierde lo escrito en «${section.id}»`, [
          ...prefix, type, { press: opener.action.label, scope: 'page' }, { dialog: opener.modal.title ?? null }, { path: opener.address }, { back: true }, { dialogClosed: true }, kept
        ]);
      }
      if (other) {
        add(`cambiar de pestaña no pierde lo escrito en «${section.id}»`, [...prefix, type, { selectTab: other.label ?? other.id }, { selectTab: own.label ?? own.id }, kept], holder.routed ? { web: true } : {});
      }
    };

    const formCases = (section, scope, prefix, values) => {
      const op = section.operation ? model.operations.get(section.operation) : null;
      const submit = (section.actions ?? []).find((a) => a.kind === 'submit');
      // Un formulario que no envía nada: elegir en él y añadir a una lista del estado de cliente (color y talla, al carrito).
      const adds = !op && !submit ? (section.actions ?? []).find((a) => a.kind === 'add' && readsFormValue(a) && !a.access?.length && !a.permissions?.length) : null;
      if (adds) {
        const change = stateChange(model.state, page.module, adds);
        const chosen = change && !change.error ? fillForm(section, rulesFor(section), scope, { ...ctx, route: values }) : null;
        const shown = chosen ? listPage(model, change.target, page) : null;
        const steps = [...prefix, ...(chosen?.steps ?? []), { press: adds.label, scope }, ...outcomeSteps(model, adds.on?.success, { scope, values })];
        if (chosen && (shown || adds.on?.success)) {
          add(`«${adds.label}» añade lo elegido${shown ? ` y se ve en «${shown.section.id}»` : ''}`, [...steps, ...(shown ? [{ goto: shown.url }, { gone: shown.section.empty }, ...addedTexts(model, state, section, chosen.steps, adds, shown.section, { values, prefill: prefillOf(model, state, section, values) })] : [])], { web: true });
          return;
        }
      }
      if (!op || !submit) {
        if (formFields(section.fields).length) {
          gap(`formulario «${section.id}»`, `${!op ? 'no tiene operación a la que enviar' : 'no tiene acción de enviar (submit)'}: no se ejercen sus campos (condiciones, dependencias, filas)${unsavedOf(section) ? ' ni la salida con cambios' : ''}`);
        }
        return;
      }
      const initial = formDefaults(section, prefillOf(model, state, section, values));
      if (scope === 'page') keptCases(section, prefix, values, initial);
      for (const [title, steps] of behaviorCases(section, rulesFor(section), scope, { ...ctx, route: values }, initial)) add(title, [...prefix, ...steps]);
      const filled = fillForm(section, rulesFor(section), scope, { ...ctx, route: values }, initial);
      if (!filled) {
        gap(`envío de «${section.id}»`, `la prueba no sabe rellenarlo (un campo obligatorio con patrón, de filas o de un control que no se escribe): no se prueban su envío, su validación${unsavedOf(section) ? ' ni la salida con cambios' : ''}`);
        return;
      }
      const listed = collectionSections.find((s) => model.operations.get(s.operation)?.path === op.path && op.method === 'POST');
      const shown = listed ? rowLabel(listed, filled.values) : null;
      const success = outcomeSteps(model, section.on?.success, { scope, values, created: shown });
      // on.success.reset (D24): un campo que se escribió y empezaba vacío vuelve a estarlo.
      const { reset, navigate, close } = section.on?.success ?? {};
      if (reset && !navigate && !close && !section.steps?.length) {
        const emptied = filled.steps.find((s) => s.fill && s.kind === 'text' && !s.within && formFields(section.fields).some((f) => (f.label ?? f.name) === s.fill && !filledAt(initial, f)));
        if (emptied) success.push(...(success.length ? [] : unseenOutcome(op)), { emptyField: emptied.fill, scope });
      }
      // El login (auth.signIn): entra con el usuario que pide su destino y, si llegó desde una página protegida,
      // vuelve a ella (?redirect); unas credenciales malas son un 401.
      const signsIn = Boolean(model.auth?.signIn) && section.operation === model.auth.signIn;
      const destination = signsIn && section.on?.success?.navigate ? model.page(section.on.success.navigate) : null;
      add(`«${section.id}» se envía`, [...prefix, ...filled.steps, { press: submit.label, scope }, ...(success.length ? success : unseenOutcome(op))], {
        session: destination ? sessionFor(destination) : null
      });
      // Uso real (P4): pulsar dos veces mientras el servidor tarda envía una; Intro en un campo de texto envía.
      if (!signsIn) {
        add(`«${section.id}» se envía una sola vez aunque se pulse dos`, [...prefix, { mock: { operation: opKey(op), delay: 800 } }, ...filled.steps, { press: submit.label, scope, twice: true }, ...(success.length ? success : unseenOutcome(op)), { once: { method: op.method, path: op.path } }], { web: true });
      }
      const typed = filled.steps.filter((s) => s.fill && s.kind === 'text' && !s.within && formFields(section.fields).some((f) => (f.label ?? f.name) === s.fill && (f.widget ?? 'input') === 'input')).at(-1);
      if (typed && !section.steps?.length) {
        add(`«${section.id}» se envía con Intro`, [...prefix, ...filled.steps, { enterIn: typed.fill, scope }, ...(success.length ? success : unseenOutcome(op))], { session: destination ? sessionFor(destination) : null, web: true });
      }
      if (signsIn && destination) {
        const inside = fill(destination.path, routeValues(model, state, destination));
        add('tras entrar, recargar conserva la sesión', [...prefix, ...filled.steps, { press: submit.label, scope }, { path: inside }, { reload: true }, { path: inside }], { session: sessionFor(destination), web: true });
      }
      midway(`«${section.id}»`, op, [...prefix, ...filled.steps], [{ press: submit.label, scope }], success);
      if (signsIn && page.login) {
        const back = model.pages.find((p) => p.access !== 'public' && p.routeParams.length === 0 && p.id !== page.id);
        if (back) {
          cases.push({
            title: `«${section.id}» vuelve a la página de ?redirect`,
            signIn: null,
            mocks: [],
            session: sessionFor(back),
            steps: [{ goto: `${url}?redirect=${encodeURIComponent(back.path)}` }, ...prefix, ...filled.steps, { press: submit.label, scope }, { path: back.path }]
          });
        }
      }
      // Credenciales malas (401) no son un fallo del servidor: la política global no cuenta.
      const error = section.on?.error ? outcomeSteps(model, section.on.error, { scope, values }) : signsIn ? [{ alert: null, scope }] : failureSteps(model, 500, scope);
      add(`«${section.id}» ${signsIn ? 'con credenciales incorrectas' : 'con error del servidor'} lo avisa`, [...prefix, ...filled.steps, { press: submit.label, scope }, ...error], {
        mocks: [{ operation: opKey(op), status: signsIn ? 401 : 500 }]
      });
      // Un campo obligatorio vacío (o que la prueba puede vaciar, si viene prellenado) impide el envío.
      // En un asistente, en el primer paso: «siguiente» no avanza.
      const stepOf = stepIndex(section);
      const start = reader({ ...ctx, route: values, form: initial });
      const required = formFields(section.fields).find(
        (f) =>
          !['hidden', 'repeater'].includes(f.widget) &&
          (!stepOf || stepOf(f) === 0) &&
          rulesFor(section)(f.name).required &&
          shows(f.visible, start) &&
          !mayHold(f.disabled, start) &&
          !mayHold(f.readonly, start) &&
          dependsOn(f).length === 0 &&
          (!filledAt(initial, f) || TEXT_WIDGETS.has(f.widget ?? 'input'))
      );
      if (required) {
        const label = required.label ?? required.name;
        // Con lo demás relleno (F168): si no, un envío que espera a los obligatorios está desactivado por cualquiera de
        // ellos y la prueba no dice nada de este. Si otro campo depende de él, no se puede rellenar.
        const tied = formFields(section.fields).some((f) => f !== required && (dependsOn(f).includes(required.name) || JSON.stringify([f.visible, f.disabled, f.readonly, f.options?.params] ?? null).includes(required.name)));
        const alone = !stepOf && !tied && !filledAt(initial, required) ? filled.steps.filter((step) => step.fill !== label) : null;
        const rest = alone && alone.length === filled.steps.length - 1 ? alone : [];
        add(stepOf ? `«${section.id}» no pasa de «${section.steps[0].title}» sin «${label}»` : `«${section.id}» no se envía sin «${label}»`, [
          ...prefix,
          ...rest,
          ...(filledAt(initial, required) ? [{ clear: label, scope }] : []),
          // Un envío que se desactiva mientras falta algo también lo impide (F156): entonces no hay nada que pulsar.
          ...(stepOf ? [{ nextStep: true, scope }, { invalid: label, scope }] : [{ press: submit.label, scope, ifEnabled: true }, { invalid: label, scope, ifSent: true }]),
          // El foco va al primer error, si es este.
          ...(TEXT_WIDGETS.has(required.widget ?? 'input') && !formFields(section.fields).slice(0, formFields(section.fields).indexOf(required)).some((f) => rulesFor(section)(f.name).required) ? [{ focusedField: label, scope, web: true, ...(stepOf ? {} : { ifSent: true }) }] : [])
        ]);
      }

      // validation.remote: con el servidor diciendo que no (409), el campo queda inválido con su mensaje.
      const remote = formFields(section.fields).find(
        (f) => rulesFor(section)(f.name).remote && TEXT_WIDGETS.has(f.widget ?? 'input') && (!stepOf || stepOf(f) === 0) && shows(f.visible, start) && !mayHold(f.disabled, start) && !mayHold(f.readonly, start)
      );
      const remoteOp = remote ? model.operations.get(rulesFor(section)(remote.name).remote.operation) : null;
      const remoteValue = remote ? validValue(remote, rulesFor(section)(remote.name)) : null;
      if (remoteOp && remoteValue?.kind === 'text') {
        const label = remote.label ?? remote.name;
        add(`«${label}» rechazado por el servidor lo avisa`, [
          ...prefix,
          { fill: label, kind: 'text', value: remoteValue.value, scope },
          stepOf ? { nextStep: true, scope } : { press: submit.label, scope },
          { invalid: label, scope },
          { text: rulesFor(section)(remote.name).remote.message, scope }
        ], { mocks: [{ operation: opKey(remoteOp), status: 409 }] });
      }

      // unsaved: con un cambio sin enviar, salir por una navegación de la sección pide confirmación.
      if (unsavedOf(section) && scope !== 'page') gap(`salir con cambios de «${section.id}»`, 'está en un modal: la prueba solo sale por una acción de la página');
      if (unsavedOf(section) && scope === 'page') {
        const read = reader({ ...ctx, route: values, form: initial });
        const leave = (section.actions ?? []).find((a) => a.kind === 'navigate' && !gated(a, read) && navigatePath(model, a, null, values));
        const change = formFields(section.fields).find(
          (f) => TEXT_WIDGETS.has(f.widget ?? 'input') && (!stepOf || stepOf(f) === 0) && shows(f.visible, read) && !mayHold(f.disabled, read) && !mayHold(f.readonly, read)
        );
        if (leave && change) {
          add(`«${section.id}» pide confirmación al salir con cambios`, [
            ...prefix,
            { fill: change.label ?? change.name, kind: 'text', value: 'Sin guardar', scope },
            { press: leave.label, scope },
            // Con su propia pregunta (DSL 0.3), su mensaje, su título y su botón; sin ella, la general de la app.
            ...(unsavedOf(section).own ? confirmSteps({ confirm: section.unsaved }) : [{ confirm: null }]),
            { path: navigatePath(model, leave, null, values) }
          ]);
        } else {
          gap(`salir con cambios de «${section.id}»`, !leave ? 'ninguna acción navigate de la sección sale de la página (o depende de una condición)' : 'no tiene un campo de texto a la vista que cambiar');
        }
      }
    };

    let travelled = false;
    // Un modal abierto desde donde el diseño lo abre: con dirección propia, atrás lo cierra y la dirección lo abre.
    const modalCases = (id, title, press, action, row) => {
      const modal = (page.spec.modals ?? []).find((m) => m.id === id);
      if (!modal) return;
      const child = childRoutes({ path: page.path, spec: page.spec }).find((c) => c.kind === 'modal' && c.id === modal.id);
      const address = child ? modalPath(child, action, row, values) : null;
      const open = [press, { dialog: modal.title ?? null }, ...(address ? [{ path: address }] : [])];
      add(title, open);
      opened.add(modal.id);
      if (press.press) {
        add(`el modal «${modal.title ?? modal.id}» se abre y se cierra con el teclado`, [
          { ...press, key: true },
          { dialog: modal.title ?? null },
          { focusInside: true },
          { escape: true },
          { dialogClosed: true },
          ...(address ? [{ path: url.split('?')[0] }] : []),
          { focusedAction: press.press }
        ], { web: true });
      }
      if (address) {
        add(`atrás cierra el modal «${modal.title ?? modal.id}»`, [...open, { back: true }, { dialogClosed: true }, { path: url.split('?')[0] }]);
        cases.push({ title: `el modal «${modal.title ?? modal.id}» se abre desde su dirección`, signIn, mocks: [], steps: [{ goto: address }, { dialog: modal.title ?? null }] });
      }
      // Lo que hay dentro lee también los parámetros de su dirección (route.productId).
      const within = (child && modalValues(child, action, row, values)) ?? values;
      for (const inner of modal.sections ?? []) if (inner.type === 'form') formCases(inner, 'dialog', open, within);
    };

    walkTop(page.spec, (section, tab) => {
      if (tab) return;
      const row = firstRow(model, state, section, values);
      const label = rowLabel(section, row);
      const link = rowLinkOf(section);
      if (link?.modal && label) modalCases(link.modal, `un clic en «${label}» abre el modal`, { openRow: label, ...(section.item?.titleHidden ? { hidden: true } : {}) }, link, row);
      for (const { action, list } of sectionActions(section)) {
        const onRow = list === 'rowActions';
        if (list === 'bulkActions') continue;
        const name = `«${action.label ?? action.id}» de «${section.id}»`;
        const tested = ['navigate', 'open', 'operation', 'download', 'signOut', 'custom'].includes(action.kind);
        if (onRow && !row) {
          if (tested) gap(name, 'es una acción de fila y la lectura no trae filas en el ejemplo del contrato');
          continue;
        }
        const read = reader({ ...ctx, route: values, row: onRow ? row : null, form: section.type === 'form' ? formDefaults(section, prefillOf(model, state, section, values)) : null });
        if (gated(action, read)) {
          if (tested) gap(name, action.access?.length || action.permissions?.length ? 'solo la ven algunos roles o permisos: la prueba no la pulsa' : 'depende de una condición (visible o disabled) que la prueba no puede asegurar');
          continue;
        }
        const press = { press: action.label, scope: 'page', row: onRow };
        if (action.kind === 'custom') {
          gap(name, 'es una acción custom: su lógica la escribe el agente y no hay de dónde derivar qué esperar');
        } else if (action.kind === 'navigate') {
          const target = navigatePath(model, action, onRow ? row : null, values);
          // De una página pública a una privada: sin sesión, la guarda la desviaría.
          const entry = signIn ?? (model.page(action.to) ? sessionFor(model.page(action.to)) : null);
          if (target) add(`«${action.label}» navega`, [press, { path: target }], { signIn: entry });
          const there = target ? model.page(action.to) : null;
          if (there && there.id !== page.id && !travelled && !signIn === !sessionFor(there)) {
            travelled = true;
            const title = there.spec.title && !there.spec.title.includes('{') ? [{ heading: there.spec.title }] : [];
            add(`atrás y adelante entre esta página y «${there.id}»`, [{ short: true }, press, { path: target }, ...title, { atTop: true }, { back: true }, { path: url.split('?')[0] }, ...load, { forward: true }, { path: target }, ...title], { web: true });
          }
          else gap(name, 'su destino pide un parámetro que la prueba no conoce');
        } else if (action.kind === 'open') {
          modalCases(action.to, `«${action.label}» abre el modal`, press, action, onRow ? row : null);
        } else if (action.kind === 'operation') {
          const op = model.operations.get(action.operation);
          if (!op) continue;
          const confirm = confirmSteps(action);
          const sameList = op.method === 'DELETE' && onRow && model.operations.get(section.operation)?.path === op.path.replace(/\/\{[^}]+\}$/, '');
          const success = outcomeSteps(model, action.on?.success, { scope: 'page', values, rowGone: sameList ? label : null });
          add(`«${action.label}» se ejecuta`, [press, ...confirm, ...(success.length ? success : unseenOutcome(op))]);
          const twice = confirm.length ? [press, ...confirm.map((step) => ({ ...step, twice: true }))] : [{ ...press, twice: true }];
          add(`«${action.label}» se ejecuta una sola vez aunque se pulse dos`, [{ mock: { operation: opKey(op), delay: 800 } }, ...twice, ...(success.length ? success : unseenOutcome(op)), { once: { method: op.method, path: op.path } }], { web: true });
          midway(`«${action.label}»`, op, [], [press, ...confirm], success);
          const error = action.on?.error ? outcomeSteps(model, action.on.error, { scope: 'page', values }) : failureSteps(model, 500, 'page');
          add(`«${action.label}» con error del servidor lo avisa`, [press, ...confirm, ...error], { mocks: [{ operation: opKey(op), status: 500 }] });
          // optimistic (D6): la fila se va antes de que responda el servidor (que tarda) y vuelve cuando falla. Si el fallo saca de
          // la página (errors.5xx: error), la vuelta no se ve (F64): entonces basta con que desaparezca antes de salir.
          if (onRow && label && optimisticOf(action, op)?.remove) {
            const leaves = error.some((step) => 'path' in step);
            add(`«${action.label}» quita la fila al momento${leaves ? '' : ' y la devuelve si falla'}`, [press, ...confirm, { gone: label }, ...(leaves ? [{ path: url.split('?')[0] }] : []), ...error, ...(leaves ? [] : [{ text: label, scope: 'page' }])], {
              mocks: [{ operation: opKey(op), status: 500, delay: 1500 }]
            });
          }
        } else if (action.kind === 'download') {
          const op = model.operations.get(action.operation);
          if (op) add(`«${action.label}» descarga el archivo`, [{ download: action.label, row: onRow, file: downloadName(action, section, op) }]);
        } else if (action.kind === 'signOut') {
          // Se entra con sesión (aunque la página sea pública) y se sale al login.
          add(`«${action.label}» cierra la sesión`, [press, { path: signedOut }], { signIn: signIn ?? { roles: [], permissions: [] } });
        }
      }
      if (section.type === 'form') formCases(section, 'page', [], values);
    }, { tabs: 'first' });
    // Los formularios de las demás pestañas: se llega a ellos por la suya.
    for (const holder of (page.spec.sections ?? []).filter((s) => s.type === 'tabs')) {
      for (const tab of (holder.tabs ?? []).slice(1)) {
        if (!shows(tab.visible, reader({ ...ctx, route: values }))) continue;
        for (const section of (tab.sections ?? []).filter((s) => s.type === 'form')) {
          keptCases(section, [{ selectTab: tab.label ?? tab.id }], values, formDefaults(section, prefillOf(model, state, section, values)));
        }
      }
    }

    // Lo que queda fuera por dónde está: en una pestaña que no es la primera, o dentro de un modal.
    const acts = (section) => sectionActions(section).filter(({ action, list }) => list !== 'bulkActions' && ['navigate', 'open', 'operation', 'download', 'signOut', 'custom'].includes(action.kind));
    walkTop(page.spec, (section, tab) => {
      if (!tab) return;
      const form = section.type === 'form' && formFields(section.fields).length > 0;
      if (!form && !acts(section).length) return;
      gap(`«${section.id}» (pestaña «${tab.label ?? tab.id}»)`, `la aceptación solo opera en la primera pestaña; de las demás comprueba lo que muestran, no ${[form ? 'su formulario' : null, acts(section).length ? 'sus acciones' : null].filter(Boolean).join(' ni ')}`);
    });
    for (const modal of page.spec.modals ?? []) {
      if (!opened.has(modal.id)) {
        gap(`modal «${modal.id}»`, 'ninguna acción que la prueba pulse lo abre: no se prueban ni él ni sus formularios');
        continue;
      }
      walkTop(modal, (section) => {
        for (const { action } of acts(section)) gap(`«${action.label ?? action.id}» del modal «${modal.id}»`, 'dentro de un modal solo se ejerce el envío de su formulario');
      });
    }

    // Estado de cliente (D8): añadir a una lista suma uno en el badge que la cuenta (y sigue al recargar si se
    // guarda); lo añadido desde otra página se ve en la colección que pinta la lista, y se quita o se vacía en ella.
    const counters = [];
    walkTop(page.spec, (section, tab) => {
      if (tab) return;
      for (const action of section.actions ?? []) {
        const read = action.badge ? readState(model.state, page.module, action.badge) : null;
        if (read && !read.error && read.length && !gated(action, reader({ ...ctx, route: values }))) counters.push({ label: action.label, read });
      }
    }, { tabs: 'first' });
    walkTop(page.spec, (section, tab) => {
      if (tab) return;
      const row = firstRow(model, state, section, values);
      for (const { action, list } of sectionActions(section)) {
        const onRow = list === 'rowActions';
        if (action.kind !== 'add' || readsFormValue(action) || list === 'bulkActions' || (onRow && !row)) continue;
        const change = stateChange(model.state, page.module, action);
        const counter = change && !change.error ? counters.find((c) => sameList(c.read, change.target)) : null;
        if (!counter || gated(action, reader({ ...ctx, route: values, row: onRow ? row : null }))) continue;
        const counted = [{ badge: counter.label, count: 1 }];
        const kept = change.target.state.persist !== 'none';
        add(`«${action.label}» suma uno en «${counter.label}»${kept ? ' y lo recuerda al recargar' : ''}`, [
          { press: action.label, scope: 'page', row: onRow },
          ...confirmSteps(action),
          ...counted,
          ...(kept ? [{ reload: true }, ...counted] : [])
        ]);
      }
    }, { tabs: 'first' });
    walkTop(page.spec, (section, tab) => {
      if (tab || !section.source || !shows(section.visible, reader({ ...ctx, route: values }))) return;
      const list = readState(model.state, page.module, section.source);
      const from = list.error || list.type.type !== 'list' ? null : adderOf(model, list, page);
      if (!from) {
        // Lo añade un formulario o la vista: se entra con una fila ya guardada, y se quita y se vacía.
        const { stored } = list.error || list.type.type !== 'list' || !section.empty ? {} : storedLists(model, page);
        const element = stored?.map(({ value }) => get(value.state, list.path.join('.'))?.[0]).find(Boolean);
        if (!element) return;
        const withRow = { ...ctx.state, values: withElement(ctx.state.values, list, element) };
        for (const { action, list: where } of sectionActions(section)) {
          const change = stateChange(model.state, page.module, action);
          const removes = change?.kind === 'remove' && where === 'rowActions';
          const clears = change?.kind === 'set' && action.value === undefined && where === 'actions';
          if (!change || change.error || !sameList(change.target, list) || (!removes && !clears)) continue;
          if (gated(action, reader({ ...ctx, route: values, row: removes ? element : null, state: withRow }))) continue;
          const emptied = { text: section.empty, scope: 'page' };
          cases.push({
            title: removes ? `«${action.label}» quita la fila guardada` : `«${action.label}» vacía «${section.id}»`,
            signIn,
            mocks: [],
            web: true,
            steps: [{ goto: url }, emptied, { store: stored }, { reload: true }, { gone: section.empty }, { press: action.label, scope: 'page', row: removes }, ...confirmSteps(action), emptied, { reload: true }, emptied]
          });
        }
        return;
      }
      const label = rowLabel(section, from.element);
      const reach = (times) => [
        { goto: from.url },
        ...Array.from({ length: times }, () => from.steps).flat(),
        ...(from.via ? [{ press: from.via.label, badged: Boolean(from.via.badge), scope: 'page' }] : [{ goto: url }]),
        { path: url },
        ...(label ? [section.type === 'table' ? { cell: label } : { text: label, scope: 'page' }] : [])
      ];
      const shown = reach(1);
      cases.push({ title: `lo añadido en «${from.page.id}» se ve en «${section.id}»`, signIn, mocks: [], steps: shown });
      const counted = section.type === 'table' && from.increment ? section.columns?.find((c) => c.field === from.increment && (!c.format || c.format === 'number')) : null;
      if (counted && typeof from.element?.[from.increment] === 'number') {
        cases.push({ title: `añadirlo otra vez suma en «${counted.label ?? counted.field}»`, signIn, mocks: [], steps: [...reach(2), { cell: String(from.element[from.increment] * 2) }] });
      }
      const emptied = section.empty ? [{ text: section.empty, scope: 'page' }] : label ? [{ gone: label }] : [];
      const after = { ...ctx.state, values: withElement(ctx.state.values, list, from.element) };
      for (const { action, list: where } of sectionActions(section)) {
        const change = stateChange(model.state, page.module, action);
        if (!change || change.error || !sameList(change.target, list)) continue;
        const removes = change.kind === 'remove' && where === 'rowActions';
        const clears = change.kind === 'set' && action.value === undefined && where === 'actions';
        if ((!removes && !clears) || gated(action, reader({ ...ctx, route: values, row: removes ? from.element : null, state: after }))) continue;
        cases.push({
          title: removes ? `«${action.label}» quita lo añadido` : `«${action.label}» vacía «${section.id}»`,
          signIn,
          mocks: [],
          steps: [...shown, { press: action.label, scope: 'page', row: removes }, ...confirmSteps(action), ...emptied]
        });
      }
    });

    // Flags (D10): con la flag al revés, la página no existe y lo que la lleva aparece o desaparece.
    const flipped = (id) => {
      const out = new Set(enabled);
      if (out.has(id)) out.delete(id);
      else out.add(id);
      return [...out].sort();
    };
    const state_ = (id) => (enabled.has(id) ? 'apagada' : 'encendida');
    if (own && declared.spec.title) {
      cases.push({ title: `con «${own.id}» ${state_(own.id)} la página no existe`, signIn, mocks: [], features: flipped(own.id), steps: [{ goto: url }, { noHeading: declared.spec.title }] });
    }
    walkTop(declared.spec, (section, tab) => {
      if (tab || !shows(section.visible, reader({ ...ctx, route: values }))) return;
      const feature = featureOf(section);
      const visible = featureShows(section, enabled);
      if (feature && section.title) {
        cases.push({
          title: `con «${feature.id}» ${state_(feature.id)} «${section.id}» ${visible ? 'no se ve' : 'se ve'}`,
          signIn,
          mocks: [],
          features: flipped(feature.id),
          steps: [{ goto: url }, visible ? { gone: section.title } : { text: section.title, scope: 'page' }]
        });
      }
      if (!visible) return;
      for (const { action, list } of sectionActions(section)) {
        const flag = featureOf(action);
        if (!flag || list === 'bulkActions' || gated(action, reader({ ...ctx, route: values }))) continue;
        const shown = !featureShows(action, enabled);
        if (list === 'rowActions' && !firstRow(model, state, section, values)) continue;
        cases.push({
          title: `con «${flag.id}» ${state_(flag.id)} «${action.label}» ${shown ? 'se ve' : 'no se ve'}`,
          signIn,
          mocks: [],
          features: flipped(flag.id),
          steps: [{ goto: url }, shown ? { text: action.label, scope: 'page' } : { gone: action.label }]
        });
      }
    }, { tabs: 'first' });

    // Analítica (D10): entrar registra el evento de la página y el de cada sección visible; pulsar una acción, el suyo.
    const literals = (track, row) => {
      const out = {};
      for (const [key, raw] of Object.entries(track.props)) {
        const expr = parseExpression(raw);
        if (expr.source === 'literal') out[key] = expr.value;
        else if (expr.source === 'route' && values[expr.name] !== undefined) out[key] = values[expr.name];
        else if (expr.source === 'item' && row?.[expr.name] != null && typeof row[expr.name] !== 'object') out[key] = row[expr.name];
      }
      return out;
    };
    const pageTrack = trackOf(page.spec);
    if (pageTrack) add(`entrar registra «${pageTrack.event}»`, [{ tracked: pageTrack.event, props: literals(pageTrack, null) }]);
    walkTop(page.spec, (section, tab) => {
      if (tab || !shows(section.visible, reader({ ...ctx, route: values }))) return;
      const sectionTrack = trackOf(section);
      if (sectionTrack) add(`«${section.id}» registra «${sectionTrack.event}» al verse`, [{ tracked: sectionTrack.event, props: literals(sectionTrack, null) }]);
      const row = firstRow(model, state, section, values);
      for (const { action, list } of sectionActions(section)) {
        const track = trackOf(action);
        const onRow = list === 'rowActions';
        if (!track || list === 'bulkActions' || ['link', 'submit'].includes(action.kind) || (onRow && !row)) continue;
        if (gated(action, reader({ ...ctx, route: values, row: onRow ? row : null }))) continue;
        add(`«${action.label}» registra «${track.event}»`, [{ press: action.label, scope: 'page', row: onRow }, { tracked: track.event, props: literals(track, onRow ? row : null) }]);
      }
    }, { tabs: 'first' });

    if (pageFeatures) for (const c of cases) c.features ??= pageFeatures;
    // Las flags con las que existe la página: las capturas y la puerta de fidelidad la abren igual (sin ellas, una página
    // con su flag apagada por defecto sería «no encontrada»).
    plans.push({ page: page.id, module: page.module, name: page.name, url, features: pageFeatures, cases, gaps });
  }
  return plans;
}

// ── Emisión: Playwright ─────────────────────────────────────────────────────────────────────

const q = (text) => JSON.stringify(text);
const sectionCode = (id) => `page.locator(${q(`[data-feel-section="${id}"]`)})`;
/** Dónde se busca: la página, una de sus secciones o el diálogo y, dentro, la fila de un repeater (`within`). */
const scopeOf = (step) => {
  const base = step.scope === 'dialog' ? 'dialog(page)' : step.section ? sectionCode(step.section) : 'page';
  return step.within ? `group(${base}, ${q(step.within)})` : base;
};

/**
 * Un paso como código de Playwright. Un dialecto (el de un generador cuyas vistas no son las de la web: tarjetas en
 * lugar de tablas, hojas en lugar de `<select>`) puede escribirlo a su modo: `dialect.step(step, scope)` devuelve el
 * código, `null` si el paso no tiene sentido en su plataforma (se omite) o `undefined` para el de siempre. `scope` es
 * la expresión de dónde se busca (la página, el diálogo o la fila de un repeater).
 */
function stepCode(step, dialect = null, served = null) {
  const own = dialect?.step?.(step, scopeOf(step));
  if (own !== undefined) return own;
  if (step.pickFilter) return `await pickFilter(page, ${q(step.pickFilter)}, ${q(step.option)}, ${q(step.query)}, labels.search${step.section ? `, ${sectionCode(step.section)}` : ''});\n    await expect.poll(() => new URL(page.url()).searchParams.get(${q(step.query)})?.split(',')).toContain(${q(step.value)});${(step.others ?? []).map((other) => `\n    expect(new URL(page.url()).searchParams.has(${q(other)}), 'the filter of another section').toBe(false);`).join('')}`;
  if (step.store) return `await page.evaluate((stored) => stored.forEach(({ area, key, value }) => window[area].setItem(key, JSON.stringify(value))), ${JSON.stringify(step.store).replace(/"(localStorage|sessionStorage)"/g, '"$1" as const')});`;
  if (step.goto) return `await page.goto(${q(step.goto)});\n    await ready(page);`;
  if (step.noHeading) return `await expect(page.getByRole('heading', { level: 1, name: ${q(step.noHeading)} })).toHaveCount(0);`;
  if (step.tracked) {
    const props = Object.keys(step.props ?? {}).length ? `, props: expect.objectContaining(${q(step.props)})` : '';
    return `await expect.poll(() => tracked(page)).toContainEqual(expect.objectContaining({ event: ${q(step.tracked)}${props} }));`;
  }
  if (step.heading) return `await expect(page.getByRole('heading', { level: 1, name: ${q(step.heading)} })).toBeVisible();`;
  if (step.columnheader) return `await expect(page.getByRole('columnheader', { name: ${q(step.columnheader)}, exact: true }).filter({ visible: true }).first()).toBeVisible();`;
  if (step.cell) return `await expect(page.getByRole('cell', { name: ${q(step.cell)}, exact: true }).filter({ visible: true }).first()).toBeVisible();`;
  if (step.field) return `await expect(field(${scopeOf(step)}, ${q(step.field)})).toBeVisible();`;
  if (step.offers) return `await offers(field(${scopeOf(step)}, ${q(step.offers)}), ${q(step.options)}${step.chosen ? `, ${q(step.chosen)}` : ''});`;
  if (step.tab) return `await expect(page.getByRole('tab', { name: ${q(step.tab)}, exact: true })).toBeVisible();`;
  if (step.selectTab) {
    return `await page.getByRole('tab', { name: ${q(step.selectTab)}, exact: true }).click();
    await expect(page.getByRole('tab', { name: ${q(step.selectTab)}, exact: true })).toHaveAttribute('aria-selected', 'true');`;
  }
  if (step.action) return `await expect(action(${scopeOf(step)}, ${q(step.action)})).toBeVisible();`;
  if (step.press && step.ifEnabled) return `const sends = !(await isOff(action(${scopeOf(step)}, ${q(step.press)})));\n    if (sends) await action(${scopeOf(step)}, ${q(step.press)}).click();`;
  if (step.press) {
    const button = `${step.badged ? 'badged' : 'action'}(${scopeOf(step)}, ${q(step.press)})`;
    return step.key ? `await ${button}.press('Enter');` : `await ${button}.${step.twice ? 'dblclick' : 'click'}();`;
  }
  // Uso real de una app (P4).
  if (step.enter) return `await page.goto(${q(step.enter)}, { waitUntil: 'commit' });`;
  if (step.loading) return "await expect(page.getByRole('status').or(page.locator('[aria-busy=\"true\"]')).filter({ visible: true }).first()).toBeVisible();";
  if (step.mock) return `await mocks.scenario(${q(step.mock)});`;
  if (step.once) return `await ready(page);\n    expect(await mocks.count(${q(step.once.method)}, ${q(step.once.path)})).toBe(1);`;
  if (step.asks) return `const asked = page.waitForRequest((request) => new RegExp(${q(pathPattern(step.asks, served))}).test(new URL(request.url()).pathname));\n    ${stepCode(step.during, dialect, served)}\n    await asked;`;
  if (step.wait) return `await page.waitForTimeout(${step.wait});`;
  if (step.searched) return `await expect(page.getByRole('searchbox', { name: ${step.label ? q(step.label) : 'labels.search'}, exact: true })).toHaveValue(${q(step.searched)});`;
  if (step.short) return 'await page.setViewportSize({ width: 1280, height: 400 });';
  if (step.atTop) return 'await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);';
  if (step.forward) return 'await page.goForward();';
  if (step.escape) return "await page.keyboard.press('Escape');";
  if (step.enterIn) return `await field(${scopeOf(step)}, ${q(step.enterIn)}).press('Enter');`;
  if (step.focusInside) return "await expect(dialog(page).locator(':focus')).toHaveCount(1);";
  if (step.focusedAction) return `await expect(action(page, ${q(step.focusedAction)})).toBeFocused();`;
  if (step.focusedField) return `${step.ifSent ? 'if (sends) ' : ''}await expect(field(${scopeOf(step)}, ${q(step.focusedField)})).toBeFocused();`;
  if (step.badge) return `await expect(badged(${scopeOf(step)}, ${q(step.badge)}, ${step.count})).toBeVisible();`;
  if (step.fill) {
    const field = `field(${scopeOf(step)}, ${q(step.fill)})`;
    if (step.kind === 'select') return `await chooseFirst(${field});`;
    if (step.kind === 'next') return `await chooseNext(${field});`;
    if (step.kind === 'option') return `await ${field}.selectOption(${q(step.value)});`;
    if (step.kind === 'check') return `await ${field}.check();`;
    if (step.kind === 'search') return `await pickOption(${field});`;
    // Un archivo: se elige y se espera a que esté listo (subido, si se sube aparte): entonces se ve su nombre.
    if (step.kind === 'file') {
      return `await ${field}.setInputFiles({ name: ${q(step.value)}, mimeType: ${q(mimeOf(step.value))}, buffer: Buffer.from('feel') });\n    await expect(${scopeOf(step)}.getByText(${q(step.value)}, { exact: true })).toBeVisible();`;
    }
    if (step.kind === 'range') return `await ${field}.fill(${q(step.value)});\n    await field(${scopeOf(step)}, \`\${${q(step.fill)}} \${labels.until}\`).fill(${q(step.to)});`;
    return `await ${field}.fill(${q(step.value)});${step.submit ? `\n    await ${field}.press('Enter');` : ''}`;
  }
  if (step.sortBy) return `await page.getByRole('columnheader', { name: ${q(step.sortBy)}, exact: true }).getByRole('button').click();`;
  if (step.sorted) {
    return `await expect(page.getByRole('columnheader', { name: ${q(step.sorted)}, exact: true })).toHaveAttribute('aria-sort', ${q(step.direction === 'desc' ? 'descending' : 'ascending')});`;
  }
  if (step.firstRow) return `await expect(page.getByRole('row').nth(1)).toContainText(${q(step.firstRow)});`;
  if (step.search !== undefined) {
    const box = `page.getByRole('searchbox', { name: ${step.label ? q(step.label) : 'labels.search'}, exact: true })`;
    return `await ${box}.fill(${q(step.search)});${step.submit ? `\n    await ${box}.press('Enter');` : ''}`;
  }
  if (step.back) return `await page.goBack();`;
  if (step.offline) return `await page.context().setOffline(true);`;
  if (step.online) return `await page.context().setOffline(false);`;
  if ('offlineNotice' in step) {
    const notice = `page.getByRole('alert').filter({ hasText: ${step.offlineNotice ? q(step.offlineNotice) : 'labels.offline'} })`;
    return step.gone ? `await expect(${notice}).toHaveCount(0);` : `await expect(${notice}.first()).toBeVisible();`;
  }
  if (step.chooseLocale) return `await chooseLocale(page, ${q(step.chooseLocale)});`;
  if (step.lang) return `await expect(page.locator('html')).toHaveAttribute('lang', ${q(step.lang)});`;
  if (step.reload) return `await page.reload();
    await ready(page);`;
  if (step.clock) return `await page.clock.install();`;
  if (step.refetch) {
    // La lectura otra vez: tras el intervalo (el reloj salta) o tras un evento del servidor.
    const pattern = pathPattern(step.refetch, served);
    const trigger = step.tick ? `await page.clock.fastForward(${step.tick});` : `await mocks.emit(${q(step.emit)}, ${q(step.event)});`;
    return `const refetched = page.waitForRequest((request) => request.method() === 'GET' && new RegExp(${q(pattern)}).test(new URL(request.url()).pathname));
    ${trigger}
    await refetched;`;
  }
  if (step.arrowTabs) {
    const tab = (name) => `page.getByRole('tab', { name: ${q(name)}, exact: true })`;
    const [first, ...rest] = step.arrowTabs;
    return [`await ${tab(first)}.focus();`, ...rest.flatMap((name) => ["await page.keyboard.press('ArrowRight');", `await expect(${tab(name)}).toHaveAttribute('aria-selected', 'true');`])].join('\n    ');
  }
  if (step.tabSelected) return `await expect(page.getByRole('tab', { name: ${q(step.tabSelected)}, exact: true })).toHaveAttribute('aria-selected', 'true');`;
  if (step.title !== undefined) return `await expect(page).toHaveTitle(${q(step.title)});`;
  if (step.crumb) return `await expect(page.getByRole('navigation', { name: labels.breadcrumbs }).getByText(${q(step.crumb)}, { exact: true })).toBeVisible();`;
  if (step.openCrumb) return `await page.getByRole('navigation', { name: labels.breadcrumbs }).getByRole('link', { name: ${q(step.openCrumb)}, exact: true }).click();`;
  if (step.selectRow) return `await page.getByRole('row').filter({ hasText: ${q(step.selectRow)} }).first().getByRole('checkbox').check();`;
  if (step.download) {
    return `const downloaded = page.waitForEvent('download');
    await action(page, ${q(step.download)}).click();
    expect((await downloaded).suggestedFilename()).toBe(${q(step.file)});`;
  }
  if (step.columnsMenu) return `await page.getByRole('button', { name: labels.columns, exact: true }).click();`;
  if (step.toggleColumn) return `await page.getByRole('checkbox', { name: ${q(step.toggleColumn)}, exact: true }).click();`;
  if (step.noColumnheader) return `await expect(page.getByRole('columnheader', { name: ${q(step.noColumnheader)}, exact: true })).toHaveCount(0);`;
  if (step.nextPage) return `await action(page, labels.next).click();`;
  if (step.scrollEnd) return `await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));`;
  // Con el título sin dibujar, lo que se pulsa es el enlace que cubre el elemento.
  if (step.openRow && step.hidden) return `await page.getByRole('link', { name: ${q(step.openRow)}, exact: true }).first().click();`;
  if (step.openRow) return `await page.getByText(${q(step.openRow)}, { exact: true }).filter({ visible: true }).first().click();`;
  if (step.nextStep) return `await action(${scopeOf(step)}, labels.next).click();`;
  if (step.clear) return `await field(${scopeOf(step)}, ${q(step.clear)}).fill('');`;
  if (step.addRow) return `await group(${scopeOf(step)}, ${q(step.addRow)}).getByRole('button', { name: labels.add, exact: true }).click();`;
  if (step.removeRow) return `await group(${scopeOf(step)}, ${q(step.removeRow)}).getByRole('button', { name: labels.remove, exact: true }).click();`;
  if (step.group) return `await expect(group(${scopeOf(step)}, ${q(step.group)})).toBeVisible();`;
  if (step.noGroup) return `await expect(group(${scopeOf(step)}, ${q(step.noGroup)})).toHaveCount(0);`;
  if (step.text !== undefined) return `await expect(${scopeOf(step)}.getByText(${q(step.text)}, { exact: true }).filter({ visible: true }).first()).toBeVisible();`;
  if (step.path) return `await expect.poll(() => new URL(page.url()).pathname).toBe(${q(step.path)});`;
  if (step.notPath) return `await expect.poll(() => new URL(page.url()).pathname).not.toBe(${q(step.notPath)});`;
  if (step.query) return `await expect.poll(() => new URL(page.url()).searchParams.has(${q(step.query)})).toBe(true);`;
  if (step.sent) return `await expect.poll(() => mocks.sent(${q(step.sent.method)}, ${q(step.sent.path)})).toBe(true);`;
  if ('toast' in step) return step.toast ? `await expect(toast(page, ${q(step.toast)})).toBeVisible();` : `await expect(toast(page)).toBeVisible();`;
  if ('alert' in step) {
    const where = scopeOf(step);
    return step.alert
      ? `await expect(${where}.getByRole('alert').filter({ hasText: ${q(step.alert)} }).filter({ visible: true }).first()).toBeVisible();`
      : `await expect(${where}.getByRole('alert').filter({ visible: true }).first()).toBeVisible();`;
  }
  if ('dialog' in step) {
    return step.dialog
      ? `await expect(page.getByRole('dialog', { name: ${q(step.dialog)} })).toBeVisible();`
      : `await expect(dialog(page)).toBeVisible();`;
  }
  if (step.dialogClosed) return `await expect(page.getByRole('dialog')).toBeHidden();`;
  if (step.gone) return `await expect(page.getByText(${q(step.gone)}, { exact: true })).toHaveCount(0);`;
  if (step.hiddenField) return `await expect(field(${scopeOf(step)}, ${q(step.hiddenField)})).toHaveCount(0);`;
  if (step.disabledField) return `await expect(field(${scopeOf(step)}, ${q(step.disabledField)})).toBeDisabled();`;
  if (step.enabledField) return `await expect(field(${scopeOf(step)}, ${q(step.enabledField)})).toBeEnabled();`;
  if (step.kept) return `await expect(field(${scopeOf(step)}, ${q(step.kept)})).toHaveValue(${q(step.value)});`;
  if (step.emptyField) return `await expect(field(${scopeOf(step)}, ${q(step.emptyField)})).toHaveValue('');`;
  if (step.invalid && step.ifSent) return `if (sends) await expect(field(${scopeOf(step)}, ${q(step.invalid)})).toHaveAttribute('aria-invalid', 'true');`;
  if (step.invalid) return `await expect(field(${scopeOf(step)}, ${q(step.invalid)})).toHaveAttribute('aria-invalid', 'true');`;
  if ('confirm' in step) {
    const asked = step.dialogTitle ? `page.getByRole('dialog', { name: ${q(step.dialogTitle)} })` : 'dialog(page)';
    const text = step.confirm ? `\n    await expect(${asked}.getByText(${q(step.confirm)})).toBeVisible();` : '';
    return `await expect(${asked}).toBeVisible();${text}\n    await ${asked}.getByRole('button', { name: ${step.button ? q(step.button) : 'labels.confirm'}, exact: true }).${step.twice ? 'dblclick' : 'click'}();`;
  }
  throw new Error(`paso de aceptación desconocido: ${JSON.stringify(step)}`);
}

/** La ruta de una operación como expresión regular de la petición del navegador. */
const pathPattern = (path, served) =>
  `^${served?.api ?? ''}${path
    .split('/')
    .map((segment) => (/^\{[^}]+\}$/.test(segment) ? '[^/]+' : segment.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))
    .join('/')}$`;

/** Entrar con una sesión: los permisos solo si los hay (el adaptador los toma como opcionales). */
const signInCode = (session) => `await signIn(page, ${q(session.roles)}${session.permissions.length ? `, ${q(session.permissions)}` : ''});`;

function caseCode(c, dialect = null, served = null) {
  const setup = [
    ...(c.features ? [`await features(page, ${q(c.features)});`] : []),
    ...(c.steps.some((s) => s.tracked) ? ['await recordTracking(page);'] : []),
    ...c.mocks.map((m) => `await mocks.scenario(${q(m)});`),
    ...(c.session ? [`await mocks.session(${q(c.session)});`] : []),
    ...(c.signIn ? [signInCode(c.signIn)] : [])
  ];
  const steps = c.steps.filter((step) => !dialect || !step.web).map((step) => stepCode(step, dialect, served)).filter((code) => code !== null);
  const body = [...setup, ...steps].map((line) => `    ${line}`).join('\n');
  return `  test(${q(c.title)}, async ({ page }) => {\n${body}\n  });`;
}

/**
 * Los casos de una página que valen en la plataforma del dialecto (`dialect.skipCase`: los que no tienen equivalente). `web`: los de
 * uso real en un navegador (P4); `client`, solo de una app que lee desde él, no de una que espera a los datos para servir la página.
 */
const casesOf = (plan, dialect, served = null) => plan.cases.filter((c) => !(c.web && dialect) && !(c.web === 'client' && served) && !dialect?.skipCase?.(c));

/** Cómo se abre un modal desde su página ya cargada (screensPlan) y se espera a que acabe de cargar. */
const openCode = (open) => {
  const box = open.dialog ? `page.getByRole('dialog', { name: ${q(open.dialog)} })` : 'dialog(page)';
  return [
    ...(open.goto ? [] : [`await action(page, ${q(open.press)}).click();`]),
    `await expect(${box}).toBeVisible();`,
    // Su contenido puede seguir cargando (un chunk perezoso, una consulta suspendida): se espera a que acabe.
    `await ${box}.getByRole('status').first().waitFor({ state: 'detached', timeout: 10_000 }).catch(() => undefined);`
  ];
};

/** La puerta de estructura de una página y de cada modal que se sabe abrir: armados como el plano (structure.js). */
function structureCases(model, page, screens) {
  const { modals, ...plan } = pageStructure(model, page);
  const screen = screens.find((s) => s.id === page.id);
  const enter = (url) => [
    ...(screen.features ? [`await features(page, ${q(screen.features)});`] : []),
    ...(screen.signIn ? [signInCode(screen.signIn)] : []),
    `await page.goto(${q(url)});`,
    'await ready(page);'
  ];
  const code = (title, lines) => `  test(${q(title)}, async ({ page }) => {\n${lines.map((l) => `    ${l}`).join('\n')}\n  });`;
  return [
    code('está armada como el plano', [...enter(screen.url), `await pageAsPlanned(page, ${q(plan)});`]),
    ...structureModals(model, page, screens).map(({ modal, screen: { open } }) =>
      code(`el modal «${modal.id}» está armado como el plano`, [...enter(open.goto ?? screen.url), ...openCode(open), `await sectionsAsPlanned(page, dialog(page), ${q(modals[modal.id])});`])
    )
  ];
}

function pageTest(plan, header, dialect = null, structure = [], served = null) {
  const cases = [...casesOf(plan, dialect, served).map((c) => caseCode(c, dialect, served)), ...structure].join('\n\n');
  // Solo lo que se usa: el lint del proyecto no admite imports muertos. El dialecto suma lo que exporta su adaptador.
  const used = (names) => names.filter((name) => new RegExp(`\\b${name}[.(]`).test(cases));
  const adapter = used(['chooseLocale', 'labels', 'ready', 'signIn', ...(dialect?.adapter ?? [])]).sort();
  const helpers = ['mocks', ...used(['action', 'badged', 'chooseFirst', 'chooseNext', 'dialog', 'features', 'field', 'group', 'isOff', 'offers', 'pageAsPlanned', 'pickFilter', 'pickOption', 'recordTracking', 'sectionsAsPlanned', 'toast', 'tracked'])].sort();
  return `${header}// Acceptance of page "${plan.page}", derived from its spec: the views must satisfy it as they are.
import { expect, test } from '@playwright/test';
${adapter.length ? `import { ${adapter.join(', ')} } from '../adapter';\n` : ''}import { ${helpers.join(', ')} } from '../feel.gen';

test.describe(${q(plan.page)}, () => {
  test.beforeEach(async () => {
    await mocks.reset();
  });

${cases}
});
`;
}

function supportFile(header, { auth = false, app = null, features = false, tracking = false, served = null } = {}) {
  // Una app servida decide sus flags en el servidor, por petición: van en una cookie; si no, en el almacenamiento.
  const setFlags = served
    ? `await page.context().addCookies([{ name: ${q(featuresStorageKey(app))}, value: ids.join('.'), url: ${q(served.origin)} }]);`
    : `await page.addInitScript((value) => localStorage.setItem(${q(featuresStorageKey(app))}, value), JSON.stringify(ids));`;
  const flags = features
    ? `

/** The feature flags on for this test, set before the app loads (they win over the build's). */
export async function features(page: Page, ids: string[]) {
  ${setFlags}
}`
    : '';
  const events = tracking
    ? `

/** Records what the app tracks (each event is a ${TRACK_EVENT} CustomEvent on window), from before it loads. */
export async function recordTracking(page: Page) {
  await page.addInitScript((name) => {
    const store = window as unknown as { __feelTracked: unknown[] };
    store.__feelTracked = [];
    window.addEventListener(name, (event) => store.__feelTracked.push((event as CustomEvent).detail));
  }, ${q(TRACK_EVENT)});
}

/** The events tracked so far: { event, props }. */
export const tracked = (page: Page) => page.evaluate(() => (window as unknown as { __feelTracked?: unknown[] }).__feelTracked ?? []);`
    : '';
  const session = auth
    ? `
  /** The user the mock server answers for the session (sign-in and me), without signing in. */
  async session(user: { roles: string[]; permissions: string[] }) {
    await fetch(\`\${MOCKS_URL}/__feel/session\`, { method: 'POST', body: JSON.stringify(user) });
  },`
    : '';
  return `${header}// Helpers of the acceptance tests: roles and texts only, never the markup of a framework.
import { expect, type Locator, type Page } from '@playwright/test';
import { MOCKS_URL } from './adapter';

/** The stateful mock server: reset before each test, force an operation's state. */
export const mocks = {
  async reset() {
    await fetch(\`\${MOCKS_URL}/__feel/reset\`, { method: 'POST' });
  },
  async scenario(scenario: { operation: string; status?: number; empty?: boolean; times?: number; delay?: number | number[] }) {
    await fetch(\`\${MOCKS_URL}/__feel/scenario\`, { method: 'POST', body: JSON.stringify(scenario) });
  },
  /** An event on a server-sent event stream: the app hears it when it reconnects (within a second). */
  async emit(path: string, event = 'message') {
    await fetch(\`\${MOCKS_URL}/__feel/emit\`, { method: 'POST', body: JSON.stringify({ path, event }) });
  },
  /** Whether the app sent this operation since the last reset ('POST', '/offers/{id}'): an outcome nothing shows. */
  async sent(method: string, path: string) {
    return (await mocks.count(method, path)) > 0;
  },
  /** How many times the app has sent this operation since the last reset. */
  async count(method: string, path: string) {
    const requests: string[] = await (await fetch(\`\${MOCKS_URL}/__feel/requests\`)).json();
    const pattern = new RegExp(\`^\${method} (?:/[^ ]*)?\${path.replace(/\\{[^}]+\\}/g, '[^/]+')}$\`);
    return requests.filter((request) => pattern.test(request)).length;
  },${session}
};

/** A button or a link with this exact text (the first one: row actions act on the first row). */
export const action = (scope: Page | Locator, name: string) =>
  scope
    .getByRole('button', { name, exact: true })
    .or(scope.getByRole('link', { name, exact: true }))
    .filter({ visible: true })
    .first();

/** This text, escaped to go inside a regular expression. */
const escaped = (text: string) => text.replace(/[.*+?^\${}()|[\\]\\\\]/g, '\\\\$&');

/** This text as a name, without the trailing required mark (" *"). */
const named = (label: string) => new RegExp(\`^\${escaped(label)}\\\\s*\\\\*?$\`);

/** A button or a link with a badge: its label and then the count, if it is not 0 (\`count\`: exactly this one). */
export const badged = (scope: Page | Locator, label: string, count?: number) => {
  const name = new RegExp(\`^\${escaped(label)}\${count === undefined ? '(\\\\s*\\\\d+)?' : \`\\\\s*\${count}\`}$\`);
  return scope.getByRole('button', { name }).or(scope.getByRole('link', { name })).filter({ visible: true }).first();
};

/** The header and the menus may name a button like a field (what opens a submenu): it is not the field. */
const NOT_CHROME = ':not(summary, [data-feel-region]:not(:has([data-feel-section])) button)';

/** The visible control labelled with this text. */
export const field = (scope: Page | Locator, label: string) => scope.getByLabel(named(label)).and(scope.locator(NOT_CHROME)).filter({ visible: true }).first();

/** The visible group (fieldset) with this name: a group or repeater field, or a row of a repeater ("Variants 1"). */
export const group = (scope: Page | Locator, label: string) =>
  scope.getByRole('group', { name: named(label) }).filter({ visible: true }).first();

/** Picks the first option of a combobox: the ones it lists when focused or, if it searches, those it finds for a letter. */
export async function pickOption(combobox: Locator) {
  const option = combobox.page().getByRole('option').filter({ visible: true }).first();
  await combobox.click();
  if (!(await option.isVisible())) await combobox.fill('a');
  await option.click();
}

/** The open dialog. */
export const dialog = (page: Page) => page.getByRole('dialog').last();

/** A toast: role=status on success, role=alert on error. */
export const toast = (page: Page, text?: string) => {
  const any = page.getByRole('status').or(page.getByRole('alert'));
  return (text ? any.filter({ hasText: text }) : any).first();
};

/** The real options of a select (skipping an empty placeholder), once at least \`count\` have loaded. */
async function realOptions(select: Locator, count: number) {
  const read = () => select.locator('option').evaluateAll((options) => options.map((o) => (o as HTMLOptionElement).value).filter(Boolean));
  await expect.poll(async () => (await read()).length).toBeGreaterThanOrEqual(count);
  return read();
}

/** A radio group (role radiogroup, named by its label) instead of a select box. */
const isRadioGroup = async (control: Locator) => (await control.getAttribute('role')) === 'radiogroup';

/**
 * A select offers these options and, with \`chosen\`, starts with that one. A native select holds its options and
 * its value; any other control (a combobox with its own list) shows them when it is opened, the chosen one selected.
 */
export async function offers(control: Locator, names: string[], chosen?: { value: string; label: string | null }) {
  if (await control.evaluate((el) => el.tagName === 'SELECT')) {
    for (const name of names) await expect(control.getByRole('option', { name, exact: true })).toBeAttached();
    if (chosen) await expect(control).toHaveValue(chosen.value);
    return;
  }
  const page = control.page();
  await control.click();
  for (const name of names) await expect(page.getByRole('option').filter({ hasText: name, visible: true }).first()).toBeVisible();
  if (chosen?.label) await expect(page.getByRole('option', { selected: true }).filter({ hasText: chosen.label, visible: true }).first()).toBeVisible();
  await page.keyboard.press('Escape');
}

/** Ticks a box or a radio; one the design draws with its label (its input is hidden to the eye) is ticked with the keyboard. */
async function tick(control: Locator) {
  if (await control.evaluate((el) => el.getBoundingClientRect().width > 4)) return control.click();
  await control.focus();
  await control.press('Space');
}

/** Picks the first real option of a select (or radio group), waiting for options that load from an operation. */
export async function chooseFirst(select: Locator) {
  if (await isRadioGroup(select)) return tick(select.getByRole('radio').first());
  const [first] = await realOptions(select, 1);
  if (first !== undefined) await select.selectOption(first);
}

/** Whether a button cannot be pressed now. */
export async function isOff(button: Locator) {
  return (await button.isDisabled()) || (await button.getAttribute('aria-disabled')) === 'true';
}

/** Picks an option of a filter, however it is drawn (a select, boxes, a menu) and applied (on the spot or with its button). */
export async function pickFilter(page: Page, label: string, option: string, key: string, apply: string, scope: Page | Locator = page) {
  const native = scope.getByRole('combobox', { name: named(label) }).or(scope.getByRole('listbox', { name: named(label) })).and(page.locator('select')).filter({ visible: true });
  if (await native.count()) await native.first().selectOption({ label: option });
  else {
    const roles = ['checkbox', 'radio', 'option', 'menuitemradio', 'menuitemcheckbox', 'switch', 'tab'] as const;
    const choice = roles.map((role) => scope.getByRole(role, { name: option, exact: true })).reduce((all, one) => all.or(one)).filter({ visible: true }).first();
    // Folded: what opens it is named like the filter or shows its current value.
    if (!(await choice.isVisible())) await field(scope, label).or(scope.locator(scope === page ? 'main summary, main button' : 'summary, button').filter({ hasText: label, visible: true })).first().click();
    await tick(choice);
  }
  const send = action(scope, apply);
  if (!new URL(page.url()).searchParams.has(key) && (await send.isVisible())) await send.click();
}

/** Picks a real option other than the current one (to change a select that others depend on). */
export async function chooseNext(select: Locator) {
  if (await isRadioGroup(select)) {
    const radios = select.getByRole('radio');
    for (const radio of await radios.all()) if (!(await radio.isChecked())) return tick(radio);
    return;
  }
  const current = await select.inputValue();
  const next = (await realOptions(select, 2)).find((value) => value !== current);
  if (next !== undefined) await select.selectOption(next);
}${flags}${events}
`;
}

/** Cómo lee la prueba del movimiento lo que se anima al cambiar de página, dentro del mismo documento y entre dos. */
const TRANSITIONS = `    const start = document.startViewTransition.bind(document);
    // Read when the transition is ready, not frame by frame: a busy computer can skip a whole one.
    document.startViewTransition = (...args: Parameters<typeof start>) => {
      const transition = start(...args);
      const look = () => {
        for (const animation of document.getAnimations()) {
          const name = animation instanceof CSSAnimation ? animation.animationName : '';
          if (name.startsWith('feel-')) seen.set(name, Number(animation.effect?.getComputedTiming().endTime));
        }
      };
      transition.ready.then(look, () => undefined);
      return transition;
    };`;
const SERVED_TRANSITIONS = `    // Another page is another document: its transition arrives in pagereveal, already in the new one.
    window.addEventListener('pagereveal', (event) => {
      const { viewTransition } = event as unknown as { viewTransition: ViewTransition | null };
      const look = () => {
        for (const animation of document.getAnimations()) {
          const name = animation instanceof CSSAnimation ? animation.animationName : '';
          if (name.startsWith('feel-')) seen.set(name, Number(animation.effect?.getComputedTiming().endTime));
        }
      };
      viewTransition?.ready.then(look, () => undefined);
    });`;

/** La prueba del movimiento declarado: navegar anima poco y breve, y nada con la preferencia de menos movimiento. */
function motionTest(model, header, served = null) {
  const journey = motionJourney(model);
  if (!journey) return [];
  const q = JSON.stringify;
  // En una app servida la otra página es otro documento: su transición llega en `pagereveal`, no en startViewTransition.
  const watch = served ? SERVED_TRANSITIONS : TRANSITIONS;
  const content = `${header}// Motion of the design (motion): brief, and none for who asked their system for less.
import { expect, test, type Page } from '@playwright/test';
import { ready } from './adapter';
import { mocks } from './feel.gen';

/** Goes from one page to another with the menu; returns a reader of what the app has animated since. */
async function navigate(page: Page) {
  await page.addInitScript(() => {
    const seen = new Map<string, number>();
${watch}
    Object.assign(window, { feelMotion: () => [...seen] });
  });
  await page.goto(${q(journey.from)});
  await ready(page);
  await page.getByRole('link', { name: ${q(journey.label)}, exact: true }).first().click();
  await expect(page).toHaveURL((url) => url.pathname === ${q(journey.to)});
  await ready(page);
  return () => page.evaluate(() => (window as unknown as { feelMotion: () => [string, number][] }).feelMotion());
}

test.describe('motion', () => {
  test.beforeEach(async () => {
    await mocks.reset();
  });

  test('la página entra animada y en menos de medio segundo', async ({ page }) => {
    const seen = await navigate(page);
    await expect.poll(async () => (await seen()).map(([name]) => name)).toContain('feel-${journey.enter}-in');
    for (const [name, duration] of await seen()) expect(duration, name).toBeLessThan(500);
  });

  test('con movimiento reducido no se anima nada', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const seen = await navigate(page);
    // Nothing to wait for: longer than any transition takes to start.
    await page.waitForTimeout(500);
    expect(await seen()).toEqual([]);
  });
});
`;
  return [{ path: `${ACCEPT_DIR}/motion.accept.gen.ts`, content }];
}

/**
 * Archivos de aceptación de un generador, sin cabecera de propiedad propia: `header` es el comentario
 * @generated del generador (JSON no lleva). El generador añade `accept/adapter.ts` y su configuración. `dialect`:
 * cómo se escriben los pasos en una plataforma cuyas vistas no son las de la web (ver `stepCode`), qué casos no
 * tienen equivalente en ella (`skipCase`), qué más exporta su adaptador (`adapter`) y el ancho de sus capturas
 * (`screenWidth`). Sin él, la web de siempre. `served` ({ api, origin }): la app se sirve página a página desde un
 * servidor propio, que pide a la API por el navegador bajo el prefijo `api`; `origin` es su dirección en las pruebas.
 */
export function acceptanceFiles(model, { header = '', dialect = null, served = null } = {}) {
  const plans = acceptancePlan(model);
  const width = dialect?.screenWidth ?? DEFAULT_SCREEN_WIDTH;
  const server = fs.readFileSync(path.join(here, 'mock-server.js'), 'utf8');
  const screens = screensPlan(model, plans);
  return [
    {
      path: `${ACCEPT_DIR}/feel.gen.ts`,
      content: supportFile(header, {
        auth: Boolean(model.auth?.signIn),
        app: model.name,
        features: plans.some((plan) => plan.cases.some((c) => c.features)),
        tracking: plans.some((plan) => plan.cases.some((c) => c.steps.some((s) => s.tracked))),
        served
      }) + (dialect ? '' : STRUCTURE_SUPPORT)
    },
    { path: `${ACCEPT_DIR}/mock-server.mjs`, content: `${header}${server}` },
    { path: `${ACCEPT_DIR}/mocks.gen.json`, content: `${JSON.stringify(mockData(model), null, 2)}\n` },
    ...plans
      .filter((plan) => !dialect || casesOf(plan, dialect).length > 0)
      .map((plan) => ({ path: `${ACCEPT_DIR}/${plan.module}/${plan.name}.accept.gen.ts`, content: pageTest(plan, header, dialect, dialect ? [] : structureCases(model, model.page(plan.page), screens), served) })),
    // Lo que declaran las regiones de los layouts (D20).
    ...(dialect ? [] : layoutTests(model, { header, screens, signInCode, rowsOf: (ref, query) => responseRows(sectionBody(model, createMockState(mockData(model)), { operation: ref, params: query }, {})) })),
    // El movimiento (D19) se dibuja en la web con las anclas del plano: una plataforma con otro dialecto tiene el suyo.
    ...(dialect ? [] : motionTest(model, header, served)),
    { path: `${ACCEPT_DIR}/design-screens.gen.ts`, content: screensTest(screens, header, width) },
    { path: `${ACCEPT_DIR}/design-screens.gen.json`, content: `${JSON.stringify(screensIndex(model, screens, width), null, 2)}\n` },
    // La puerta de fidelidad mide el DOM de la web: una plataforma con otro dialecto no la lleva (aún).
    ...(dialect ? [] : fidelityFiles(model, { header, screens, served }))
  ];
}

// ── Capturas para la revisión de diseño (I9) ───────────────────────────────────────────────
//
// La fidelidad a Figma no se decide con píxeles (Figma enseña datos de ejemplo y la app los del mock):
// la juzga un agente distinto del que compone, que compara la captura de cada pantalla con la del
// frame. Aquí solo se producen las capturas, al ancho del frame (FEEL_SCREEN_WIDTH), con los mismos
// datos y la misma sesión que la aceptación, y el índice unidad → frame → captura.

export const SCREENS_DIR = `${ACCEPT_DIR}/design-screens`;
/** Ancho de las capturas si no se pide otro (FEEL_SCREEN_WIDTH): el de un escritorio; un dialecto móvil da el suyo. */
const DEFAULT_SCREEN_WIDTH = 1440;

/** Pantallas a capturar: cada página y cada modal abierto desde ella. */
export function screensPlan(model, plans = acceptancePlan(model)) {
  const screens = [];
  for (const plan of plans) {
    const page = model.page(plan.page);
    const signIn = sessionFor(page);
    const features = plan.features ?? null;
    screens.push({ id: plan.page, module: plan.module, unit: `page ${plan.page}`, url: plan.url, signIn, features, open: null, figma: page.spec.reference?.figma ?? null, image: page.spec.reference?.image ?? null, file: `${SCREENS_DIR}/${plan.module}/${plan.name}.png`, ...storedLists(model, page) });
    walkTop(page.spec, (section, tab) => {
      if (tab) return;
      for (const { action, list } of sectionActions(section)) {
        if (action.kind !== 'open' || list !== 'actions' || gated(action, reader({ session: signIn }))) continue;
        const modal = (page.spec.modals ?? []).find((m) => m.id === action.to);
        if (!modal || screens.some((s) => s.id === `${plan.page}#${modal.id}`)) continue;
        screens.push({
          id: `${plan.page}#${modal.id}`,
          module: plan.module,
          unit: `page ${plan.page}`,
          url: plan.url,
          signIn,
          features,
          open: { press: action.label, dialog: modal.title ?? null },
          figma: modal.reference?.figma ?? null,
          image: modal.reference?.image ?? null,
          file: `${SCREENS_DIR}/${plan.module}/${plan.name}--${modal.id}.png`
        });
      }
    }, { tabs: 'first' });
    // Un modal con dirección que no abre ninguna acción (lo abre un enlace de la vista, descrito en sus notes): por
    // su dirección.
    for (const child of childRoutes({ path: page.path, spec: page.spec })) {
      if (child.kind !== 'modal' || screens.some((s) => s.id === `${plan.page}#${child.id}`)) continue;
      screens.push({
        id: `${plan.page}#${child.id}`,
        module: plan.module,
        unit: `page ${plan.page}`,
        url: plan.url,
        signIn,
        features,
        open: { goto: modalAddress(model, page, child), dialog: child.modal.title ?? null },
        figma: child.modal.reference?.figma ?? null,
        image: child.modal.reference?.image ?? null,
        file: `${SCREENS_DIR}/${plan.module}/${plan.name}--${child.id}.png`
      });
    }
  }
  // reference.variants (DSL 0.3): la misma pantalla a los otros anchos que el diseño dibuja, cada una con su frame.
  for (const screen of screens) {
    const [pageId, modalId] = screen.id.split('#');
    const spec = model.page(pageId)?.spec;
    const reference = modalId ? (spec?.modals ?? []).find((m) => m.id === modalId)?.reference : spec?.reference;
    const variants = (reference?.variants ?? []).map((v) => ({ width: v.width, figma: v.figma, file: screen.file.replace(/\.png$/, `@${v.width}.png`) }));
    if (variants.length) screen.variants = variants;
  }
  return screens;
}

/** El registro que un frame dibuja: el que tiene más textos suyos, enteros; sin ninguno, el primero. */
function drawnRow(rows, texts) {
  const plain = (value) => String(value).replace(/\s+/g, ' ').trim().toLowerCase();
  const said = new Set(texts.map(({ text }) => plain(text)));
  // Un texto que tienen todos (una talla, un estado) no dice cuál es.
  const hits = (row) => Object.values(row ?? {}).filter((v) => typeof v === 'string' && v.trim().length > 2 && said.has(plain(v)) && !rows.every((r) => Object.values(r ?? {}).includes(v))).length;
  return rows.reduce((best, row) => (hits(row) > hits(best) ? row : best), rows[0]);
}

/**
 * La dirección de un modal abierto sin acción: los parámetros de la página, como en su plan, y los del modal del primer
 * registro de la colección que lee su sección (`GET /coverages/{code}` → la primera fila de `/coverages`), o los del
 * que enseña el frame del modal, si sus textos nombran uno: medirlo con otro sería comparar dos productos. Si no hay
 * colección, uno de muestra, que el servidor de mocks resuelve con su ejemplo.
 */
function modalAddress(model, page, child) {
  const state = createMockState(mockData(model));
  const values = routeValues(model, state, page);
  const drawn = nodeOf(model, child.modal.reference?.figma)?.texts ?? [];
  for (const section of child.modal.sections ?? []) {
    const op = section.operation ? model.operations.get(section.operation) : null;
    if (!op) continue;
    const parts = op.path.split('/').filter(Boolean);
    const collection = state.collections.get(`/${parts.slice(0, -1).join('/')}`);
    const row = drawnRow(collection?.rows ?? [], drawn);
    for (const [name, expr] of Object.entries(section.params ?? {})) {
      const p = parseParam(expr);
      if (p.source !== 'route' || !child.params.includes(p.name) || values[p.name] !== undefined) continue;
      if (row && parts.at(-1) === `{${name}}` && row[collection.key] != null) values[p.name] = String(row[collection.key]);
    }
  }
  return fill(child.path, values);
}

/** Índice para el agente de verificación: qué frame y qué captura corresponden a cada unidad (`module` null: el shell). */
function screensIndex(model, screens, width = DEFAULT_SCREEN_WIDTH) {
  // Sin captura de referencia propia, el render del frame que guarda la puerta de fidelidad: el revisor tiene
  // con qué comparar aunque no tenga el MCP de Figma.
  const frameOf = (id) => frameImageOf(model, model.page(id));
  const layouts = model.layouts.map((layout) => {
    const page = model.pages.find((p) => p.layout?.name === layout.name && p.layout?.scope === layout.scope);
    const shot = page ? screens.find((s) => s.id === page.id) : null;
    return { unit: `layout ${layout.scope}/${layout.name}`, module: layout.scope === 'app' ? null : layout.scope, screen: shot?.file ?? null, figma: layout.reference?.figma ?? null, image: layout.reference?.image ?? null };
  });
  return {
    width: { env: 'FEEL_SCREEN_WIDTH', default: width },
    design: model.design.figma,
    screens: [
      ...screens.map((s) => ({
        unit: s.unit,
        module: s.module,
        screen: s.file,
        figma: s.figma,
        image: s.image ?? (s.open ? null : frameOf(s.id)),
        state: s.open ? `modal «${s.open.dialog ?? s.open.press ?? s.open.goto}» open` : 'loaded',
        // La misma pantalla a otros anchos: su captura y el frame con el que se compara.
        ...(s.variants ? { variants: s.variants.map((v) => ({ width: v.width, screen: v.file, figma: v.figma })) } : {})
      })),
      ...layouts
    ]
  };
}

function screensTest(screens, header, width = DEFAULT_SCREEN_WIDTH) {
  const cases = screens.map((s) => {
    const lines = [
      ...(s.features ? [`await features(page, ${q(s.features)});`] : []),
      ...(s.signIn ? [signInCode(s.signIn)] : []),
      // Una lista guardada en el navegador (un carrito) se captura con una fila: vacía no enseña su diseño.
      ...(s.stored ? [`await page.addInitScript((stored) => {`, `  for (const { area, key, value } of stored) window[area].setItem(key, JSON.stringify(value));`, `}, ${JSON.stringify(s.stored).replaceAll(/"area":"(\w+)"/g, '"area":"$1" as const')});`] : []),
      `await page.goto(${q(s.open?.goto ?? s.url)});`,
      'await ready(page);',
      ...(s.open
        ? openCode(s.open)
        : []),
      `await page.screenshot({ path: ${q(s.file)}, fullPage: true, animations: 'disabled' });`,
      // The same screen at the other widths the design draws (reference.variants), as it is: a modal stays open.
      ...(s.variants ?? []).flatMap((v) => [
        `await page.setViewportSize({ width: ${v.width}, height: 900 });`,
        `await page.screenshot({ path: ${q(v.file)}, fullPage: true, animations: 'disabled' });`
      ])
    ];
    return `  test(${q(s.id)}, async ({ page }) => {\n${lines.map((l) => `    ${l}`).join('\n')}\n  });`;
  });
  const helpers = ['mocks', ...['action', 'dialog', 'features'].filter((name) => cases.some((c) => c.includes(`${name}(`)))].sort();
  const adapter = ['ready', ...(screens.some((s) => s.signIn) ? ['signIn'] : [])];
  return `${header}// Screenshots for the design review against Figma (\`npm run design:screens\`): every page and every modal,
// at the frame's width (FEEL_SCREEN_WIDTH), with the acceptance data. Judged by an agent, not by pixels.
import { ${screens.some((s) => s.open) ? 'expect, test' : 'test'} } from '@playwright/test';
import { ${adapter.join(', ')} } from './adapter';
import { ${helpers.join(', ')} } from './feel.gen';

const width = Number(process.env.FEEL_SCREEN_WIDTH ?? ${width});

test.describe('design-screens', () => {
  test.use({ viewport: { width, height: 900 } });

  test.beforeEach(async () => {
    await mocks.reset();
  });

${cases.join('\n\n')}
});
`;
}
