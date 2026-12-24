// Páginas. Por cada página del diseño:
//   - use-<page>.gen.ts (generado): la lógica, un hook por sección. Lee la ruta y los search params,
//     carga con useSuspenseQuery (las mismas queryOptions que el loader de la ruta: misma clave de
//     caché), ejecuta las mutaciones con sus outcomes (toast, alert, reload, navigate, close), pide
//     confirmación y valida los formularios con un schema Zod sacado de `fields` y del contrato. El
//     formulario de auth.signIn abre la sesión (auth.gen.ts) y una acción signOut la cierra.
//   - <page>-page.tsx (sembrada, del agente): la vista. Compone los renderers de common/sections con
//     lo que devuelve cada hook; el agente la ajusta al diseño de Figma sin tocar la lógica.
//   - messages.gen.ts del módulo: todos los textos del spec. Nunca hay literales visibles en JSX.
//   - custom: un componente en modules/<m>/components/ con la descripción y las notas del spec (del agente). Si lee
//     una operación, su hook se genera como el de las demás secciones y el componente ya lo usa.

import { SESSION_FIELDS, allFields, breadcrumbOf, camelCase, childRoutes, collectionKeys, collectionOf, collectionQuery, conditionExpressions, confirmOf, customReadOf, downloadName, emptyValue, liveDataOf, optimisticOf, pageRecord, paginationOf, parseCondition, fieldRules, formFields, parseExpression, pascalCase, recordKey, remoteParam, rowLinkOf, readState, sectionTexts, stateChange, templateParts, valueType, words } from '@feel-system/feel-core/gen';
import { keysVar, mutationName, queryName } from './api.js';
import { AUTH_FILE, SIGN_OUT_FILE, authOf } from './auth.js';
import { conditionCode, conditionUses, conditionsFile, dependsOn, importConditionHelpers, sectionConditions, usesConditions } from './conditions.js';
import { styleToVariants } from './common.js';
import { infiniteOf, infiniteQueryName, pagingLibFile, pagingLiteral } from './paging.js';
import { DOCUMENT_FILE, headFiles, needsHead } from './head.js';
import { ERRORS_FILE, reportsErrors } from './errors.js';
import { ANALYTICS_GEN_FILE, FEATURES_FILE, featureCode, trackCall } from './features.js';
import { I18N_FILE, localizedLiteral, multiLocale } from './i18n.js';
import { CLIENT_STATE_FILE, stateHookName, stateIn, stateRead, stateStoreFile, stateVar } from './state.js';
import { OPTIMISTIC_FILE, REALTIME_FILE, optimisticLibFile, realtimeLibFile, usesOptimistic, usesRealtime, withLiveOptions } from './live.js';
import { WEB } from './platform.js';
import {
  HEADER,
  generated,
  literal,
  messagesFile,
  pageComponent,
  pageDir,
  pageFile,
  relativeImport,
  seed,
  str
} from './render.js';

/** Dónde va `const values = useWatch(…)` en un formulario: se resuelve al final, cuando se sabe si algo lo lee. */
const WATCH_MARK = '  /* feel:watch */';

const humanize = (name) => {
  const text = words(name).join(' ');
  return text.charAt(0).toUpperCase() + text.slice(1);
};

/** `.name` o `['category.name']`: acceso a una clave de un objeto literal generado. */
const prop = (key) => (/^[A-Za-z_$][A-Za-z0-9_$]*$/.test(key) ? `.${key}` : `[${str(key)}]`);
/** Clave de un objeto literal: `name` o `'category.name'`. */
const objKey = (key) => (/^[A-Za-z_$][A-Za-z0-9_$]*$/.test(key) ? key : str(key));

export const pageHookFile = (page) => `${pageDir(page)}/use-${page.name}.gen.ts`;

/** Id de la ruta de TanStack Router de una página (con el layout sin path delante). */
export const pageRouteId = (page) => WEB.router.routeId(page);

/** El router de los hooks (plataforma): TanStack Router en la web. */
const routerOf = (ctx) => ctx.platform?.router ?? WEB.router;

/**
 * El archivo elegido en un campo file (plataforma; File en la web): `type()` da su tipo (importándolo si no es
 * global) y `schema(message)` su schema Zod, con sus imports.
 */
function fileOf(ctx, imports) {
  const file = ctx.platform?.file ?? WEB.file;
  return {
    type: () => (file.from ? imports.add(file.from, file.type, { type: true }) : file.type),
    schema: (message) => file.schema(message, imports)
  };
}

const COLLECTIONS = new Set(['table', 'list', 'cards']);
const RECORDS = new Set(['detail', 'stats']);
const RENDERERS = new Set(['Section', 'FormSection', 'TableSection', 'ListSection', 'CardsSection', 'DetailSection', 'StatsSection', 'ChartSection', 'HeroSection', 'ContentSection', 'TabsSection']);
const RESERVED = new Set(['text', 'texts', 'route', 'params', 'search', 'navigate', 'navigateSearch', 'queryClient', 'data', 'rows', 'alert', 'setAlert', 'form', 'options', 'roles', 'values', 'row', 'mutation', 'submit', 'reload', 'confirm', 'common', 'user', 'signOut', 'back', 'selected', 'setSelected', 'allColumns', 'chosenColumns', 'setColumns']);
const SESSION_STORE = 'src/common/stores/session.store.ts';
/** Cómo se lee cada raíz de una condición dentro de un hook de sección (el formulario, de useWatch). */
const HOOK_ROOTS = { session: 'user', route: 'params', query: 'search', state: stateVar };
const visibleHookName = (section) => `use${pascalCase(section.id)}Visible`;
/** Una condición declarada que no es un `true` fijo (`visible: true` es lo mismo que no ponerla). */
const conditional = (raw) => raw !== undefined && raw !== true;

/** Una subruta de la página (D5): el modal con route o la pestaña routed de ese id, o null. */
const childOf = (page, kind, id) => childRoutes(page).find((c) => c.kind === kind && c.id === id) ?? null;
const childRouteVar = (child) => camelCase(`${child.id}-${child.kind}-route`);
/** Los parámetros de ruta que ve una sección: los de la página y, en un modal con route, los suyos. */
const routeParamsOf = (ctx) => ctx.routeParams ?? ctx.page.routeParams;

/** Todas las secciones de una página, con dónde están (pestaña, modal). */
function pageSections(page) {
  const out = [];
  const walk = (sections, place) => {
    for (const section of sections ?? []) {
      out.push({ section, ...place });
      for (const tab of section.tabs ?? []) walk(tab.sections, { modal: place.modal, tab: `${section.id}/${tab.id}` });
    }
  };
  walk(page.spec.sections, { modal: null, tab: null });
  for (const modal of page.spec.modals ?? []) walk(modal.sections, { modal: modal.id, tab: null });
  return out;
}

const sectionKey = (section) => camelCase(section.id);
const pageKey = (section) => collectionKeys(section).page;
/** El search param del orden de una colección (D4): `-price`, como en la URL. */
const sortKey = (section) => collectionKeys(section).sort;
/** Una colección por páginas (anterior / siguiente): la página va en la URL. El scroll infinito no la lleva. */
const paginated = (section) => COLLECTIONS.has(section.type) && paginationOf(section)?.mode === 'pages';
/** El orden y la búsqueda de una colección (D4), o los dos null si no es una colección. */
const collectionOptions = (section, op = null) => (COLLECTIONS.has(section.type) ? collectionQuery(section, op) : { sort: null, search: null });
const tabKey = (section) => `${sectionKey(section)}Tab`;
/** El search param del paso de un asistente (steps). */
const stepKey = (section) => `${sectionKey(section)}Step`;
export const hookName = (section) => `use${pascalCase(section.id)}${section.type === 'tabs' ? 'Tabs' : 'Section'}`;
function viewName(section) {
  const name = `${pascalCase(section.id)}${section.type === 'tabs' ? 'Tabs' : 'Section'}`;
  return RENDERERS.has(name) ? `Page${name}` : name;
}

/** Todas las expresiones `query.<x>` que usa una página (params de secciones, acciones, outcomes). */
function queryReferences(page) {
  const names = new Set();
  const scan = (params) => {
    for (const value of Object.values(params ?? {})) {
      const parsed = parseExpression(value);
      if (parsed.source === 'query') names.add(parsed.name);
    }
  };
  for (const { section } of pageSections(page)) {
    scan(section.params);
    scan(section.defaults?.params);
    for (const field of allFields([...(section.fields ?? []), ...(section.filters ?? [])])) scan(field.options?.params);
    for (const action of [...(section.actions ?? []), ...(section.rowActions ?? [])]) {
      scan(action.params);
      scan(action.on?.success?.params);
      scan(action.on?.error?.params);
    }
    scan(section.on?.success?.params);
    scan(section.on?.error?.params);
    for (const raw of sectionConditions(section)) {
      for (const expr of conditionExpressions(parseCondition(raw))) if (expr.source === 'query') names.add(expr.name);
    }
  }
  return names;
}

/**
 * Search params de una página como [clave, schema Zod]: los `params` con `in: query`, los filtros
 * de sus colecciones, su búsqueda, su orden, la página de cada colección paginada, la pestaña activa de cada
 * `tabs` y, en el login, la página a la que volver (`redirect`).
 * El router los valida (validateSearch) y los hooks los leen: la URL es compartible.
 */
export function pageSearch(page) {
  const entries = new Map();
  for (const name of page.queryParams) entries.set(name, 'z.string().optional()');
  for (const name of queryReferences(page)) entries.set(name, 'z.string().optional()');
  for (const { section } of pageSections(page)) {
    for (const filter of section.filters ?? []) entries.set(filter.name, 'z.string().optional()');
    const { sort, search } = collectionOptions(section);
    if (search) entries.set(search.param, 'z.string().optional()');
    if (sort) entries.set(sortKey(section), 'z.string().optional()');
    if (paginated(section)) {
      entries.set(pageKey(section), 'z.number().int().positive().optional().catch(undefined)');
    }
    if (section.type === 'tabs' && !(section.routed && page.spec.sections.includes(section))) entries.set(tabKey(section), 'z.string().optional()');
    if (section.type === 'form' && section.steps?.length) entries.set(stepKey(section), 'z.string().optional()');
  }
  if (page.login) entries.set('redirect', 'z.string().optional()');
  return [...entries.entries()];
}

// ---------------------------------------------------------------------------------------------
// Expresiones: de un valor del DSL (route.id, item.id, form.name, literal) a TypeScript. Es el único
// traductor: params de secciones, acciones, opciones y outcomes pasan todos por valueOf.
// ---------------------------------------------------------------------------------------------

/** Texto (ruta, query) o valor (fila, formulario) → el tipo que espera el contrato. */
function coerce(expr, kind, from) {
  const type = kind?.type;
  if (from === 'text') {
    const optional = expr.startsWith('search.');
    if (type === 'integer' || type === 'number') return optional ? `(${expr} === undefined ? undefined : Number(${expr}))` : `Number(${expr})`;
    if (type === 'boolean') return optional ? `(${expr} === undefined ? undefined : ${expr} === 'true')` : `${expr} === 'true'`;
    // Un search param es texto libre de la URL; el contrato solo admite sus valores (enum): fuera de ellos, no se envía.
    if (optional && kind?.enum?.every((v) => typeof v === 'string')) {
      return `([${kind.enum.map((v) => str(v)).join(', ')}] as const).find((value) => value === ${expr})`;
    }
    return expr;
  }
  if (type === 'string' && !kind.enum) return `String(${expr})`;
  return expr;
}

/**
 * Un valor de `params` del DSL como expresión. `null` si no se puede resolver aquí: el llamante lo deja
 * como TODO(feel). session.* lee el usuario de la sesión y state.* el estado de cliente (D8), suscrito en el hook;
 * env.* es una raíz reservada sin generación.
 */
function valueOf(raw, kind, scope, ctx) {
  const parsed = parseExpression(raw);
  switch (parsed.source) {
    case 'route':
      if (!routeParamsOf(ctx).includes(parsed.name)) return null;
      ctx.uses.params = true;
      return coerce(`params.${parsed.name}`, kind, 'text');
    case 'query':
      ctx.uses.search = true;
      return coerce(`search.${parsed.name}`, kind, 'text');
    case 'item':
      return scope.row ? coerce(`${scope.row}.${parsed.name}`, kind, 'value') : null;
    case 'form':
      if (!scope.values) return null;
      if (scope.watch) {
        // Un valor del formulario mientras se edita (useWatch): sin tipo, se convierte al del contrato.
        const raw = `fieldValue(${scope.values}, ${str(parsed.name)})`;
        if (kind?.type === 'integer' || kind?.type === 'number') return `Number(${raw})`;
        if (kind?.type === 'boolean') return `${raw} === true`;
        return kind?.enum ? `String(${raw}) as never` : `String(${raw})`;
      }
      return coerce(`${scope.values}.${parsed.name}`, kind, 'value');
    case 'session':
      if (!ctx.model.auth || parsed.path.length > 1 || !SESSION_FIELDS.includes(parsed.name)) return null;
      ctx.uses.session = true;
      return coerce(`(user?.${parsed.name} ?? ${['roles', 'permissions'].includes(parsed.name) ? '[]' : "''"})`, kind, 'value');
    case 'selection':
      // Las filas seleccionadas de la tabla (bulkActions): sus rowKey.
      return scope.selection && parsed.name === 'ids' ? scope.selection : null;
    case 'state': {
      const read = stateRead(ctx.model, ctx.page, parsed, (ctx.uses.state ??= new Set()));
      return read === null ? null : coerce(read, kind, 'value');
    }
    case 'env':
      return null;
    default:
      return kind?.type === 'string' && typeof parsed.value !== 'string' ? str(String(parsed.value)) : literal(parsed.value);
  }
}

/**
 * Argumentos de una operación: `{ path, query }` desde los `params` declarados y, si faltan, por
 * nombre (un :id de la ruta, un filtro o search param, el campo de la fila, la página).
 * Devuelve el literal de params, las entradas de cuerpo y lo que no se pudo resolver.
 */
function operationArgs(ctx, op, given = {}, scope = {}, { pageParam = null, paging = null, sort = null } = {}) {
  const path = [];
  const query = [];
  const body = [];
  const todo = [];
  const rowHas = (name) => scope.row && scope.sample && typeof scope.sample === 'object' && name in scope.sample;
  for (const name of op.pathParams) {
    const kind = op.kinds?.path?.[name] ?? { type: 'string' };
    let expr = given[name] !== undefined ? valueOf(given[name], kind, scope, ctx) : null;
    if (expr === null && given[name] === undefined) {
      if (routeParamsOf(ctx).includes(name)) expr = valueOf(`route.${name}`, kind, scope, ctx);
      else if (rowHas(name)) expr = valueOf(`item.${name}`, kind, scope, ctx);
    }
    if (expr === null) {
      todo.push(`path param "${name}"`);
      expr = 'undefined as never';
    }
    path.push(`${objKey(name)}: ${expr}`);
  }
  for (const param of op.queryParams) {
    const kind = op.kinds?.query?.[param.name];
    let expr = null;
    if (given[param.name] !== undefined) expr = valueOf(given[param.name], kind, scope, ctx);
    else if (sort && param.name === sort.param) {
      ctx.uses.search = true;
      expr = kind?.enum ? `${sort.expr} as never` : sort.expr;
    } else if (scope.term && param.name === 'q') expr = scope.term;
    else if (ctx.search.has(param.name)) expr = valueOf(`query.${param.name}`, kind, scope, ctx);
    else if (paging && param.name === paging.param && pageParam) {
      ctx.uses.search = true;
      expr = kind?.type === 'string' ? `String(search.${pageParam} ?? 1)` : `search.${pageParam} ?? 1`;
    } else if (paging && param.name === paging.sizeParam && paging.pageSize) {
      expr = kind?.type === 'string' ? str(String(paging.pageSize)) : String(paging.pageSize);
    }
    // Página a página (infinite): la página y su tamaño los pone withPage en cada petición.
    if (paging?.mode === 'infinite' && [paging.param, paging.sizeParam].includes(param.name)) continue;
    if (expr === null && param.required) {
      todo.push(`query param "${param.name}"`);
      expr = 'undefined as never';
    }
    if (expr !== null) query.push(`${objKey(param.name)}: ${expr}`);
  }
  const known = new Set([...op.pathParams, ...op.queryParams.map((q) => q.name)]);
  for (const [name, raw] of Object.entries(given)) {
    if (known.has(name) || !op.body?.properties.includes(name)) continue;
    const expr = valueOf(raw, op.kinds?.body?.[name], scope, ctx);
    if (expr !== null) body.push(`${objKey(name)}: ${expr}`);
    else todo.push(`body field "${name}"`);
  }
  const parts = [path.length ? `path: { ${path.join(', ')} }` : null, query.length ? `query: { ${query.join(', ')} }` : null].filter(Boolean);
  return { params: parts.length ? `{ ${parts.join(', ')} }` : null, body, todo };
}

/** Navegación a otra página: `{ to, params, search }` con los params de ruta que pide el destino. */
function navigateTarget(ctx, ref, given = {}, scope = {}) {
  const target = ctx.model.page(ref);
  if (!target) return null;
  const params = [];
  const todo = [];
  for (const name of target.routeParams) {
    let raw = given[name];
    if (raw === undefined && routeParamsOf(ctx).includes(name)) raw = `route.${name}`;
    if (raw === undefined && scope.row && scope.sample && typeof scope.sample === 'object' && name in scope.sample) raw = `item.${name}`;
    const expr = raw === undefined ? null : valueOf(raw, { type: 'string' }, scope, ctx);
    if (expr === null) todo.push(`route param "${name}" of ${ref}`);
    params.push(`${objKey(name)}: ${expr ?? "''"}`);
  }
  const searchKeys = new Set(pageSearch(target).map(([key]) => key));
  const search = Object.entries(given)
    .filter(([name]) => !target.routeParams.includes(name) && searchKeys.has(name))
    .map(([name, raw]) => `${objKey(name)}: ${valueOf(raw, { type: 'string' }, scope, ctx) ?? 'undefined'}`);
  return {
    to: str(routerOf(ctx).path(target.path)),
    params: params.length ? `{ ${params.join(', ')} }` : null,
    search: search.length ? `{ ${search.join(', ')} }` : null,
    todo
  };
}

// ---------------------------------------------------------------------------------------------
// Importaciones de un archivo generado.
// ---------------------------------------------------------------------------------------------

export class Imports {
  constructor(file) {
    this.file = file;
    this.map = new Map();
  }

  add(from, name, { type = false } = {}) {
    const specifier = from.startsWith('src/') ? relativeImport(this.file, from) : from;
    if (!this.map.has(specifier)) this.map.set(specifier, new Map());
    const names = this.map.get(specifier);
    if (!names.has(name) || !type) names.set(name, type && names.get(name) !== false);
    return name;
  }

  render() {
    const external = [...this.map.keys()].filter((s) => !s.startsWith('.')).sort();
    const local = [...this.map.keys()].filter((s) => s.startsWith('.')).sort();
    return [...external, ...local]
      .map((specifier) => {
        const entries = [...this.map.get(specifier).entries()].sort(([a], [b]) => a.localeCompare(b));
        const allTypes = entries.every(([, type]) => type);
        const names = entries.map(([name, type]) => (type && !allTypes ? `type ${name}` : name)).join(', ');
        return `import ${allTypes ? 'type ' : ''}{ ${names} } from ${str(specifier)};`;
      })
      .join('\n');
  }
}

// ---------------------------------------------------------------------------------------------
// Textos: el catálogo del módulo (messages.gen.ts).
// ---------------------------------------------------------------------------------------------

function actionKeys(actions) {
  const used = new Set();
  return actions.map((action, index) => {
    let key =
      (action.id && camelCase(action.id)) ||
      (action.kind === 'operation' && action.operation && camelCase(action.operation.split('.')[1])) ||
      (action.kind === 'navigate' && action.to && camelCase(`go-${action.to.split('/').pop()}`)) ||
      (action.kind === 'open' && action.to && camelCase(`open-${action.to}`)) ||
      (action.kind === 'submit' && 'submit') ||
      (action.kind === 'signOut' && 'signOut') ||
      (action.kind === 'download' && action.operation && camelCase(`download-${action.operation.split('.')[1]}`)) ||
      (['set', 'add', 'remove'].includes(action.kind) && /^state\./.test(action.to ?? '') && camelCase(`${action.kind}-${action.to.slice(6).replace(/\./g, '-')}`)) ||
      `${action.kind}${index + 1}`;
    if (action.kind === 'operation' && RESERVED.has(key)) key = `${key}Action`;
    while (used.has(key)) key = `${key}${index + 1}`;
    used.add(key);
    return key;
  });
}

/** Las acciones de una sección con las claves del hook (`actionKeys`) en lugar de las neutrales del árbol de textos. */
function codeKeys(texts, section) {
  const out = { ...texts };
  for (const list of ['actions', 'rowActions', 'bulkActions']) {
    if (!texts[list]) continue;
    const keys = actionKeys(section[list]);
    out[list] = Object.fromEntries(Object.values(texts[list]).map((value, i) => [keys[i], value]));
  }
  return out;
}

/** El catálogo de un módulo con la forma del código a partir del árbol de textos de un idioma (gen/texts.js). */
function moduleMessages(module, texts) {
  const own = texts.modules[module.name];
  const pages = Object.fromEntries(
    module.pages.map((page) => {
      const t = own.pages[page.name];
      const sections = Object.fromEntries(pageSections(page).map(({ section }) => [sectionKey(section), codeKeys(t.sections[section.id], section)]));
      const modals = Object.fromEntries(Object.entries(t.modals ?? {}).map(([id, modal]) => [camelCase(id), modal]));
      return [camelCase(page.name), { title: t.title, ...(t.document ? { document: t.document } : {}), sections, ...(Object.keys(modals).length ? { modals } : {}) }];
    })
  );
  return { title: own.title, pages };
}

export function messagesFor(model, module) {
  const file = messagesFile(module.name);
  const value = localizedLiteral(model, (texts) => moduleMessages(module, texts));
  const content = multiLocale(model)
    ? `import { localized } from ${str(relativeImport(file, I18N_FILE))};

/** Visible texts of the "${module.name}" module, taken from its spec and its translations (specs/${model.name}/i18n). */
export const messages = ${value};
`
    : `/** Visible texts of the "${module.name}" module, taken from its spec. */
export const messages = ${value} as const;
`;
  return generated(file, `${HEADER(model.name)}${content}`);
}

// ---------------------------------------------------------------------------------------------
// Lógica: use-<page>.gen.ts
// ---------------------------------------------------------------------------------------------

/**
 * Qué carga una sección: su operación de lectura resuelta, sus params, dónde está la colección y una fila. Un
 * formulario carga lo que lo prellena (`defaults`).
 */
function readOf(ctx, section) {
  if (section.type === 'form') {
    const op = section.defaults?.operation ? ctx.model.operations.get(section.defaults.operation) : null;
    return op?.kind === 'query' ? { op, params: section.defaults.params, collection: collectionOf(op.success.body) } : null;
  }
  if (section.type === 'custom') {
    const read = customReadOf(ctx.model.operations, section);
    return read ? { ...read, params: section.params } : null;
  }
  const op = section.operation ? ctx.model.operations.get(section.operation) : null;
  if (!op || op.kind !== 'query' || ['hero', 'content', 'tabs'].includes(section.type)) return null;
  return { op, params: section.params, collection: collectionOf(op.success.body) };
}

/** Las queries que la página carga al entrar (para el loader y para reload). */
function pageReads(ctx) {
  return pageSections(ctx.page)
    .filter(({ modal }) => modal === null)
    .map(({ section }) => ({ section, read: readOf(ctx, section) }))
    .filter(({ read }) => read);
}

/** La clave de caché de todas las lecturas de una operación (con cualquier params): `[...catalogKeys.all, 'listProducts']`. */
function operationPrefix(op, imports) {
  return `[...${imports.add(`src/api/${op.service}/keys.gen.ts`, keysVar(op.service))}.all, ${str(op.operationId)}]`;
}

/** Llamada a las queryOptions de la lectura de una sección (la misma en el hook y en el loader). */
function readCall(ctx, section, read, imports) {
  const pageParam = paginated(section) ? pageKey(section) : null;
  const paging = COLLECTIONS.has(section.type) ? paginationOf(section, read.op) : null;
  const args = operationArgs(ctx, read.op, read.params, {}, { pageParam, paging, sort: sortArgument(section, read.op, imports) });
  if (infiniteOf(ctx.model, section)) {
    // pagination: infinite: las infiniteQueryOptions de la operación, con la paginación de la sección en la clave.
    const name = imports.add(`src/api/${read.op.service}/queries.gen.ts`, infiniteQueryName(read.op));
    return { call: `${name}(${args.params ?? '{}'}, ${pagingLiteral(paging)})`, todo: args.todo, infinite: true };
  }
  const name = imports.add(`src/api/${read.op.service}/queries.gen.ts`, queryName(read.op));
  return { call: `${name}(${args.params ?? ''})`, todo: args.todo, infinite: false };
}

/** src/common/lib/sort.ts: el orden de la URL (`-price`) como estado de una tabla y como lo espera el contrato. */
const SORT_FILE = 'src/common/lib/sort.ts';

/**
 * El orden que lleva la lectura de una colección (D4): `{ param, expr }` con el valor de la URL (o el `default`) en
 * el formato del contrato, o null si la sección no ordena o el contrato no tiene dónde recibirlo.
 */
function sortArgument(section, op, imports) {
  const { sort } = collectionOptions(section, op);
  if (!sort?.param) return null;
  const value = `search.${sortKey(section)}${sort.default ? ` ?? ${str(sort.default)}` : ''}`;
  if (sort.format === 'signed') return { param: sort.param, expr: value };
  return { param: sort.param, expr: `${imports.add(SORT_FILE, 'sortParam')}(${value}, ${str(sort.format)})` };
}

function sortLibFile(model) {
  return generated(
    SORT_FILE,
    `${HEADER(model.name)}import type { SortState } from '../sections/section-types';

/** A sort as the URL keeps it: "price" ascending, "-price" descending. */
export function parseSort(text: string | undefined): SortState | null {
  if (!text || text === '-') return null;
  return text.startsWith('-') ? { field: text.slice(1), direction: 'desc' } : { field: text, direction: 'asc' };
}

/** The sort of a table as the URL keeps it. */
export const sortText = (sort: SortState): string => (sort.direction === 'desc' ? \`-\${sort.field}\` : sort.field);

/** A sort of the URL as the contract takes it: "price:desc" (colon) or "price,desc" (comma). */
export function sortParam(text: string | undefined, format: 'colon' | 'comma'): string | undefined {
  const sort = parseSort(text);
  return sort ? \`\${sort.field}\${format === 'colon' ? ':' : ','}\${sort.direction}\` : undefined;
}
`
  );
}

function todoComment(todo, indent) {
  return todo.length ? `${indent}// TODO(feel): resolve ${todo.join(', ')} (not derivable from the spec).\n` : '';
}

/** El `catch` de una llamada y lo que hace al fallar: nombra el error si la política lo necesita (D9). */
const catchLines = (lines) => [lines.some((l) => /\breportError\(error\)/.test(l)) ? '} catch (error) {' : '} catch {', ...lines];

/** Código de un outcome (`on.success` / `on.error`) dentro de una función async. */
function outcomeLines(ctx, state, outcome, { textRef, phase, scope, indent }) {
  const lines = [];
  if (!outcome) {
    if (phase === 'error' && reportsErrors(ctx.model)) {
      // D9: lo que la acción no recoge lo decide la política de errores de la app (errors.gen.ts).
      state.reportError = true;
      lines.push('reportError(error);');
    } else if (phase === 'error') {
      state.toast = true;
      state.common = true;
      lines.push(`useToastStore.getState().show(common.error, 'error');`);
    }
    return lines.map((l) => indent + l);
  }
  if (outcome.reload) {
    state.reload = true;
    state.queryClient = true;
    lines.push('await reload(queryClient);');
  }
  if (outcome.toast) {
    state.toast = true;
    lines.push(`useToastStore.getState().show(${textRef}.${phase}.toast${phase === 'error' ? ", 'error'" : ''});`);
  }
  if (outcome.alert) {
    state.alert = true;
    lines.push(`setAlert(${textRef}.${phase}.alert);`);
  } else if (phase === 'error' && !outcome.toast) {
    state.toast = true;
    state.common = true;
    lines.push(`useToastStore.getState().show(common.error, 'error');`);
  }
  if (outcome.close) {
    state.close = true;
    lines.push('options.close();');
  }
  if (outcome.navigate) {
    const target = navigateTarget(ctx, outcome.navigate, outcome.params, scope);
    if (target) {
      state.navigate = true;
      if (target.todo.length) lines.push(`// TODO(feel): resolve ${target.todo.join(', ')}.`);
      const fields = [`to: ${target.to}`, target.params ? `params: ${target.params}` : null, target.search ? `search: ${target.search}` : null].filter(Boolean);
      lines.push(`await navigate({ ${fields.join(', ')} });`);
    }
  }
  return lines.map((l) => indent + l);
}

/**
 * Si un formulario envía siempre la propiedad `name` que su contrato exige: hay un campo con ese nombre, visible
 * siempre y sin `required` condicional (sin condición, el modelo lo hace obligatorio porque el contrato lo exige:
 * `fieldRules`). Un grupo o un prefijo (`name.x`) se da por enviado.
 */
function alwaysSent(fields, name) {
  const field = fields.find((f) => f?.name === name);
  if (!field) return fields.some((f) => String(f?.name ?? '').startsWith(`${name}.`));
  if (field.visible !== undefined && field.visible !== true) return false;
  return !field.required || typeof field.required !== 'object';
}

/**
 * Las filas de una respuesta: `data.items`, con `?? []` si el contrato no garantiza esa propiedad del sobre
 * (`required` de su esquema); sin esquema conocido, como dice el ejemplo.
 */
function collectionRows(base, collection, op) {
  if (!collection.path) return base;
  const required = op?.responseRequired;
  const optional = Array.isArray(required) && !required.includes(collection.path);
  return optional ? `(${base}${prop(collection.path)} ?? [])` : `${base}${prop(collection.path)}`;
}

/** Una entrada de un objeto literal emitido, con su coma; un comentario de una línea (un TODO) va sin ella. */
const literalEntry = (line) => (line.endsWith(',') || /^\/\/[^\n]*$/.test(line.trimStart()) ? line : `${line},`);

/**
 * Lo que una acción optimista (D6) cambia en la caché de la lectura de su sección: `{ key, items, change }` (la clave
 * de la operación, dónde están las filas y la llamada a withoutRow o patchRow), `{ todo }` si no se puede deducir, o
 * null si no es optimista.
 */
function optimisticChange(ctx, state, section, action, op, args, imports) {
  const what = optimisticOf(action, op);
  if (!what) return null;
  const read = COLLECTIONS.has(section.type) ? readOf(ctx, section) : null;
  const field = read ? recordKey(read.collection.row) : null;
  if (!read || !read.collection.found || !field) return { todo: 'optimistic: no rows of this section to change at once (no read, or rows without an id).' };
  if (what.undecided) return { todo: `optimistic: ${action.operation} neither deletes nor sends fields of the row: declare optimistic.remove or optimistic.set.` };
  state.queryClient = true;
  const id = `String(row${prop(field)})`;
  let change;
  if (what.remove) change = `${imports.add(OPTIMISTIC_FILE, 'withoutRow')}(${str(field)}, ${id})`;
  else {
    const values = what.set
      ? Object.entries(what.set).map(([name, value]) => `${objKey(name)}: ${value === null ? 'null' : typeof value === 'string' ? str(value) : String(value)}`)
      : args.body.filter((entry) => what.body.some((name) => entry.startsWith(`${objKey(name)}:`)));
    change = `${imports.add(OPTIMISTIC_FILE, 'patchRow')}(${str(field)}, ${id}, { ${values.join(', ')} })`;
  }
  return { key: operationPrefix(read.op, imports), items: read.collection.path ?? '', change };
}

/** El tono del diálogo de confirmar (D9): el de `confirm.tone` o, en un DELETE, error; sin argumento, el normal. */
function confirmTone(action, op) {
  const tone = confirmOf(action)?.tone ?? (op?.method === 'DELETE' ? 'error' : null);
  return tone && tone !== 'default' ? `, ${str(tone)}` : '';
}

/** Entrada de una acción en lo que devuelve el hook. */
function actionEntry(ctx, state, action, key, { list, section, textRef, scope, imports, indent }) {
  const fields = [`label: ${textRef}.label`];
  const i2 = `${indent}  `;
  const rowArg = list === 'rowActions' ? `row: ${scope.rowType}` : '';
  // visible (roles, permisos y su condición) y disabled: booleanos, o funciones de la fila si leen item.*.
  const roots = list === 'rowActions' ? { ...HOOK_ROOTS, item: 'row' } : scope.form ? { ...HOOK_ROOTS, form: 'values' } : HOOK_ROOTS;
  const flags = { visible: false, disabled: false, rowVisible: false, rowDisabled: false };
  const flag = (name, parts) => {
    if (!parts.length) return;
    const uses = conditionUses();
    const codes = parts.map((part) => (typeof part === 'string' ? part : (conditionCode(part, roots, uses) ?? 'true')));
    for (const root of uses.roots) state.cond.roots.add(root);
    for (const helper of uses.helpers) state.cond.helpers.add(helper);
    for (const id of uses.states) state.cond.states.add(id);
    if (uses.record) state.cond.record = true;
    const code = codes.join(' && ');
    flags[name] = true;
    if (uses.roots.has('item')) {
      flags[`row${pascalCase(name)}`] = true;
      fields.push(`${name}: (${rowArg}) => ${code}`);
    } else fields.push(`${name}: ${code}`);
  };
  const visibleParts = [];
  if (action.access?.length || action.permissions?.length) {
    state.user = true;
    imports.add(SESSION_STORE, 'canAccess');
    const list = (values) => `[${(values ?? []).map(str).join(', ')}]`;
    visibleParts.push(`canAccess(user, { roles: ${list(action.access)}, permissions: ${list(action.permissions)} })`);
  }
  if (conditional(action.visible)) visibleParts.push(action.visible);
  // D10: con su flag como pide la acción.
  const flagCode = featureCode(action);
  if (flagCode) {
    imports.add(FEATURES_FILE, 'isOn');
    visibleParts.unshift(flagCode);
  }
  flag('visible', visibleParts);
  if (action.disabled !== undefined && action.disabled !== false) flag('disabled', [action.disabled]);
  state.actionFlags.set(`${list}.${key}`, flags);
  switch (action.kind) {
    case 'operation': {
      const op = action.operation ? ctx.model.operations.get(action.operation) : null;
      if (!op || op.kind !== 'mutation') {
        fields.push(`// TODO(feel): ${action.operation ? `${action.operation} is a read: run it from the view` : 'no operation yet (needs): wire it when its contract arrives'}.`);
        break;
      }
      const mutationVar = key;
      state.mutations.push(`const ${mutationVar} = useMutation(${imports.add(`src/api/${op.service}/mutations.gen.ts`, mutationName(op))}());`);
      const args = operationArgs(ctx, op, action.params, scope);
      const variables = [];
      if (args.params) variables.push(`params: ${args.params}`);
      if (op.request) {
        if (args.body.length && (!op.body || op.body.required.every((name) => args.body.some((b) => b.startsWith(`${objKey(name)}:`))))) {
          variables.push(`body: { ${args.body.join(', ')} }`);
        } else if (op.request.required || args.body.length) {
          const bodyType = imports.add(`src/api/${op.service}/types.gen.ts`, `${pascalCase(op.operationId)}Body`, { type: true });
          args.todo.push('the request body');
          variables.push(`body: { ${args.body.join(', ')} } as ${bodyType}`);
        }
      }
      const body = [];
      if (action.confirm) {
        state.confirm = true;
        body.push(`if (!(await confirm(${textRef}.confirm${confirmTone(action, op)}))) return;`);
      }
      if (todoComment(args.todo, '')) body.push(todoComment(args.todo, '').trimEnd());
      const alertBefore = action.on?.success?.alert || action.on?.error?.alert;
      if (alertBefore) body.push('setAlert(null);');
      const optimistic = list === 'rowActions' ? optimisticChange(ctx, state, section, action, op, args, imports) : null;
      if (optimistic?.todo) body.push(`// TODO(feel): ${optimistic.todo}`);
      if (optimistic?.change) body.push(`const undo = await ${imports.add(OPTIMISTIC_FILE, 'changeRows')}(queryClient, ${optimistic.key}, ${str(optimistic.items)}, ${optimistic.change});`);
      body.push('try {');
      body.push(`  await ${mutationVar}.mutateAsync(${variables.length ? `{ ${variables.join(', ')} }` : ''});`);
      body.push(...catchLines([...(optimistic?.change ? ['  undo();'] : []), ...outcomeLines(ctx, state, action.on?.error, { textRef, phase: 'error', scope, indent: '  ' })]));
      body.push('  return;');
      body.push('}');
      if (list === 'bulkActions') body.push('setSelected([]);');
      // Tras un cambio optimista, la lectura vuelve a pedirse para quedarse con lo que dice el servidor.
      if (optimistic?.change && !action.on?.success?.reload) body.push(`void queryClient.invalidateQueries({ queryKey: ${optimistic.key} });`);
      body.push(...outcomeLines(ctx, state, action.on?.success, { textRef, phase: 'success', scope, indent: '' }));
      fields.push(`pending: ${mutationVar}.isPending`);
      const usesRow = rowArg && body.some((l) => /\brow\b/.test(l));
      if (usesRow) state.rowArgs.add(key);
      fields.push(`run: async (${usesRow ? rowArg : ''}) => {\n${body.map((l) => `${i2}  ${l}`).join('\n')}\n${i2}}`);
      break;
    }
    case 'navigate': {
      const target = navigateTarget(ctx, action.to, action.params, scope);
      if (!target) break;
      const link = `{ to: ${target.to} as const${target.params ? `, params: ${target.params}` : ''}${target.search ? `, search: ${target.search}` : ''} }`;
      if (target.todo.length) fields.push(`// TODO(feel): resolve ${target.todo.join(', ')}.`);
      const usesRow = rowArg && /\brow\b/.test(link);
      if (usesRow) state.rowArgs.add(key);
      fields.push(usesRow ? `link: (${rowArg}) => (${link})` : `link: ${link}`);
      break;
    }
    case 'link':
      fields.push(`href: ${str(action.to)}`);
      break;
    case 'open': {
      const child = childOf(ctx.page, 'modal', action.to);
      if (!child) {
        fields.push(`modal: ${str(action.to)} as const`);
        break;
      }
      // Un modal con dirección propia (D5) se abre con un enlace: atrás lo cierra; los search params se quedan.
      const todo = [];
      const params = [...ctx.page.routeParams, ...child.params].map((name) => {
        let raw = action.params?.[name];
        if (raw === undefined && routeParamsOf(ctx).includes(name)) raw = `route.${name}`;
        if (raw === undefined && scope.row && scope.sample && typeof scope.sample === 'object' && name in scope.sample) raw = `item.${name}`;
        const expr = raw === undefined ? null : valueOf(raw, { type: 'string' }, scope, ctx);
        if (expr === null) todo.push(`route param "${name}" of modal ${action.to}`);
        return `${objKey(name)}: ${expr ?? "''"}`;
      });
      if (todo.length) fields.push(`// TODO(feel): resolve ${todo.join(', ')}.`);
      const link = `{ to: ${str(routerOf(ctx).path(child.path))} as const${params.length ? `, params: { ${params.join(', ')} }` : ''}, search: true as const }`;
      const usesRow = rowArg && /\brow\b/.test(link);
      if (usesRow) state.rowArgs.add(key);
      fields.push(usesRow ? `link: (${rowArg}) => (${link})` : `link: ${link}`);
      break;
    }
    case 'set':
    case 'add':
    case 'remove': {
      // D8: cambia el estado de cliente con update y, si se pide, confirma antes y avisa o navega después.
      const change = stateChange(ctx.model.state ?? [], ctx.page.module, action);
      if (!change || change.error) {
        fields.push(`// TODO(feel): ${change?.error ?? 'no client state to change'}.`);
        break;
      }
      const todo = [];
      const decl = change.target.state;
      const body = [];
      if (action.confirm) {
        state.confirm = true;
        body.push(`if (!(await confirm(${textRef}.confirm${confirmTone(action, null)}))) return;`);
      }
      const update = stateUpdate(ctx, change, action, scope, imports, todo);
      if (todo.length) body.push(todoComment(todo, '').trimEnd());
      body.push(`${imports.add(stateStoreFile(decl), stateHookName(decl))}.getState().update(${update});`);
      body.push(...outcomeLines(ctx, state, action.on?.success, { textRef, phase: 'success', scope, indent: '' }));
      const awaits = body.some((l) => /\bawait\b/.test(l));
      flags.sync = !awaits;
      const usesRow = rowArg && body.some((l) => /\brow\b/.test(l));
      if (usesRow) state.rowArgs.add(key);
      fields.push(`run: ${awaits ? 'async ' : ''}(${usesRow ? rowArg : ''}) => {\n${body.map((l) => `${i2}  ${l}`).join('\n')}\n${i2}}`);
      break;
    }
    case 'signOut':
      state.signOut = true;
      fields.push('run: signOut');
      break;
    case 'download': {
      // download (D4): lo que devuelve una lectura, como archivo; si falla, el aviso común.
      const op = action.operation ? ctx.model.operations.get(action.operation) : null;
      if (!op) {
        fields.push('// TODO(feel): no operation yet (needs): wire the download when its contract arrives.');
        break;
      }
      const args = operationArgs(ctx, op, action.params, scope);
      const body = [
        ...(args.todo.length ? [todoComment(args.todo, '').trimEnd()] : []),
        'try {',
        `  await ${imports.add(DOWNLOAD_FILE, 'downloadFile')}(${str(op.path)}, ${args.params ?? '{}'}, ${str(downloadName(action, section, op))});`,
        ...catchLines(outcomeLines(ctx, state, undefined, { textRef: '', phase: 'error', scope, indent: '  ' })),
        '}'
      ];
      const usesRow = rowArg && body.some((l) => /\brow\b/.test(l));
      if (usesRow) state.rowArgs.add(key);
      fields.push(`run: async (${usesRow ? rowArg : ''}) => {\n${body.map((l) => `${i2}  ${l}`).join('\n')}\n${i2}}`);
      break;
    }
    default:
      break;
  }
  // track (D10): el evento de la acción al pulsarla. Con cuerpo propio (run), su primera línea; si no (enlaces,
  // modales, cerrar sesión, custom), una función `track` que llama la vista.
  const trackArgs = trackCall(action, (raw) => valueOf(raw, null, scope, ctx));
  if (trackArgs && action.kind !== 'submit') {
    const call = `${imports.add(ANALYTICS_GEN_FILE, 'track')}(${trackArgs});`;
    const at = fields.findIndex((f) => /^run: (async )?\(.*?\) => \{\n/.test(f));
    if (at >= 0) fields[at] = fields[at].replace(/\{\n/, `{\n${i2}  ${call}\n`);
    else {
      const usesRow = rowArg && /\brow\b/.test(call);
      if (usesRow) flags.trackRow = true;
      flags.track = true;
      fields.push(`track: (${usesRow ? rowArg : ''}) => ${call.slice(0, -1)}`);
    }
  }
  // badge (D8): un número del estado de cliente junto a la etiqueta.
  const badge = action.badge ? stateRead(ctx.model, ctx.page, action.badge, (ctx.uses.state ??= new Set())) : null;
  if (badge) {
    flags.badge = true;
    fields.push(`badge: ${badge}`);
  }
  return `${indent}${key}: {\n${fields.map((f) => `${i2}${literalEntry(f)}`).join('\n')}\n${indent}},`;
}

/** Las líneas que suscriben un hook a los stores de estos estados de cliente (D8): `const cartState = useCartStore();`. */
function storeHooks(ctx, ids, imports) {
  return [...new Set(ids)].sort().flatMap((id) => {
    const decl = stateIn(ctx.model, ctx.page, id);
    return decl ? [`  const ${stateVar(id)} = ${imports.add(stateStoreFile(decl), stateHookName(decl))}();`] : [];
  });
}

/** Un valor del DSL como valor de un tipo del estado de cliente: los objetos campo a campo (lo que falta, vacío). */
function stateValueCode(ctx, raw, type, scope, todo) {
  if (raw && typeof raw === 'object' && type.type === 'object') {
    const fields = Object.entries(type.fields).map(([name, t]) => `${objKey(name)}: ${raw[name] === undefined ? inlineLiteral(emptyValue(t)) : stateValueCode(ctx, raw[name], t, scope, todo)}`);
    return `{ ${fields.join(', ')} }`;
  }
  if (parseExpression(raw).source === 'literal') return inlineLiteral(raw);
  const code = valueOf(raw, null, scope, ctx);
  if (code === null) {
    todo.push(`value "${raw}"`);
    return 'undefined as never';
  }
  return { string: `String(${code})`, number: `Number(${code})`, boolean: `Boolean(${code})` }[type.type] ?? code;
}

/** Un valor JSON como literal de TS en una línea. */
function inlineLiteral(value) {
  if (value === null || typeof value !== 'object') return literal(value);
  if (Array.isArray(value)) return `[${value.map(inlineLiteral).join(', ')}]`;
  const entries = Object.entries(value).map(([k, v]) => `${objKey(k)}: ${inlineLiteral(v)}`);
  return entries.length ? `{ ${entries.join(', ')} }` : '{}';
}

/**
 * Lo que recibe update del store en una acción set, add o remove (D8): `(state) => ({ items: addTo(…) })`, con los
 * objetos intermedios de un campo anidado copiados.
 */
function stateUpdate(ctx, change, action, scope, imports, todo) {
  const { path } = change.target;
  const current = `state${path.map((segment) => `.${segment}`).join('')}`;
  const value = () => stateValueCode(ctx, action.value, valueType(change), scope, todo);
  let next;
  if (change.kind === 'set') next = action.value === undefined ? inlineLiteral(emptyValue(change.target.type)) : value();
  else if (change.kind === 'add') next = `${imports.add(CLIENT_STATE_FILE, 'addTo')}(${current}, ${value()}${change.key ? `, ${str(change.key)}` : ''})`;
  else if (change.key) next = `${imports.add(CLIENT_STATE_FILE, 'removeBy')}(${current}, ${str(change.key)}, ${value()})`;
  else next = `${imports.add(CLIENT_STATE_FILE, 'removeFrom')}(${current}, ${value()})`;
  const nest = (i) => (i === path.length - 1 ? `${path[i]}: ${next}` : `${path[i]}: { ...state.${path.slice(0, i + 1).join('.')}, ${nest(i + 1)} }`);
  const fields = nest(0);
  return `(${/\bstate\b/.test(fields) ? 'state' : ''}) => ({ ${fields} })`;
}

function actionsBlock(ctx, state, section, list, { textBase, scope, imports, indent }) {
  const actions = section[list] ?? [];
  if (!actions.length) return null;
  const keys = actionKeys(actions);
  const entries = actions.map((action, i) =>
    actionEntry(ctx, state, action, keys[i], { list, section, textRef: `${textBase}.${list}${prop(keys[i])}`, scope, imports, indent: `${indent}  ` })
  );
  return `${indent}${list}: {\n${entries.join('\n')}\n${indent}},`;
}

/** Schema Zod de un campo: reglas del spec + tipo del contrato (enum, entero…). */
function fieldSchema(field, rules, kind, state) {
  const v = rules;
  const custom = v.message ? str(v.message) : null;
  const withMessage = (call, args) => `.${call}(${[args, custom].filter((x) => x !== null && x !== '').join(', ')})`;
  let schema;
  let optionalWrap = !v.required;
  const upload = rules.upload;
  if (rules.valueType === 'file' && !upload?.operation) {
    // Un archivo que viaja en el cuerpo multipart del formulario: el File (o los File) tal cual.
    const picked = fileOf(state.ctx, state.imports);
    if (upload?.multiple) {
      state.common = true;
      return `z.array(${picked.schema(null)})${v.required ? `.min(1, ${custom ?? 'common.required'})` : ''}`;
    }
    if (!v.required) return `${picked.schema(null)}.optional()`;
    state.common = true;
    return picked.schema(custom ?? 'common.required');
  }
  if (rules.valueType === 'file' && upload.multiple) {
    // Varios archivos subidos aparte: la lista de sus referencias.
    state.common = true;
    return `z.array(z.string())${v.required ? `.min(1, ${custom ?? 'common.required'})` : ''}`;
  }
  if (rules.valueType === 'list' || rules.valueType === 'rows') {
    // Una lista (multiselect) o las filas de un repeater: min y max cuentan elementos; obligatoria, al menos uno.
    const item =
      rules.valueType === 'rows'
        ? zodObject(formFields(field.fields).map((child) => [child.name, fieldSchema(child, rules.rows.find((r) => r.name === child.name), undefined, state)]), '  ')
        : kind?.items?.enum && kind.items.type === 'string'
          ? `z.enum([${kind.items.enum.map((e) => str(e)).join(', ')}])`
          : 'z.string()';
    schema = `z.array(${item})`;
    if (v.min !== null) schema += withMessage('min', v.min);
    else if (v.required) {
      state.common = true;
      schema += `.min(1, ${custom ?? 'common.required'})`;
    }
    if (v.max !== null) schema += withMessage('max', v.max);
    return schema;
  }
  if (rules.valueType === 'daterange') {
    state.helpers.add('dateRange');
    return `dateRange(${v.required ? 'true' : ''})`;
  }
  if (kind?.enum && kind.type === 'string' && field.widget !== 'text') {
    state.helpers.add('choice');
    schema = `choice([${kind.enum.map((e) => str(e)).join(', ')}])`;
  } else if (kind?.type === 'integer' || kind?.type === 'number' || rules.valueType === 'number') {
    state.helpers.add('number');
    let chain = 'n';
    if (kind?.type === 'integer') chain += withMessage('int', '');
    if (v.min !== null) chain += withMessage('min', v.min);
    if (v.max !== null) chain += withMessage('max', v.max);
    schema = chain === 'n' ? 'number()' : `number((n) => ${chain})`;
  } else if (kind?.type === 'boolean' || rules.valueType === 'boolean') {
    if (v.required) {
      state.common = true;
      schema = `z.boolean().refine((value) => value, ${custom ?? 'common.required'})`;
    } else schema = 'z.boolean()';
    optionalWrap = false;
  } else {
    state.helpers.add('text');
    schema = 'text()';
    if (v.required) {
      state.common = true;
      schema += `.min(1, ${custom ?? 'common.required'})`;
    }
    if (v.minLength !== null) schema += withMessage('min', v.minLength);
    if (v.maxLength !== null) schema += withMessage('max', v.maxLength);
    if (v.pattern) schema += withMessage('regex', `new RegExp(${str(v.pattern)})`);
    if (rules.valueType === 'email' || kind?.format === 'email') schema += `.pipe(z.email(${custom ?? ''}))`;
    else if (rules.valueType === 'url' || kind?.format === 'uri') schema += `.pipe(z.url(${custom ?? ''}))`;
  }
  const remote = rules.remote ? state.ctx.model.operations.get(rules.remote.operation) : null;
  const param = remote ? remoteParam(field, remote) : null;
  if (remote?.kind === 'query' && param) {
    // validation.remote (D3): el servidor dice si vale (2xx) o no (4xx); se pregunta con el valor ya válido aquí.
    // Con el cliente tipado, sin caché: la respuesta de ayer no dice si el nombre está libre hoy.
    state.helpers.add('remoteValid');
    const client = state.imports.add(`src/api/${remote.service}/client.gen.ts`, `${camelCase(remote.service)}Api`);
    state.imports.add('src/common/lib/http.ts', 'request');
    schema += `.refine((value) => remoteValid(() => request(${client}.GET(${str(remote.path)}, { params: { query: { ${objKey(param)}: String(value) } } }))), ${str(rules.remote.message)})`;
  }
  if (optionalWrap) {
    state.helpers.add('optional');
    return `optional(${schema})`;
  }
  return schema;
}

function defaultValue(field, rules) {
  if (field.default !== undefined) return literal(field.default);
  if (rules.valueType === 'boolean') return 'false';
  if (rules.valueType === 'file') return rules.upload?.multiple ? '[]' : rules.upload?.operation ? "''" : null;
  if (rules.valueType === 'list' || rules.valueType === 'rows') return '[]';
  if (rules.valueType === 'daterange') return "{ from: '', to: '' }";
  return "''";
}

/** Árbol de nombres con punto (address.street) → { address: { street } }: el valor anidado que se envía. */
function nest(entries) {
  const tree = new Map();
  for (const [name, value] of entries) {
    const keys = String(name).split('.');
    let node = tree;
    for (const key of keys.slice(0, -1)) {
      if (!(node.get(key) instanceof Map)) node.set(key, new Map());
      node = node.get(key);
    }
    node.set(keys.at(-1), value);
  }
  return tree;
}

/** z.object({ … }) de [nombre, schema], con los nombres con punto anidados. */
function zodObject(entries, indent = '') {
  const render = (tree, pad) =>
    `z.object({\n${[...tree].map(([key, value]) => `${pad}  ${objKey(key)}: ${value instanceof Map ? render(value, `${pad}  `) : value},`).join('\n')}\n${pad}})`;
  return render(nest(entries), indent);
}

/** Objeto literal en una línea de [nombre, expresión], con los nombres con punto anidados. */
function nestedLiteral(entries) {
  const render = (tree) => `{ ${[...tree].map(([key, value]) => `${objKey(key)}: ${value instanceof Map ? render(value) : value}`).join(', ')} }`;
  return render(nest(entries));
}

const UI_STORE = 'src/common/stores/ui.store.ts';
/** src/common/lib/columns.ts: qué columnas se ven, con la elección del usuario (columns[].toggleable). */
const COLUMNS_FILE = 'src/common/lib/columns.ts';
/** src/common/lib/download.ts: una lectura que se guarda como archivo (kind: download). */
const DOWNLOAD_FILE = 'src/common/lib/download.ts';

function columnsLibFile(model) {
  return generated(
    COLUMNS_FILE,
    `${HEADER(model.name)}import type { ColumnChoice, ColumnConfig } from '../sections/section-types';

/** The columns shown: a toggleable one if the user chose it (or, without a choice, unless it starts hidden). */
export function shownColumns(columns: readonly ColumnConfig[], chosen: readonly string[] | undefined): ColumnConfig[] {
  return columns.filter((column) => (column.toggleable && chosen ? chosen.includes(column.field) : !column.hidden));
}

/** The toggleable columns and whether each one shows now. */
export function columnChoices(columns: readonly ColumnConfig[], chosen: readonly string[] | undefined): ColumnChoice[] {
  const shown = shownColumns(columns, chosen);
  return columns.filter((column) => column.toggleable).map((column) => ({ field: column.field, label: column.label, visible: shown.includes(column) }));
}

/** The choice after showing or hiding one column. */
export function toggleColumn(columns: readonly ColumnConfig[], chosen: readonly string[] | undefined, field: string): string[] {
  const visible = columnChoices(columns, chosen).filter((column) => column.visible).map((column) => column.field);
  return visible.includes(field) ? visible.filter((name) => name !== field) : [...visible, field];
}
`
  );
}

function downloadLibFile(model) {
  return generated(
    DOWNLOAD_FILE,
    `${HEADER(model.name)}import { useSessionStore } from '../stores/session.store';
import { ApiError, apiUrl } from './http';

/** The params of an operation, as the typed client takes them. */
interface DownloadParams {
  path?: Record<string, unknown>;
  query?: Record<string, unknown>;
}

/**
 * Saves what an operation returns as a file, named as the server says (Content-Disposition) or by filename.
 * Fails with an ApiError like the typed client.
 */
export async function downloadFile(path: string, params: DownloadParams, filename: string): Promise<void> {
  const filled = path.replace(/\\{([^}]+)\\}/g, (_, name: string) => encodeURIComponent(String(params.path?.[name] ?? '')));
  const url = new URL(apiUrl(filled), window.location.href);
  for (const [key, value] of Object.entries(params.query ?? {})) {
    for (const item of Array.isArray(value) ? value : [value]) {
      if (item !== undefined && item !== null && item !== '') url.searchParams.append(key, String(item));
    }
  }
  const token = useSessionStore.getState().token;
  const response = await fetch(url, { credentials: 'include', headers: token ? { Authorization: \`Bearer \${token}\` } : {} });
  if (!response.ok) throw new ApiError(response.status, null, response.statusText);
  const blob = await response.blob();
  const named = /filename\\*?=(?:UTF-8'')?"?([^";]+)"?/i.exec(response.headers.get('content-disposition') ?? '');
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = named ? decodeURIComponent(named[1] ?? filename) : filename;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 0);
}
`
  );
}

/** src/common/lib/upload.ts: la subida de un archivo aparte (upload.operation), con progreso. */
const UPLOAD_FILE = 'src/common/lib/upload.ts';

/**
 * Configuración de un campo file: límites y, con upload.operation, la función que sube un archivo y devuelve la
 * referencia (`upload.value` de la respuesta). La parte del cuerpo que lleva el archivo es la propiedad binaria.
 */
function fileConfig(ctx, upload, imports) {
  const parts = [];
  if (upload.accept) parts.push(`accept: ${str(upload.accept)}`);
  if (upload.maxSize !== null) parts.push(`maxSize: ${upload.maxSize}`);
  if (upload.multiple) parts.push('multiple: true');
  const op = upload.operation ? ctx.model.operations.get(upload.operation) : null;
  if (!op) return parts;
  if (op.pathParams.length) {
    parts.push(`upload: () => Promise.reject(new Error('TODO(feel): ${upload.operation} takes path params: upload it from the view'))`);
    return parts;
  }
  const part = Object.entries(op.kinds?.body ?? {}).find(([, kind]) => kind.format === 'binary')?.[0] ?? 'file';
  imports.add(UPLOAD_FILE, 'uploadFile');
  imports.add('src/common/lib/record.ts', 'fieldValue');
  imports.add('src/common/lib/record.ts', 'textOf');
  parts.push(
    `upload: (file: ${fileOf(ctx, imports).type()}, onProgress: (fraction: number) => void) => uploadFile(${str(op.method)}, ${str(op.path)}, ${str(part)}, file, onProgress).then((response) => textOf(fieldValue(response ?? {}, ${str(upload.value)})))`
  );
  return parts;
}

/** src/common/lib/upload.ts: XHR (fetch no informa del progreso de una subida), con la sesión y el error del cliente. */
function uploadLibFile(model) {
  return generated(
    UPLOAD_FILE,
    `${HEADER(model.name)}import { useSessionStore } from '../stores/session.store';
import { ApiError, apiUrl } from './http';

/**
 * Uploads one file as multipart/form-data (the part \`field\`) to an operation of the contract, reporting progress
 * from 0 to 1, and resolves its JSON response. Fails with an ApiError like the typed client.
 */
export function uploadFile(method: string, path: string, field: string, file: File, onProgress?: (fraction: number) => void): Promise<object | null> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open(method, apiUrl(path));
    xhr.withCredentials = true;
    const token = useSessionStore.getState().token;
    if (token) xhr.setRequestHeader('Authorization', \`Bearer \${token}\`);
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress?.(event.loaded / event.total);
    };
    xhr.onload = () => {
      if (xhr.status < 200 || xhr.status >= 300) {
        reject(new ApiError(xhr.status, null, xhr.statusText));
        return;
      }
      try {
        resolve(xhr.responseText ? (JSON.parse(xhr.responseText) as object) : null);
      } catch {
        resolve(null);
      }
    };
    xhr.onerror = () => reject(new ApiError(0, null, 'network error'));
    const body = new FormData();
    body.append(field, file);
    xhr.send(body);
  });
}
`
  );
}

/** Hook de un respiro para lo que se escribe en una búsqueda (combobox con options.search). */
const DEBOUNCE_FILE = 'src/common/hooks/use-debounced-value.ts';

/**
 * Opciones de un campo: `{ options, onSearch }`. `textRef` son sus textos (las opciones fijas) y `key` lo nombra
 * en el hook (su nombre completo). Un combobox con `options.search` busca lo que se escribe (`onSearch`).
 */
function optionsFrom(ctx, state, field, imports, indent, textRef, key = field.name) {
  if (Array.isArray(field.options)) {
    return { options: `[${field.options.map((o) => `{ value: ${str(String(o.value))}, label: ${textRef}.options${prop(String(o.value))} }`).join(', ')}]`, onSearch: null };
  }
  const source = field.options;
  const opRef = source?.operation ?? source?.search;
  if (!opRef) return { options: null, onSearch: null };
  const op = ctx.model.operations.get(opRef);
  if (!op || op.kind !== 'query') return { options: `[] /* TODO(feel): options from ${opRef} */`, onSearch: null };
  const collection = collectionOf(op.success.body);
  // Sin colección no hay de dónde sacar opciones: ni la query (quedaría sin leer y no compilaría) ni su búsqueda.
  if (!collection.found) return { options: `[] /* TODO(feel): ${opRef} returns no collection */`, onSearch: null };
  const dataVar = `${camelCase(key)}Options`;
  const query = imports.add(`src/api/${op.service}/queries.gen.ts`, queryName(op));
  const deps = dependsOn(field);
  let rows;
  let onSearch = null;
  if (source.search) {
    // Opciones de una búsqueda (D3): lo escrito, tras un respiro, va en q; sin texto no se busca.
    const typed = `${camelCase(key)}Search`;
    const term = `${camelCase(key)}Term`;
    onSearch = `set${pascalCase(key)}Search`;
    const args = operationArgs(ctx, op, source.params, { term });
    imports.add('react', 'useState');
    imports.add(DEBOUNCE_FILE, 'useDebouncedValue');
    imports.add('@tanstack/react-query', 'useQuery');
    state.queries.push(`${indent}const [${typed}, ${onSearch}] = useState('');`);
    state.queries.push(`${indent}const ${term} = useDebouncedValue(${typed});`);
    state.queries.push(`${todoComment(args.todo, indent)}${indent}const { data: ${dataVar} } = useQuery({ ...${query}(${args.params ?? ''}), enabled: ${term} !== '' });`);
    rows = collection.path ? `(${dataVar}?${prop(collection.path)} ?? [])` : `(${dataVar} ?? [])`;
  } else if (deps.length) {
    // Opciones que dependen de otros campos (D2): su valor va en la clave de la query, que espera mientras falte.
    const args = operationArgs(ctx, op, source.params, { values: 'values', watch: true });
    state.cond.roots.add('form');
    state.cond.helpers.add('isEmpty');
    state.cond.record = true;
    const enabled = deps.map((name) => `!isEmpty(fieldValue(values, ${str(name)}))`).join(' && ');
    imports.add('@tanstack/react-query', 'useQuery');
    state.queries.push(`${todoComment(args.todo, indent)}${indent}const { data: ${dataVar} } = useQuery({ ...${query}(${args.params ?? ''}), enabled: ${enabled} });`);
    rows = collection.path ? `(${dataVar}?${prop(collection.path)} ?? [])` : `(${dataVar} ?? [])`;
  } else {
    const args = operationArgs(ctx, op, source.params, {});
    imports.add('@tanstack/react-query', 'useSuspenseQuery');
    state.queries.push(`${todoComment(args.todo, indent)}${indent}const { data: ${dataVar} } = useSuspenseQuery(${query}(${args.params ?? ''}));`);
    state.suspense = true;
    rows = collectionRows(dataVar, collection, op);
  }
  imports.add('src/common/lib/record.ts', 'fieldValue');
  imports.add('src/common/lib/record.ts', 'textOf');
  return { options: `${rows}.map((option) => ({ value: textOf(fieldValue(option, ${str(source.value)})), label: textOf(fieldValue(option, ${str(source.label)})), row: option }))`, onSearch };
}

function sectionHook(ctx, entry, imports) {
  const { section, modal } = entry;
  const key = sectionKey(section);
  const textBase = `texts${prop(key)}`;
  const state = { mutations: [], queries: [], helpers: new Set(), rowArgs: new Set(), actionFlags: new Map(), cond: conditionUses(), ctx, imports };
  ctx.uses = { params: false, search: false, state: new Set() };
  // En un modal con dirección propia (D5), la sección lee la ruta del modal: sus parámetros y los de la página.
  const own = modal ? childOf(ctx.page, 'modal', modal) : null;
  ctx.routeParams = own ? [...ctx.page.routeParams, ...own.params] : null;
  const routeApi = own ? childRouteVar(own) : 'route';
  const body = [];
  const ret = [`text: ${textBase}`];
  const I = '    ';
  const read = readOf(ctx, section);
  let summary = `${section.type}${section.operation ? ` ← ${section.operation}` : ''}`;

  if (section.type === 'tabs' && section.routed && ctx.page.spec.sections.includes(section)) {
    // routed (D5): cada pestaña salvo la primera es una subruta; la activa es la que coincide.
    const children = childRoutes(ctx.page).filter((c) => c.kind === 'tab' && c.section === section);
    imports.add(routerOf(ctx).module, 'useMatch');
    state.navigate = true;
    for (const child of children) state.queries.push(`  const ${camelCase(`${child.id}-tab`)} = useMatch({ from: ${str(routerOf(ctx).childRouteId(ctx.page, child))}, shouldThrow: false });`);
    const first = section.tabs[0]?.id ?? '';
    ret.push(`active: ${children.map((c) => `${camelCase(`${c.id}-tab`)} ? ${str(c.id)} : `).join('')}${str(first)}`);
    const params = ctx.page.routeParams.length ? `, params: { ${ctx.page.routeParams.map((n) => `${objKey(n)}: params.${n}`).join(', ')} }` : '';
    if (ctx.page.routeParams.length) ctx.uses.params = true;
    const go = (path) => `void navigate({ to: ${str(routerOf(ctx).path(path))}${params}, search: true });`;
    const branches = children.map((c, i) => `${I}  ${i ? 'else ' : ''}if (id === ${str(c.id)}) ${go(c.path)}`);
    ret.push(`setActive: (id: string) => {\n${branches.join('\n')}\n${I}  else ${go(ctx.page.path)}\n${I}}`);
    if (section.tabs.some((tab) => conditional(tab.visible))) {
      ret.push(`visibleTabs: [${section.tabs.map((tab) => shownIf(tab.visible, str(tab.id), { asConst: false })).join(', ')}] as string[]`);
    }
  } else if (section.type === 'tabs') {
    ctx.uses.search = true;
    state.navigateSearch = true;
    ret.push(`active: search${prop(tabKey(section))} ?? ${str(section.tabs[0]?.id ?? '')}`);
    ret.push(`setActive: (id: string) => {\n${I}  void navigateSearch({ search: (prev) => ({ ...prev, ${tabKey(section)}: id }) });\n${I}}`);
    if (section.tabs.some((tab) => conditional(tab.visible))) {
      ret.push(`visibleTabs: [${section.tabs.map((tab) => shownIf(tab.visible, str(tab.id), { asConst: false })).join(', ')}] as string[]`);
    }
  } else if (read && section.type !== 'form') {
    const { call: plainCall, todo, infinite } = readCall(ctx, section, read, imports);
    // refresh y cache (D6): opciones de la query de la sección; el loader precarga con las de siempre.
    const call = withLiveOptions(plainCall, section);
    imports.add('@tanstack/react-query', infinite ? 'useSuspenseInfiniteQuery' : 'useSuspenseQuery');
    state.suspense = true;
    const collection = read.collection;
    if (infinite) {
      // Las páginas cargadas, una tras otra: la vista pinta todas y LoadMore pide la siguiente.
      state.infinite = true;
      body.push(`${todoComment(todo, '  ')}  const { data, fetchNextPage, hasNextPage, isFetchingNextPage } = useSuspenseInfiniteQuery(${call});`);
      body.push(`  const rows = data.pages.flatMap((page) => ${collectionRows('page', collection, read.op)});`);
    } else if (COLLECTIONS.has(section.type) || section.type === 'chart') {
      if (collection.found) {
        body.push(`${todoComment(todo, '  ')}  const { data } = useSuspenseQuery(${call});`);
        body.push(`  const rows = ${collectionRows('data', collection, read.op)};`);
      } else {
        body.push(`${todoComment(todo, '  ')}  useSuspenseQuery(${call});`);
        body.push(`  // TODO(feel): ${section.operation} returns no collection in its example: point rows at it.`);
        body.push('  const rows: readonly Record<string, unknown>[] = [];');
      }
    } else if (section.type === 'custom') {
      // Lo pinta un componente propio: recibe la respuesta entera y, si es una colección, sus filas.
      body.push(`${todoComment(todo, '  ')}  const { data } = useSuspenseQuery(${call});`);
      ret.push('data');
      if (read.rows) ret.push(`rows: ${collectionRows('data', collection, read.op)}`);
    } else {
      // Un registro con listas dentro (tags, variants) sigue siendo un registro: solo un sobre de colección no lo es.
      const isRecord = collection.envelope ? false : read.op.success.body && typeof read.op.success.body === 'object';
      if (isRecord) body.push(`${todoComment(todo, '  ')}  const { data: record } = useSuspenseQuery(${call});`);
      else {
        body.push(`${todoComment(todo, '  ')}  useSuspenseQuery(${call});`);
        body.push(`  // TODO(feel): ${section.operation} does not return one record: pick it from the response.`);
        body.push('  const record = {};');
      }
    }
    // realtime (D6): cada evento del flujo deja vieja la lectura de la sección (y las de invalidates).
    const realtime = liveDataOf(section)?.realtime;
    if (realtime) {
      const refs = [read.op.ref, ...realtime.invalidates];
      const keys = refs.map((ref) => ctx.model.operations.get(ref)).filter(Boolean).map((op) => operationPrefix(op, imports));
      body.push(`  ${imports.add(REALTIME_FILE, 'useRealtime')}(${str(realtime.sse)}, ${str(realtime.event)}, [${keys.join(', ')}]);`);
    }
  } else if (section.operation && section.type !== 'form') {
    summary += ' (not a read)';
  }

  // Un elemento de una lista (columna, campo, pestaña) que solo está si se cumple su `visible`.
  function shownIf(raw, item, { roots = HOOK_ROOTS, asConst = true } = {}) {
    if (!conditional(raw)) return item;
    const code = conditionCode(raw, roots, state.cond) ?? 'true';
    return `...(${code} ? ${asConst ? `([${item}] as const)` : `[${item}]`} : [])`;
  }

  // source (D8): las filas son una lista del estado de cliente, suscrita; identifica sus filas el key de sus acciones.
  const source = COLLECTIONS.has(section.type) && section.source ? readState(ctx.model.state ?? [], ctx.page.module, section.source) : null;
  const sourceRows = source && !source.error && source.type.type === 'list' ? stateRead(ctx.model, ctx.page, section.source, ctx.uses.state) : null;
  const sourceKey = sourceRows
    ? ([...(section.actions ?? []), ...(section.rowActions ?? [])].map((action) => stateChange(ctx.model.state, ctx.page.module, action)).find((c) => c && !c.error && c.key)?.key ?? null)
    : null;
  const sample = sourceRows ? emptyValue(source.type.of) : (read?.collection.row ?? null);
  const rowScope = { row: 'row', sample, rowType: '(typeof rows)[number]' };

  if (COLLECTIONS.has(section.type)) {
    if (sourceRows) body.push(`  const rows = ${sourceRows};`);
    else if (!read) body.push(`  // TODO(feel): ${section.needs ? 'no operation yet (needs)' : 'no operation'}: the rows come from the agent.\n  const rows: readonly Record<string, unknown>[] = [];`);
    if (section.type === 'table') {
      imports.add('src/common/sections/section-types.ts', 'ColumnConfig', { type: true });
      // Una columna hidden sin toggleable no se pinta nunca; las toggleable las elige el usuario (ui.store).
      const toggles = section.columns.some((c) => c.toggleable);
      const columns = section.columns
        .filter((c) => c.toggleable || !c.hidden)
        .map((c) => {
          const parts = [`field: ${str(c.field)}`, `label: ${textBase}.columns${prop(c.field)}`];
          if (c.format) parts.push(`format: ${str(c.format)}`);
          if (c.sortable) parts.push('sortable: true');
          if (c.align) parts.push(`align: ${str(c.align)}`);
          if (c.hidden) parts.push('hidden: true');
          if (c.toggleable) parts.push('toggleable: true');
          return `${toggles ? '  ' : I}  ${shownIf(c.visible, `{ ${parts.join(', ')} }`)},`;
        });
      if (toggles) {
        const table = str(`${ctx.page.id}#${section.id}`);
        imports.add(UI_STORE, 'useUiStore');
        for (const name of ['shownColumns', 'columnChoices', 'toggleColumn']) imports.add(COLUMNS_FILE, name);
        state.queries.push(`  const allColumns = [\n${columns.join('\n')}\n  ] satisfies ColumnConfig[];`);
        state.queries.push(`  const chosenColumns = useUiStore((state) => state.columns[${table}]);`);
        state.queries.push('  const setColumns = useUiStore((state) => state.setColumns);');
        ret.push('columns: shownColumns(allColumns, chosenColumns)');
        ret.push(`columnToggle: {\n${I}  columns: columnChoices(allColumns, chosenColumns),\n${I}  onToggle: (field: string) => setColumns(${table}, toggleColumn(allColumns, chosenColumns, field)),\n${I}}`);
      } else ret.push(`columns: [\n${columns.join('\n')}\n${I}] satisfies ColumnConfig[]`);
      if (section.selection && section.selection !== 'none') {
        // selection (D4): las filas elegidas, por su rowKey; las bulkActions actúan sobre ellas.
        imports.add('react', 'useState');
        state.queries.push('  const [selected, setSelected] = useState<string[]>([]);');
        ret.push(`selection: { mode: ${str(section.selection)} as const, selected, onChange: setSelected }`);
      }
    } else {
      ret.push(`item: ${literal(section.item ?? {}, I)}`);
    }
    ret.push('rows');
    const idKey = sourceKey ?? recordKey(sample);
    ret.push(idKey ? `rowKey: (row: (typeof rows)[number]) => String(row${prop(idKey)})` : 'rowKey: (row: (typeof rows)[number]) => JSON.stringify(row)');
    if (section.empty) ret.push(`empty: ${textBase}.empty`);
    if (section.filters?.length) {
      ctx.uses.search = true;
      state.navigateSearch = true;
      const names = section.filters.map((f) => f.name);
      ret.push(`filters: { ${names.map((n) => `${objKey(n)}: search${prop(n)}`).join(', ')} }`);
      const reset = paginated(section) ? `, ${pageKey(section)}: undefined` : '';
      ret.push(
        `setFilters: (values: { ${names.map((n) => `${objKey(n)}?: string | undefined`).join('; ')} }) => {\n${I}  void navigateSearch({ search: (prev) => ({ ...prev, ...values${reset} }) });\n${I}}`
      );
    }
    const { sort, search } = collectionOptions(section, read?.op ?? null);
    const resetPage = paginated(section) ? `, ${pageKey(section)}: undefined` : '';
    if (sort && section.type === 'table') {
      // sort (D4): el orden vive en la URL (`-price`); las columnas sortable lo cambian y la lectura lo envía.
      ctx.uses.search = true;
      state.navigateSearch = true;
      imports.add(SORT_FILE, 'parseSort');
      imports.add(SORT_FILE, 'sortText');
      imports.add('src/common/sections/section-types.ts', 'SortState', { type: true });
      if (read && !sort.param) ret.push(`// TODO(feel): ${section.operation} takes no sort param: sort the rows here or add one to the contract.`);
      ret.push(`sort: parseSort(search.${sortKey(section)}${sort.default ? ` ?? ${str(sort.default)}` : ''})`);
      ret.push(`setSort: (sort: SortState) => {\n${I}  void navigateSearch({ search: (prev) => ({ ...prev, ${sortKey(section)}: sortText(sort)${resetPage} }) });\n${I}}`);
    } else if (sort && read && !sort.param) {
      ret.push(`// TODO(feel): ${section.operation} takes no sort param: sort the rows here or add one to the contract.`);
    }
    if (search) {
      // search (D4): lo buscado vive en la URL y va en el parámetro de query; en vivo, la página se reemplaza.
      ctx.uses.search = true;
      state.navigateSearch = true;
      if (search.live) state.deferSearch = true;
      if (read && !search.found) ret.push(`// TODO(feel): ${section.operation} takes no "${search.param}" query param: filter the rows here or add it to the contract.`);
      const texts = sectionTexts(section).search ?? {};
      if (!texts.label) state.common = true;
      const parts = [
        `value: search${prop(search.param)} ?? ''`,
        `label: ${texts.label ? `${textBase}.search.label` : 'common.search'}`,
        ...(texts.placeholder ? [`placeholder: ${textBase}.search.placeholder`] : []),
        ...(search.live ? ['live: true'] : []),
        `onSearch: (term: string) => {\n${I}    void navigateSearch({ search: (prev) => ({ ...prev, ${objKey(search.param)}: term || undefined${resetPage} })${search.live ? ', replace: true' : ''} });\n${I}  }`
      ];
      ret.push(`searchBox: {\n${parts.map((l) => `${I}  ${l},`).join('\n')}\n${I}}`);
    }
    const link = rowLinkOf(section);
    if (link) {
      // rowLink (D4): a dónde lleva un clic en un elemento, como el enlace de una acción navigate de la fila.
      const target = navigateTarget(ctx, link.to, link.params, rowScope);
      if (target) {
        if (target.todo.length) ret.push(`// TODO(feel): resolve ${target.todo.join(', ')}.`);
        const to = `{ to: ${target.to} as const${target.params ? `, params: ${target.params}` : ''}${target.search ? `, search: ${target.search}` : ''} }`;
        ret.push(`rowLink: (row: (typeof rows)[number]) => (${to})`);
      }
    }
    const paging = paginationOf(section, read?.op ?? null);
    if (paging && read && !paging.param) {
      ret.push(`// TODO(feel): ${section.operation} takes no page param: it loads one page until the contract has one.`);
    }
    if (paging?.mode === 'pages') {
      ctx.uses.search = true;
      state.navigateSearch = true;
      const total = read?.collection.total;
      const lines = [`page: search.${pageKey(section)} ?? 1`];
      if (total) lines.push(`pageCount: data${prop(total)}`);
      else if (paging.pageSize) lines.push(`hasNext: rows.length >= ${paging.pageSize}`);
      else lines.push('// TODO(feel): the contract returns no page count: next stays enabled while the page has rows.', 'hasNext: rows.length > 0');
      lines.push(`onPageChange: (page: number) => {\n${I}    void navigateSearch({ search: (prev) => ({ ...prev, ${pageKey(section)}: page }) });\n${I}  }`);
      ret.push(`pagination: {\n${lines.map((l) => `${I}  ${l}${l.startsWith('//') ? '' : ','}`).join('\n')}\n${I}}`);
    }
    if (state.infinite) {
      ret.push(`more: {\n${I}  hasNext: hasNextPage,\n${I}  loading: isFetchingNextPage,\n${I}  onMore: () => {\n${I}    void fetchNextPage();\n${I}  },\n${I}}`);
    }
  }

  if (RECORDS.has(section.type)) {
    if (!read) body.push(`  // TODO(feel): ${section.needs ? 'no operation yet (needs)' : 'no operation'}: the record comes from the agent.\n  const record = {};`);
    imports.add('src/common/sections/section-types.ts', 'DisplayField', { type: true });
    const fields = (section.fields ?? []).map((f) => {
      const parts = [`name: ${str(f.name)}`, `label: ${textBase}.fields${prop(f.name)}.label`];
      if (f.format) parts.push(`format: ${str(f.format)}`);
      if (f.help) parts.push(`help: ${textBase}.fields${prop(f.name)}.help`);
      return `${I}  ${shownIf(f.visible, `{ ${parts.join(', ')} }`)},`;
    });
    ret.push(`fields: [\n${fields.join('\n')}\n${I}] satisfies DisplayField[]`);
    ret.push('record');
  }

  if (section.type === 'chart') {
    if (!read) body.push(`  // TODO(feel): ${section.needs ? 'no operation yet (needs)' : 'no operation'}: the points come from the agent.\n  const rows: readonly Record<string, unknown>[] = [];`);
    const [labelField, valueField] = section.fields ?? [];
    imports.add('src/common/lib/record.ts', 'fieldValue');
    imports.add('src/common/lib/record.ts', 'textOf');
    if (labelField && valueField) {
      ret.push(`points: rows.map((row) => ({ label: textOf(fieldValue(row, ${str(labelField.name)})), value: Number(fieldValue(row, ${str(valueField.name)})) }))`);
      if (valueField.format) ret.push(`format: ${str(valueField.format)} as const`);
    } else {
      ret.push('// TODO(feel): a chart needs two fields (label, value).');
      ret.push('points: rows.map((row, index) => ({ label: textOf(fieldValue(row, "name")) || String(index + 1), value: 0 }))');
    }
  }

  let schemaBlock = '';
  if (section.type === 'form') {
    const op = section.operation ? ctx.model.operations.get(section.operation) : null;
    const schemaName = `${key}Schema`;
    // Los campos como se envían: los de un group con su nombre completo (address.street) y su condición heredada.
    const leaves = formFields(section.fields);
    // Un campo obligatorio solo si se ve, o con un required condicional: el schema lo deja opcional y un
    // refine lo exige cuando se cumple su condición (que lee los valores y la sesión).
    const entries = leaves.map((f) => {
      const rules = fieldRules(f, op?.body ?? null);
      const when = Boolean(rules.requiredWhen) || (rules.required && conditional(f.visible));
      return { field: f, rules, when, schema: fieldSchema(f, when ? { ...rules, required: false } : rules, op?.kinds?.body?.[f.name], state) };
    });
    const rulesOf = new Map(entries.map((e) => [e.field.name, e.rules]));
    imports.add('zod', 'z');
    const schemaUses = conditionUses();
    const pathOf = (name) => String(name).split('.').map(str).join(', ');
    let schemaExpr = zodObject(entries.map((e) => [e.field.name, e.schema]));
    for (const e of entries.filter((x) => x.rules.match)) {
      const nested = e.field.name.includes('.') || e.rules.match.includes('.');
      const read = (name) => (nested ? `fieldValue(values, ${str(name)})` : `values${prop(name)}`);
      if (nested) schemaUses.record = true;
      schemaExpr += `.refine((values) => ${read(e.field.name)} === ${read(e.rules.match)}, { path: [${pathOf(e.field.name)}], message: ${e.rules.message ? str(e.rules.message) : 'common.mismatch'} })`;
      if (!e.rules.message) state.common = true;
    }
    // El schema vive fuera de React: el estado de cliente (D8) se lee del store en el momento de validar.
    const schemaState = (id) => {
      const decl = stateIn(ctx.model, ctx.page, id);
      return decl ? `${imports.add(stateStoreFile(decl), stateHookName(decl))}.getState()` : 'undefined';
    };
    const schemaRoots = { form: 'values', session: 'useSessionStore.getState().user', state: schemaState };
    for (const e of entries.filter((x) => x.when)) {
      const parts = [
        conditional(e.field.visible) ? (conditionCode(e.field.visible, schemaRoots, schemaUses) ?? 'true') : null,
        e.rules.requiredWhen ? (conditionCode(e.rules.requiredWhen, schemaRoots, schemaUses) ?? 'false') : null
      ].filter(Boolean);
      schemaUses.helpers.add('isEmpty');
      schemaUses.record = true;
      state.common = true;
      schemaExpr += `.refine((values) => !(${parts.join(' && ')} && isEmpty(fieldValue(values, ${str(e.field.name)}))), { path: [${pathOf(e.field.name)}], message: common.required })`;
    }
    importConditionHelpers(imports, schemaUses);
    if (schemaUses.roots.has('session')) imports.add(SESSION_STORE, 'useSessionStore');
    for (const helper of [...state.helpers].sort()) imports.add('src/common/lib/form-schema.ts', helper);
    if (state.common) imports.add('src/common/messages.ts', 'messages as common');
    schemaBlock = `/** Validation of the "${section.id}" form: rules of the spec and types of the contract. */\nexport const ${schemaName} = ${schemaExpr};\n\n`;

    // defaults (D3): lo que prellena el formulario se lee antes de crearlo; cada campo toma su valor, si lo trae.
    let prefill = null;
    if (read) {
      const { call, todo } = readCall(ctx, section, read, imports);
      imports.add('@tanstack/react-query', 'useSuspenseQuery');
      imports.add('src/common/lib/record.ts', 'valueOr');
      state.suspense = true;
      body.push(`${todoComment(todo, '  ')}  const { data: initial } = useSuspenseQuery(${call});`);
      prefill = 'initial';
      summary += ` (prefilled from ${section.defaults.operation})`;
    }
    imports.add('react-hook-form', 'useForm');
    imports.add('@hookform/resolvers/zod', 'zodResolver');
    const defaults = entries
      .map((e) => [e.field.name, defaultValue(e.field, e.rules)])
      .filter(([, v]) => v !== null)
      .map(([name, value]) => [name, prefill ? `valueOr(${prefill}, ${str(name)}, ${value})` : value]);
    body.push(`  const form = useForm({\n    resolver: zodResolver(${schemaName}),\n    defaultValues: ${nestedLiteral(defaults)},\n  });`);
    // Los valores mientras se editan, si alguna condición o alguna opción los lee (se decide al final).
    body.push(WATCH_MARK);
    const resets = entries.filter((e) => e.field.reset?.length);
    if (resets.length) {
      imports.add('react', 'useEffect');
      const defaultOf = new Map(entries.map((e) => [e.field.name, defaultValue(e.field, e.rules)]));
      const cases = resets.map(
        (e) => `      if (name === ${str(e.field.name)}) {\n${e.field.reset
          .filter((target) => defaultOf.get(target) !== null && defaultOf.has(target))
          .map((target) => `        form.setValue(${str(target)}, ${defaultOf.get(target)});`)
          .join('\n')}\n      }`
      );
      body.push(`  // reset: changing a field empties the ones that depend on it.\n  useEffect(() => {\n    const { unsubscribe } = form.watch((_, { name }) => {\n${cases.join('\n')}\n    });\n    return unsubscribe;\n  }, [form]);`);
    }
    const formRoots = { ...HOOK_ROOTS, form: 'values' };
    const code = (raw) => (raw === undefined ? null : typeof raw === 'boolean' ? String(raw) : (conditionCode(raw, formRoots, state.cond) ?? 'true'));
    // La configuración de cada campo, como en el diseño: un group lleva la de sus campos (nombres completos) y un
    // repeater la de los campos de cada fila (nombres dentro de la fila, sin condiciones).
    const configOf = (field, { prefix, texts, row }) => {
      const name = prefix ? `${prefix}.${field.name}` : field.name;
      const textRef = `${texts}${prop(field.name)}`;
      const rules = row ? fieldRules(field) : (rulesOf.get(name) ?? fieldRules(field));
      const parts = [`name: ${str(row ? field.name : name)}`, `label: ${textRef}.label`, `widget: ${str(field.widget ?? 'input')}`];
      if (field.type) parts.push(`type: ${str(field.type)}`);
      if (field.placeholder) parts.push(`placeholder: ${textRef}.placeholder`);
      if (field.help) parts.push(`help: ${textRef}.help`);
      if (rules.requiredWhen && !row) parts.push(`required: ${code(rules.requiredWhen)}`);
      else if (rules.required || (field.widget === 'repeater' && rules.min > 0)) parts.push('required: true');
      const own = (raw) => (row && typeof raw === 'object' ? undefined : raw);
      // disabled: el declarado, y mientras falte un campo del que dependen sus opciones.
      const deps = row ? [] : dependsOn(field);
      const disabled = [code(own(field.disabled)), ...deps.map((dep) => `isEmpty(fieldValue(values, ${str(dep)}))`)].filter((c) => c && c !== 'false');
      if (deps.length) {
        state.cond.roots.add('form');
        state.cond.helpers.add('isEmpty');
        state.cond.record = true;
      }
      if (disabled.length) parts.push(`disabled: ${disabled.join(' || ')}`);
      const readOnly = code(own(field.readonly));
      if (readOnly && readOnly !== 'false') parts.push(`readOnly: ${readOnly}`);
      const { options, onSearch } = optionsFrom(ctx, state, { ...field }, imports, '  ', textRef, name);
      if (options) parts.push(`options: ${options}`);
      if (onSearch) parts.push(`onSearch: ${onSearch}`);
      if (field.widget === 'file') parts.push(...fileConfig(ctx, rules.upload ?? fieldRules(field).upload, imports));
      if (field.widget === 'group') {
        parts.push(`fields: [${(field.fields ?? []).map((child) => configOf(child, { prefix: name, texts: `${textRef}.fields`, row })).join(', ')}]`);
      }
      if (field.widget === 'repeater') {
        const children = formFields(field.fields);
        parts.push(`fields: [${children.map((child) => configOf(child, { prefix: name, texts: `${textRef}.fields`, row: true })).join(', ')}]`);
        parts.push(`row: ${nestedLiteral(children.map((child) => [child.name, defaultValue(child, fieldRules(child))]).filter(([, v]) => v !== null))}`);
        if (rules.min !== null) parts.push(`min: ${rules.min}`);
        if (rules.max !== null) parts.push(`max: ${rules.max}`);
      }
      const config = `{ ${parts.join(', ')} }`;
      const visible = own(field.visible);
      return conditional(visible) ? `...(${code(visible)} ? ([${config}] as const) : [])` : config;
    };
    const configs = (section.fields ?? []).map((field) => `${I}  ${configOf(field, { prefix: '', texts: `${textBase}.fields`, row: false })},`);
    ret.push('form');
    if (section.steps?.length) {
      // steps (D3): el paso va en la URL; «siguiente» valida solo los campos del paso y la vista pinta solo esos.
      ctx.uses.search = true;
      state.navigateSearch = true;
      const ids = section.steps.map((s) => s.id);
      const go = (expr) => `void navigateSearch({ search: (prev) => ({ ...prev, ${stepKey(section)}: ${expr} }) })`;
      body.push(
        `  const stepFields = { ${section.steps.map((s) => `${objKey(s.id)}: [${s.fields.map(str).join(', ')}]`).join(', ')} } as const;`,
        `  const stepOrder = [${ids.map(str).join(', ')}] as const;`,
        `  const requested = search${prop(stepKey(section))};`,
        `  const step = stepOrder.find((id) => id === requested) ?? ${str(ids[0])};`,
        '  const stepAt = stepOrder.indexOf(step);'
      );
      ret.push(`fields: ([\n${configs.join('\n')}\n${I}] as const).filter((field) => (stepFields[step] as readonly string[]).includes(field.name))`);
      ret.push(
        `wizard: {\n${I}  steps: stepOrder.map((id) => ({ id, title: ${textBase}.steps[id] })),\n${I}  active: step,\n${I}  first: stepAt === 0,\n${I}  last: stepAt === stepOrder.length - 1,\n` +
          `${I}  next: async () => {\n${I}    const following = stepOrder[stepAt + 1];\n${I}    if (following && (await form.trigger([...stepFields[step]]))) ${go('following')};\n${I}  },\n` +
          `${I}  back: () => {\n${I}    const previous = stepOrder[stepAt - 1];\n${I}    if (previous) ${go('previous')};\n${I}  },\n${I}}`
      );
    } else ret.push(`fields: [\n${configs.join('\n')}\n${I}] as const`);
    if (section.unsaved === 'confirm') {
      // unsaved (D3): salir con cambios sin enviar pide confirmación (y el navegador avisa al cerrar la pestaña).
      imports.add(routerOf(ctx).module, 'useBlocker');
      imports.add('react-hook-form', 'useFormState');
      imports.add('react', 'useRef');
      state.confirm = true;
      state.common = true;
      body.push(
        '  // unsaved: leaving with changes that were not sent asks first (not after a successful submit).',
        '  const { isDirty } = useFormState({ control: form.control });',
        '  const sent = useRef(false);',
        "  useBlocker({\n    // Only leaving the page: a step or a filter changes the search params of the same path.\n    shouldBlockFn: async ({ current, next }) =>\n      current.pathname !== next.pathname && isDirty && !sent.current && !(await confirm(common.unsaved)),\n    enableBeforeUnload: () => isDirty && !sent.current,\n  });"
      );
    }

    const submit = [];
    // El formulario de auth.signIn no llama a la operación: abre la sesión (token, usuario) con auth.gen.ts.
    const signsIn = Boolean(authOf(ctx.model)) && section.operation === ctx.model.auth.signIn;
    if (op && op.kind === 'mutation') {
      const scope = { values: 'values' };
      const args = signsIn ? { params: null, todo: [] } : operationArgs(ctx, op, section.params, scope);
      let variables;
      if (signsIn) {
        state.mutations.push(`const mutation = useMutation({ mutationFn: ${imports.add(AUTH_FILE, 'signIn')} });`);
        variables = op.request ? 'values' : '';
      } else {
        state.mutations.push(`const mutation = useMutation(${imports.add(`src/api/${op.service}/mutations.gen.ts`, mutationName(op))}());`);
        // Lo que el contrato exige y el formulario no siempre envía (opcional, condicional o ausente) no casa con el
        // tipo del cuerpo: se envía tipado como el contrato y un TODO lo dice (el validador avisa: CHK-FORM-FIELD).
        const unsent = op.request && op.body ? op.body.required.filter((name) => !alwaysSent(section.fields ?? [], name)) : [];
        const body = unsent.length ? `values as ${imports.add(`src/api/${op.service}/types.gen.ts`, `${pascalCase(op.operationId)}Body`, { type: true })}` : 'values';
        if (unsent.length) {
          submit.push(`// TODO(feel): the contract requires ${unsent.join(', ')} and the form does not always send ${unsent.length > 1 ? 'them' : 'it'}: make the field required in the spec or send a value here.`);
        }
        const parts = [args.params ? `params: ${args.params}` : null, op.request ? `body: ${body}` : null].filter(Boolean);
        variables = parts.length ? `{ ${parts.join(', ')} }` : '';
      }
      if (args.todo.length) submit.push(todoComment(args.todo, '').trimEnd());
      // track (D10) del submit: al enviar (ya validado), con los valores del formulario.
      const sends = (section.actions ?? []).find((a) => a.kind === 'submit');
      const sent = sends ? trackCall(sends, (raw) => valueOf(raw, null, { values: 'values' }, ctx)) : null;
      if (sent) submit.push(`${imports.add(ANALYTICS_GEN_FILE, 'track')}(${sent});`);
      if (section.on?.success?.alert || section.on?.error?.alert) {
        state.alert = true;
        submit.push('setAlert(null);');
      }
      submit.push('try {');
      submit.push(`  await mutation.mutateAsync(${variables});`);
      submit.push(...catchLines(outcomeLines(ctx, state, section.on?.error, { textRef: `${textBase}.on`, phase: 'error', scope, indent: '  ' })));
      submit.push('  return;');
      submit.push('}');
      // unsaved: lo enviado ya no está pendiente: la navegación de on.success no se bloquea y, si se queda en la
      // página, lo enviado pasa a ser el valor inicial.
      const unsaved = section.unsaved === 'confirm';
      if (unsaved) submit.push('sent.current = true;');
      if (signsIn && ctx.page.login) {
        // Tras el login se vuelve a la página protegida de ?redirect; si no hay, al destino de on.success (o a /).
        const { navigate: to, params, ...rest } = section.on?.success ?? {};
        submit.push(...outcomeLines(ctx, state, rest, { textRef: `${textBase}.on`, phase: 'success', scope, indent: '' }));
        ctx.uses.search = true;
        state.navigate = true;
        submit.push(`const back = ${imports.add(AUTH_FILE, 'safeRedirect')}(search.redirect);`);
        submit.push('if (back) {', '  await navigate({ href: back });', '  return;', '}');
        const fallback = to ? outcomeLines(ctx, state, { navigate: to, params }, { textRef: `${textBase}.on`, phase: 'success', scope, indent: '' }) : [];
        submit.push(...(fallback.length ? fallback : ["await navigate({ to: '/' });"]));
      } else {
        submit.push(...outcomeLines(ctx, state, section.on?.success, { textRef: `${textBase}.on`, phase: 'success', scope, indent: '' }));
      }
      if (unsaved) submit.push('form.reset(form.getValues());', 'sent.current = false;');
      ret.push('pending: mutation.isPending');
      const usesValues = submit.some((l) => /\bvalues\b/.test(l));
      ret.push(`submit: async (${usesValues ? `values: z.output<typeof ${schemaName}>` : ''}) => {\n${submit.map((l) => `${I}  ${l}`).join('\n')}\n${I}}`);
    } else {
      ret.push(
        `// TODO(feel): ${op ? `${section.operation} is a read, not a submit` : 'no operation yet (needs)'}: send the values when its contract arrives.`
      );
      ret.push('pending: false');
      ret.push(`submit: (values: z.output<typeof ${schemaName}>) => values`);
    }
  }

  const actions = actionsBlock(ctx, state, section, 'actions', { textBase, scope: section.type === 'form' ? { form: true } : {}, imports, indent: I });
  const rowActions = COLLECTIONS.has(section.type) ? actionsBlock(ctx, state, section, 'rowActions', { textBase, scope: rowScope, imports, indent: I }) : null;
  const selecting = section.type === 'table' && section.selection && section.selection !== 'none';
  const bulkActions = selecting ? actionsBlock(ctx, state, section, 'bulkActions', { textBase, scope: { selection: 'selected' }, imports, indent: I }) : null;
  if (state.alert) ret.push('alert');

  // Lo que leen las condiciones: la sesión, la ruta, la query y, en un formulario, sus valores (useWatch).
  importConditionHelpers(imports, state.cond);
  if (state.cond.roots.has('session')) state.user = true;
  if (state.cond.roots.has('route')) ctx.uses.params = true;
  if (state.cond.roots.has('query')) ctx.uses.search = true;
  const watching = state.cond.roots.has('form');
  if (watching) imports.add('react-hook-form', 'useWatch');
  const markAt = body.indexOf(WATCH_MARK);
  if (markAt >= 0) {
    if (watching) body[markAt] = '  const values = useWatch({ control: form.control });';
    else body.splice(markAt, 1);
  }

  // track (D10): el evento de la sección cuando se ve (tras cargar lo que lee).
  const seen = trackCall(section, (raw) => valueOf(raw, null, {}, ctx));
  if (seen) state.queries.push(`  ${imports.add(ANALYTICS_GEN_FILE, 'useTrackOnce')}(${seen});`);

  // Estado y hooks, en el orden de las reglas de React (todos arriba, sin condiciones).
  const head = [];
  if (ctx.uses.params) head.push(`  const params = ${routeApi}.useParams();`);
  if (ctx.uses.search && state.deferSearch) {
    // Una búsqueda en vivo cambia la URL a cada pausa: con el valor diferido la tabla sigue a la vista mientras
    // carga la siguiente, en lugar de suspenderse (y perder el foco de la caja).
    imports.add('react', 'useDeferredValue');
    head.push(`  const search = useDeferredValue(${routeApi}.useSearch());`);
  } else if (ctx.uses.search) head.push(`  const search = ${routeApi}.useSearch();`);
  if (state.navigateSearch) head.push(`  const navigateSearch = ${routeApi}.useNavigate();`);
  if (state.navigate) {
    imports.add(routerOf(ctx).module, 'useNavigate');
    head.push('  const navigate = useNavigate();');
  }
  if (state.queryClient) {
    imports.add('@tanstack/react-query', 'useQueryClient');
    head.push('  const queryClient = useQueryClient();');
  }
  if (state.user || ctx.uses.session) {
    imports.add(SESSION_STORE, 'useSessionStore');
    head.push('  const user = useSessionStore((state) => state.user);');
  }
  if (state.signOut) {
    imports.add(SIGN_OUT_FILE, 'useSignOut');
    head.push('  const signOut = useSignOut();');
  }
  // El estado de cliente que se lee (D8): cada store entero, suscrito.
  head.push(...storeHooks(ctx, [...ctx.uses.state, ...state.cond.states], imports));
  if (state.alert) {
    imports.add('react', 'useState');
    head.push('  const [alert, setAlert] = useState<string | null>(null);');
  }
  if (state.mutations.length) imports.add('@tanstack/react-query', 'useMutation');
  if (state.toast) imports.add('src/common/stores/toast.store.ts', 'useToastStore');
  if (state.reportError) imports.add(ERRORS_FILE, 'reportError');
  if (state.confirm) imports.add('src/common/stores/confirm.store.ts', 'confirm');
  if (state.common) imports.add('src/common/messages.ts', 'messages as common');
  if (state.reload) ctx.needsReload = true;
  if (ctx.uses.params || ctx.uses.search || state.navigateSearch) {
    if (own) ctx.childApis.set(routeApi, routerOf(ctx).childRouteId(ctx.page, own));
    else ctx.needsRoute = true;
  }
  ctx.routeParams = null;

  const lines = [...head, ...body, ...state.queries, ...state.mutations.map((m) => `  ${m}`)];
  if (actions) ret.push(actions.trimStart());
  if (rowActions) ret.push(rowActions.trimStart());
  if (bulkActions) ret.push(bulkActions.trimStart());
  const signature = state.close ? 'options: { close: () => void }' : '';
  const returned = ret.map((r) => `${I}${literalEntry(r)}`).join('\n');
  let visibleHook = '';
  const sectionFlag = featureCode(section);
  if (conditional(section.visible) || sectionFlag) {
    const uses = conditionUses();
    // D10: su flag, además de su condición.
    if (sectionFlag) imports.add(FEATURES_FILE, 'isOn');
    const code = [sectionFlag, conditional(section.visible) ? (conditionCode(section.visible, HOOK_ROOTS, uses) ?? 'true') : null].filter(Boolean).join(' && ');
    importConditionHelpers(imports, uses);
    const lines = [];
    if (uses.roots.has('session')) {
      imports.add(SESSION_STORE, 'useSessionStore');
      lines.push('  const user = useSessionStore((state) => state.user);');
    }
    if (uses.roots.has('route')) lines.push('  const params = route.useParams();');
    if (uses.roots.has('query')) lines.push('  const search = route.useSearch();');
    if (uses.roots.has('route') || uses.roots.has('query')) ctx.needsRoute = true;
    lines.push(...storeHooks(ctx, uses.states, imports));
    visibleHook =`/** Whether section "${section.id}" shows (its ${sectionFlag ? 'feature flag' : 'visible condition'}${sectionFlag && conditional(section.visible) ? ' and its visible condition' : ''}): hidden, it loads nothing. */
export function ${visibleHookName(section)}(): boolean {
${lines.join('\n')}${lines.length ? '\n' : ''}  return ${code};
}

`;
  }
  const hook = `${visibleHook}${schemaBlock}/** Section "${section.id}" (${summary})${modal ? ` in modal "${modal}"` : ''}. */
export function ${hookName(section)}(${signature}) {
${lines.join('\n')}${lines.length ? '\n' : ''}  return {
${returned}
  };
}
`;
  return {
    code: hook,
    suspense: Boolean(state.suspense),
    close: Boolean(state.close),
    alert: Boolean(state.alert),
    rowArgs: state.rowArgs,
    actionFlags: state.actionFlags,
    visibleHook: visibleHook ? visibleHookName(section) : null
  };
}

/**
 * use-<página>.gen.ts: la lógica de la página, un hook por sección. `platform` (feel-react/shared) decide el router
 * del que importa y el tipo de los archivos elegidos; sin ella, la web. Devuelve el archivo y, por sección, lo que
 * la vista necesita saber de su hook.
 */
export function pageHook(model, page, { platform = WEB } = {}) {
  const file = pageHookFile(page);
  const imports = new Imports(file);
  const search = pageSearch(page);
  const ctx = { model, page, platform, search: new Map(search), needsReload: false, needsRoute: false, uses: {}, childApis: new Map() };
  const entries = pageSections(page).filter(({ section }) => section.type !== 'custom' || readOf(ctx, section));
  const hooks = entries.map((entry) => ({ entry, ...sectionHook(ctx, entry, imports) }));
  imports.add(messagesFile(page.module), 'messages');
  const head = needsHead(model, page) ? headHook(ctx, imports) : '';
  const modalHooks = childRoutes(page)
    .filter((child) => child.kind === 'modal')
    .map((child) => modalHook(ctx, child, imports))
    .join('');

  const blocks = [];
  if (ctx.needsRoute || ctx.childApis.size) imports.add(routerOf(ctx).module, 'getRouteApi');
  if (ctx.needsRoute) blocks.push(`const route = getRouteApi(${str(routerOf(ctx).routeId(page))});`);
  for (const [name, id] of ctx.childApis) blocks.push(`const ${name} = getRouteApi(${str(id)});`);
  blocks.push(`const texts = messages.pages${prop(camelCase(page.name))}.sections;`);
  if (ctx.needsReload) {
    imports.add('@tanstack/react-query', 'QueryClient', { type: true });
    const reads = [...new Map(pageReads(ctx).map(({ read }) => [read.op.ref, read.op])).values()];
    const invalidations = reads.map((op) => `    queryClient.invalidateQueries({ queryKey: ${operationPrefix(op, imports)} }),`);
    blocks.push(
      invalidations.length
        ? `/** on.success.reload: refetch what this page reads. */\nconst reload = (queryClient: QueryClient) =>\n  Promise.all([\n${invalidations.join('\n')}\n  ]);`
        : `/** on.success.reload: this page reads nothing of its own, so refetch every active query. */\nconst reload = (queryClient: QueryClient) => queryClient.invalidateQueries();`
    );
  }
  const content = `${HEADER(model.name)}${imports.render()}

${blocks.join('\n\n')}

${head}${modalHooks}${hooks.map((h) => h.code).join('\n')}`;
  return { file: generated(file, content), hooks };
}

export const modalHookName = (child) => `use${pascalCase(child.id)}Modal`;

/** use<Modal>Modal (D5): un modal con dirección propia está abierto mientras coincide; cerrarlo vuelve a la página. */
function modalHook(ctx, child, imports) {
  const { page } = ctx;
  imports.add(routerOf(ctx).module, 'useMatch');
  imports.add(routerOf(ctx).module, 'useNavigate');
  const lines = [`  const match = useMatch({ from: ${str(routerOf(ctx).childRouteId(page, child))}, shouldThrow: false });`, '  const navigate = useNavigate();'];
  if (page.routeParams.length) {
    ctx.needsRoute = true;
    lines.push('  const params = route.useParams();');
  }
  const params = page.routeParams.length ? `, params: { ${page.routeParams.map((n) => `${objKey(n)}: params.${n}`).join(', ')} }` : '';
  return `/** Modal "${child.id}" (its own address: ${child.segment}): open while it matches; closing goes back to the page. */
export function ${modalHookName(child)}() {
${lines.join('\n')}
  return {
    open: match !== undefined,
    // Closed with Back, the <dialog> reports its close once the route no longer matches: do not navigate again.
    close: () => {
      if (match) void navigate({ to: ${str(routerOf(ctx).path(page.path))}${params}, search: true });
    },
  };
}

`;
}

export const headHookName = (page) => `use${pascalCase(page.name)}Head`;

/**
 * use<Página>Head (D5): el título del documento y el texto de la miga actual. Lee el registro de la página con
 * useQuery (las mismas queryOptions que su sección: caché compartida, sin suspender la página).
 */
function headHook(ctx, imports) {
  const { page } = ctx;
  ctx.uses = { params: false, search: false };
  const pageTexts = `messages.pages${prop(camelCase(page.name))}`;
  const exprs = [
    ...templateParts(page.spec.document?.title).filter((part) => part.expr).map((part) => part.parsed),
    ...(breadcrumbOf(page.spec).from ? [parseExpression(breadcrumbOf(page.spec).from)] : [])
  ];
  const lines = [];
  const record = pageRecord(page.spec);
  const read = record && exprs.some((e) => e.source === 'item') ? readOf(ctx, record.section) : null;
  if (read) {
    const { call } = readCall(ctx, record.section, read, imports);
    imports.add('@tanstack/react-query', 'useQuery');
    lines.push(`  const { data: record } = useQuery(${call});`);
  }
  const valueOfExpr = (expr) => {
    if (expr.source === 'item' && read) {
      imports.add('src/common/lib/record.ts', 'fieldValue');
      imports.add('src/common/lib/record.ts', 'textOf');
      return `textOf(fieldValue(record ?? {}, ${str(expr.name)}))`;
    }
    if (expr.source === 'route' && page.routeParams.includes(expr.name)) {
      ctx.uses.params = true;
      return `params.${expr.name}`;
    }
    if (expr.source === 'query') {
      ctx.uses.search = true;
      return `search${prop(expr.name)} ?? ''`;
    }
    return "''";
  };
  const keys = [...new Map(exprs.map((e) => [`${e.source}.${e.name}`, e])).values()];
  if (keys.length) lines.push(`  const values = { ${keys.map((e) => `${str(`${e.source}.${e.name}`)}: ${valueOfExpr(e)}`).join(', ')} };`);
  const head = [];
  if (ctx.uses.params) head.push('  const params = route.useParams();');
  if (ctx.uses.search) head.push('  const search = route.useSearch();');
  if (ctx.uses.params || ctx.uses.search) ctx.needsRoute = true;
  imports.add(DOCUMENT_FILE, 'usePageHead');
  const title = page.spec.document?.title ? `${imports.add(DOCUMENT_FILE, 'fillTemplate')}(${pageTexts}.document, values)` : `${pageTexts}.title`;
  const from = breadcrumbOf(page.spec).from;
  const crumb = from ? `values[${str(from)}] || null` : null;
  return `/** Document title and breadcrumb of the page (document.title, breadcrumb). */
export function ${headHookName(page)}() {
${[...head, ...lines].join('\n')}${head.length || lines.length ? '\n' : ''}  usePageHead(${title}${crumb ? `, ${crumb}` : ''});
}

`;
}

// ---------------------------------------------------------------------------------------------
// Vista: <page>-page.tsx (sembrada).
// ---------------------------------------------------------------------------------------------

function buttonProps(action, { row, method }) {
  const { props, unknown } = styleToVariants(action.style);
  if (row && !props.size) props.size = 'sm';
  if (!props.variant) {
    if (action.kind === 'submit') props.variant = 'primary';
    else if (method === 'DELETE') props.variant = 'error';
  }
  return { props, unknown };
}

const jsxProps = (props) => Object.entries(props).map(([k, v]) => ` ${k}="${v}"`).join('');
const objProps = (props) => `{ ${Object.entries(props).map(([k, v]) => `${k}: ${str(v)}`).join(', ')} }`;

/**
 * Las piezas de la vista sembrada que cambian con la plataforma (`platform.view`): el evento de pulsar, los enlaces,
 * el botón de enviar, los filtros, el enlace de una fila, el marco de la página y cómo se pinta un modal. Esta es la
 * de la web (TanStack Router, HTML); feel-expo da la suya. Cada método devuelve líneas o texto de JSX y añade sus
 * importaciones a `view.imports`.
 */
const WEB_VIEW = {
  /** El evento de pulsar un botón. */
  press: 'onClick',
  /** Un enlace con aspecto de botón (navigate, open de un modal con route): `target` es el objeto del enlace. */
  link(view, target, props, label) {
    view.imports.add('src/common/components/button/button.variants.ts', 'buttonVariants');
    view.imports.add('@tanstack/react-router', 'Link');
    return [`<Link {...${target}} className={buttonVariants(${objProps(props)})}>`, `  ${label}`, '</Link>'];
  },
  /** Un enlace externo (kind: link). */
  external(view, href, props, label) {
    view.imports.add('src/common/components/button/button.variants.ts', 'buttonVariants');
    return [`<a href={${href}} target="_blank" rel="noreferrer" className={buttonVariants(${objProps(props)})}>`, `  ${label}`, '</a>'];
  },
  /** La etiqueta de apertura del botón que envía un formulario (`attrs`: sus props, ya con espacio delante). */
  submit: (attrs, loading) => `<Button type="submit"${attrs} loading={${loading}}>`,
  /** El prop `actions` de un formulario con sus botones. */
  formActions: (buttons) => `actions={\n${buttons}\n      }`,
  /** El prop `rowLink` de una colección: el título de cada elemento lleva a `section.rowLink(row)`. */
  rowLink(view) {
    view.imports.add('@tanstack/react-router', 'Link');
    return 'rowLink={(row, content) => (\n        <Link {...section.rowLink(row)} className="link link-hover after:absolute after:inset-0">\n          {content}\n        </Link>\n      )}';
  },
  filters: (section, view, indent) => filtersJsx(section, view, indent),
  /** Un modal del diseño: el componente que lo pinta según su kind (D5). */
  overlay(modal) {
    if (modal.kind === 'drawer') return { tag: 'Drawer', extra: '', file: 'src/common/components/drawer/drawer.tsx' };
    return { tag: 'Modal', extra: modal.kind === 'sheet' ? ' position="bottom"' : '', file: 'src/common/components/modal/modal.tsx' };
  },
  /** Los modales con route (D5) se pintan en la página (true) o son pantallas aparte (false). */
  routedModalsInPage: true,
  /** El marco de la página: el título y lo que lleva dentro (líneas ya sangradas). */
  page: ({ title, body }) => `    <section className="flex flex-col gap-6">
      <h1 className="text-2xl font-semibold">{${title}}</h1>
${body}    </section>`,
  /** Lo que el comentario de la vista dice que la regenera. */
  generator: 'feel-react'
};

const viewOf = (ctx) => ctx.platform?.view ?? WEB_VIEW;

function actionJsx(ctx, action, key, opts) {
  const { list, sectionVar, row, view, info } = opts;
  const V = viewOf(ctx);
  const press = V.press;
  const passRow = row && info?.rowArgs.has(key);
  const ref = `${sectionVar}.${list}${prop(key)}`;
  const op = action.operation ? ctx.model.operations.get(action.operation) : null;
  const flags = info?.actionFlags?.get(`${list}.${key}`) ?? {};
  const { props: baseProps, unknown } = buttonProps(action, { row: Boolean(row), method: op?.method });
  const disabled = flags.disabled ? `${ref}.disabled${flags.rowDisabled ? '(row)' : ''}` : null;
  // Los botones reciben disabled como expresión; los enlaces, si pueden desactivarse, se pintan como botón desactivado.
  const props = baseProps;
  const attrs = (p) => `${jsxProps(p)}${disabled ? ` disabled={${disabled}}` : ''}`;
  const label = `{${ref}.label}`;
  const lines = [];
  if (unknown.length) lines.push(`{/* TODO(feel): style "${unknown.join(' ')}" is no variant of Button: add one in button.variants.ts or drop it. */}`);
  switch (action.kind) {
    case 'operation':
      if (op?.kind === 'mutation') {
        lines.push(`<Button${attrs(props)} loading={${ref}.pending} ${press}={() => void ${ref}.run(${passRow ? 'row' : ''})}>`, `  ${label}`, '</Button>');
      } else {
        lines.push(`<Button${attrs(props)} ${press}={() => undefined /* TODO(feel): ${action.operation ?? 'needs'} */}>`, `  ${label}`, '</Button>');
      }
      break;
    case 'navigate':
    case 'link': {
      const link = action.kind === 'navigate' ? V.link(view, `${ref}.link${passRow ? '(row)' : ''}`, props, label) : V.external(view, `${ref}.href`, props, label);
      if (disabled) {
        view.imports.add('src/common/components/button/button.tsx', 'Button');
        lines.push(`{${disabled} ? (`, `  <Button${jsxProps(props)} disabled>`, `    ${label}`, '  </Button>', ') : (', ...link.map((l) => `  ${l}`), ')}');
      } else lines.push(...link);
      break;
    }
    case 'open':
      if (childOf(ctx.page, 'modal', action.to)) {
        // Con dirección propia: un enlace, como una navegación.
        lines.push(...V.link(view, `${ref}.link${passRow ? '(row)' : ''}`, props, label));
      } else lines.push(`<Button${attrs(props)} ${press}={() => open(${ref}.modal)}>`, `  ${label}`, '</Button>');
      break;
    case 'signOut':
      lines.push(`<Button${attrs(props)} ${press}={() => void ${ref}.run()}>`, `  ${label}`, '</Button>');
      break;
    case 'set':
    case 'add':
    case 'remove':
      // D8: cambia el estado de cliente; solo es async si confirma o navega después.
      lines.push(`<Button${attrs(props)} ${press}={() => ${flags.sync ? '' : 'void '}${ref}.run(${passRow ? 'row' : ''})}>`, `  ${label}`, '</Button>');
      break;
    case 'download':
      if (op) lines.push(`<Button${attrs(props)} ${press}={() => void ${ref}.run(${passRow ? 'row' : ''})}>`, `  ${label}`, '</Button>');
      else lines.push(`<Button${attrs(props)} ${press}={() => undefined /* TODO(feel): ${action.needs ? 'needs' : 'download'} */}>`, `  ${label}`, '</Button>');
      break;
    case 'submit':
      if (opts.wizard) {
        // Un asistente envía en su último paso; antes, «siguiente».
        view.imports.add('src/common/messages.ts', 'messages as common');
        lines.push(
          `{${sectionVar}.wizard.last ? (`,
          `  ${V.submit(attrs(props), `${sectionVar}.pending`)}`,
          `    ${label}`,
          '  </Button>',
          ') : (',
          `  <Button variant="primary" ${press}={() => void ${sectionVar}.wizard.next()}>`,
          '    {common.next}',
          '  </Button>',
          ')}'
        );
      } else lines.push(V.submit(attrs(props), `${sectionVar}.pending`), `  ${label}`, '</Button>');
      break;
    default:
      lines.push(
        `<Button${attrs(props)} ${press}={() => undefined /* TODO(feel): ${(action.description ?? 'custom action').replace(/\*\//g, '* /')} */}>`,
        `  ${label}`,
        '</Button>'
      );
  }
  if (lines.some((l) => /^\s*<Button[ >]/.test(l))) view.imports.add('src/common/components/button/button.tsx', 'Button');
  if (flags.badge) {
    // badge (D8): el número tras la etiqueta, dentro del botón o enlace (forma parte de su nombre); con 0 no se ve.
    view.imports.add('src/common/components/badge/badge.tsx', 'Badge');
    for (let i = lines.length - 1; i >= 0; i--) {
      if (lines[i].trim() !== label) continue;
      const pad = lines[i].slice(0, lines[i].indexOf('{'));
      lines.splice(i + 1, 0, `${pad}{${ref}.badge ? <Badge size="sm">{${ref}.badge}</Badge> : null}`);
    }
  }
  if (flags.track) {
    // track (D10): el evento al pulsar un enlace, abrir un modal, cerrar sesión o una acción custom.
    const call = `${ref}.track(${flags.trackRow ? 'row' : ''})`;
    const handler = new RegExp(`${press}=\\{\\(\\) => (.*)\\}>$`);
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (/^\s*<(Link|a) /.test(line)) lines[i] = line.replace(/<(Link|a) /, `<$1 ${press}={() => ${call}} `);
      else if (line.includes(`${press}={() => undefined `)) lines[i] = line.replace(`${press}={() => undefined `, `${press}={() => ${call} `);
      else if (handler.test(line)) lines[i] = line.replace(handler, `${press}={() => { ${call}; $1; }}>`);
    }
  }
  if (flags.visible) return [`{${ref}.visible${flags.rowVisible ? '(row)' : ''} ? (`, ...lines.map((l) => `  ${l}`), ') : null}'];
  return lines;
}

function actionsJsx(ctx, section, list, opts, indent) {
  const actions = section[list] ?? [];
  if (!actions.length) return null;
  const keys = actionKeys(actions);
  const lines = actions.flatMap((action, i) => actionJsx(ctx, action, keys[i], { list, ...opts }));
  if (opts.wizard) {
    // «Anterior» antes de los botones del formulario, salvo en el primer paso.
    opts.view.imports.add('src/common/components/button/button.tsx', 'Button');
    opts.view.imports.add('src/common/messages.ts', 'messages as common');
    lines.unshift(
      `{${opts.sectionVar}.wizard.first ? null : (`,
      `  <Button appearance="outline" ${viewOf(ctx).press}={${opts.sectionVar}.wizard.back}>`,
      '    {common.previous}',
      '  </Button>',
      ')}'
    );
  }
  return ['<>', ...lines.map((l) => `  ${l}`), '</>'].map((l) => indent + l).join('\n');
}

function filtersJsx(section, view, indent) {
  view.imports.add('src/common/components/form-controls/form-controls.tsx', 'Input');
  view.imports.add('src/common/components/button/button.tsx', 'Button');
  view.imports.add('src/common/messages.ts', 'messages as common');
  const values = section.filters.map((f) => `${objKey(f.name)}: String(data.get(${str(f.name)}) ?? '') || undefined`).join(', ');
  const controls = section.filters.flatMap((f) => {
    const label = `section.text.filters${prop(f.name)}.label`;
    const value = `section.filters${prop(f.name)} ?? ''`;
    if (f.widget === 'select' && Array.isArray(f.options)) {
      view.imports.add('src/common/components/form-controls/form-controls.tsx', 'Select');
      const options = `[${f.options.map((o) => `{ value: ${str(String(o.value))}, label: section.text.filters${prop(f.name)}.options${prop(String(o.value))} }`).join(', ')}]`;
      return [`<Select name="${f.name}" aria-label={${label}} defaultValue={${value}} options={${options}} placeholder="" />`];
    }
    const type = f.type === 'number' ? 'number' : f.type === 'date' ? 'date' : 'search';
    return [`<Input name="${f.name}" type="${type}" aria-label={${label}} defaultValue={${value}} />`];
  });
  return [
    '<form',
    '  className="flex flex-wrap items-end gap-3"',
    '  onSubmit={(event) => {',
    '    event.preventDefault();',
    '    const data = new FormData(event.currentTarget);',
    `    section.setFilters({ ${values} });`,
    '  }}',
    '>',
    ...controls.map((c) => `  ${c}`),
    '  <Button type="submit" appearance="outline">',
    '    {common.search}',
    '  </Button>',
    '</form>'
  ]
    .map((l) => indent + l)
    .join('\n');
}

const RENDERER_OF = {
  table: 'TableSection',
  list: 'ListSection',
  cards: 'CardsSection',
  detail: 'DetailSection',
  stats: 'StatsSection',
  chart: 'ChartSection',
  hero: 'HeroSection',
  content: 'ContentSection',
  form: 'FormSection',
  tabs: 'TabsSection'
};

/** Componente de una sección en la vista: llama a su hook y pinta su renderer de common. */
function sectionView(ctx, entry, info, view) {
  const { section } = entry;
  const V = viewOf(ctx);
  const renderer = RENDERER_OF[section.type];
  view.imports.add(`src/common/sections/${section.type}-section.tsx`, renderer);
  view.imports.add(pageHookFile(ctx.page), hookName(section));
  const opts = { sectionVar: 'section', view, info };
  const p = [];
  const t = sectionTexts(section);
  if (t.title && section.type !== 'chart') p.push('title={section.text.title}');
  if (section.type === 'chart' && t.title) p.push('title={section.text.title}');
  if (t.description && section.type !== 'hero') p.push('description={section.text.description}');
  const toolbar = section.type === 'form' ? null : actionsJsx(ctx, section, 'actions', { ...opts, list: 'actions' }, '        ');
  switch (section.type) {
    case 'table':
    case 'list':
    case 'cards': {
      p.push(section.type === 'table' ? 'columns={section.columns}' : 'item={section.item}', 'rows={section.rows}', 'rowKey={section.rowKey}');
      const { sort, search } = collectionOptions(section);
      if (sort && section.type === 'table') p.push('sort={section.sort}', 'onSortChange={section.setSort}');
      if (search) p.push('search={section.searchBox}');
      if (rowLinkOf(section) && ctx.model.page(rowLinkOf(section).to)) p.push(V.rowLink(view));
      if (section.empty) p.push('empty={section.empty}');
      if (paginated(section)) p.push('pagination={section.pagination}');
      if (infiniteOf(ctx.model, section)) p.push('more={section.more}');
      if (section.filters?.length) p.push(`filters={\n${V.filters(section, view, '        ')}\n      }`);
      const rowActions = actionsJsx(ctx, section, 'rowActions', { ...opts, list: 'rowActions', row: true }, '        ');
      if (rowActions) p.push(`rowActions={(row) => (\n${rowActions}\n      )}`);
      if (section.type === 'table' && section.columns.some((c) => c.toggleable)) p.push('columnToggle={section.columnToggle}');
      if (section.type === 'table' && section.selection && section.selection !== 'none') {
        p.push('selection={section.selection}');
        const bulk = actionsJsx(ctx, section, 'bulkActions', { ...opts, list: 'bulkActions' }, '        ');
        if (bulk) p.push(`bulkActions={\n${bulk}\n      }`);
      }
      break;
    }
    case 'detail':
    case 'stats':
      p.push('fields={section.fields}', 'record={section.record}');
      break;
    case 'chart':
      p.push('label={section.text.label}', 'points={section.points}');
      if (section.fields?.[1]?.format) p.push('format={section.format}');
      break;
    case 'hero':
      if (t.content) p.push('content={section.text.content}');
      break;
    case 'content':
      if (t.content) p.push('content={section.text.content}');
      break;
    case 'form': {
      p.push('form={section.form}', 'fields={section.fields}', 'onSubmit={section.submit}');
      if (info.hasAlert) p.push('error={section.alert}');
      const wizard = Boolean(section.steps?.length);
      if (wizard) {
        view.imports.add('src/common/components/steps/steps.tsx', 'Steps');
        p.push('header={<Steps steps={section.wizard.steps} active={section.wizard.active} />}');
      }
      const buttons = actionsJsx(ctx, section, 'actions', { ...opts, list: 'actions', wizard }, '        ');
      if (buttons) p.push(V.formActions(buttons));
      break;
    }
    case 'tabs': {
      const tabs = section.tabs.map((tab) => {
        const children = pageSections({ spec: { sections: tab.sections } }).filter((e) => e.tab === null);
        const content = children.map((child) => indentBlock(view.usage(child.section), '                ')).join('\n');
        return `          {\n            id: ${str(tab.id)},\n            label: section.text.tabs${prop(tab.id)},\n            content: (\n              <>\n${content}\n              </>\n            ),\n          },`;
      });
      const visibleTabs = section.tabs.some((tab) => conditional(tab.visible)) ? '.filter((tab) => section.visibleTabs.includes(tab.id))' : '';
      p.push('active={section.active}', 'onChange={section.setActive}', `tabs={[\n${tabs.join('\n').replace(/^ {2}/gm, '')}\n      ]${visibleTabs}}`);
      break;
    }
    default:
      break;
  }
  if (toolbar) p.push(`actions={\n${toolbar}\n      }`);
  const call = `${hookName(section)}(${info.close ? '{ close }' : ''})`;
  const attrs = p.map((x) => `      ${x}`).join('\n');
  return sectionComponent(ctx, section, info, view, {
    name: viewName(section),
    body: `  const section = ${call};
  return (
    <${renderer}
${attrs}
    />
  );`
  });
}

/**
 * El componente que pinta una sección: `body` llama a su hook y devuelve su JSX. Recibe `close` y `open` si los usa.
 * `exported`: vive en su propio archivo (custom).
 */
function sectionComponent(ctx, section, info, view, { name: component, body, exported = false }) {
  const modalType = exported ? view.modalType : 'ModalId';
  const args = [info.close ? 'close' : null, view.opensIn(section) ? 'open' : null].filter(Boolean);
  const propsType = [info.close ? 'close: () => void' : null, view.opensIn(section) ? `open: (modal: ${modalType}) => void` : null].filter(Boolean);
  const signature = args.length ? `{ ${args.join(', ')} }: { ${propsType.join('; ')} }` : '';
  // Con visible, un componente decide si se ve y otro carga y pinta: oculta, la sección no pide sus datos.
  const name = info.visibleHook ? `${component}Content` : component;
  const exports = exported ? 'export ' : '';
  const gate = info.visibleHook
    ? `${exports}function ${component}(${signature}) {
  const visible = ${info.visibleHook}();
  return visible ? <${name}${args.map((a) => ` ${a}={${a}}`).join('')} /> : null;
}

`
    : '';
  if (info.visibleHook) view.imports.add(pageHookFile(ctx.page), info.visibleHook);
  return `${gate}${info.visibleHook ? '' : exports}function ${name}(${signature}) {
${body}
}
`;
}

const indentBlock = (text, pad) => text.split('\n').map((l) => (l ? pad + l : l)).join('\n');

export function customFile(page, section) {
  return `src/modules/${page.module}/components/${section.id}/${section.id}.tsx`;
}

/** Lo que la vista de una página sabe de sus hooks, por sección. */
const hooksInfo = (hooks) =>
  new Map(
    hooks.map(({ entry, suspense, close, alert, rowArgs, actionFlags, visibleHook }) => [entry.section, { suspense, close, hasAlert: alert, rowArgs, actionFlags, visibleHook }])
  );
/** ¿Abre la sección un modal de la vista? Solo los que no tienen dirección: los que la tienen se abren con un enlace. */
const opensModal = (page) => (section) => (section.actions ?? []).concat(section.rowActions ?? []).some((a) => a.kind === 'open' && !childOf(page, 'modal', a.to));
/** Los modales que se abren con estado de la vista. */
const localModals = (page) => (page.spec.modals ?? []).filter((m) => !childOf(page, 'modal', m.id));

/**
 * El componente sembrado de una sección custom. Con hook (`info`: lee una operación), ya lo usa y cumple lo que el
 * spec declara (título, acciones, estado vacío, visible): al agente solo le queda pintar los datos.
 */
function customStub(ctx, section, info) {
  const { page } = ctx;
  const file = customFile(page, section);
  const notes = [section.description, section.notes].filter(Boolean).map((t) => t.replace(/\*\//g, '* /'));
  let imports = '';
  let component = `export function ${pascalCase(section.id)}() {
  // TODO(feel): build it from common components and variants (src/common/components/catalog.json).
  return null;
}
`;
  if (info) {
    const view = { imports: new Imports(file), opensIn: opensModal(page), modalType: localModals(page).map((m) => str(m.id)).join(' | ') };
    view.imports.add(pageHookFile(page), hookName(section));
    view.imports.add('src/common/sections/section.tsx', 'Section');
    const attrs = [];
    if (section.title) attrs.push('      title={section.text.title}');
    const toolbar = actionsJsx(ctx, section, 'actions', { sectionVar: 'section', view, info, list: 'actions' }, '        ');
    if (toolbar) attrs.push(`      actions={\n${toolbar}\n      }`);
    const { rows } = customReadOf(ctx.model.operations, section);
    const empty = section.empty && rows;
    if (empty) view.imports.add('src/common/components/empty-state/empty-state.tsx', 'EmptyState');
    const call = `${hookName(section)}(${info.close ? '{ close }' : ''})`;
    // Sin título, acciones ni vacío, nada del hook se usa aún: una variable sin leer no pasaría el lint.
    const used = attrs.length > 0 || empty;
    component = sectionComponent(ctx, section, info, view, {
      name: pascalCase(section.id),
      exported: true,
      body: `  ${used ? 'const section = ' : ''}${call};
  return (
    <Section${attrs.length ? `\n${attrs.join('\n')}\n    ` : ''}>
      {/* TODO(feel): build it from common components and variants (src/common/components/catalog.json) with the ${rows ? 'rows (and data)' : 'data'} of ${hookName(section)}. */}${empty ? '\n      {section.rows.length === 0 ? <EmptyState message={section.text.empty} /> : null}' : ''}
    </Section>
  );`
    });
    imports = `${view.imports.render()}\n\n`;
  }
  return seed(
    file,
    `${imports}/**
 * Section "${section.id}" of ${page.id} (custom): ${info ? `its look is yours; its data, texts and actions are generated in ${hookName(section)}` : 'the generator cannot derive it from the spec'}.${notes.length ? `\n *\n${notes.map((n) => n.split('\n').map((l) => ` * ${l}`).join('\n')).join('\n *\n')}` : ''}${section.operation ? `\n *\n * Data: ${section.operation} (src/api/${section.operation.split('.')[0]}).` : ''}${section.reference?.figma ? `\n * Design: ${section.reference.figma}` : ''}
 */
${component}`
  );
}

/**
 * Los componentes de las secciones custom de una página (del agente). `hooks`: los de `pageHook`. El archivo sale del
 * módulo y del id: dos páginas con el mismo id compartirían un componente que lee la ruta de una sola, así que se avisa.
 */
export function customSectionFiles(model, page, hooks, { platform = WEB } = {}) {
  const ctx = { model, page, platform, uses: {} };
  const infoOf = hooksInfo(hooks);
  return pageSections(page)
    .filter(({ section }) => section.type === 'custom')
    .map(({ section }) => {
      const info = infoOf.get(section);
      const twin = info && model.pages.find((p) => p !== page && p.module === page.module && pageSections(p).some((e) => e.section.type === 'custom' && e.section.id === section.id));
      if (twin) throw new Error(`${page.id} y ${twin.id} tienen una sección custom "${section.id}" y al menos una lee datos: las dos irían a ${customFile(page, section)}. Cambia el id de una.`);
      return customStub(ctx, section, info);
    });
}

/**
 * La vista sembrada de una página (\`<página>-page.tsx\` en la web). Con \`platform\` (feel-react/shared), sus
 * piezas de plataforma (\`platform.view\`): \`file\` es el archivo de la vista y \`component\` su nombre. Si la
 * plataforma pinta los modales con route como pantallas aparte, devuelve también el JSX de cada uno en \`screens\`.
 */
export function pageView(model, page, hooks, { platform = WEB, file = pageFile(page), component = pageComponent(page) } = {}) {
  const imports = new Imports(file);
  const ctx = { model, page, platform, search: new Map(pageSearch(page)), uses: {} };
  const V = viewOf(ctx);
  const infoOf = hooksInfo(hooks);
  const opensIn = opensModal(page);
  const view = { imports, opensIn };
  const sections = pageSections(page);
  const modals = page.spec.modals ?? [];
  const routed = new Map(childRoutes(page).filter((c) => c.kind === 'modal').map((c) => [c.id, `${camelCase(c.id)}Modal`]));
  const local = localModals(page);
  // En una pantalla aparte, el modal con route se cierra con \`close\` (lo da la pantalla); en la página, con su hook.
  const screenModals = V.routedModalsInPage ? [] : modals.filter((m) => routed.has(m.id));

  // Ancla de cada sección, en la página, en una pestaña o en un modal: con ella la puerta de estructura comprueba que
  // está en su sitio y la de fidelidad mide las que tienen nodo en Figma. `contents` no crea caja, así que no cambia
  // la maqueta. Solo en la web: las dos miran el DOM.
  const anchored = (section, jsx) =>
    platform.name === 'web'
      ? `<div className="contents" data-feel-section="${section.id}">\n${indentBlock(jsx, '  ')}\n</div>`
      : jsx;
  view.usage = (section) => anchored(section, usageOf(section));
  const usageOf = (section) => {
    const custom = section.type === 'custom';
    const info = infoOf.get(section);
    if (custom) imports.add(customFile(page, section), pascalCase(section.id));
    if (custom && !info) return `<${pascalCase(section.id)} />`;
    const entry = sections.find((e) => e.section === section);
    const inScreen = entry?.modal && screenModals.some((m) => m.id === entry.modal);
    const closer = inScreen ? 'close' : entry?.modal && routed.has(entry.modal) ? `${routed.get(entry.modal)}.close` : '() => setModal(null)';
    const props = [entry?.modal && info?.close ? `close={${closer}}` : null, opensIn(section) ? 'open={setModal}' : null].filter(Boolean);
    const element = `<${custom ? pascalCase(section.id) : viewName(section)}${props.length ? ` ${props.join(' ')}` : ''} />`;
    if (!info?.suspense) return element;
    imports.add('src/common/components/async-boundary/async-boundary.tsx', 'AsyncBoundary');
    return `<AsyncBoundary${section.loading ? ` loading="${section.loading}"` : ''}>\n  ${element}\n</AsyncBoundary>`;
  };

  const components = sections.filter(({ section }) => section.type !== 'custom').map((entry) => sectionView(ctx, entry, infoOf.get(entry.section), view));
  for (const { section } of sections) {
    if (section.type === 'custom') imports.add(customFile(page, section), pascalCase(section.id));
  }
  imports.add(messagesFile(page.module), 'messages');

  const needsModalState = local.length > 0;
  if (needsModalState) imports.add('react', 'useState');
  const inPage = modals.filter((m) => !screenModals.includes(m));
  for (const m of inPage) imports.add(V.overlay(m).file, V.overlay(m).tag);
  const pageTexts = `messages.pages${prop(camelCase(page.name))}`;
  const top = sections.filter((e) => e.modal === null && e.tab === null).map((e) => indentBlock(view.usage(e.section), '      '));
  const modalBlocks = inPage.map((m) => {
    const inner = sections.filter((e) => e.modal === m.id && e.tab === null).map((e) => indentBlock(view.usage(e.section), '          '));
    const { tag, extra } = V.overlay(m);
    const name = routed.get(m.id);
    const isOpen = name ? `${name}.open` : `modal === ${str(m.id)}`;
    return `      <${tag}${extra} open={${isOpen}} onClose={${name ? `${name}.close` : '() => setModal(null)'}} title={${pageTexts}.modals${prop(camelCase(m.id))}.title}>
        {${isOpen} ? (
          <>
${inner.join('\n')}
          </>
        ) : null}
      </${tag}>`;
  });
  const screens = screenModals.map((m) => ({
    modal: m,
    title: `${pageTexts}.modals${prop(camelCase(m.id))}.title`,
    body: sections.filter((e) => e.modal === m.id && e.tab === null).map((e) => indentBlock(view.usage(e.section), '      '))
  }));
  const spec = page.spec;
  let headCall = '';
  if (needsHead(model, page)) {
    imports.add(pageHookFile(page), headHookName(page));
    headCall = `  ${headHookName(page)}();\n`;
  }
  const modalType = needsModalState ? `type ModalId = ${local.map((m) => str(m.id)).join(' | ')};\n\n` : '';
  for (const [id, name] of routed) {
    if (screenModals.some((m) => m.id === id)) continue;
    imports.add(pageHookFile(page), modalHookName(childOf(page, 'modal', id)));
    headCall += `  const ${name} = ${modalHookName(childOf(page, 'modal', id))}();\n`;
  }
  const body = `${top.join('\n')}\n${modalBlocks.join('\n')}${modalBlocks.length ? '\n' : ''}`;
  const screenCode = V.modalScreens ? V.modalScreens(view, screens, { page, ctx }) : '';
  // Antes de pintar los imports: el marco y las pantallas de los modales añaden los suyos.
  const pageJsx = V.page({ title: `${pageTexts}.title`, body, view });
  const content = `${imports.render()}

${modalType}/**
 * Page ${page.id} — ${page.path}${spec.reference?.figma ? `\n * Design: ${spec.reference.figma}` : ''}${spec.reference?.image ? `\n * Image: specs/${model.name}/modules/${page.module}/pages/${spec.reference.image.replace(/^\.\//, '')}` : ''}
 *
 * The view is yours: compose it to match the design. The logic lives in ./use-${page.name}.gen.ts
 * (regenerated by \`${V.generator} build --refresh\`); texts in ../../messages.gen.ts.
 */
export function ${component}() {
${headCall}${needsModalState ? '  const [modal, setModal] = useState<ModalId | null>(null);\n' : ''}  return (
${pageJsx}
  );
}
${screenCode}${components.length ? `\n${components.join('\n')}` : ''}`;
  return seed(file, content.replace(/\n{3,}/g, '\n\n'));
}

/** Loader de la ruta de una página: las mismas queryOptions que sus hooks (misma clave de caché). */
export function pageLoader(model, page, imports) {
  const ctx = { model, page, search: new Map(pageSearch(page)), uses: { params: false, search: false } };
  const calls = pageReads(ctx).map(({ section, read }) => {
    ctx.uses = { params: false, search: false };
    const { call, todo, infinite } = readCall(ctx, section, read, imports);
    return { call, todo, infinite, params: ctx.uses.params, search: ctx.uses.search };
  });
  if (!calls.length || calls.some((c) => c.todo.length)) return null;
  const usesParams = calls.some((c) => c.params);
  const usesSearch = calls.some((c) => c.search);
  const args = ['context', usesParams ? 'params' : null, usesSearch ? 'deps: search' : null].filter(Boolean).join(', ');
  // prefetchQuery, no ensureQueryData: una lectura que falla no tumba la ruta; su sección la lee con
  // useSuspenseQuery y muestra el error en su AsyncBoundary, sin bloquear el resto de la página.
  return {
    deps: usesSearch ? 'loaderDeps: ({ search }) => search,' : null,
    loader: `loader: async ({ ${args} }) => {\n    await Promise.all([\n${calls.map((c) => `      context.queryClient.${c.infinite ? 'prefetchInfiniteQuery' : 'prefetchQuery'}(${c.call}),`).join('\n')}\n    ]);\n  },`
  };
}

/** Test de humo de las páginas públicas sin parámetros: se pintan contra los mocks. */
function pagesTest(model) {
  const pages = model.pages.filter((p) => p.access === 'public' && p.routeParams.length === 0 && p.path !== '/');
  const cases = pages.map((page) => {
    const title = page.title ?? humanize(page.name);
    const ctx = { model, page, search: new Map(pageSearch(page)), uses: {} };
    const read = pageReads(ctx).find(({ section }) => section.type === 'table');
    let rowCheck = '';
    if (read && read.read.collection.row) {
      const column = read.section.columns.find((c) => (!c.format || c.format === 'text') && typeof read.read.collection.row[c.field] === 'string');
      if (column) rowCheck = `\n    expect(await screen.findAllByText(${str(read.read.collection.row[column.field])})).not.toHaveLength(0);`;
    }
    return `  it('renders ${page.id} at ${page.path}', async () => {
    renderAt(${str(page.path)});
    expect(await screen.findByRole('heading', { level: 1, name: ${str(title)} })).toBeTruthy();${rowCheck}
  });`;
  });
  if (!cases.length) return null;
  return generated(
    'src/test/pages.test.tsx',
    `${HEADER(model.name)}import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderAt } from './render-route';

describe('pages', () => {
${cases.join('\n\n')}
});
`
  );
}

/** src/common/lib/form-schema.ts: piezas de los schemas Zod de los formularios generados. */
function formSchemaFile(model) {
  const remote = model.pages.some((page) => pageSections(page).some(({ section }) => allFields(section.fields).some((f) => f.validation?.remote)));
  return generated(
    'src/common/lib/form-schema.ts',
    `${HEADER(model.name)}import { z } from 'zod';
import { messages } from '../messages';${remote ? "\nimport { ApiError } from './http';" : ''}

const blank = (value: unknown) => value === '' || value === null || value === undefined;
const required = { error: (issue: { input: unknown }) => (issue.input === undefined ? messages.required : messages.invalid) };

/** Text of an input, trimmed. Chain the rules of the design: text().min(1).max(80). */
export const text = () => z.string(required).trim();

/** Number of an input: '' is missing, '12' is 12. Its rules go in \`rules\`: number((n) => n.int().min(0)). */
export const number = (rules: (schema: z.ZodNumber) => z.ZodNumber = (schema) => schema) =>
  z.preprocess((value) => (blank(value) ? undefined : Number(value)), rules(z.number(required)));

/** One of the values of an enum of the contract; '' (nothing chosen yet) is missing. */
export const choice = <const T extends readonly [string, ...string[]]>(values: T) =>
  z.preprocess((value) => (blank(value) ? undefined : value), z.enum(values, required));

/** An optional value: an empty input is sent as undefined, never as ''. */
export const optional = <T extends z.ZodType>(schema: T) => z.preprocess((value) => (blank(value) ? undefined : value), schema.optional());
${
  usesWidget(model, 'daterange')
    ? `
const range = (required: boolean) =>
  z
    .object({ from: required ? text().min(1, messages.required) : text(), to: required ? text().min(1, messages.required) : text() })
    .refine((value) => !value.from || !value.to || value.from <= value.to, { path: ['to'], message: messages.invalid });

/** A date range { from, to } (daterange): "to" is not before "from". Required, both; if not, an empty one is sent as undefined. */
export const dateRange = (required = false) =>
  required ? range(true) : range(false).transform((value) => (value.from || value.to ? value : undefined));
`
    : ''
}${
  remote
    ? `
/**
 * A check the server answers (validation.remote): a success is valid, a 4xx is not. Without a server (network,
 * 5xx) the value is taken as valid: the submit is checked again there.
 */
export async function remoteValid(check: () => Promise<unknown>): Promise<boolean> {
  try {
    await check();
    return true;
  } catch (error) {
    return !(error instanceof ApiError && error.status >= 400 && error.status < 500);
  }
}
`
    : ''
}`
  );
}

/** ¿Usa algún formulario de la app este widget (también dentro de un group o un repeater)? */
const usesWidget = (model, widget) =>
  model.pages.some((page) => pageSections(page).some(({ section }) => allFields(section.fields).some((f) => f.widget === widget)));

/** src/common/hooks/use-debounced-value.ts: lo que se escribe en una búsqueda llega a la API tras un respiro. */
function debounceFile(model) {
  return generated(
    DEBOUNCE_FILE,
    `${HEADER(model.name)}import { useEffect, useState } from 'react';

/** The value once it has not changed for "ms" (what is typed in a search, before it reaches the API). */
export function useDebouncedValue<T>(value: T, ms = 250): T {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), ms);
    return () => clearTimeout(timer);
  }, [value, ms]);
  return settled;
}
`
  );
}

/** renderAt(): the real route tree at a path, against the MSW handlers. Shared by the generated and the agent's page tests. */
function renderRouteHelper(model) {
  return generated(
    'src/test/render-route.tsx',
    `${HEADER(model.name)}import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { RouterProvider, createMemoryHistory, createRouter } from '@tanstack/react-router';
import { render } from '@testing-library/react';
import { routeTree } from '../app/router.gen';
import { type SessionUser, useSessionStore } from '../common/stores/session.store';

/**
 * Renders the real route tree at \`path\` with a fresh cache, against the mocked backend. Pass \`user\`
 * to enter authenticated pages (\`{ id: '1', name: 'Ada', roles: ['admin'], permissions: [] }\`).
 */
export function renderAt(path: string, { user = null }: { user?: SessionUser | null } = {}) {
  if (user) useSessionStore.getState().signIn(user, 'test-token');
  else useSessionStore.getState().signOut();
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  const router = createRouter({
    routeTree,
    history: createMemoryHistory({ initialEntries: [path] }),
    context: { queryClient, session: () => useSessionStore.getState() },
  });
  const view = render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return { ...view, router, queryClient };
}
`
  );
}

/**
 * Lo que los hooks de página necesitan y no depende de la plataforma (feel-react/shared): el schema de los
 * formularios, los textos de cada módulo y las librerías de columnas, paginación infinita, optimistas, orden,
 * condiciones y respiro de búsqueda, cada una si alguna página la usa. Descargas, subidas, tiempo real, cabecera
 * y sesión los emite cada plataforma con la misma API (`pageNeeds` dice cuáles).
 */
export function pageSupportFiles(model) {
  const sections = model.pages.flatMap((page) => pageSections(page).map(({ section }) => section));
  const fields = sections.flatMap((section) => allFields(section.fields));
  return [
    formSchemaFile(model),
    ...model.modules.map((m) => messagesFor(model, m)),
    usesConditions(model) ? conditionsFile(model) : null,
    sections.some((s) => s.type === 'table' && (s.columns ?? []).some((c) => c.toggleable)) ? columnsLibFile(model) : null,
    sections.some((s) => infiniteOf(model, s)) ? pagingLibFile(model) : null,
    usesOptimistic(model) ? optimisticLibFile(model) : null,
    sections.some((s) => collectionOptions(s).sort) ? sortLibFile(model) : null,
    fields.some((f) => f.options?.search) ? debounceFile(model) : null
  ].filter(Boolean);
}

/** Qué piezas de plataforma importan los hooks de página: descargas, subidas y tiempo real. */
export function pageNeeds(model) {
  const sections = model.pages.flatMap((page) => pageSections(page).map(({ section }) => section));
  return {
    download: sections.some((s) => [...(s.actions ?? []), ...(s.rowActions ?? []), ...(s.bulkActions ?? [])].some((a) => a.kind === 'download' && a.operation)),
    upload: sections.some((s) => allFields(s.fields).some((f) => f.widget === 'file' && f.upload?.operation)),
    realtime: usesRealtime(model),
    columns: sections.some((s) => s.type === 'table' && (s.columns ?? []).some((c) => c.toggleable))
  };
}

export function pageFiles(model) {
  const files = [formSchemaFile(model), renderRouteHelper(model), ...model.modules.map((m) => messagesFor(model, m))];
  for (const page of model.pages) {
    const { file, hooks } = pageHook(model, page);
    files.push(file, pageView(model, page, hooks));
    files.push(...customSectionFiles(model, page, hooks));
  }
  if (usesConditions(model)) files.push(conditionsFile(model));
  files.push(...headFiles(model, pageRouteId));
  const sections = model.pages.flatMap((page) => pageSections(page).map(({ section }) => section));
  if (sections.some((section) => section.type === 'table' && (section.columns ?? []).some((c) => c.toggleable))) files.push(columnsLibFile(model));
  if (sections.some((section) => [...(section.actions ?? []), ...(section.rowActions ?? []), ...(section.bulkActions ?? [])].some((a) => a.kind === 'download' && a.operation))) {
    files.push(downloadLibFile(model));
  }
  if (model.pages.some((page) => pageSections(page).some(({ section }) => infiniteOf(model, section)))) files.push(pagingLibFile(model));
  if (usesRealtime(model)) files.push(realtimeLibFile(model));
  if (usesOptimistic(model)) files.push(optimisticLibFile(model));
  if (model.pages.some((page) => pageSections(page).some(({ section }) => collectionOptions(section).sort))) files.push(sortLibFile(model));
  if (model.pages.some((page) => pageSections(page).some(({ section }) => allFields(section.fields).some((f) => f.options?.search)))) files.push(debounceFile(model));
  if (model.pages.some((page) => pageSections(page).some(({ section }) => allFields(section.fields).some((f) => f.widget === 'file' && f.upload?.operation)))) files.push(uploadLibFile(model));
  const test = pagesTest(model);
  if (test) files.push(test);
  return files;
}
