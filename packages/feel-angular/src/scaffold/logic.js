// El dialecto Angular de la lógica de una sección (feel-core, gen/code/section.js). Cada sección es una función
// inject<Sección>Section() que se llama en el contexto de inyección de su componente: fuera, los servicios, las queries, las
// mutaciones y el formulario; dentro, `view`, un computed con lo que pinta la vista. Al empezar, `view` lee sus signals en
// constantes (params, search, user…), así las expresiones del núcleo son las mismas en todos los frameworks.
//
// Una sección que lee devuelve además `load` (error y reintento): mientras `view()` es undefined, está cargando.

import { camelCase, pascalCase } from '@feel-system/feel-core/gen';
import { ANALYTICS_GEN_FILE, AUTH_FILE, COLLECTIONS, ERRORS_FILE, FEATURES_FILE, HOOK_ROOTS, REALTIME_FILE, conditionCode, conditionUses, conditional, featureCode, importConditionHelpers, literalEntry, stateIn, stateStoreFile, stateVar, todoComment } from '@feel-system/feel-core/gen/code';
import { infiniteMember, operationMember, serviceApi, serviceMutations, serviceQueries } from './api.js';
import { SIGN_OUT_FILE } from './auth.js';
import { NAVIGATION_FILE, SEARCH_FILE, SESSION_STORE_FILE, TOAST_STORE_FILE, searchVar, str } from './render.js';
import { stateStoreName } from './state.js';

export const DOWNLOAD_FILE = 'src/common/lib/download.ts';
export const UPLOAD_FILE = 'src/common/lib/upload.ts';
export const DEBOUNCE_FILE = 'src/common/lib/debounced.ts';
export const FORM_FILE = 'src/common/lib/form.ts';
export const UNSAVED_FILE = 'src/common/lib/unsaved.ts';
export const LOAD_FILE = 'src/common/lib/section-load.ts';
const QUERY = '@tanstack/angular-query';
const CORE = '@angular/core';

export const logicName = (section) => `inject${pascalCase(section.id)}${{ tabs: 'Tabs', region: 'Region' }[section.type] ?? 'Section'}`;
const visibleName = (section) => `inject${pascalCase(section.id)}Visible`;
export const childId = (child) => `${child.kind}:${child.id}`;
const storeVar = (decl) => `${camelCase(decl.id)}Store`;

/** El código sin sus cadenas ni comentarios: para saber qué nombres usa. */
const bare = (code) => code.replace(/\/\*[\s\S]*?\*\/|'(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*"|\/\/.*$/gm, "''");
/** ¿Lee el código la variable `name`? No cuenta como clave de un objeto ni como propiedad de otro. */
const reads = (code, name) => new RegExp(`(?:(?<![.\\w$])|\\.\\.\\.)${name}(?=\\?\\.|[.\\[(,);\\s}]|$)`, 'm').test(code);
const indent = (text, pad) => text.split('\n').map((line) => (line ? pad + line : line)).join('\n');

/** Las constantes con que un computed (o las opciones de una query) lee los signals que usa `code`. */
export function scopeLines(ctx, code, { terms = [], values = false } = {}) {
  const text = bare(code);
  const lines = [];
  if (reads(text, 'params')) lines.push('const params = route.params();');
  if (reads(text, 'search')) lines.push('const search = route.search();');
  if (reads(text, 'user')) lines.push('const user = session.user();');
  for (const decl of ctx.model.state ?? []) {
    if (stateIn(ctx.model, ctx.page, decl.id) === decl && reads(text, stateVar(decl.id))) lines.push(`const ${stateVar(decl.id)} = getState(${storeVar(decl)});`);
  }
  // En `view` los valores del formulario los declara `watch`; en las opciones de una query, aquí.
  if (values && reads(text, 'values')) lines.push('const values = form.values();');
  for (const term of terms) if (reads(text, term)) lines.push(`const ${term} = ${term}Value();`);
  return lines;
}

/** Los servicios que usa el código de una función, inyectados al principio de ella, con sus importaciones. */
export function injections(ctx, code, imports, { params = ctx.page.routeParams } = {}) {
  const text = bare(code);
  const lines = [];
  const inject = (name, file, token) => {
    if (!reads(text, name)) return;
    imports.add(CORE, 'inject');
    lines.push(`const ${name} = inject(${imports.add(file, token)});`);
  };
  const call = (name, file, factory) => {
    if (reads(text, name)) lines.push(`const ${name} = ${imports.add(file, factory)}();`);
  };
  if (reads(text, 'route') || reads(text, 'navigateSearch')) {
    imports.add(NAVIGATION_FILE, 'injectPageRoute');
    const shape = params.length ? `{ ${params.map((name) => `${name}: string`).join('; ')} }` : 'object';
    const search = ctx.search.size ? imports.add(SEARCH_FILE, searchVar(ctx.page)) : null;
    if (search) imports.add(SEARCH_FILE, pascalCase(search), { type: true });
    lines.push(`const route = injectPageRoute<${shape}${search ? `, ${pascalCase(search)}` : ''}>(${search ?? ''});`);
  }
  if (reads(text, 'navigateSearch')) lines.push('const { navigateSearch } = route;');
  call('navigate', NAVIGATION_FILE, 'injectNavigate');
  call('linkTo', NAVIGATION_FILE, 'injectLink');
  inject('session', SESSION_STORE_FILE, 'SessionStore');
  inject('auth', AUTH_FILE, 'AuthService');
  for (const service of ctx.model.services) {
    const name = camelCase(service);
    inject(`${name}Queries`, `src/api/${service}/queries.gen.ts`, serviceQueries(service));
    inject(`${name}Mutations`, `src/api/${service}/mutations.gen.ts`, serviceMutations(service));
    inject(`${name}Api`, `src/api/${service}/client.gen.ts`, serviceApi(service));
  }
  inject('queryClient', QUERY, 'QueryClient');
  inject('preferences', 'src/common/stores/ui.store.ts', 'UiStore');
  for (const decl of ctx.model.state ?? []) if (stateIn(ctx.model, ctx.page, decl.id) === decl) inject(storeVar(decl), stateStoreFile(decl), stateStoreName(decl));
  if (reads(text, 'getState')) imports.add('@ngrx/signals', 'getState');
  inject('toasts', TOAST_STORE_FILE, 'ToastStore');
  call('confirm', 'src/common/stores/confirm.store.ts', 'injectConfirm');
  if (reads(text, 'reportError')) {
    imports.add(CORE, 'inject');
    lines.push(`const { reportError } = inject(${imports.add(ERRORS_FILE, 'ErrorPolicy')});`);
  }
  call('signOut', SIGN_OUT_FILE, 'injectSignOut');
  call('downloadFile', DOWNLOAD_FILE, 'injectDownload');
  call('uploadFile', UPLOAD_FILE, 'injectUpload');
  return lines;
}

/** `() => opciones` de una query, o con bloque si antes lee signals. */
export function queryFactory(ctx, call, options = {}) {
  const lines = scopeLines(ctx, call, { ...options, values: true });
  if (!lines.length) return call.startsWith('{') ? `() => (${call})` : `() => ${call}`;
  return `() => {\n${[...lines, `return ${call};`].map((line) => `  ${line}`).join('\n')}\n}`;
}

const outer = (state) => (state.outer ??= { queries: [], early: [], mutations: [], after: [], terms: [], required: [], form: null });

export const ANGULAR_LOGIC = {
  queryCall: (op, imports, { infinite }) => `${camelCase(op.service)}Queries.${infinite ? infiniteMember(op) : operationMember(op)}`,

  /** La lectura de la sección. `view` sale undefined hasta tener datos; `as`: 'data', 'record' o 'initial' (null, sin leerla). */
  read(ctx, state, body, { call, todo, infinite, as, section }, imports) {
    const out = outer(state);
    const inject = imports.add(QUERY, infinite ? 'injectInfiniteQuery' : 'injectQuery');
    let options = call;
    if (!infinite && COLLECTIONS.has(section.type) && ctx.search.size) {
      // Al cambiar un filtro, el orden o la página, las filas de antes siguen a la vista hasta que llegan las nuevas.
      const keep = `placeholderData: ${imports.add(QUERY, 'keepPreviousData')}`;
      options = call.startsWith('{') ? call.replace(/\s*\}$/, `, ${keep} }`) : `{ ...${call}, ${keep} }`;
    }
    out.queries.push(`${todoComment(todo, '')}const query = ${inject}(${queryFactory(ctx, options)});`);
    out.required.push('query');
    if (!as) {
      body.push('  if (query.data() === undefined) return undefined;');
      return;
    }
    body.push(`  const ${as} = query.data();`, `  if (${as} === undefined) return undefined;`);
    if (infinite) {
      body.push('  const hasNextPage = query.hasNextPage();', '  const isFetchingNextPage = query.isFetchingNextPage();', '  const fetchNextPage = () => query.fetchNextPage();');
    }
  },

  mutation(name, op, imports) {
    imports.add(QUERY, 'injectMutation');
    return `const ${name} = injectMutation(() => ${camelCase(op.service)}Mutations.${operationMember(op)}());`;
  },
  signInMutation(imports) {
    imports.add(QUERY, 'injectMutation');
    return 'const mutation = injectMutation(() => ({ mutationFn: auth.signIn }));';
  },
  pending: (name) => `${name}.isPending()`,

  toast: (args) => `toasts.show(${args})`,
  store: (decl) => storeVar(decl),
  track: (imports) => imports.add(ANALYTICS_GEN_FILE, 'track'),
  download: () => 'downloadFile',
  upload: () => 'uploadFile',
  link: ({ to, params, search }) => `linkTo({ to: ${to}${params ? `, params: ${params}` : ''}${search ? `, search: ${search.replace(/ as const$/, '')}` : ''} })`,

  match(ctx, state, imports, { name, child }) {
    state.queries.push(`  const ${name} = route.child() === ${str(childId(child))};`);
  },
  realtime(state, body, imports, args) {
    outer(state).after.push(`${imports.add(REALTIME_FILE, 'listenRealtime')}(${args});`);
  },
  trackSeen(state, imports, args) {
    outer(state).seen = args;
    imports.add(ANALYTICS_GEN_FILE, 'trackWhenShown');
  },
  chosenColumns(state, imports, table) {
    state.queries.push(`  const chosenColumns = preferences.columns()[${table}];`, '  const { setColumns } = preferences;');
  },
  selection(state, imports) {
    imports.add(CORE, 'signal');
    outer(state).queries.push('const selectedRows = signal<string[]>([]);', 'const setSelected = (rows: string[]) => selectedRows.set(rows);');
    state.queries.push('  const selected = selectedRows();');
  },

  searchTerm(state, imports, { typed, term, onSearch }) {
    imports.add(CORE, 'signal');
    const out = outer(state);
    out.terms.push(term);
    out.queries.push(`const ${typed} = signal('');`, `const ${term}Value = ${imports.add(DEBOUNCE_FILE, 'debounced')}(${typed});`, `const ${onSearch} = (text: string) => ${typed}.set(text);`);
  },
  /** Las opciones de un campo; `enabled`: su condición, o null si se necesitan para pintar el formulario. */
  optionsQuery(state, imports, { name, call, enabled, todo, early = false }) {
    const out = outer(state);
    imports.add(QUERY, 'injectQuery');
    const options = enabled ? `{ ...${call}, enabled: ${enabled} }` : call;
    // early: el formulario toma de estas opciones su valor inicial; van delante de él.
    (early ? out.early : out.queries).push(`${todoComment(todo, '')}const ${name}Query = injectQuery(${queryFactory(state.ctx, options, { terms: out.terms })});`);
    state.queries.push(`  const ${name} = ${name}Query.data();`);
    if (enabled) return;
    out.required.push(`${name}Query`);
    state.queries.push(`  if (${name} === undefined) return undefined;`);
  },

  /** validation.remote: la petición que dice si el valor vale, con el cliente tipado y sin caché. */
  remoteCheck: (op, params) => `${camelCase(op.service)}Api.${operationMember(op)}(${params})`,
  schemaRoots: (ctx) => ({
    session: 'session.user()',
    state: (id) => {
      const decl = stateIn(ctx.model, ctx.page, id);
      return decl ? `getState(${storeVar(decl)})` : 'undefined';
    }
  }),
  /** Una función: lee la sesión, los estados y la API en el contexto de inyección de la sección. */
  schema(ctx, state, imports, { name, expr }) {
    const lines = injections(ctx, expr, imports);
    if (!lines.length) return `export const ${name} = () =>\n${indent(`${expr};`, '  ')}`;
    return `export const ${name} = () => {\n${lines.map((line) => `  ${line}`).join('\n')}\n${indent(`return ${expr};`, '  ')}\n};`;
  },
  outputType: (schemaName) => `z.output<ReturnType<typeof ${schemaName}>>`,
  /** Los valores iniciales se calculan antes de que lleguen las lecturas de las que salen: sus filas pueden faltar. */
  lazyDefaults: true,
  form(ctx, state, body, imports, { schemaName, defaults, prefill, sources = [], entries }) {
    const out = outer(state);
    imports.add(FORM_FILE, 'injectForm');
    // Un archivo aún sin elegir es null: el formulario necesita todos sus campos desde el principio.
    const files = entries.filter((e) => e.value === null).map((e) => `${str(e.field.name)}`);
    const rows = entries
      .filter((e) => e.field.widget === 'repeater')
      .map((e) => `${str(e.field.name)}: [${(e.field.fields ?? []).map((child) => str(child.name)).join(', ')}]`);
    // Lo que prellena el formulario y las opciones que marcan su valor inicial (options.default): se toman una vez,
    // cuando todo ha llegado.
    const reads = [prefill ? `const ${prefill} = query.data();` : null, ...sources.map((name) => `const ${name} = ${name}Query.data();`)].filter(Boolean);
    const arrived = [prefill ? 'query.data() !== undefined' : null, ...sources.map((name) => `${name}Query.data() !== undefined`)].filter(Boolean);
    const parts = [
      `schema: ${schemaName}(),`,
      reads.length ? `defaults: () => {\n${reads.map((line) => `  ${line}`).join('\n')}\n  return ${defaults};\n},\nready: () => ${arrived.join(' && ')},` : `defaults: () => (${defaults}),`,
      files.length ? `files: [${files.join(', ')}],` : null,
      rows.length ? `rows: { ${rows.join(', ')} },` : null
    ].filter(Boolean);
    out.form = `const form = injectForm({\n${indent(parts.join('\n'), '  ')}\n});`;
  },
  watch: () => '  const values = form.values();',
  trigger: (fields) => `form.trigger(${fields})`,
  resets(state, body, imports, resets) {
    for (const { name, targets } of resets) {
      outer(state).after.push(`// reset: changing ${name} empties the fields that depend on it.\nform.resetWhen(${str(name)}, { ${targets.map((target) => `${str(target.name)}: ${target.value}`).join(', ')} });`);
    }
  },
  /** options.set (DSL 0.3): lo elegido en un campo rellena otros, con la fila de su opción. */
  fills(state, imports, fills) {
    for (const { name, option, dataVar, loose, targets } of fills) {
      outer(state).after.push(
        `// options.set: the option chosen in ${name} also fills ${targets.map((target) => target.name).join(', ')}.\nform.fillFrom(\n  ${str(name)},\n  () => {\n    const ${dataVar} = ${dataVar}Query.data();\n    return chosenOption(${loose}, ${str(option)}, fieldValue(form.values(), ${str(name)}));\n  },\n  (chosen) => ({ ${targets.map((target) => `${str(target.name)}: valueOr(chosen, ${str(target.path)}, ${target.value})`).join(', ')} }),\n);`
      );
    }
  },
  /** unsaved (D3): salir con cambios sin enviar pide confirmación (y el navegador avisa al cerrar la pestaña). */
  unsaved(ctx, state, body, imports, question = 'common.unsaved', { modal = false } = {}) {
    outer(state).after.push(
      `// unsaved: leaving with changes that were not sent asks first (not after a successful submit).\n${imports.add(UNSAVED_FILE, 'guardUnsaved')}(form.dirty, () => confirm(${question})${modal ? ', { inModal: true }' : ''});`
    );
  },
  // Lo enviado ya no está pendiente: el formulario parte de lo que tiene.
  sent: (value) => (value ? 'form.reset();' : null),
  resetForm: null,
  clearForm: 'form.clear();',

  /** La función de la sección y, si es condicional, la que dice si se ve. */
  assemble(ctx, state, { section, modal, own, summary, schemaBlock, body, ret, actions, rowActions, bulkActions, indent: I }, imports) {
    const out = outer(state);
    ctx.routeParams = null;
    if (state.common) imports.add('src/common/messages.ts', 'messages as common');
    if (state.reload) ctx.needsReload = true;
    for (const list of [actions, rowActions, bulkActions]) if (list) ret.push(list.trimStart());
    const returned = ret.filter((entry) => entry !== 'form').map((entry) => `${I}${literalEntry(entry)}`).join('\n');
    const lines = [...body, ...state.queries];
    if (state.alert) lines.unshift('  const alert = alertText();');
    const inner = `${lines.join('\n')}\n  return {\n${returned}\n  };`;
    const scope = scopeLines(ctx, inner, { terms: out.terms });
    imports.add(CORE, 'computed');
    const view = `const view = computed(() => {\n${[...scope.map((line) => `  ${line}`), inner].join('\n').replace(/^\n+/, '')}\n});`;

    const before = [];
    if (state.alert) {
      imports.add(CORE, 'signal');
      before.push('const alertText = signal<string | null>(null);', 'const setAlert = (text: string | null) => alertText.set(text);');
    }
    // El formulario va detrás de la lectura que lo prellena y delante de las opciones que leen sus valores.
    const at = out.queries.findIndex((line) => /const query = /.test(line)) + 1;
    const queries = out.form ? [...out.queries.slice(0, at), ...out.early, out.form, ...out.queries.slice(at)] : out.queries;
    const after = [...out.after];
    if (out.form) after.unshift('form.describe(() => view()?.fields);');
    if (out.seen) {
      const comma = out.seen.indexOf("', {");
      const [event, props] = comma < 0 ? [out.seen, null] : [out.seen.slice(0, comma + 1), out.seen.slice(comma + 3)];
      const gate = out.required.length ? ['if (view() === undefined) return null;'] : [];
      const values = props ?? '{}';
      const read = [...gate, ...scopeLines(ctx, values), `return ${values};`];
      after.push(!props && !gate.length ? `trackWhenShown(${event});` : `trackWhenShown(${event}, () => {\n${read.map((line) => `  ${line}`).join('\n')}\n});`);
    }
    const result = ['view'];
    if (out.required.length) result.push(`load: ${imports.add(LOAD_FILE, 'sectionLoad')}(${out.required.join(', ')})`);
    if (out.form) result.push('form');
    const code = [...before, ...queries, ...state.mutations, view, ...after, `return { ${result.join(', ')} };`].join('\n');
    const services = injections(ctx, code, imports, { params: own ? [...ctx.page.routeParams, ...own.params] : ctx.page.routeParams });

    let visible = '';
    const flag = featureCode(section);
    if (conditional(section.visible) || flag) {
      const uses = conditionUses();
      // D10: su flag, además de su condición.
      if (flag) imports.add(FEATURES_FILE, 'isOn');
      const condition = [flag, conditional(section.visible) ? (conditionCode(section.visible, HOOK_ROOTS, uses) ?? 'true') : null].filter(Boolean).join(' && ');
      importConditionHelpers(imports, uses);
      imports.add(CORE, 'Signal', { type: true });
      const reading = scopeLines(ctx, condition);
      const signal = reading.length ? `return computed(() => {\n${[...reading, `return ${condition};`].map((line) => `  ${line}`).join('\n')}\n});` : `return computed(() => ${condition});`;
      visible = `/** Whether section "${section.id}" shows (its ${flag ? 'feature flag' : 'visible condition'}${flag && conditional(section.visible) ? ' and its visible condition' : ''}): hidden, it loads nothing. */
export function ${visibleName(section)}(): Signal<boolean> {
${indent([...injections(ctx, signal, imports), signal].join('\n'), '  ')}
}

`;
    }
    return {
      code: `${visible}${schemaBlock}/** ${section.type === 'region' ? 'Region' : 'Section'} "${section.id}" (${section.type === 'region' ? 'its actions' : summary})${modal ? ` in modal "${modal}"` : ''}. */
export function ${logicName(section)}(${state.close ? 'options: { close: () => void }' : ''}) {
${indent([...services, code].join('\n'), '  ')}
}
`,
      visible: visible ? visibleName(section) : null
    };
  }
};
