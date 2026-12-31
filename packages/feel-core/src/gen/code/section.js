// La lógica de una sección: su lectura, sus acciones, su formulario y lo que ve la vista, como código. Es la misma para
// todos los generadores web; lo que cambia de uno a otro lo pone su dialecto, `ctx.platform.logic` (D):
//
//   queryCall(op, imports, { infinite })   la función que da las opciones de una lectura
//   read(ctx, state, body, {...})          leer con ella: deja `data`, `record` o `initial` en una constante
//   mutation, signInMutation, pending      declarar una escritura y saber si está en curso
//   toast, store, track, download, upload  cómo se llama a cada servicio
//   link(fields)                           el enlace de una acción
//   match, chosenColumns, selection, optionsQuery, searchQuery, realtime
//   schema, schemaRoots, outputType, form, watch, trigger, unsaved, sent, resetForm, clearForm
//   assemble(ctx, state, piezas)           el código final de la función de la sección
//
// El código emitido lee siempre las mismas constantes (`params`, `search`, `user`, `values`, `<estado>State`, `navigate`,
// `navigateSearch`, `queryClient`, `confirm`, `setAlert`, `setSelected`): declararlas es cosa del dialecto.

import { camelCase, childRoutes, collectionOf, downloadName, emptyValue, fieldRules, filterKey, formFields, liveDataOf, optionDefaultOf, optionSetOf, paginationOf, unsavedOf, pascalCase, readState, recordKey, rowLinkOf, sectionTexts, stateChange } from '../index.js';
import { AUTH_FILE, authOf } from './auth.js';
import { STATE_ACTIONS, readsFormValue } from '../state.js';
import { ONCE_FILE, styleToVariants } from './components.js';
import { conditionCode, conditionUses, dependsOn, importConditionHelpers } from './conditions.js';
import { reportsErrors } from './errors.js';
import { alwaysSent, collectionRows, confirmTone, defaultOf, literalEntry, navigateTarget, operationArgs, operationPrefix, optimisticChange, readOf, sortArgument, stateUpdate, todoComment, valueOf } from './expressions.js';
import { FEATURES_FILE, featureCode, trackCall } from './features.js';
import { defaultValue, fieldSchema, pickedFile, zodObject } from './forms.js';
import { nestedLiteral, objKey, prop } from './imports.js';
import { OPTIMISTIC_FILE, withLiveOptions } from './live.js';
import { COLLECTIONS, COLUMNS_FILE, RECORDS, SORT_FILE, actionKeys, childOf, collectionOptions, conditional, pageKey, paginated, routeParamsOf, sectionKey, sortKey, stepKey, tabKey } from './page.js';
import { infiniteOf, pagingLiteral } from './paging.js';
import { literal, str } from './render.js';
import { stateRead, stateVar } from './state.js';

const SESSION_STORE = 'src/common/stores/session.store.ts';

/** Dónde va `const values = <observar el formulario>` en un formulario: se resuelve al final, cuando se sabe si algo lo lee. */
export const WATCH_MARK = '  /* feel:watch */';

/** Cómo se lee cada raíz de una condición dentro de un hook de sección (el formulario, de lo que diga el dialecto). */
export const HOOK_ROOTS = { session: 'user', route: 'params', query: 'search', state: stateVar };

/** Llamada a las queryOptions de la lectura de una sección (la misma en el hook y en el loader). */
export function readCall(ctx, section, read, imports) {
  const pageParam = paginated(section) ? pageKey(section) : null;
  const paging = COLLECTIONS.has(section.type) ? paginationOf(section, read.op) : null;
  const filters = Object.fromEntries((section.filters ?? []).map((f) => [f.name, filterKey(ctx.page, section, f)]));
  const args = operationArgs(ctx, read.op, read.params, {}, { pageParam, paging, sort: sortArgument(section, read.op, imports), filters });
  if (infiniteOf(ctx.model, section)) {
    // pagination: infinite: las infiniteQueryOptions de la operación, con la paginación de la sección en la clave.
    const name = ctx.platform.logic.queryCall(read.op, imports, { infinite: true });
    return { call: `${name}(${args.params ?? '{}'}, ${pagingLiteral(paging)})`, todo: args.todo, infinite: true };
  }
  const name = ctx.platform.logic.queryCall(read.op, imports, { infinite: false });
  return { call: `${name}(${args.params ?? ''})`, todo: args.todo, infinite: false };
}

/** El `catch` de una llamada y lo que hace al fallar: nombra el error si la política lo necesita (D9). */
export const catchLines = (lines) => [lines.some((l) => /\breportError\(error\)/.test(l)) ? '} catch (error) {' : '} catch {', ...lines];

/** Unas líneas que envían algo al servidor, una sola vez aunque se pulse dos (common/lib/once.ts). `name`: lo que se envía. */
const sentOnce = (ctx, imports, name, lines) => [`await ${imports.add(ONCE_FILE, 'once')}(${str(`${ctx.page.module ?? 'layout'}/${ctx.page.name}/${name}`)}, async () => {`, ...lines.map((l) => (l ? `  ${l.replaceAll('\n', '\n  ')}` : l)), '});'];

/** Código de un outcome (`on.success` / `on.error`) dentro de una función async. */
export function outcomeLines(ctx, state, outcome, { textRef, phase, scope, indent, clears = null }) {
  const lines = [];
  if (!outcome) {
    if (phase === 'error' && reportsErrors(ctx.model)) {
      // D9: lo que la acción no recoge lo decide la política de errores de la app (errors.gen.ts).
      state.reportError = true;
      lines.push('reportError(error);');
    } else if (phase === 'error') {
      state.toast = true;
      state.common = true;
      lines.push(`${ctx.platform.logic.toast("common.error, 'error'")};`);
    }
    return lines.map((l) => indent + l);
  }
  // on.success.reset (D24): el formulario enviado vuelve a sus valores de partida.
  if (outcome.reset && clears) lines.push(clears);
  if (outcome.reload) {
    state.reload = true;
    state.queryClient = true;
    lines.push('await reload(queryClient);');
  }
  if (outcome.toast) {
    state.toast = true;
    lines.push(`${ctx.platform.logic.toast(`${textRef}.${phase}.toast${phase === 'error' ? ", 'error'" : ''}`)};`);
  }
  if (outcome.alert) {
    state.alert = true;
    lines.push(`setAlert(${textRef}.${phase}.alert);`);
  } else if (phase === 'error' && !outcome.toast) {
    state.toast = true;
    state.common = true;
    lines.push(`${ctx.platform.logic.toast("common.error, 'error'")};`);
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

/** Entrada de una acción en lo que devuelve el hook. */
export function actionEntry(ctx, state, action, key, { list, section, textRef, scope, imports, indent }) {
  const D = ctx.platform.logic;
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
      state.mutations.push(D.mutation(mutationVar, op, imports));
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
      const asked = body.length;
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
      body.push(...sentOnce(ctx, imports, `${section.id}/${key}`, body.splice(asked)));
      fields.push(`pending: ${D.pending(mutationVar)}`);
      const usesRow = rowArg && body.some((l) => /\brow\b/.test(l));
      if (usesRow) state.rowArgs.add(key);
      fields.push(`run: async (${usesRow ? rowArg : ''}) => {\n${body.map((l) => `${i2}  ${l}`).join('\n')}\n${i2}}`);
      break;
    }
    case 'navigate': {
      const target = navigateTarget(ctx, action.to, action.params, scope);
      if (!target) break;
      const link = D.link(target, imports);
      if (target.todo.length) fields.push(`// TODO(feel): resolve ${target.todo.join(', ')}.`);
      const usesRow = rowArg && /\brow\b/.test(link);
      if (usesRow) state.rowArgs.add(key);
      fields.push(usesRow ? `link: (${rowArg}) => (${link})` : `link: ${link}`);
      break;
    }
    case 'search': {
      // search (D20): a la página de destino, con lo escrito en su search param; vacío, sin él.
      const target = navigateTarget(ctx, action.to, action.params, scope);
      if (!target) break;
      state.navigate = true;
      const search = [...(target.search ? [target.search.slice(2, -2)] : []), `${objKey(action.param ?? 'q')}: text.trim() || undefined`].join(', ');
      if (target.todo.length) fields.push(`// TODO(feel): resolve ${target.todo.join(', ')}.`);
      fields.push(`run: (text: string) => void navigate({ to: ${target.to}${target.params ? `, params: ${target.params}` : ''}, search: { ${search} } })`);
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
      const { target, todo } = modalTarget(ctx, child, action.params, scope);
      if (todo.length) fields.push(`// TODO(feel): resolve ${todo.join(', ')}.`);
      const link = D.link(target, imports);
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
      // En un formulario, form.* son sus valores mientras se edita (los mismos que leen sus condiciones).
      const readsForm = scope.form && readsFormValue(action);
      if (readsForm) {
        state.cond.roots.add('form');
        state.cond.record = true;
      }
      const update = stateUpdate(ctx, change, action, readsForm ? { ...scope, values: 'values', watch: true } : scope, imports, todo);
      if (todo.length) body.push(todoComment(todo, '').trimEnd());
      body.push(`${D.store(decl, imports)}.update(${update});`);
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
        `  await ${D.download(imports)}(${str(op.path)}, ${args.params ?? '{}'}, ${str(downloadName(action, section, op))});`,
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
    const call = `${D.track(imports)}(${trackArgs});`;
    const at = fields.findIndex((f) => /^run: (async )?\(.*?\) => \{\n/.test(f));
    if (at >= 0) fields[at] = fields[at].replace(/\{\n/, `{\n${i2}  ${call}\n`);
    else {
      const usesRow = rowArg && /\brow\b/.test(call);
      if (usesRow) flags.trackRow = true;
      flags.track = true;
      fields.push(`track: (${usesRow ? rowArg : ''}) => ${call.slice(0, -1)}`);
    }
  }
  // menu (D20): el submenú de una entrada. El de acciones de la región no pide nada: cada una tiene ya su enlace. El de una
  // lectura no retiene la cabecera: mientras llega, está vacío.
  if (action.menu) fields.push(`submenu: ${textRef}.submenu`);
  if (action.menu && !Array.isArray(action.menu)) {
    const op = ctx.model.operations.get(action.menu.operation);
    const collection = op?.kind === 'query' ? collectionOf(op.success.body) : null;
    if (!collection?.found) fields.push(`// TODO(feel): ${action.menu.operation} returns no collection: fill the submenu from the view.`);
    else {
      const name = `${key}Menu`;
      const args = operationArgs(ctx, op, action.menu.query, {});
      D.optionsQuery(state, imports, { name, call: `${D.queryCall(op, imports, { infinite: false })}(${args.params ?? ''})`, enabled: 'true', todo: args.todo, indent: '  ' });
      const target = navigateTarget(ctx, action.menu.to, action.menu.params, { row: 'row', sample: collection.row });
      const rows = collection.path ? `(${name}?${prop(collection.path)} ?? [])` : `(${name} ?? [])`;
      const label = `${imports.add('src/common/lib/record.ts', 'textOf')}(${imports.add('src/common/lib/record.ts', 'fieldValue')}(row, ${str(action.menu.label)}))`;
      if (target?.todo.length) fields.push(`// TODO(feel): resolve ${target.todo.join(', ')}.`);
      if (target) fields.push(`menu: ${rows}.map((row) => ({ label: ${label}, link: ${D.link(target, imports)} }))`);
    }
  }
  // total (D20): la suma de los elementos de una lista del estado, ya con su formato.
  const list$ = action.total ? stateRead(ctx.model, ctx.page, action.total.list, (ctx.uses.state ??= new Set())) : null;
  if (list$) {
    flags.total = true;
    const sum = `${list$}.reduce((sum, line) => sum + ${action.total.sum.map((name) => `line${prop(name)}`).join(' * ')}, 0)`;
    fields.push(`total: ${imports.add('src/common/lib/format.ts', 'formatValue')}(${sum}, ${str(action.total.format ?? 'number')})`);
  }
  // badge (D8): un número del estado de cliente junto a la etiqueta.
  const badge = action.badge ? stateRead(ctx.model, ctx.page, action.badge, (ctx.uses.state ??= new Set())) : null;
  if (badge) {
    flags.badge = true;
    fields.push(`badge: ${badge}`);
  }
  return `${indent}${key}: {\n${fields.map((f) => `${i2}${literalEntry(f)}`).join('\n')}\n${indent}},`;
}

/** Los ids de las acciones de una región que se ven dentro del submenú de otra (menu): sueltas no se pintan. */
export const menuItems = (actions) => new Set((actions ?? []).flatMap((action) => (Array.isArray(action.menu) ? action.menu : [])));

export function actionsBlock(ctx, state, section, list, { textBase, scope, imports, indent }) {
  const actions = section[list] ?? [];
  if (!actions.length) return null;
  const keys = actionKeys(actions);
  const entries = actions.map((action, i) =>
    actionEntry(ctx, state, action, keys[i], { list, section, textRef: `${textBase}.${list}${prop(keys[i])}`, scope, imports, indent: `${indent}  ` })
  );
  return `${indent}${list}: {\n${entries.join('\n')}\n${indent}},`;
}

/**
 * Configuración de un campo file: límites y, con upload.operation, la función que sube un archivo y devuelve la
 * referencia (`upload.value` de la respuesta). La parte del cuerpo que lleva el archivo es la propiedad binaria.
 */
export function fileConfig(ctx, upload, imports) {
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
  imports.add('src/common/lib/record.ts', 'fieldValue');
  imports.add('src/common/lib/record.ts', 'textOf');
  parts.push(
    `upload: (file: ${pickedFile(ctx, imports).type()}, onProgress: (fraction: number) => void) => ${ctx.platform.logic.upload(imports)}(${str(op.method)}, ${str(op.path)}, ${str(part)}, file, onProgress).then((response) => textOf(fieldValue(response ?? {}, ${str(upload.value)})))`
  );
  return parts;
}

/**
 * Opciones de un campo: `{ options, onSearch }`. `textRef` son sus textos (las opciones fijas) y `key` lo nombra
 * en el hook (su nombre completo). Un combobox con `options.search` busca lo que se escribe (`onSearch`).
 */
export function optionsFrom(ctx, state, field, imports, indent, textRef, key = field.name, { early = false } = {}) {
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
  const D = ctx.platform.logic;
  const query = D.queryCall(op, imports, { infinite: false });
  const deps = dependsOn(field);
  let rows;
  let onSearch = null;
  if (source.search) {
    // Opciones de una búsqueda (D3): lo escrito, tras un respiro, va en q; sin texto no se busca.
    const term = `${camelCase(key)}Term`;
    onSearch = `set${pascalCase(key)}Search`;
    const args = operationArgs(ctx, op, source.params, { term });
    D.searchTerm(state, imports, { typed: `${camelCase(key)}Search`, term, onSearch, indent });
    D.optionsQuery(state, imports, { name: dataVar, call: `${query}(${args.params ?? ''})`, enabled: `${term} !== ''`, todo: args.todo, indent });
    rows = collection.path ? `(${dataVar}?${prop(collection.path)} ?? [])` : `(${dataVar} ?? [])`;
  } else if (deps.length) {
    // Opciones que dependen de otros campos (D2): su valor va en la clave de la query, que espera mientras falte.
    const args = operationArgs(ctx, op, source.params, { values: 'values', watch: true });
    state.cond.roots.add('form');
    state.cond.helpers.add('isEmpty');
    state.cond.record = true;
    const enabled = deps.map((name) => `!isEmpty(fieldValue(values, ${str(name)}))`).join(' && ');
    D.optionsQuery(state, imports, { name: dataVar, call: `${query}(${args.params ?? ''})`, enabled, todo: args.todo, indent });
    rows = collection.path ? `(${dataVar}?${prop(collection.path)} ?? [])` : `(${dataVar} ?? [])`;
  } else {
    const args = operationArgs(ctx, op, source.params, {});
    // early: sus opciones se leen antes de crear el formulario, que toma de ellas su valor inicial (options.default).
    D.optionsQuery(state, imports, { name: dataVar, call: `${query}(${args.params ?? ''})`, enabled: null, todo: args.todo, indent, early });
    state.suspense = true;
    rows = collectionRows(dataVar, collection, op);
  }
  // Las filas cuando la lectura aún puede no haber llegado (un formulario que calcula sus valores iniciales antes).
  const loose = collection.path ? `(${dataVar}?${prop(collection.path)} ?? [])` : `(${dataVar} ?? [])`;
  imports.add('src/common/lib/record.ts', 'fieldValue');
  imports.add('src/common/lib/record.ts', 'textOf');
  return { options: `${rows}.map((option) => ({ value: textOf(fieldValue(option, ${str(source.value)})), label: textOf(fieldValue(option, ${str(source.label)})), row: option }))`, onSearch, dataVar, rows, loose };
}

/**
 * La función de una sección: su código y lo que la vista necesita saber de él (`suspense`: lee datos antes de pintarse;
 * `rowArgs` y `actionFlags`: qué acciones reciben la fila y cuáles llevan visible, disabled, badge…).
 */
export function sectionLogic(ctx, entry, imports) {
  const { section, modal } = entry;
  const D = ctx.platform.logic;
  const key = sectionKey(section);
  const textBase = `texts${prop(key)}`;
  const state = { mutations: [], queries: [], helpers: new Set(), rowArgs: new Set(), actionFlags: new Map(), cond: conditionUses(), ctx, imports };
  ctx.uses = { params: false, search: false, state: new Set() };
  // En un modal con dirección propia (D5), la sección lee la ruta del modal: sus parámetros y los de la página.
  const own = modal ? childOf(ctx.page, 'modal', modal) : null;
  ctx.routeParams = own ? [...ctx.page.routeParams, ...own.params] : null;
  const body = [];
  const ret = [`text: ${textBase}`];
  const I = '    ';
  const read = readOf(ctx, section);
  let summary = `${section.type}${section.operation ? ` ← ${section.operation}` : ''}`;

  // detail de una pestaña que sale de una lectura (DSL 0.3): no retiene las pestañas; mientras llega, la pestaña va
  // sin su segunda línea. El texto que envuelve al dato está en el catálogo, con `{value}`.
  if (section.type === 'tabs') {
    const entries = [];
    for (const tab of section.tabs.filter((t) => t.detail?.operation)) {
      const op = ctx.model.operations.get(tab.detail.operation);
      if (!op || op.kind !== 'query') {
        entries.push(`${objKey(tab.id)}: undefined /* TODO(feel): detail from ${tab.detail.operation} */`);
        continue;
      }
      const name = `${camelCase(tab.id)}Detail`;
      const args = operationArgs(ctx, op, tab.detail.params, {});
      D.optionsQuery(state, imports, { name, call: `${D.queryCall(op, imports, { infinite: false })}(${args.params ?? ''})`, enabled: 'true', todo: args.todo, indent: '  ' });
      const value = `${imports.add('src/common/lib/format.ts', 'formatValue')}(${imports.add('src/common/lib/record.ts', 'fieldValue')}(${name}, ${str(tab.detail.field)}), ${str(tab.detail.format ?? 'text')})`;
      entries.push(`${objKey(tab.id)}: ${name} === undefined ? undefined : ${textBase}.tabDetails${prop(tab.id)}.replace('{value}', ${value})`);
    }
    if (entries.length) ret.push(`details: { ${entries.join(', ')} }`);
  }

  if (section.type === 'tabs' && section.routed && ctx.page.spec.sections.includes(section)) {
    // routed (D5): cada pestaña salvo la primera es una subruta; la activa es la que coincide.
    const children = childRoutes(ctx.page).filter((c) => c.kind === 'tab' && c.section === section);
    state.navigate = true;
    for (const child of children) D.match(ctx, state, imports, { name: camelCase(`${child.id}-tab`), child });
    const first = section.tabs[0]?.id ?? '';
    ret.push(`active: ${children.map((c) => `${camelCase(`${c.id}-tab`)} ? ${str(c.id)} : `).join('')}${str(first)}`);
    const params = ctx.page.routeParams.length ? `, params: { ${ctx.page.routeParams.map((n) => `${objKey(n)}: params.${n}`).join(', ')} }` : '';
    if (ctx.page.routeParams.length) ctx.uses.params = true;
    const go = (path) => `void navigate({ to: ${str(ctx.platform.router.path(path))}${params}, search: true });`;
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
    const reads = (as) => D.read(ctx, state, body, { call, todo, infinite, as, section }, imports);
    state.suspense = true;
    const collection = read.collection;
    if (infinite) {
      // Las páginas cargadas, una tras otra: la vista pinta todas y LoadMore pide la siguiente.
      state.infinite = true;
      reads('data');
      body.push(`  const rows = data.pages.flatMap((page) => ${collectionRows('page', collection, read.op)});`);
    } else if (COLLECTIONS.has(section.type) || section.type === 'chart') {
      if (collection.found) {
        reads('data');
        body.push(`  const rows = ${collectionRows('data', collection, read.op)};`);
      } else {
        reads(null);
        body.push(`  // TODO(feel): ${section.operation} returns no collection in its example: point rows at it.`);
        body.push('  const rows: readonly Record<string, unknown>[] = [];');
      }
    } else if (section.type === 'custom') {
      // Lo pinta un componente propio: recibe la respuesta entera y, si es una colección, sus filas.
      reads('data');
      ret.push('data');
      if (read.rows) ret.push(`rows: ${collectionRows('data', collection, read.op)}`);
    } else {
      // Un registro con listas dentro (tags, variants) sigue siendo un registro: solo un sobre de colección no lo es.
      const isRecord = collection.envelope ? false : read.op.success.body && typeof read.op.success.body === 'object';
      if (isRecord) reads('record');
      else {
        reads(null);
        body.push(`  // TODO(feel): ${section.operation} does not return one record: pick it from the response.`);
        body.push('  const record = {};');
      }
    }
    // realtime (D6): cada evento del flujo deja vieja la lectura de la sección (y las de invalidates).
    const realtime = liveDataOf(section)?.realtime;
    if (realtime) {
      const refs = [read.op.ref, ...realtime.invalidates];
      const keys = refs.map((ref) => ctx.model.operations.get(ref)).filter(Boolean).map((op) => operationPrefix(op, imports));
      D.realtime(state, body, imports, `${str(realtime.sse)}, ${str(realtime.event)}, [${keys.join(', ')}]`);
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
        for (const name of ['shownColumns', 'columnChoices', 'toggleColumn']) imports.add(COLUMNS_FILE, name);
        state.queries.push(`  const allColumns = [\n${columns.join('\n')}\n  ] satisfies ColumnConfig[];`);
        D.chosenColumns(state, imports, table);
        ret.push('columns: shownColumns(allColumns, chosenColumns)');
        ret.push(`columnToggle: {\n${I}  columns: columnChoices(allColumns, chosenColumns),\n${I}  onToggle: (field: string) => setColumns(${table}, toggleColumn(allColumns, chosenColumns, field)),\n${I}}`);
      } else ret.push(`columns: [\n${columns.join('\n')}\n${I}] satisfies ColumnConfig[]`);
      if (section.selection && section.selection !== 'none') {
        // selection (D4): las filas elegidas, por su rowKey; las bulkActions actúan sobre ellas.
        D.selection(state, imports);
        ret.push(`selection: { mode: ${str(section.selection)} as const, selected, onChange: setSelected }`);
      }
    } else {
      const typed = (section.item?.meta ?? []).some((meta) => typeof meta !== 'string') ? ` satisfies ${imports.add('src/common/sections/section-types.ts', 'ItemSlots', { type: true }) ?? 'ItemSlots'}` : '';
      ret.push(`item: ${literal(section.item ?? {}, I)}${typed}`);
    }
    ret.push('rows');
    const idKey = sourceKey ?? recordKey(sample);
    ret.push(idKey ? `rowKey: (row: (typeof rows)[number]) => String(row${prop(idKey)})` : 'rowKey: (row: (typeof rows)[number]) => JSON.stringify(row)');
    if (section.empty) ret.push(`empty: ${textBase}.empty`);
    if (section.filters?.length) {
      ctx.uses.search = true;
      state.navigateSearch = true;
      const names = section.filters.map((f) => f.name);
      ret.push(`filters: { ${section.filters.map((f) => `${objKey(f.name)}: search${prop(filterKey(ctx.page, section, f))}${defaultOf(f) === null ? '' : ` ?? ${str(defaultOf(f))}`}`).join(', ')} }`);
      const reset = paginated(section) ? `, ${pageKey(section)}: undefined` : '';
      const keys = section.filters.map((f) => filterKey(ctx.page, section, f));
      // Con search param propio, los valores se guardan con él (y no con el nombre del filtro).
      const own = keys.some((key, i) => key !== names[i]);
      const next = own ? keys.map((key, i) => `, ...(${str(names[i])} in values ? { ${objKey(key)}: values${prop(names[i])} } : {})`).join('') : ', ...values';
      ret.push(
        `setFilters: (values: { ${names.map((n) => `${objKey(n)}?: string | undefined`).join('; ')} }) => {\n${I}  void navigateSearch({ search: (prev) => ({ ...prev${next}${reset} }) });\n${I}}`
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
      const child = link.modal ? childOf(ctx.page, 'modal', link.modal) : null;
      const opens = child ? modalTarget(ctx, child, link.params, rowScope) : null;
      const target = opens ? { ...opens.target, todo: opens.todo } : navigateTarget(ctx, link.to, link.params, rowScope);
      if (target) {
        if (target.todo.length) ret.push(`// TODO(feel): resolve ${target.todo.join(', ')}.`);
        const to = D.link(target, imports);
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
      // Cuántos registros hay en todas las páginas, si la respuesta lo dice: lo que lee un «1-12 de 35».
      if (read?.collection.count) lines.push(`total: data${prop(read.collection.count)}`);
      // Cuántas caben en una página: con la última a medias, «25-35 de 35» no sale de contar las filas.
      if (paging.pageSize) lines.push(`pageSize: ${paging.pageSize}`);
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
      if (f.labelHidden) parts.push('labelHidden: true');
      if (f.help) parts.push(`help: ${textBase}.fields${prop(f.name)}.help`);
      return `${I}  ${shownIf(f.visible, `{ ${parts.join(', ')} }`)},`;
    });
    ret.push(`fields: [\n${fields.join('\n')}\n${I}] satisfies DisplayField[]`);
    // Lo que la lectura trae y la sección no nombra (una galería, un recuento): nadie lo supondría mirando sus campos.
    const known = JSON.stringify([section.fields ?? [], section.visible ?? null]);
    const body$ = read?.op.success?.body;
    const extra = body$ && typeof body$ === 'object' && !Array.isArray(body$) ? Object.keys(body$).filter((name) => name !== 'id' && !new RegExp(`"(item\\.)?${name}[".]`).test(known)) : [];
    if (extra.length) ret.push(`// ${read.op.operationId} also returns: ${extra.join(', ')}.`);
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
    // El schema vive fuera de la vista: la sesión y el estado de cliente (D8) se leen del store en el momento de validar.
    const schemaRoots = { form: 'values', ...D.schemaRoots(ctx, imports) };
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
    for (const helper of [...state.helpers].sort()) imports.add('src/common/lib/form-schema.ts', helper);
    if (state.common) imports.add('src/common/messages.ts', 'messages as common');
    schemaBlock = `/** Validation of the "${section.id}" form: rules of the spec and types of the contract. */\n${D.schema(ctx, state, imports, { name: schemaName, expr: schemaExpr, uses: schemaUses })}\n\n`;

    // defaults (D3): lo que prellena el formulario se lee antes de crearlo; cada campo toma su valor, si lo trae.
    let prefill = null;
    if (read) {
      const { call, todo } = readCall(ctx, section, read, imports);
      imports.add('src/common/lib/record.ts', 'valueOr');
      state.suspense = true;
      D.read(ctx, state, body, { call, todo, infinite: false, as: 'initial', section }, imports);
      prefill = 'initial';
      summary += ` (prefilled from ${section.defaults.operation})`;
    }
    // options.default (DSL 0.3): la opción que los datos marcan llega elegida. Sus opciones se leen antes de crear el
    // formulario, y ese valor es el inicial: no cuenta como un cambio sin guardar. Lo que prellena (defaults) manda.
    const chosen = new Map();
    for (const e of entries) {
      if (!optionDefaultOf(e.field)) continue;
      const read = optionsFrom(ctx, state, { ...e.field }, imports, '  ', null, e.field.name, { early: true });
      if (read.rows) chosen.set(e.field.name, read);
    }
    if (chosen.size) imports.add('src/common/lib/record.ts', 'defaultOption');
    const marked = (name, value) => {
      const read = chosen.get(name);
      if (!read) return value;
      const source = entries.find((e) => e.field.name === name).field.options;
      return `(defaultOption(${D.lazyDefaults ? read.loose : read.rows}, ${str(source.value)}, ${str(source.default)}) ?? ${value})`;
    };
    const defaults = entries
      .map((e) => [e.field.name, defaultValue(e.field, e.rules)])
      .filter(([, v]) => v !== null)
      .map(([name, value]) => [name, prefill ? `valueOr(${prefill}, ${str(name)}, ${marked(name, value)})` : marked(name, value)]);
    D.form(ctx, state, body, imports, { schemaName, defaults: nestedLiteral(defaults), prefill, sources: [...chosen.values()].map((read) => read.dataVar), entries: entries.map(({ field, rules }) => ({ field, value: defaultValue(field, rules) })) });
    // Los valores mientras se editan, si alguna condición o alguna opción los lee (se decide al final).
    body.push(WATCH_MARK);
    const resets = entries.filter((e) => e.field.reset?.length);
    if (resets.length) {
      const defaultOf = new Map(entries.map((e) => [e.field.name, defaultValue(e.field, e.rules)]));
      D.resets(state, body, imports, resets.map((e) => ({
        name: e.field.name,
        targets: e.field.reset.filter((target) => defaultOf.has(target) && defaultOf.get(target) !== null).map((target) => ({ name: target, value: defaultOf.get(target) }))
      })));
    }
    const formRoots = { ...HOOK_ROOTS, form: 'values' };
    const code = (raw) => (raw === undefined ? null : typeof raw === 'boolean' ? String(raw) : (conditionCode(raw, formRoots, state.cond) ?? 'true'));
    // options.set (DSL 0.3): lo elegido en un campo rellena otros, con la fila de su opción (se emite tras las opciones).
    const fills = [];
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
      const offered = (!row && chosen.get(name)) || optionsFrom(ctx, state, { ...field }, imports, '  ', textRef, name);
      const { options, onSearch } = offered;
      const targets = row || !offered.rows ? [] : optionSetOf(field).map(([target, path]) => ({ name: target, path, entry: entries.find((e) => e.field.name === target) }))
        .filter((t) => t.entry && t.name !== name).map(({ entry, ...t }) => ({ ...t, value: defaultValue(entry.field, entry.rules) })).filter((t) => t.value !== null);
      if (targets.length) fills.push({ name, key: camelCase(name), option: field.options.value, dataVar: offered.dataVar, rows: offered.rows, loose: offered.loose, targets });
      if (options) parts.push(`options: ${options}`);
      if (onSearch) parts.push(`onSearch: ${onSearch}`);
      if (field.widget === 'file') parts.push(...fileConfig(ctx, rules.upload ?? fieldRules(field).upload, imports));
      if (field.widget === 'group') {
        parts.push(`fields: [${(field.fields ?? []).map((child) => configOf(child, { prefix: name, texts: `${textRef}.fields`, row })).join(', ')}]`);
      }
      // Cuántas opciones admite un multiselect: la vista puede bloquear las demás o contar las que quedan (F122).
      if (field.widget === 'multiselect') for (const key of ['min', 'max']) if (typeof rules[key] === 'number') parts.push(`${key}: ${rules[key]}`);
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
    if (fills.length) {
      for (const helper of ['chosenOption', 'fieldValue', 'valueOr']) imports.add('src/common/lib/record.ts', helper);
      D.fills(state, imports, fills);
    }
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
          `${I}  next: async () => {\n${I}    const following = stepOrder[stepAt + 1];\n${I}    if (following && (await ${D.trigger('stepFields[step]')})) ${go('following')};\n${I}  },\n` +
          `${I}  back: () => {\n${I}    const previous = stepOrder[stepAt - 1];\n${I}    if (previous) ${go('previous')};\n${I}  },\n${I}}`
      );
    } else ret.push(`fields: [\n${configs.join('\n')}\n${I}] as const`);
    const asks = unsavedOf(section);
    if (asks) {
      // unsaved (D3): salir con cambios sin enviar pide confirmación (y el navegador avisa al cerrar la pestaña). Con
      // su propia pregunta (DSL 0.3), la del diseño: título, mensaje, botones y tono; sin ella, la general de la app.
      state.confirm = true;
      if (!asks.own) state.common = true;
      D.unsaved(ctx, state, body, imports, asks.own ? `${textBase}.unsaved${asks.tone && asks.tone !== 'default' ? `, ${str(asks.tone)}` : ''}` : 'common.unsaved', { modal: Boolean(modal) });
    }

    const submit = [];
    // El formulario de auth.signIn no llama a la operación: abre la sesión (token, usuario) con auth.gen.ts.
    const signsIn = Boolean(authOf(ctx.model)) && section.operation === ctx.model.auth.signIn;
    if (op && op.kind === 'mutation') {
      const scope = { values: 'values' };
      const args = signsIn ? { params: null, todo: [] } : operationArgs(ctx, op, section.params, scope);
      let variables;
      if (signsIn) {
        state.mutations.push(D.signInMutation(imports));
        variables = op.request ? 'values' : '';
      } else {
        state.mutations.push(D.mutation('mutation', op, imports));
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
      if (sent) submit.push(`${D.track(imports)}(${sent});`);
      if (section.on?.success?.alert || section.on?.error?.alert) {
        state.alert = true;
        submit.push('setAlert(null);');
      }
      submit.push('try {');
      submit.push(`  await mutation.mutateAsync(${variables});`);
      submit.push(...catchLines(outcomeLines(ctx, state, section.on?.error, { textRef: `${textBase}.on`, phase: 'error', scope, indent: '  ' })));
      submit.push('  return false;');
      submit.push('}');
      // unsaved: lo enviado ya no está pendiente: la navegación de on.success no se bloquea y, si se queda en la
      // página, lo enviado pasa a ser el valor inicial.
      const unsaved = Boolean(unsavedOf(section));
      if (unsaved) submit.push(D.sent(true));
      if (signsIn && ctx.page.login) {
        // Tras el login se vuelve a la página protegida de ?redirect; si no hay, al destino de on.success (o a /).
        const { navigate: to, params, ...rest } = section.on?.success ?? {};
        submit.push(...outcomeLines(ctx, state, rest, { textRef: `${textBase}.on`, phase: 'success', scope, indent: '' }));
        ctx.uses.search = true;
        state.navigate = true;
        submit.push(`const back = ${imports.add(AUTH_FILE, 'safeRedirect')}(search.redirect);`);
        submit.push('if (back) {', '  await navigate({ href: back });', '  return true;', '}');
        const fallback = to ? outcomeLines(ctx, state, { navigate: to, params }, { textRef: `${textBase}.on`, phase: 'success', scope, indent: '' }) : [];
        submit.push(...(fallback.length ? fallback : ["await navigate({ to: '/' });"]));
      } else {
        submit.push(...outcomeLines(ctx, state, section.on?.success, { textRef: `${textBase}.on`, phase: 'success', scope, indent: '', clears: D.clearForm }));
      }
      if (unsaved) submit.push(...[D.resetForm, D.sent(false)].filter(Boolean));
      ret.push(`pending: ${D.pending('mutation')}`);
      // Dice si se envió: la vista lo necesita para lo que el diseño pide después (vaciar el formulario, F140).
      submit.push('return true;');
      submit.push(...sentOnce(ctx, imports, section.id, submit.splice(0)).map((line, i) => (i ? line : line.replace('await ', 'return await '))));
      const usesValues = submit.some((l) => /\bvalues\b/.test(l));
      ret.push(`submit: async (${usesValues ? `values: ${D.outputType(schemaName)}` : ''}) => {\n${submit.map((l) => `${I}  ${l}`).join('\n')}\n${I}}`);
    } else {
      // Sin operación, pero con una acción que cambia el estado de cliente: no hay nada que enviar.
      const local = !op && !section.needs && (section.actions ?? []).some((a) => STATE_ACTIONS.includes(a.kind));
      ret.push(
        local ? '// Nothing to send: its actions change the client state.' : `// TODO(feel): ${op ? `${section.operation} is a read, not a submit` : 'no operation yet (needs)'}: send the values when its contract arrives.`
      );
      ret.push('pending: false');
      ret.push(`submit: (values: ${D.outputType(schemaName)}) => values`);
    }
  }

  // Una acción custom que habla de la ruta (route.<param>) la necesita en la vista: sin esto, la leería por su cuenta.
  const named = (section.actions ?? []).filter((a) => a.kind === 'custom' && a.disabled !== true).flatMap((a) => [...(a.description ?? '').matchAll(/\broute\.([A-Za-z_][A-Za-z0-9_]*)/g)].map((m) => m[1]));
  if (named.some((name) => routeParamsOf(ctx).includes(name))) {
    ctx.uses.params = true;
    ret.push('params');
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
  const markAt = body.indexOf(WATCH_MARK);
  if (markAt >= 0) {
    if (watching) body[markAt] = D.watch(imports);
    else body.splice(markAt, 1);
  }

  // track (D10): el evento de la sección cuando se ve (tras cargar lo que lee).
  const seen = trackCall(section, (raw) => valueOf(raw, null, {}, ctx));
  if (seen) D.trackSeen(state, imports, seen);

  const { code, visible } = D.assemble(ctx, state, { section, modal, own, summary, schemaBlock, body, ret, actions, rowActions, bulkActions, indent: I }, imports);
  return {
    code,
    suspense: Boolean(state.suspense),
    close: Boolean(state.close),
    alert: Boolean(state.alert),
    rowArgs: state.rowArgs,
    actionFlags: state.actionFlags,
    visibleHook: visible
  };
}

// ---------------------------------------------------------------------------------------------
// Vista: la página (sembrada).
// ---------------------------------------------------------------------------------------------

export function buttonProps(action, { row, method }) {
  const { props, unknown } = styleToVariants(action.style);
  if (row && !props.size) props.size = 'sm';
  if (!props.variant) {
    if (action.kind === 'submit') props.variant = 'primary';
    else if (method === 'DELETE') props.variant = 'error';
  }
  return { props, unknown };
}

export const indentBlock = (text, pad) => text.split('\n').map((l) => (l ? pad + l : l)).join('\n');

/** Lo que la vista de una página sabe de sus hooks, por sección. */
export const hooksInfo = (hooks) =>
  new Map(
    hooks.map(({ entry, suspense, close, alert, rowArgs, actionFlags, visibleHook }) => [entry.section, { suspense, close, hasAlert: alert, rowArgs, actionFlags, visibleHook }])
  );

/** ¿Abre la sección un modal de la vista? Solo los que no tienen dirección: los que la tienen se abren con un enlace. */
/** ¿Lleva a algún sitio un clic en un elemento de la colección? A una página que existe o a un modal con dirección. */
export function hasRowLink(ctx, section) {
  const link = rowLinkOf(section);
  return Boolean(link && (link.modal ? childOf(ctx.page, 'modal', link.modal) : ctx.model.page(link.to)));
}

/** El enlace a un modal con dirección propia (D5): atrás lo cierra; los search params se quedan. Y lo que nadie da de su ruta. */
function modalTarget(ctx, child, given = {}, scope = {}) {
  const todo = [];
  const params = [...ctx.page.routeParams, ...child.params].map((name) => {
    let raw = given[name];
    if (raw === undefined && routeParamsOf(ctx).includes(name)) raw = `route.${name}`;
    if (raw === undefined && scope.row && scope.sample && typeof scope.sample === 'object' && name in scope.sample) raw = `item.${name}`;
    const expr = raw === undefined ? null : valueOf(raw, { type: 'string' }, scope, ctx);
    if (expr === null) todo.push(`route param "${name}" of modal ${child.id}`);
    return `${objKey(name)}: ${expr ?? "''"}`;
  });
  return { target: { to: str(ctx.platform.router.path(child.path)), params: params.length ? `{ ${params.join(', ')} }` : null, search: 'true as const' }, todo };
}

export const opensModal = (page) => (section) => (section.actions ?? []).concat(section.rowActions ?? []).some((a) => a.kind === 'open' && !childOf(page, 'modal', a.to));

/** Los modales que se abren con estado de la vista. */
export const localModals = (page) => (page.spec.modals ?? []).filter((m) => !childOf(page, 'modal', m.id));
