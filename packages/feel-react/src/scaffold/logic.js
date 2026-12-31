// El dialecto React de la lógica de una sección (feel-core, gen/code/section.js): hooks de TanStack Query, React Hook
// Form, stores de Zustand y el router de la plataforma. Cada función de sección es un hook, use<Sección>Section.

import { conditional, conditionCode, conditionUses, featureCode, HOOK_ROOTS, importConditionHelpers, infiniteQueryName, literalEntry, stateIn, stateStoreFile, stateVar, todoComment } from '@feel-system/feel-core/gen/code';
import { camelCase, pageAddresses, pascalCase } from '@feel-system/feel-core/gen';
import { mutationName, queryName } from './api.js';
import { AUTH_FILE, SIGN_OUT_FILE } from './auth.js';
import { ERRORS_FILE } from './errors.js';
import { ANALYTICS_GEN_FILE, FEATURES_FILE } from './features.js';
import { REALTIME_FILE } from './live.js';
import { str } from './render.js';
import { stateHookName } from './state.js';

export const SESSION_STORE = 'src/common/stores/session.store.ts';
export const UI_STORE = 'src/common/stores/ui.store.ts';
/** src/common/lib/download.ts: una lectura que se guarda como archivo (kind: download). */
export const DOWNLOAD_FILE = 'src/common/lib/download.ts';
/** src/common/lib/upload.ts: la subida de un archivo aparte (upload.operation), con progreso. */
export const UPLOAD_FILE = 'src/common/lib/upload.ts';
/** Hook de un respiro para lo que se escribe en una búsqueda (combobox con options.search). */
export const DEBOUNCE_FILE = 'src/common/hooks/use-debounced-value.ts';

const routerOf = (ctx) => ctx.platform.router;
const visibleHookName = (section) => `use${pascalCase(section.id)}Visible`;
const childRouteVar = (child) => camelCase(`${child.id}-${child.kind}-route`);
export const hookName = (section) => `use${pascalCase(section.id)}${{ tabs: 'Tabs', region: 'Region' }[section.type] ?? 'Section'}`;

/** Las líneas que suscriben un hook a los stores de estos estados de cliente (D8): `const cartState = useCartStore();`. */
function storeHooks(ctx, ids, imports) {
  return [...new Set(ids)].sort().flatMap((id) => {
    const decl = stateIn(ctx.model, ctx.page, id);
    return decl ? [`  const ${stateVar(id)} = ${imports.add(stateStoreFile(decl), stateHookName(decl))}();`] : [];
  });
}

export const REACT_LOGIC = {
  queryCall: (op, imports, { infinite }) => imports.add(`src/api/${op.service}/queries.gen.ts`, infinite ? infiniteQueryName(op) : queryName(op)),

  /** La lectura de la sección, que suspende hasta tener datos; `as`: 'data', 'record' o 'initial' (null, sin leerla). */
  read(ctx, state, body, { call, todo, infinite, as }, imports) {
    const hook = infinite ? 'useSuspenseInfiniteQuery' : 'useSuspenseQuery';
    imports.add('@tanstack/react-query', hook);
    const names = infinite ? 'data, fetchNextPage, hasNextPage, isFetchingNextPage' : as === 'data' ? 'data' : `data: ${as}`;
    body.push(`${todoComment(todo, '  ')}  ${as ? `const { ${names} } = ` : ''}${hook}(${call});`);
  },

  mutation: (name, op, imports) => `const ${name} = useMutation(${imports.add(`src/api/${op.service}/mutations.gen.ts`, mutationName(op))}());`,
  signInMutation: (imports) => `const mutation = useMutation({ mutationFn: ${imports.add(AUTH_FILE, 'signIn')} });`,
  pending: (name) => `${name}.isPending`,

  toast: (args) => `useToastStore.getState().show(${args})`,
  store: (decl, imports) => `${imports.add(stateStoreFile(decl), stateHookName(decl))}.getState()`,
  track: (imports) => imports.add(ANALYTICS_GEN_FILE, 'track'),
  download: (imports) => imports.add(DOWNLOAD_FILE, 'downloadFile'),
  upload: (imports) => imports.add(UPLOAD_FILE, 'uploadFile'),
  link: ({ to, params, search }) => `{ to: ${to} as const${params ? `, params: ${params}` : ''}${search ? `, search: ${search}` : ''} }`,

  match(ctx, state, imports, { name, child }) {
    imports.add(routerOf(ctx).module, 'useMatch');
    state.queries.push(`  const ${name} = useMatch({ from: ${str(routerOf(ctx).childRouteId(ctx.page, child))}, shouldThrow: false });`);
  },
  realtime(state, body, imports, args) {
    body.push(`  ${imports.add(REALTIME_FILE, 'useRealtime')}(${args});`);
  },
  trackSeen(state, imports, args) {
    state.queries.push(`  ${imports.add(ANALYTICS_GEN_FILE, 'useTrackOnce')}(${args});`);
  },
  chosenColumns(state, imports, table) {
    imports.add(UI_STORE, 'useUiStore');
    state.queries.push(`  const chosenColumns = useUiStore((state) => state.columns[${table}]);`);
    state.queries.push('  const setColumns = useUiStore((state) => state.setColumns);');
  },
  selection(state, imports) {
    imports.add('react', 'useState');
    state.queries.push('  const [selected, setSelected] = useState<string[]>([]);');
  },

  searchTerm(state, imports, { typed, term, onSearch, indent }) {
    imports.add('react', 'useState');
    imports.add(DEBOUNCE_FILE, 'useDebouncedValue');
    state.queries.push(`${indent}const [${typed}, ${onSearch}] = useState('');`);
    state.queries.push(`${indent}const ${term} = useDebouncedValue(${typed});`);
  },
  /** Las opciones de un campo; `enabled`: su condición, o null si se necesitan para pintar el formulario. */
  optionsQuery(state, imports, { name, call, enabled, todo, indent, early = false }) {
    const hook = enabled ? 'useQuery' : 'useSuspenseQuery';
    imports.add('@tanstack/react-query', hook);
    // early: el formulario toma de estas opciones su valor inicial; se leen antes de crearlo (form las coloca).
    (early ? (state.early ??= []) : state.queries).push(`${todoComment(todo, indent)}${indent}const { data: ${name} } = ${hook}(${enabled ? `{ ...${call}, enabled: ${enabled} }` : call});`);
  },

  /** validation.remote: la petición que dice si el valor vale, con el cliente tipado y sin caché. */
  remoteCheck(op, params, imports) {
    const client = imports.add(`src/api/${op.service}/client.gen.ts`, `${camelCase(op.service)}Api`);
    return `${imports.add('src/common/lib/http.ts', 'request')}(${client}.GET(${str(op.path)}, { params: ${params} }))`;
  },

  schemaRoots: (ctx, imports) => ({
    session: 'useSessionStore.getState().user',
    state: (id) => {
      const decl = stateIn(ctx.model, ctx.page, id);
      return decl ? REACT_LOGIC.store(decl, imports) : 'undefined';
    }
  }),
  schema(ctx, state, imports, { name, expr, uses }) {
    if (uses.roots.has('session')) imports.add(SESSION_STORE, 'useSessionStore');
    return `export const ${name} = ${expr};`;
  },
  outputType: (schemaName) => `z.output<typeof ${schemaName}>`,
  form(ctx, state, body, imports, { schemaName, defaults }) {
    imports.add('react-hook-form', 'useForm');
    imports.add('@hookform/resolvers/zod', 'zodResolver');
    body.push(...(state.early ?? []), `  const form = useForm({\n    resolver: zodResolver(${schemaName}),\n    defaultValues: ${defaults},\n  });`);
  },
  watch(imports) {
    imports.add('react-hook-form', 'useWatch');
    return '  const values = useWatch({ control: form.control });';
  },
  trigger: (fields) => `form.trigger([...${fields}], { shouldFocus: true })`,
  resets(state, body, imports, resets) {
    imports.add('react', 'useEffect');
    const cases = resets.map(
      ({ name, targets }) => `      if (name === ${str(name)}) {\n${targets.map((target) => `        form.setValue(${str(target.name)}, ${target.value});`).join('\n')}\n      }`
    );
    body.push(`  // reset: changing a field empties the ones that depend on it.\n  useEffect(() => {\n    return form.subscribe({\n      formState: { values: true },\n      callback: ({ name }) => {\n${cases.join('\n').replace(/^/gm, '  ')}\n      },\n    });\n  }, [form]);`);
  },
  /** options.set (DSL 0.3): lo elegido en un campo rellena otros. Va con las queries: lee las filas de sus opciones. */
  fills(state, imports, fills) {
    imports.add('react', 'useEffect');
    state.cond.roots.add('form');
    for (const { name, key, option, rows, targets } of fills) {
      state.queries.push(
        `  // options.set: the option chosen in ${name} also fills ${targets.map((target) => target.name).join(', ')}.`,
        `  const ${key}Chosen = chosenOption(${rows}, ${str(option)}, fieldValue(values, ${str(name)}));`,
        `  useEffect(() => {\n    if (!${key}Chosen) return;\n${targets.map((target) => `    form.setValue(${str(target.name)}, valueOr(${key}Chosen, ${str(target.path)}, ${target.value}));`).join('\n')}\n  }, [form, ${key}Chosen]);`
      );
    }
  },
  /** unsaved (D3): salir con cambios sin enviar pide confirmación (y el navegador avisa al cerrar la pestaña). */
  unsaved(ctx, state, body, imports, question = 'common.unsaved', { modal = false } = {}) {
    // Un formulario de la página: sus modales y pestañas con dirección propia no son salir de ella (F118).
    const within = modal ? null : pageAddresses(ctx.model, ctx.page);
    if (within) {
      body.push(
        '  // The page, its modals and its tabs with their own address: moving between them loses nothing.',
        `  const pageOf = (path: string) => /${within.replace(/(\[\^\/\])|\//g, (_, inClass) => inClass ?? '\\/')}/.exec(path)?.[1];`
      );
    }
    imports.add(routerOf(ctx).module, 'useBlocker');
    imports.add('react-hook-form', 'useFormState');
    imports.add('react', 'useRef');
    body.push(
      '  // unsaved: leaving with changes that were not sent asks first (not after a successful submit).',
      '  const { isDirty } = useFormState({ control: form.control });',
      '  const sent = useRef(false);',
      `  useBlocker({\n    // Only leaving the page: a step or a filter changes the search params of the same path.\n    shouldBlockFn: async ({ current, next }) =>\n      current.pathname !== next.pathname && ${within ? '(pageOf(next.pathname) === undefined || pageOf(current.pathname) !== pageOf(next.pathname)) && ' : ''}isDirty && !sent.current && !(await confirm(${question})),\n    enableBeforeUnload: () => isDirty && !sent.current,\n  });`
    );
  },
  sent: (value) => `sent.current = ${value};`,
  resetForm: 'form.reset(form.getValues());',
  clearForm: 'form.reset();',

  /** El hook de la sección y, si es condicional, el que dice si se ve. */
  assemble(ctx, state, { section, modal, own, summary, schemaBlock, body, ret, actions, rowActions, bulkActions, indent: I }, imports) {
    const routeApi = own ? childRouteVar(own) : 'route';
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
    const hook = `${visibleHook}${schemaBlock}/** ${section.type === 'region' ? 'Region' : 'Section'} "${section.id}" (${section.type === 'region' ? 'its actions' : summary})${modal ? ` in modal "${modal}"` : ''}. */
export function ${hookName(section)}(${signature}) {
${lines.join('\n')}${lines.length ? '\n' : ''}  return {
${returned}
  };
}
`;
    return { code: hook, visible: visibleHook ? visibleHookName(section) : null };
  }
};
