// Expresiones: de un valor del DSL (route.id, item.id, form.name, literal) a TypeScript. Es el único traductor: params
// de secciones, acciones, opciones y outcomes pasan todos por valueOf. La lógica de una sección lee la ruta, la query,
// la sesión y el estado en constantes locales (params, search, user, <estado>State): las pone cada generador.

import { SESSION_FIELDS, collectionOf, confirmOf, customReadOf, emptyValue, featureOf, filterKey, optimisticOf, parseExpression, recordKey, valueType } from '../index.js';
import { keysVar } from './api.js';
import { inlineLiteral, objKey, prop } from './imports.js';
import { OPTIMISTIC_FILE } from './live.js';
import { COLLECTIONS, SORT_FILE, collectionOptions, conditional, pageSearch, pageSections, routeParamsOf, sortKey } from './page.js';
import { literal, str } from './render.js';
import { CLIENT_STATE_FILE, stateRead } from './state.js';

// ---------------------------------------------------------------------------------------------
// Expresiones: de un valor del DSL (route.id, item.id, form.name, literal) a TypeScript. Es el único
// traductor: params de secciones, acciones, opciones y outcomes pasan todos por valueOf.
// ---------------------------------------------------------------------------------------------

/** Texto (ruta, query) o valor (fila, formulario) → el tipo que espera el contrato. */
export function coerce(expr, kind, from, { fallback = null } = {}) {
  const type = kind?.type;
  if (from === 'text') {
    const url = expr.startsWith('search.');
    if (fallback !== null) expr = `(${expr} ?? ${str(fallback)})`;
    const optional = url && fallback === null;
    if (type === 'integer' || type === 'number') return optional ? `(${expr} === undefined ? undefined : Number(${expr}))` : `Number(${expr})`;
    if (type === 'boolean') return optional ? `(${expr} === undefined ? undefined : ${expr} === 'true')` : `${expr} === 'true'`;
    // Un search param es texto libre de la URL; el contrato solo admite sus valores (enum): fuera de ellos, no se envía.
    if (url && kind?.enum?.every((v) => typeof v === 'string')) {
      return `([${kind.enum.map((v) => str(v)).join(', ')}] as const).find((value) => value === ${expr})`;
    }
    return expr;
  }
  if (type === 'string' && !kind.enum) return `String(${expr})`;
  return expr;
}

/** El valor de partida de un filtro (`default`), como lo lleva la URL; null si no tiene: lo que se ve elegido es lo que se pide. */
export const defaultOf = (filter) => (['string', 'number', 'boolean'].includes(typeof filter?.default) ? String(filter.default) : null);
const filterDefault = (page, name) => {
  for (const { section } of page?.spec ? pageSections(page) : []) {
    const value = defaultOf((section.filters ?? []).find((f) => filterKey(page, section, f) === name));
    if (value !== null) return value;
  }
  return null;
};

/**
 * Un valor de `params` del DSL como expresión. `null` si no se puede resolver aquí: el llamante lo deja
 * como TODO(feel). session.* lee el usuario de la sesión y state.* el estado de cliente (D8), suscrito en el hook;
 * env.* es una raíz reservada sin generación.
 */
export function valueOf(raw, kind, scope, ctx) {
  const parsed = parseExpression(raw);
  switch (parsed.source) {
    case 'route':
      if (!routeParamsOf(ctx).includes(parsed.name)) return null;
      ctx.uses.params = true;
      return coerce(`params.${parsed.name}`, kind, 'text');
    case 'query':
      ctx.uses.search = true;
      return coerce(`search.${parsed.name}`, kind, 'text', { fallback: filterDefault(ctx.page, parsed.name) });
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
export function operationArgs(ctx, op, given = {}, scope = {}, { pageParam = null, paging = null, sort = null, filters = {} } = {}) {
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
    else if (filters[param.name] || ctx.search.has(param.name)) expr = valueOf(`query.${filters[param.name] ?? param.name}`, kind, scope, ctx);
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
export function navigateTarget(ctx, ref, given = {}, scope = {}) {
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
    to: str(ctx.platform.router.path(target.path)),
    params: params.length ? `{ ${params.join(', ')} }` : null,
    search: search.length ? `{ ${search.join(', ')} }` : null,
    todo
  };
}

// ---------------------------------------------------------------------------------------------
// Lógica: use-<page>.gen.ts
// ---------------------------------------------------------------------------------------------

/**
 * ¿Tiene la sección lógica que generar? Todas, salvo una `custom` que ni lee ni declara acciones, textos ni condiciones: esa es entera
 * del agente. Sin lectura, el mismo id en dos páginas del módulo comparte componente, y no puede llevar la de una sola.
 */
export function hasLogic(ctx, section) {
  if (section.type !== 'custom' || readOf(ctx, section)) return true;
  if (!section.actions?.length && !Object.keys(section.texts ?? {}).length && !conditional(section.visible) && !featureOf(section)) return false;
  const { page, model } = ctx;
  return !model.pages.some((p) => p !== page && p.module === page.module && pageSections(p).some((e) => e.section.type === 'custom' && e.section.id === section.id));
}

/**
 * Qué carga una sección: su operación de lectura resuelta, sus params, dónde está la colección y una fila. Un
 * formulario carga lo que lo prellena (`defaults`).
 */
export function readOf(ctx, section) {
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
export function pageReads(ctx) {
  return pageSections(ctx.page)
    .filter(({ modal }) => modal === null)
    .map(({ section }) => ({ section, read: readOf(ctx, section) }))
    .filter(({ read }) => read);
}

/** La clave de caché de todas las lecturas de una operación (con cualquier params): `[...catalogKeys.all, 'listProducts']`. */
export function operationPrefix(op, imports) {
  return `[...${imports.add(`src/api/${op.service}/keys.gen.ts`, keysVar(op.service))}.all, ${str(op.operationId)}]`;
}

/**
 * El orden que lleva la lectura de una colección (D4): `{ param, expr }` con el valor de la URL (o el `default`) en
 * el formato del contrato, o null si la sección no ordena o el contrato no tiene dónde recibirlo.
 */
export function sortArgument(section, op, imports) {
  const { sort } = collectionOptions(section, op);
  if (!sort?.param) return null;
  const value = `search.${sortKey(section)}${sort.default ? ` ?? ${str(sort.default)}` : ''}`;
  if (sort.format === 'signed') return { param: sort.param, expr: value };
  return { param: sort.param, expr: `${imports.add(SORT_FILE, 'sortParam')}(${value}, ${str(sort.format)})` };
}

export function todoComment(todo, indent) {
  return todo.length ? `${indent}// TODO(feel): resolve ${todo.join(', ')} (not derivable from the spec).\n` : '';
}

/**
 * Si un formulario envía siempre la propiedad `name` que su contrato exige: hay un campo con ese nombre, visible
 * siempre y sin `required` condicional (sin condición, el modelo lo hace obligatorio porque el contrato lo exige:
 * `fieldRules`). Un grupo o un prefijo (`name.x`) se da por enviado.
 */
export function alwaysSent(fields, name) {
  const field = fields.find((f) => f?.name === name);
  if (!field) return fields.some((f) => String(f?.name ?? '').startsWith(`${name}.`));
  if (field.visible !== undefined && field.visible !== true) return false;
  return !field.required || typeof field.required !== 'object';
}

/**
 * Las filas de una respuesta: `data.items`, con `?? []` si el contrato no garantiza esa propiedad del sobre
 * (`required` de su esquema); sin esquema conocido, como dice el ejemplo.
 */
export function collectionRows(base, collection, op) {
  if (!collection.path) return base;
  const required = op?.responseRequired;
  const optional = Array.isArray(required) && !required.includes(collection.path);
  return optional ? `(${base}${prop(collection.path)} ?? [])` : `${base}${prop(collection.path)}`;
}

/** Una entrada de un objeto literal emitido, con su coma; un comentario de una línea (un TODO) va sin ella. */
export const literalEntry = (line) => (line.endsWith(',') || /^\/\/[^\n]*$/.test(line.trimStart()) ? line : `${line},`);

/**
 * Lo que una acción optimista (D6) cambia en la caché de la lectura de su sección: `{ key, items, change }` (la clave
 * de la operación, dónde están las filas y la llamada a withoutRow o patchRow), `{ todo }` si no se puede deducir, o
 * null si no es optimista.
 */
export function optimisticChange(ctx, state, section, action, op, args, imports) {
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
export function confirmTone(action, op) {
  const tone = confirmOf(action)?.tone ?? (op?.method === 'DELETE' ? 'error' : null);
  return tone && tone !== 'default' ? `, ${str(tone)}` : '';
}

/** Un valor del DSL como valor de un tipo del estado de cliente: los objetos campo a campo (lo que falta, vacío). */
export function stateValueCode(ctx, raw, type, scope, todo) {
  if (raw && typeof raw === 'object' && type.type === 'object') {
    const fields = Object.entries(type.fields).map(([name, t]) => `${objKey(name)}: ${raw[name] === undefined ? inlineLiteral(emptyValue(t)) : stateValueCode(ctx, raw[name], t, scope, todo)}`);
    return `{ ${fields.join(', ')} }`;
  }
  if (parseExpression(raw).source === 'literal') return inlineLiteral(raw);
  const watched = scope.watch && parseExpression(raw).source === 'form';
  // Un valor del formulario mientras se edita: ya sale con el tipo del estado; una lista o un objeto, tal cual.
  if (watched && ['list', 'object'].includes(type.type)) return `fieldValue(${scope.values}, ${str(parseExpression(raw).name)}) as never`;
  const code = valueOf(raw, watched ? { type: type.type } : null, scope, ctx);
  if (watched && code !== null) return code;
  if (code === null) {
    todo.push(`value "${raw}"`);
    return 'undefined as never';
  }
  return { string: `String(${code})`, number: `Number(${code})`, boolean: `Boolean(${code})` }[type.type] ?? code;
}

/**
 * Lo que recibe update del store en una acción set, add o remove (D8): `(state) => ({ items: addTo(…) })`, con los
 * objetos intermedios de un campo anidado copiados.
 */
export function stateUpdate(ctx, change, action, scope, imports, todo) {
  const { path } = change.target;
  const current = `state${path.map((segment) => `.${segment}`).join('')}`;
  const value = () => stateValueCode(ctx, action.value, valueType(change), scope, todo);
  let next;
  if (change.kind === 'set') next = action.value === undefined ? inlineLiteral(emptyValue(change.target.type)) : value();
  else if (change.kind === 'add') next = `${imports.add(CLIENT_STATE_FILE, 'addTo')}(${current}, ${value()}${change.key ? `, ${str(change.key)}` : ''}${change.increment ? `, ${str(change.increment)}` : ''})`;
  else if (change.key) next = `${imports.add(CLIENT_STATE_FILE, 'removeBy')}(${current}, ${str(change.key)}, ${value()})`;
  else next = `${imports.add(CLIENT_STATE_FILE, 'removeFrom')}(${current}, ${value()})`;
  const nest = (i) => (i === path.length - 1 ? `${path[i]}: ${next}` : `${path[i]}: { ...state.${path.slice(0, i + 1).join('.')}, ${nest(i + 1)} }`);
  const fields = nest(0);
  return `(${/\bstate\b/.test(fields) ? 'state' : ''}) => ({ ${fields} })`;
}
