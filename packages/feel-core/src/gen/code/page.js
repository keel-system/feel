// Una página del diseño vista por el código: sus secciones, los nombres de sus search params y acciones, y sus textos.

import { allFields, camelCase, childRoutes, collectionKeys, collectionQuery, conditionExpressions, filterKey, paginationOf, parseCondition, parseExpression } from '../index.js';
import { sectionConditions } from './conditions.js';
import { I18N_FILE, localizedLiteral, multiLocale } from './i18n.js';
import { usesRealtime } from './live.js';
import { HEADER, generated, messagesFile, relativeImport, str } from './render.js';

export const COLLECTIONS = new Set(['table', 'list', 'cards']);

export const RECORDS = new Set(['detail', 'stats']);

export const RESERVED = new Set(['text', 'texts', 'route', 'params', 'search', 'navigate', 'navigateSearch', 'queryClient', 'data', 'rows', 'alert', 'setAlert', 'form', 'options', 'roles', 'values', 'row', 'mutation', 'submit', 'reload', 'confirm', 'common', 'user', 'signOut', 'back', 'selected', 'setSelected', 'allColumns', 'chosenColumns', 'setColumns', 'view', 'query', 'linkTo', 'toasts', 'session', 'preferences', 'downloadFile', 'uploadFile', 'reportError', 'track']);

/** Una condición declarada que no es un `true` fijo (`visible: true` es lo mismo que no ponerla). */
export const conditional = (raw) => raw !== undefined && raw !== true;

/** Una subruta de la página (D5): el modal con route o la pestaña routed de ese id, o null. */
export const childOf = (page, kind, id) => childRoutes(page).find((c) => c.kind === kind && c.id === id) ?? null;

/** Los parámetros de ruta que ve una sección: los de la página y, en un modal con route, los suyos. */
export const routeParamsOf = (ctx) => ctx.routeParams ?? ctx.page.routeParams;

/** Todas las secciones de una página, con dónde están (pestaña, modal). */
export function pageSections(page) {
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

export const sectionKey = (section) => camelCase(section.id);

export const pageKey = (section) => collectionKeys(section).page;

/** El search param del orden de una colección (D4): `-price`, como en la URL. */
export const sortKey = (section) => collectionKeys(section).sort;

/** Una colección por páginas (anterior / siguiente): la página va en la URL. El scroll infinito no la lleva. */
export const paginated = (section) => COLLECTIONS.has(section.type) && paginationOf(section)?.mode === 'pages';

/** El orden y la búsqueda de una colección (D4), o los dos null si no es una colección. */
export const collectionOptions = (section, op = null) => (COLLECTIONS.has(section.type) ? collectionQuery(section, op) : { sort: null, search: null });

export const tabKey = (section) => `${sectionKey(section)}Tab`;

/** El search param del paso de un asistente (steps). */
export const stepKey = (section) => `${sectionKey(section)}Step`;

/** Todas las expresiones `query.<x>` que usa una página (params de secciones, acciones, outcomes). */
export function queryReferences(page) {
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
    for (const filter of section.filters ?? []) entries.set(filterKey(page, section, filter), 'z.string().optional()');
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
// Textos: el catálogo del módulo (messages.gen.ts).
// ---------------------------------------------------------------------------------------------

export function actionKeys(actions) {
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
export function codeKeys(texts, section) {
  const out = { ...texts };
  for (const list of ['actions', 'rowActions', 'bulkActions']) {
    if (!texts[list]) continue;
    const keys = actionKeys(section[list]);
    out[list] = Object.fromEntries(Object.values(texts[list]).map((value, i) => [keys[i], value]));
  }
  return out;
}

/** El catálogo de un módulo con la forma del código a partir del árbol de textos de un idioma (gen/texts.js). */
export function moduleMessages(module, texts) {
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

/** src/common/lib/sort.ts: el orden de la URL (`-price`) como estado de una tabla y como lo espera el contrato. */
export const SORT_FILE = 'src/common/lib/sort.ts';

export function sortLibFile(model) {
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

/** src/common/lib/columns.ts: qué columnas se ven, con la elección del usuario (columns[].toggleable). */
export const COLUMNS_FILE = 'src/common/lib/columns.ts';

export function columnsLibFile(model) {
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

/** ¿Usa algún formulario de la app este widget (también dentro de un group o un repeater)? */
export const usesWidget = (model, widget) =>
  model.pages.some((page) => pageSections(page).some(({ section }) => allFields(section.fields).some((f) => f.widget === widget)));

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
